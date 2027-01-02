import { prisma } from '@/lib/prisma'
import {
  CASH_LOCATION,
  getOpeningBalances,
  getTotalOpeningBalance,
  type OpeningBalancesConfig,
} from '@/lib/opening-balances'

export interface AccountBalance {
  location: string
  balance: number
  openingBalance: number
  transactions: number
  lastTransaction: Date | null
}

export interface BalancesSummary {
  cashOnHand: number
  totalSavings: number
  totalWealth: number
  totalOpeningBalance: number
  openingBalances: OpeningBalancesConfig
  locationBalances: Record<string, AccountBalance>
  breakdown: AccountBalance[]
}

export interface MonthlyCashFlow {
  key: string
  label: string
  income: number
  expense: number
}

// Moving money between Tunai and a savings account is neither income nor spending
const TRANSFER_CATEGORIES = ['Tabungan', 'Penarikan Tabungan']

export async function getMonthlyCashFlow(months = 6): Promise<MonthlyCashFlow[]> {
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1)

  const flow: MonthlyCashFlow[] = Array.from({ length: months }, (_, index) => {
    const month = new Date(start.getFullYear(), start.getMonth() + index, 1)
    return {
      key: `${month.getFullYear()}-${month.getMonth()}`,
      label: month.toLocaleDateString('id-ID', { month: 'short' }),
      income: 0,
      expense: 0,
    }
  })

  const transactions = await prisma.transaction.findMany({
    where: {
      date: { gte: start },
      category: { name: { notIn: TRANSFER_CATEGORIES } },
    },
    select: { date: true, income: true, expense: true },
  })

  for (const transaction of transactions) {
    const date = new Date(transaction.date)
    const month = flow.find((entry) => entry.key === `${date.getFullYear()}-${date.getMonth()}`)
    if (month) {
      month.income += transaction.income
      month.expense += transaction.expense
    }
  }

  return flow
}

/**
 * Calculate balances for all accounts/locations and overall cash & savings summary
 */
export async function calculateAccountBalances(): Promise<BalancesSummary> {
  // 1. Get all configured locations from settings
  let configuredLocations: string[] = ['Tunai / Dompet', 'Bank BCA', 'Bank BRI']
  try {
    const setting = await prisma.appSettings.findUnique({
      where: { key: 'savings_locations' },
    })
    if (setting) {
      const parsed = JSON.parse(setting.value)
      if (Array.isArray(parsed) && parsed.length > 0) {
        configuredLocations = parsed
      }
    }
  } catch (error) {
    console.error('Error loading savings_locations setting:', error)
  }

  // 2. Fetch opening balances and all transactions with categories
  const [openingBalances, transactions] = await Promise.all([
    getOpeningBalances(),
    prisma.transaction.findMany({
      include: { category: true },
      orderBy: { date: 'asc' },
    }),
  ])

  // 3. Initialize balances for all configured locations and any accounts with opening balances
  const locationBalances: Record<string, AccountBalance> = {}

  const initLocation = (loc: string) => {
    if (!locationBalances[loc]) {
      const openingBalance = openingBalances.balances[loc] ?? 0
      locationBalances[loc] = {
        location: loc,
        balance: openingBalance,
        openingBalance,
        transactions: 0,
        lastTransaction: null,
      }
    }
    return locationBalances[loc]
  }

  for (const loc of configuredLocations) {
    initLocation(loc)
  }

  for (const [loc, amount] of Object.entries(openingBalances.balances)) {
    if (amount > 0) {
      initLocation(loc)
    }
  }

  // Ensure 'Tunai / Dompet' is always present
  initLocation(CASH_LOCATION)

  // Helper to ensure an ad-hoc location exists
  const ensureLocation = (loc: string) => initLocation(loc)

  // 4. Process each transaction
  for (const t of transactions) {
    const loc = t.savingsLocation && t.savingsLocation.trim() ? t.savingsLocation.trim() : 'Tunai / Dompet'
    const catName = t.category?.name || ''
    const txDate = new Date(t.date)

    const targetAccount = ensureLocation(loc)
    const cashAccount = ensureLocation('Tunai / Dompet')

    if (catName === 'Tabungan') {
      // Transfer: Tunai / Dompet -> Target Account (loc)
      cashAccount.balance -= t.expense
      targetAccount.balance += t.expense

      targetAccount.transactions += 1
      targetAccount.lastTransaction = txDate
      if (loc !== 'Tunai / Dompet') {
        cashAccount.transactions += 1
        cashAccount.lastTransaction = txDate
      }
    } else if (catName === 'Penarikan Tabungan') {
      // Transfer: Target Account (loc) -> Tunai / Dompet
      targetAccount.balance -= t.income
      cashAccount.balance += t.income

      targetAccount.transactions += 1
      targetAccount.lastTransaction = txDate
      if (loc !== 'Tunai / Dompet') {
        cashAccount.transactions += 1
        cashAccount.lastTransaction = txDate
      }
    } else {
      // Regular Income / Expense on the targetAccount
      if (t.income > 0) {
        targetAccount.balance += t.income
        targetAccount.transactions += 1
        targetAccount.lastTransaction = txDate
      }
      if (t.expense > 0) {
        targetAccount.balance -= t.expense
        targetAccount.transactions += 1
        targetAccount.lastTransaction = txDate
      }
    }
  }

  // 5. Compute summaries
  const cashOnHand = locationBalances['Tunai / Dompet'] ? locationBalances['Tunai / Dompet'].balance : 0

  // Savings breakdown = all locations EXCEPT 'Tunai / Dompet'
  const breakdown = Object.values(locationBalances)
    .filter((acc) => acc.location !== 'Tunai / Dompet')
    .sort((a, b) => b.balance - a.balance)

  const totalSavings = breakdown.reduce((sum, acc) => sum + acc.balance, 0)
  const totalWealth = cashOnHand + totalSavings

  return {
    cashOnHand,
    totalSavings,
    totalWealth,
    totalOpeningBalance: getTotalOpeningBalance(openingBalances),
    openingBalances,
    locationBalances,
    breakdown,
  }
}

import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-domain-test-'))
const testDbPath = path.join(tempRoot, 'test.db')
process.env.MONEY_TRACKER_DATA_DIR = tempRoot
process.env.DATABASE_URL = 'file:' + testDbPath.replace(/\\/g, '/')

describe('database migrations and core domain logic', () => {
  let prisma: typeof import('@/lib/prisma').prisma
  let executeMigrations: typeof import('@/lib/db-migrate').executeMigrations
  let splitSqlStatements: typeof import('@/lib/db-migrate').splitSqlStatements
  let calculateAccountBalances: typeof import('@/lib/accounts').calculateAccountBalances
  let getMonthlyCashFlow: typeof import('@/lib/accounts').getMonthlyCashFlow
  let getPassbookData: typeof import('@/lib/passbook').getPassbookData
  let getBudgetPlanningData: typeof import('@/lib/budget').getBudgetPlanningData
  let saveBudgetPlanning: typeof import('@/lib/budget').saveBudgetPlanning
  let setReimbursementStatus: typeof import('@/lib/reimbursements').setReimbursementStatus
  let deleteReimbursement: typeof import('@/lib/reimbursements').deleteReimbursement
  let deleteTransactionWithLinks: typeof import('@/lib/reimbursements').deleteTransactionWithLinks
  let recalculateBalances: typeof import('@/lib/reimbursements').recalculateBalances

  beforeAll(async () => {
    const prismaMod = await import('@/lib/prisma')
    const migrateMod = await import('@/lib/db-migrate')
    const accountsMod = await import('@/lib/accounts')
    const passbookMod = await import('@/lib/passbook')
    const budgetMod = await import('@/lib/budget')
    const reimbMod = await import('@/lib/reimbursements')

    prisma = prismaMod.prisma
    executeMigrations = migrateMod.executeMigrations
    splitSqlStatements = migrateMod.splitSqlStatements
    calculateAccountBalances = accountsMod.calculateAccountBalances
    getMonthlyCashFlow = accountsMod.getMonthlyCashFlow
    getPassbookData = passbookMod.getPassbookData
    getBudgetPlanningData = budgetMod.getBudgetPlanningData
    saveBudgetPlanning = budgetMod.saveBudgetPlanning
    setReimbursementStatus = reimbMod.setReimbursementStatus
    deleteReimbursement = reimbMod.deleteReimbursement
    deleteTransactionWithLinks = reimbMod.deleteTransactionWithLinks
    recalculateBalances = reimbMod.recalculateBalances

    await executeMigrations()
  })

  afterAll(async () => {
    if (prisma) {
      await prisma.$disconnect()
    }
    fs.rmSync(tempRoot, { recursive: true, force: true })
  })

  it('splits SQL migration scripts cleanly ignoring line comments', () => {
    const stmts = splitSqlStatements(`
      -- Comment line
      CREATE TABLE a (id INTEGER);
      -- Another comment
      CREATE INDEX idx_a ON a(id);
    `)
    expect(stmts).toHaveLength(2)
    expect(stmts[0]).toBe('CREATE TABLE a (id INTEGER)')
    expect(stmts[1]).toBe('CREATE INDEX idx_a ON a(id)')
  })

  it('initializes fresh database with baseline migration and neutral default settings', async () => {
    const categories = await prisma.category.findMany()
    expect(categories.length).toBeGreaterThanOrEqual(15)

    const companySetting = await prisma.appSettings.findUnique({
      where: { key: 'company_name' },
    })
    expect(companySetting?.value).toBe('Perusahaan Saya')

    const applied = await prisma.$queryRawUnsafe<Array<{ name: string }>>(
      `SELECT name FROM "_app_migrations"`
    )
    expect(applied.some((m) => m.name.endsWith('_baseline'))).toBe(true)
  })

  it('creates a pre-migration backup before running a new pending SQL migration', async () => {
    const fakeMigrationsDir = path.join(tempRoot, 'fake-migrations')
    const baselineDir = path.join(fakeMigrationsDir, '20261112000000_baseline')
    const nextDir = path.join(fakeMigrationsDir, '20261226000000_add_test_note')
    fs.mkdirSync(baselineDir, { recursive: true })
    fs.mkdirSync(nextDir, { recursive: true })

    fs.writeFileSync(path.join(baselineDir, 'migration.sql'), '-- already applied')
    fs.writeFileSync(
      path.join(nextDir, 'migration.sql'),
      `CREATE TABLE IF NOT EXISTS "_test_migration_check" ("id" INTEGER PRIMARY KEY);`
    )

    await executeMigrations({ migrationsDir: fakeMigrationsDir })

    const backupsDir = path.join(tempRoot, 'backups')
    expect(fs.existsSync(backupsDir)).toBe(true)
    const backups = fs
      .readdirSync(backupsDir)
      .filter((f) => f.startsWith('pre-migration-') && f.endsWith('.db'))
    expect(backups.length).toBeGreaterThanOrEqual(1)

    const applied = await prisma.$queryRawUnsafe<Array<{ name: string }>>(
      `SELECT name FROM "_app_migrations" WHERE name = '20261226000000_add_test_note'`
    )
    expect(applied).toHaveLength(1)
  })

  it('calculates account balances, passbook entries, cash flow, and budget excluding savings withdrawal from income', async () => {
    const gajiCat = await prisma.category.findFirstOrThrow({ where: { name: 'Gaji' } })
    const makanCat = await prisma.category.findFirstOrThrow({ where: { name: 'Makanan & Minuman' } })
    const tabunganCat = await prisma.category.findFirstOrThrow({ where: { name: 'Tabungan' } })
    let penarikanCat = await prisma.category.findFirst({ where: { name: 'Penarikan Tabungan' } })
    if (!penarikanCat) {
      penarikanCat = await prisma.category.create({
        data: { name: 'Penarikan Tabungan', type: 'income', icon: '🏧', color: '#0ea5e9' },
      })
    }

    const now = new Date()
    const y = now.getFullYear()
    const m = now.getMonth() + 1
    const txDate = new Date(y, m - 1, 5, 10, 0, 0)

    // 1. Income Rp 1.000.000 into Tunai / Dompet
    await prisma.transaction.create({
      data: {
        date: txDate,
        categoryId: gajiCat.id,
        description: 'Gaji Bulanan',
        income: 1000000,
        expense: 0,
        savingsLocation: 'Tunai / Dompet',
      },
    })

    // 2. Transfer Rp 400.000 from Tunai -> Bank BCA (Tabungan)
    await prisma.transaction.create({
      data: {
        date: new Date(y, m - 1, 6, 10, 0, 0),
        categoryId: tabunganCat.id,
        description: 'Setor ke BCA',
        income: 0,
        expense: 400000,
        isSaving: true,
        savingsLocation: 'Bank BCA',
      },
    })

    // 3. Withdrawal Rp 100.000 from Bank BCA -> Tunai (Penarikan Tabungan)
    await prisma.transaction.create({
      data: {
        date: new Date(y, m - 1, 7, 10, 0, 0),
        categoryId: penarikanCat.id,
        description: 'Tarik tunai BCA',
        income: 100000,
        expense: 0,
        isSaving: true,
        savingsLocation: 'Bank BCA',
      },
    })

    // 4. Expense Rp 150.000 on Makan from Tunai / Dompet
    await prisma.transaction.create({
      data: {
        date: new Date(y, m - 1, 8, 10, 0, 0),
        categoryId: makanCat.id,
        description: 'Makan siang',
        income: 0,
        expense: 150000,
        savingsLocation: 'Tunai / Dompet',
      },
    })

    const summary = await calculateAccountBalances()
    // Tunai: +1.000.000 - 400.000 + 100.000 - 150.000 = 550.000
    expect(summary.cashOnHand).toBe(550000)
    // Bank BCA: +400.000 - 100.000 = 300.000
    expect(summary.totalSavings).toBe(300000)
    expect(summary.totalWealth).toBe(850000)

    // Passbook for Bank BCA
    const bcaPassbook = await getPassbookData(m, y, 'Bank BCA')
    expect(bcaPassbook.totalCredit).toBe(400000)
    expect(bcaPassbook.totalDebit).toBe(100000)
    expect(bcaPassbook.endBalance).toBe(300000)

    // Cash flow excludes transfers
    const flow = await getMonthlyCashFlow(1)
    expect(flow[0].income).toBe(1000000)
    expect(flow[0].expense).toBe(150000)

    // Budget excludes Penarikan Tabungan from actualIncome
    await saveBudgetPlanning(m, y, 1000000, [{ categoryId: makanCat.id, targetAmount: 200000 }])
    const budget = await getBudgetPlanningData(m, y)
    expect(budget.actualIncome).toBe(1000000)
    const makanItem = budget.items.find((i) => i.categoryId === makanCat.id)
    expect(makanItem?.actualAmount).toBe(150000)
    expect(makanItem?.status).toBe('OK')
  })

  it('links reimbursements to payment accounts, cleans up receipt files on delete, and recalculates balances', async () => {
    const reimbCat = await prisma.category.findFirstOrThrow({
      where: { name: 'Reimbursement Kantor', type: 'expense' },
    })
    const officeCat = await prisma.reimbursementCategory.findFirstOrThrow()

    // Create a dummy uploaded receipt file
    const receiptsDir = path.join(tempRoot, 'uploads', 'receipts')
    fs.mkdirSync(receiptsDir, { recursive: true })
    const receiptFile = path.join(receiptsDir, 'claim-1.jpg')
    fs.writeFileSync(receiptFile, 'receipt-bytes')

    const expenseTx = await prisma.transaction.create({
      data: {
        date: new Date(2026, 11, 10),
        categoryId: reimbCat.id,
        description: 'Beli Kertas A4',
        income: 0,
        expense: 75000,
        savingsLocation: 'Bank BCA',
      },
    })

    const claim = await prisma.reimbursement.create({
      data: {
        transactionId: expenseTx.id,
        officeCategoryId: officeCat.id,
        receiptPhoto: '/uploads/receipts/claim-1.jpg',
        status: 'pending',
      },
    })

    // Mark as paid -> payment transaction must go into Bank BCA
    const paid = await setReimbursementStatus(claim.id, 'paid')
    expect(paid.status).toBe('paid')
    expect(paid.paymentTransactionId).not.toBeNull()

    const paymentTx = await prisma.transaction.findUniqueOrThrow({
      where: { id: paid.paymentTransactionId! },
    })
    expect(paymentTx.income).toBe(75000)
    expect(paymentTx.savingsLocation).toBe('Bank BCA')

    // Deleting the payment transaction reverts claim to pending
    await deleteTransactionWithLinks(paymentTx.id)
    const reverted = await prisma.reimbursement.findUniqueOrThrow({
      where: { id: claim.id },
    })
    expect(reverted.status).toBe('pending')
    expect(reverted.paymentTransactionId).toBeNull()

    // Deleting the reimbursement removes receipt file from disk
    await deleteReimbursement(claim.id)
    expect(fs.existsSync(receiptFile)).toBe(false)

    await recalculateBalances()
    const allTx = await prisma.transaction.findMany({
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
    })
    let expected = 0
    for (const t of allTx) {
      expected += t.income - t.expense
      expect(t.balance).toBe(expected)
    }
  })

  it('supports consistent SQLite snapshot creation via VACUUM INTO', async () => {
    const snapshotPath = path.join(tempRoot, 'vacuum-snapshot.db')
    await prisma.$executeRawUnsafe('VACUUM INTO ?', snapshotPath)

    expect(fs.existsSync(snapshotPath)).toBe(true)
    const buf = fs.readFileSync(snapshotPath)
    expect(buf.subarray(0, 16).toString('ascii')).toBe('SQLite format 3\0')
    expect(buf.length).toBeGreaterThan(4096)
  })

  it('applies opening balances across accounts, passbook, and running balances without polluting cash flow or budget', async () => {
    const { calculateAccountBalances, getMonthlyCashFlow } = await import('@/lib/accounts')
    const { getPassbookData } = await import('@/lib/passbook')
    const { getBudgetPlanningData } = await import('@/lib/budget')
    const { saveOpeningBalances } = await import('@/lib/opening-balances')
    const { recalculateBalances } = await import('@/lib/reimbursements')

    const beforeAccounts = await calculateAccountBalances()
    const beforeCashFlow = await getMonthlyCashFlow(6)
    const now = new Date()
    const beforeBudget = await getBudgetPlanningData(now.getMonth() + 1, now.getFullYear())

    await saveOpeningBalances({
      effectiveDate: '2027-01-01',
      balances: {
        'Tunai / Dompet': 500000,
        'Bank BCA': 2000000,
      },
    })
    await recalculateBalances()

    const afterAccounts = await calculateAccountBalances()
    expect(afterAccounts.cashOnHand).toBe(beforeAccounts.cashOnHand + 500000)
    expect(afterAccounts.totalSavings).toBe(beforeAccounts.totalSavings + 2000000)
    expect(afterAccounts.totalWealth).toBe(beforeAccounts.totalWealth + 2500000)
    expect(afterAccounts.totalOpeningBalance).toBe(2500000)
    expect(afterAccounts.openingBalances.effectiveDate).toBe('2027-01-01')

    const passbookBca = await getPassbookData(now.getMonth() + 1, now.getFullYear(), 'Bank BCA')
    expect(passbookBca.openingBalance).toBe(2000000)
    expect(passbookBca.openingBalanceDate).toBe('2027-01-01')
    expect(passbookBca.endBalance).toBe(afterAccounts.locationBalances['Bank BCA'].balance)

    // Cash flow and monthly budget income must remain unaffected by opening balances
    const afterCashFlow = await getMonthlyCashFlow(6)
    expect(afterCashFlow).toEqual(beforeCashFlow)

    const afterBudget = await getBudgetPlanningData(now.getMonth() + 1, now.getFullYear())
    expect(afterBudget.actualIncome).toBe(beforeBudget.actualIncome)

    // Running transaction balances must include opening balance total
    const allTx = await prisma.transaction.findMany({
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
    })
    let expected = 2500000
    for (const t of allTx) {
      expected += t.income - t.expense
      expect(t.balance).toBe(expected)
    }
  })
})

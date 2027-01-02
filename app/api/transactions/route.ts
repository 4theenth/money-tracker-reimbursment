import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { recalculateBalances } from '@/lib/reimbursements'
import { getOpeningBalances, getTotalOpeningBalance } from '@/lib/opening-balances'
import { parseLocalDateBoundary, parsePositiveIntId } from '@/lib/utils'

// GET /api/transactions - List all transactions with filters
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const categoryId = searchParams.get('categoryId')
    const type = searchParams.get('type') // 'income' or 'expense'
    const startDate = searchParams.get('startDate')
    const endDate = searchParams.get('endDate')
    const search = searchParams.get('search')

    const where: Prisma.TransactionWhereInput = {}

    if (categoryId) {
      const parsedCatId = parsePositiveIntId(categoryId)
      if (!parsedCatId) {
        return NextResponse.json({ error: 'Invalid categoryId' }, { status: 400 })
      }
      where.categoryId = parsedCatId
    }

    if (type === 'income') {
      where.income = { gt: 0 }
    } else if (type === 'expense') {
      where.expense = { gt: 0 }
    }

    if (startDate || endDate) {
      const dateFilter: Prisma.DateTimeFilter = {}
      if (startDate) {
        const parsedStart = parseLocalDateBoundary(startDate, 'start')
        if (!parsedStart) {
          return NextResponse.json({ error: 'Invalid startDate' }, { status: 400 })
        }
        dateFilter.gte = parsedStart
      }
      if (endDate) {
        const parsedEnd = parseLocalDateBoundary(endDate, 'end')
        if (!parsedEnd) {
          return NextResponse.json({ error: 'Invalid endDate' }, { status: 400 })
        }
        dateFilter.lte = parsedEnd
      }
      where.date = dateFilter
    }

    if (search) {
      where.description = {
        contains: search,
      }
    }

    const [openingBalances, transactions] = await Promise.all([
      getOpeningBalances(),
      prisma.transaction.findMany({
        where,
        include: {
          category: true,
        },
        orderBy: [{ date: 'desc' }, { id: 'desc' }],
      }),
    ])

    // Calculate running balance starting from total opening balance when unfiltered
    const isUnfiltered = !categoryId && !type && !startDate && !endDate && !search
    let runningBalance = isUnfiltered ? getTotalOpeningBalance(openingBalances) : 0
    const transactionsWithBalance = [...transactions]
      .reverse()
      .map((t) => {
        runningBalance += t.income - t.expense
        return {
          ...t,
          calculatedBalance: isUnfiltered ? runningBalance : (t.balance ?? runningBalance),
        }
      })
      .reverse()

    return NextResponse.json(transactionsWithBalance)
  } catch (error) {
    console.error('Error fetching transactions:', error)
    return NextResponse.json(
      { error: 'Failed to fetch transactions' },
      { status: 500 }
    )
  }
}

// POST /api/transactions - Create new transaction
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { date, categoryId, description, income, expense, savingsLocation } = body

    if (!date || !categoryId || !description || typeof description !== 'string' || !description.trim()) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      )
    }

    const parsedCategoryId = parsePositiveIntId(String(categoryId))
    if (!parsedCategoryId) {
      return NextResponse.json({ error: 'Invalid categoryId' }, { status: 400 })
    }

    const parsedDate = new Date(date)
    if (Number.isNaN(parsedDate.getTime())) {
      return NextResponse.json({ error: 'Invalid date' }, { status: 400 })
    }

    const incomeNum = income === undefined || income === null || income === '' ? 0 : Number(income)
    const expenseNum = expense === undefined || expense === null || expense === '' ? 0 : Number(expense)

    if (!Number.isFinite(incomeNum) || !Number.isFinite(expenseNum) || incomeNum < 0 || expenseNum < 0) {
      return NextResponse.json(
        { error: 'Nominal harus berupa angka positif yang valid' },
        { status: 400 }
      )
    }

    if (incomeNum === 0 && expenseNum === 0) {
      return NextResponse.json(
        { error: 'Either income or expense must be greater than 0' },
        { status: 400 }
      )
    }

    if (incomeNum > 0 && expenseNum > 0) {
      return NextResponse.json(
        { error: 'Cannot have both income and expense in same transaction' },
        { status: 400 }
      )
    }

    const category = await prisma.category.findUnique({
      where: { id: parsedCategoryId },
    })

    if (!category) {
      return NextResponse.json(
        { error: 'Kategori tidak ditemukan' },
        { status: 404 }
      )
    }

    const isTabungan =
      category.name === 'Tabungan' ||
      category.name === 'Penarikan Tabungan' ||
      category.name === 'Bunga Tabungan'

    const resolvedLocation =
      savingsLocation && typeof savingsLocation === 'string' && savingsLocation.trim()
        ? savingsLocation.trim()
        : 'Tunai / Dompet'

    const transaction = await prisma.transaction.create({
      data: {
        date: parsedDate,
        categoryId: parsedCategoryId,
        description: description.trim(),
        income: incomeNum,
        expense: expenseNum,
        balance: 0,
        isSaving: isTabungan,
        savingsLocation: resolvedLocation,
      },
      include: {
        category: true,
      },
    })

    await recalculateBalances()

    const refreshed = await prisma.transaction.findUnique({
      where: { id: transaction.id },
      include: { category: true },
    })

    return NextResponse.json(refreshed ?? transaction, { status: 201 })
  } catch (error) {
    console.error('Error creating transaction:', error)
    return NextResponse.json(
      { error: 'Failed to create transaction' },
      { status: 500 }
    )
  }
}

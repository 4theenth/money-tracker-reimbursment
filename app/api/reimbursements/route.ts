import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { recalculateBalances } from '@/lib/reimbursements'
import { parseLocalDateBoundary, parsePositiveIntId } from '@/lib/utils'

// GET /api/reimbursements - Get all reimbursements with filters
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const status = searchParams.get('status')
    const startDate = searchParams.get('startDate')
    const endDate = searchParams.get('endDate')

    // Legacy support: month & year (deprecated, fallback only)
    const month = searchParams.get('month')
    const year = searchParams.get('year')

    const where: Prisma.ReimbursementWhereInput = {}

    if (status) {
      where.status = status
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

      where.transaction = {
        date: dateFilter,
      }
    } else if (month || year) {
      const dateFilter: Prisma.DateTimeFilter = {}

      if (year) {
        const yearNum = parseInt(year, 10)
        dateFilter.gte = new Date(yearNum, month ? parseInt(month, 10) - 1 : 0, 1)
        dateFilter.lt = new Date(yearNum, month ? parseInt(month, 10) : 12, 1)
      }

      where.transaction = {
        date: dateFilter,
      }
    }

    const reimbursements = await prisma.reimbursement.findMany({
      where,
      include: {
        transaction: {
          include: {
            category: true,
          },
        },
        officeCategory: true,
      },
      orderBy: {
        transaction: {
          date: 'desc',
        },
      },
    })

    return NextResponse.json(reimbursements)
  } catch (error) {
    console.error('Error fetching reimbursements:', error)
    return NextResponse.json(
      { error: 'Failed to fetch reimbursements' },
      { status: 500 }
    )
  }
}

// POST /api/reimbursements - Create new reimbursement with auto-transaction
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const {
      date,
      officeCategoryId,
      description,
      amount,
      notes,
      receiptPhoto,
      savingsLocation,
    } = body

    if (!date || !officeCategoryId || !description || typeof description !== 'string' || !description.trim() || amount === undefined || amount === null) {
      return NextResponse.json(
        { error: 'Missing required fields: date, officeCategoryId, description, amount' },
        { status: 400 }
      )
    }

    const parsedDate = new Date(date)
    if (Number.isNaN(parsedDate.getTime())) {
      return NextResponse.json({ error: 'Tanggal tidak valid' }, { status: 400 })
    }

    const parsedOfficeCatId = parsePositiveIntId(String(officeCategoryId))
    if (!parsedOfficeCatId) {
      return NextResponse.json({ error: 'Kategori kantor tidak valid' }, { status: 400 })
    }

    const parsedAmount = Number(amount)
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return NextResponse.json(
        { error: 'Jumlah harus berupa angka positif' },
        { status: 400 }
      )
    }

    const officeCategory = await prisma.reimbursementCategory.findUnique({
      where: { id: parsedOfficeCatId },
    })
    if (!officeCategory) {
      return NextResponse.json(
        { error: 'Kategori kantor tidak ditemukan' },
        { status: 404 }
      )
    }

    const reimbursementCategory = await prisma.category.findFirst({
      where: {
        name: 'Reimbursement Kantor',
        type: 'expense',
      },
    })

    if (!reimbursementCategory) {
      return NextResponse.json(
        { error: 'Kategori "Reimbursement Kantor" tidak ditemukan. Jalankan seed database.' },
        { status: 404 }
      )
    }

    const resolvedLocation =
      savingsLocation && typeof savingsLocation === 'string' && savingsLocation.trim()
        ? savingsLocation.trim()
        : 'Tunai / Dompet'

    const result = await prisma.$transaction(async (tx) => {
      const transaction = await tx.transaction.create({
        data: {
          date: parsedDate,
          categoryId: reimbursementCategory.id,
          description: description.trim(),
          expense: parsedAmount,
          income: 0,
          isSaving: false,
          savingsLocation: resolvedLocation,
        },
      })

      const reimbursement = await tx.reimbursement.create({
        data: {
          transactionId: transaction.id,
          officeCategoryId: parsedOfficeCatId,
          receiptPhoto: receiptPhoto || null,
          notes: notes || null,
          status: 'pending',
        },
        include: {
          transaction: {
            include: {
              category: true,
            },
          },
          officeCategory: true,
        },
      })

      return reimbursement
    })

    await recalculateBalances()

    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    console.error('Error creating reimbursement:', error)
    return NextResponse.json(
      { error: 'Failed to create reimbursement' },
      { status: 500 }
    )
  }
}

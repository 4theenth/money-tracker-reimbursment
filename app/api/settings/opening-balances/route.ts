import { NextRequest, NextResponse } from 'next/server'
import {
  getConfiguredLocationsWithOpeningBalances,
  getTotalOpeningBalance,
  saveOpeningBalances,
  validateOpeningBalancesInput,
} from '@/lib/opening-balances'
import { recalculateBalances } from '@/lib/reimbursements'

// GET /api/settings/opening-balances - Fetch configured opening balances per account
export async function GET() {
  try {
    const { locations, config } = await getConfiguredLocationsWithOpeningBalances()

    return NextResponse.json({
      effectiveDate: config.effectiveDate,
      balances: config.balances,
      locations,
      totalOpeningBalance: getTotalOpeningBalance(config),
    })
  } catch (error) {
    console.error('Error fetching opening balances:', error)
    return NextResponse.json(
      { error: 'Gagal memuat saldo awal rekening' },
      { status: 500 }
    )
  }
}

async function handleUpsert(request: NextRequest) {
  try {
    const body = await request.json()
    const validation = validateOpeningBalancesInput(body)

    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 })
    }

    const saved = await saveOpeningBalances(validation.data)
    await recalculateBalances()

    const { locations } = await getConfiguredLocationsWithOpeningBalances()

    return NextResponse.json({
      success: true,
      effectiveDate: saved.effectiveDate,
      balances: saved.balances,
      locations,
      totalOpeningBalance: getTotalOpeningBalance(saved),
    })
  } catch (error) {
    console.error('Error saving opening balances:', error)
    return NextResponse.json(
      { error: 'Gagal menyimpan saldo awal rekening' },
      { status: 500 }
    )
  }
}

// PUT /api/settings/opening-balances
export async function PUT(request: NextRequest) {
  return handleUpsert(request)
}

// POST /api/settings/opening-balances
export async function POST(request: NextRequest) {
  return handleUpsert(request)
}

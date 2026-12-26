import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { deleteReimbursement, setReimbursementStatus } from '@/lib/reimbursements'
import { deleteUploadFileIfExists } from '@/lib/paths'
import { parsePositiveIntId } from '@/lib/utils'

type Params = {
  params: Promise<{
    id: string
  }>
}

// GET /api/reimbursements/[id] - Get single reimbursement
export async function GET(request: NextRequest, context: Params) {
  try {
    const params = await context.params
    const id = parsePositiveIntId(params.id)
    if (!id) {
      return NextResponse.json({ error: 'Invalid reimbursement ID' }, { status: 400 })
    }

    const reimbursement = await prisma.reimbursement.findUnique({
      where: { id },
      include: {
        transaction: {
          include: {
            category: true,
          },
        },
        officeCategory: true,
      },
    })

    if (!reimbursement) {
      return NextResponse.json(
        { error: 'Reimbursement not found' },
        { status: 404 }
      )
    }

    return NextResponse.json(reimbursement)
  } catch (error) {
    console.error('Error fetching reimbursement:', error)
    return NextResponse.json(
      { error: 'Failed to fetch reimbursement' },
      { status: 500 }
    )
  }
}

// PUT /api/reimbursements/[id] - Update reimbursement
export async function PUT(request: NextRequest, context: Params) {
  try {
    const params = await context.params
    const id = parsePositiveIntId(params.id)
    if (!id) {
      return NextResponse.json({ error: 'Invalid reimbursement ID' }, { status: 400 })
    }

    const existing = await prisma.reimbursement.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: 'Reimbursement not found' }, { status: 404 })
    }

    const body = await request.json()
    const { officeCategoryId, receiptPhoto, notes, status } = body

    const data: Prisma.ReimbursementUpdateInput = {}

    if (officeCategoryId !== undefined) {
      const parsedCatId = parsePositiveIntId(String(officeCategoryId))
      if (!parsedCatId) {
        return NextResponse.json({ error: 'Invalid officeCategoryId' }, { status: 400 })
      }
      data.officeCategory = { connect: { id: parsedCatId } }
    }
    if (receiptPhoto !== undefined) data.receiptPhoto = receiptPhoto
    if (notes !== undefined) data.notes = notes
    if (status !== undefined) {
      if (status !== 'pending' && status !== 'paid') {
        return NextResponse.json(
          { error: 'Invalid status. Must be "pending" or "paid"' },
          { status: 400 }
        )
      }
      await setReimbursementStatus(id, status)
    }

    const reimbursement = await prisma.reimbursement.update({
      where: { id },
      data,
      include: {
        transaction: {
          include: {
            category: true,
          },
        },
        officeCategory: true,
      },
    })

    if (
      receiptPhoto !== undefined &&
      existing.receiptPhoto &&
      existing.receiptPhoto !== receiptPhoto
    ) {
      deleteUploadFileIfExists(existing.receiptPhoto)
    }

    return NextResponse.json(reimbursement)
  } catch (error) {
    console.error('Error updating reimbursement:', error)
    return NextResponse.json(
      { error: 'Failed to update reimbursement' },
      { status: 500 }
    )
  }
}

// DELETE /api/reimbursements/[id] - Delete reimbursement
export async function DELETE(request: NextRequest, context: Params) {
  try {
    const params = await context.params
    const id = parsePositiveIntId(params.id)
    if (!id) {
      return NextResponse.json({ error: 'Invalid reimbursement ID' }, { status: 400 })
    }

    await deleteReimbursement(id)

    return NextResponse.json({ message: 'Reimbursement deleted successfully' })
  } catch (error) {
    console.error('Error deleting reimbursement:', error)
    return NextResponse.json(
      { error: 'Failed to delete reimbursement' },
      { status: 500 }
    )
  }
}

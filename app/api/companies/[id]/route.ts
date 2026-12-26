import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { deleteUploadFileIfExists } from '@/lib/paths'
import { parsePositiveIntId } from '@/lib/utils'

// GET /api/companies/[id] - Get single company
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const params = await context.params
    const id = parsePositiveIntId(params.id)
    if (!id) {
      return NextResponse.json({ error: 'Invalid company ID' }, { status: 400 })
    }

    const company = await prisma.companyProfile.findUnique({
      where: { id },
    })

    if (!company) {
      return NextResponse.json(
        { error: 'Company not found' },
        { status: 404 }
      )
    }

    return NextResponse.json(company)
  } catch (error) {
    console.error('Error fetching company:', error)
    return NextResponse.json(
      { error: 'Failed to fetch company' },
      { status: 500 }
    )
  }
}

// PATCH /api/companies/[id] - Update company
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const params = await context.params
    const id = parsePositiveIntId(params.id)
    if (!id) {
      return NextResponse.json({ error: 'Invalid company ID' }, { status: 400 })
    }

    const existing = await prisma.companyProfile.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: 'Company not found' }, { status: 404 })
    }

    const body = await request.json()
    const { name, logoPath, isDefault } = body

    // If setting as default, unset all other defaults first
    if (isDefault) {
      await prisma.companyProfile.updateMany({
        where: {
          isDefault: true,
          id: { not: id },
        },
        data: { isDefault: false },
      })
    }

    const company = await prisma.companyProfile.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(logoPath !== undefined && { logoPath }),
        ...(isDefault !== undefined && { isDefault }),
      },
    })

    if (
      logoPath !== undefined &&
      existing.logoPath &&
      existing.logoPath !== logoPath
    ) {
      deleteUploadFileIfExists(existing.logoPath)
    }

    return NextResponse.json(company)
  } catch (error) {
    console.error('Error updating company:', error)
    return NextResponse.json(
      { error: 'Failed to update company' },
      { status: 500 }
    )
  }
}

// DELETE /api/companies/[id] - Delete company
export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const params = await context.params
    const id = parsePositiveIntId(params.id)
    if (!id) {
      return NextResponse.json({ error: 'Invalid company ID' }, { status: 400 })
    }

    const company = await prisma.companyProfile.findUnique({
      where: { id },
    })

    if (!company) {
      return NextResponse.json(
        { error: 'Company not found' },
        { status: 404 }
      )
    }

    await prisma.companyProfile.delete({
      where: { id },
    })

    deleteUploadFileIfExists(company.logoPath)

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error deleting company:', error)
    return NextResponse.json(
      { error: 'Failed to delete company', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}

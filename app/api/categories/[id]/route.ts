import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { categoryNameError, normalizeCategoryName } from '@/lib/category-name'
import { isSystemCategory } from '@/lib/system-categories'
import { parsePositiveIntId } from '@/lib/utils'

// PUT /api/categories/[id] - Update category
export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const params = await context.params
    const id = parsePositiveIntId(params.id)
    if (!id) {
      return NextResponse.json({ error: 'Invalid category ID' }, { status: 400 })
    }
    const body = await request.json()
    const { type, icon, color, isActive } = body
    const name = normalizeCategoryName(body.name)

    // Validation
    const nameError = categoryNameError(name)
    if (nameError) {
      return NextResponse.json({ error: nameError }, { status: 400 })
    }

    if (!type) {
      return NextResponse.json(
        { error: 'Name and type are required' },
        { status: 400 }
      )
    }

    if (!['income', 'expense'].includes(type)) {
      return NextResponse.json(
        { error: 'Type must be either "income" or "expense"' },
        { status: 400 }
      )
    }

    // Check if category exists
    const existing = await prisma.category.findUnique({
      where: { id },
    })

    if (!existing) {
      return NextResponse.json(
        { error: 'Category not found' },
        { status: 404 }
      )
    }

    if (isSystemCategory(existing.name, existing.type)) {
      if (name !== existing.name || type !== existing.type) {
        return NextResponse.json(
          { error: `Kategori sistem "${existing.name}" tidak dapat diubah nama atau tipenya` },
          { status: 400 }
        )
      }
      if (isActive === false) {
        return NextResponse.json(
          { error: `Kategori sistem "${existing.name}" tidak dapat dinonaktifkan` },
          { status: 400 }
        )
      }
    }

    // Check duplicate name (exclude current category)
    const duplicate = await prisma.category.findFirst({
      where: {
        name,
        type,
        id: { not: id },
      },
    })

    if (duplicate) {
      return NextResponse.json(
        { error: `Kategori "${name}" sudah ada untuk tipe ${type}` },
        { status: 409 }
      )
    }

    const category = await prisma.category.update({
      where: { id },
      data: {
        name,
        type,
        icon,
        color,
        isActive: isActive !== undefined ? isActive : existing.isActive,
      },
    })

    return NextResponse.json(category)
  } catch (error) {
    console.error('Error updating category:', error)
    return NextResponse.json(
      { error: 'Failed to update category' },
      { status: 500 }
    )
  }
}

// DELETE /api/categories/[id] - Soft delete (set inactive)
export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const params = await context.params
    const id = parsePositiveIntId(params.id)
    if (!id) {
      return NextResponse.json({ error: 'Invalid category ID' }, { status: 400 })
    }

    // Check if category exists
    const existing = await prisma.category.findUnique({
      where: { id },
      include: {
        _count: {
          select: { transactions: true },
        },
      },
    })

    if (!existing) {
      return NextResponse.json(
        { error: 'Category not found' },
        { status: 404 }
      )
    }

    if (isSystemCategory(existing.name, existing.type)) {
      return NextResponse.json(
        { error: `Kategori sistem "${existing.name}" tidak dapat dinonaktifkan` },
        { status: 400 }
      )
    }

    // Soft delete: set isActive to false so historical transactions remain intact
    const category = await prisma.category.update({
      where: { id },
      data: { isActive: false },
    })

    return NextResponse.json({
      message: 'Category deactivated successfully',
      category,
      transactionCount: existing._count.transactions,
    })
  } catch (error) {
    console.error('Error deleting category:', error)
    return NextResponse.json(
      { error: 'Failed to delete category' },
      { status: 500 }
    )
  }
}

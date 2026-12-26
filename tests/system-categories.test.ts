import { describe, expect, it } from 'vitest'
import { isSystemCategory } from '@/lib/system-categories'

describe('lib/system-categories', () => {
  it('identifies protected core categories', () => {
    expect(isSystemCategory('Tabungan', 'expense')).toBe(true)
    expect(isSystemCategory('Penarikan Tabungan', 'income')).toBe(true)
    expect(isSystemCategory('Reimbursement Kantor', 'expense')).toBe(true)
    expect(isSystemCategory('Reimbursement Diterima', 'income')).toBe(true)
  })

  it('checks type when provided and ignores regular user categories', () => {
    expect(isSystemCategory('Tabungan', 'income')).toBe(false)
    expect(isSystemCategory('Makanan & Minuman', 'expense')).toBe(false)
    expect(isSystemCategory('Gaji', 'income')).toBe(false)
  })
})

import { describe, expect, it } from 'vitest'
import {
  formatCurrency,
  formatDate,
  formatLocalDate,
  parseLocalDateBoundary,
  parsePositiveIntId,
} from '@/lib/utils'

describe('formatCurrency', () => {
  it('formats whole numbers with Indonesian thousands separator', () => {
    expect(formatCurrency(0)).toBe('Rp 0')
    expect(formatCurrency(500)).toBe('Rp 500')
    expect(formatCurrency(1500000)).toBe('Rp 1.500.000')
    expect(formatCurrency(-75000)).toBe('-Rp 75.000')
  })

  it('formats decimal numbers safely without injecting dots into fractional digits', () => {
    expect(formatCurrency(10000.5)).toBe('Rp 10.000,5')
    expect(formatCurrency(1234567.89)).toBe('Rp 1.234.567,89')
    expect(formatCurrency(-1234.5)).toBe('-Rp 1.234,5')
  })

  it('rounds IEEE-754 floating-point drift cleanly', () => {
    expect(formatCurrency(10000.000000000002)).toBe('Rp 10.000')
    expect(formatCurrency(0.1 + 0.2)).toBe('Rp 0,3')
    expect(formatCurrency(-0.0001)).toBe('Rp 0')
  })

  it('handles non-finite numbers safely', () => {
    expect(formatCurrency(Number.NaN)).toBe('Rp 0')
    expect(formatCurrency(Number.POSITIVE_INFINITY)).toBe('Rp 0')
  })
})

describe('parseLocalDateBoundary', () => {
  it('parses YYYY-MM-DD into exact local start and end boundaries', () => {
    const start = parseLocalDateBoundary('2026-12-26', 'start')
    const end = parseLocalDateBoundary('2026-12-26', 'end')

    expect(start).not.toBeNull()
    expect(start!.getFullYear()).toBe(2026)
    expect(start!.getMonth()).toBe(11)
    expect(start!.getDate()).toBe(26)
    expect(start!.getHours()).toBe(0)
    expect(start!.getMinutes()).toBe(0)
    expect(start!.getSeconds()).toBe(0)
    expect(start!.getMilliseconds()).toBe(0)

    expect(end).not.toBeNull()
    expect(end!.getFullYear()).toBe(2026)
    expect(end!.getMonth()).toBe(11)
    expect(end!.getDate()).toBe(26)
    expect(end!.getHours()).toBe(23)
    expect(end!.getMinutes()).toBe(59)
    expect(end!.getSeconds()).toBe(59)
    expect(end!.getMilliseconds()).toBe(999)
  })

  it('rejects invalid calendar dates and malformed strings', () => {
    expect(parseLocalDateBoundary('2026-02-30', 'start')).toBeNull()
    expect(parseLocalDateBoundary('not-a-date', 'end')).toBeNull()
    expect(parseLocalDateBoundary('', 'start')).toBeNull()
  })
})

describe('parsePositiveIntId', () => {
  it('accepts positive integer strings', () => {
    expect(parsePositiveIntId('1')).toBe(1)
    expect(parsePositiveIntId('42')).toBe(42)
    expect(parsePositiveIntId(' 99 ')).toBe(99)
  })

  it('rejects non-numeric, zero, negative, and decimal strings', () => {
    expect(parsePositiveIntId('0')).toBeNull()
    expect(parsePositiveIntId('-5')).toBeNull()
    expect(parsePositiveIntId('1.5')).toBeNull()
    expect(parsePositiveIntId('abc')).toBeNull()
    expect(parsePositiveIntId('12abc')).toBeNull()
    expect(parsePositiveIntId('')).toBeNull()
    expect(parsePositiveIntId(null)).toBeNull()
  })
})

describe('date formatting helpers', () => {
  it('formats dates consistently in local time', () => {
    const d = new Date(2026, 4, 7, 14, 30, 0)
    expect(formatDate(d)).toBe('07/05/2026')
    expect(formatLocalDate(d)).toBe('2026-05-07')
  })
})

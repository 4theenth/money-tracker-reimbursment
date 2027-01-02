import { describe, expect, it } from 'vitest'
import {
  formatOpeningDateLabel,
  getOpeningBalanceForLocation,
  getTotalOpeningBalance,
  hasAnyOpeningBalance,
  isValidIsoDateString,
  parseOpeningBalances,
  validateOpeningBalancesInput,
} from '@/lib/opening-balances-utils'

describe('opening-balances helpers', () => {
  it('validates real ISO YYYY-MM-DD calendar dates', () => {
    expect(isValidIsoDateString('2027-01-01')).toBe(true)
    expect(isValidIsoDateString('2024-02-29')).toBe(true)
    expect(isValidIsoDateString('2026-02-29')).toBe(false)
    expect(isValidIsoDateString('2026-13-01')).toBe(false)
    expect(isValidIsoDateString('01/01/2027')).toBe(false)
  })

  it('safely parses stored JSON and ignores invalid/negative entries', () => {
    expect(parseOpeningBalances(null)).toEqual({ effectiveDate: null, balances: {} })
    expect(parseOpeningBalances('not-json')).toEqual({ effectiveDate: null, balances: {} })

    const parsed = parseOpeningBalances(
      JSON.stringify({
        effectiveDate: '2027-01-01',
        balances: {
          'Tunai / Dompet': 500000,
          'Bank BCA': 12500000.456,
          Negative: -100,
          Broken: 'abc',
        },
      })
    )
    expect(parsed).toEqual({
      effectiveDate: '2027-01-01',
      balances: {
        'Tunai / Dompet': 500000,
        'Bank BCA': 12500000.46,
      },
    })
  })

  it('validates API payload strictly', () => {
    const valid = validateOpeningBalancesInput({
      effectiveDate: '2027-01-02',
      balances: { 'Tunai / Dompet': 300000, 'Bank BCA': '' },
    })
    expect(valid).toEqual({
      ok: true,
      data: {
        effectiveDate: '2027-01-02',
        balances: { 'Tunai / Dompet': 300000, 'Bank BCA': 0 },
      },
    })

    const badDate = validateOpeningBalancesInput({
      effectiveDate: '2027-02-31',
      balances: { 'Tunai / Dompet': 100000 },
    })
    expect(badDate.ok).toBe(false)

    const negative = validateOpeningBalancesInput({
      effectiveDate: null,
      balances: { 'Bank BCA': -50000 },
    })
    expect(negative.ok).toBe(false)
  })

  it('computes opening balance totals per filter scope', () => {
    const config = {
      effectiveDate: '2027-01-01',
      balances: {
        'Tunai / Dompet': 500000,
        'Bank BCA': 10000000,
        'Bank BRI': 4500000,
      },
    }

    expect(getOpeningBalanceForLocation(config, 'all')).toBe(15000000)
    expect(getOpeningBalanceForLocation(config, 'savings')).toBe(14500000)
    expect(getOpeningBalanceForLocation(config, 'Tunai / Dompet')).toBe(500000)
    expect(getOpeningBalanceForLocation(config, 'Bank BCA')).toBe(10000000)
    expect(getOpeningBalanceForLocation(config, 'Dana Darurat')).toBe(0)
    expect(getTotalOpeningBalance(config)).toBe(15000000)
    expect(hasAnyOpeningBalance(config)).toBe(true)
    expect(hasAnyOpeningBalance({ effectiveDate: null, balances: { 'Bank BCA': 0 } })).toBe(false)
    expect(formatOpeningDateLabel('2027-01-01')).toContain('2027')
    expect(formatOpeningDateLabel(null)).toBeNull()
  })
})

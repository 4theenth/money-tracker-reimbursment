import { describe, expect, it } from 'vitest'
import {
  countCurrencyTokensBefore,
  finalizeCurrencyInputValue,
  findCaretAfterCurrencyTokens,
  formatCurrencyInputValue,
  parsePastedCurrencyInput,
  parseTypedCurrencyInput,
} from '@/lib/currency-input'

describe('lib/currency-input', () => {
  it('formats canonical numeric strings with Indonesian thousands dots and comma decimal', () => {
    expect(formatCurrencyInputValue('')).toBe('')
    expect(formatCurrencyInputValue('0')).toBe('0')
    expect(formatCurrencyInputValue('1500')).toBe('1.500')
    expect(formatCurrencyInputValue('1500000')).toBe('1.500.000')
    expect(formatCurrencyInputValue('1500000.')).toBe('1.500.000,')
    expect(formatCurrencyInputValue('1500000.5')).toBe('1.500.000,5')
    expect(formatCurrencyInputValue('1500000.50')).toBe('1.500.000,50')
    expect(formatCurrencyInputValue('0.25')).toBe('0,25')
  })

  it('parses typed Indonesian input with auto-dots and comma decimals (max 2 decimals)', () => {
    expect(parseTypedCurrencyInput('')).toBe('')
    expect(parseTypedCurrencyInput('000')).toBe('0')
    expect(parseTypedCurrencyInput('05000')).toBe('5000')
    expect(parseTypedCurrencyInput('1.500.000')).toBe('1500000')
    expect(parseTypedCurrencyInput('1.500.000,')).toBe('1500000.')
    expect(parseTypedCurrencyInput('1.500.000,5')).toBe('1500000.5')
    expect(parseTypedCurrencyInput('1.500.000,50')).toBe('1500000.50')
    expect(parseTypedCurrencyInput('1.500.000,5678')).toBe('1500000.56')
    expect(parseTypedCurrencyInput(',75')).toBe('0.75')
    expect(parseTypedCurrencyInput('12,3,4')).toBe('12.34')
  })

  it('smartly parses pasted Indonesian and international/Excel currency formats', () => {
    expect(parsePastedCurrencyInput('Rp 1.500.000,50')).toBe('1500000.50')
    expect(parsePastedCurrencyInput('Rp 2.750.000')).toBe('2750000')
    expect(parsePastedCurrencyInput('1500000.50')).toBe('1500000.50')
    expect(parsePastedCurrencyInput('1500000.5')).toBe('1500000.5')
    expect(parsePastedCurrencyInput('1,500,000.75')).toBe('1500000.75')
    expect(parsePastedCurrencyInput('1,500,000')).toBe('1500000')
    expect(parsePastedCurrencyInput('1.500')).toBe('1500')
    expect(parsePastedCurrencyInput('250,5')).toBe('250.5')
    expect(parsePastedCurrencyInput('abc')).toBe('')
  })

  it('finalizes trailing decimal point cleanly on blur', () => {
    expect(finalizeCurrencyInputValue('1500000.')).toBe('1500000')
    expect(finalizeCurrencyInputValue('1500000.50')).toBe('1500000.50')
    expect(finalizeCurrencyInputValue('')).toBe('')
  })

  it('preserves caret position across thousands separator insertions', () => {
    // User typed "5" after "1" in "1000" -> raw "15000" -> formatted "15.000"
    const tokens = countCurrencyTokensBefore('15000', 2)
    expect(tokens).toBe(2)
    expect(findCaretAfterCurrencyTokens('15.000', tokens)).toBe(2)

    // Caret after "1.500" (4 digits) in "1.500.000" -> index 5
    expect(findCaretAfterCurrencyTokens('1.500.000', 4)).toBe(5)
    // Caret after "1.500," (4 digits + comma = 5 tokens) -> index 6
    expect(findCaretAfterCurrencyTokens('1.500,25', 5)).toBe(6)
  })
})

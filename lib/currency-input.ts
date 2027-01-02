/**
 * Indonesian Rupiah currency input formatting & parsing utilities.
 * - Display format uses "." for thousands separators and "," for decimals (e.g. "1.500.000,50").
 * - Canonical state uses plain decimal strings without separators (e.g. "1500000.50") so
 *   parseFloat/Number and backend APIs work seamlessly.
 */

const DEFAULT_MAX_DECIMALS = 2

function stripLeadingZeros(intDigits: string): string {
  if (!intDigits) return ''
  const stripped = intDigits.replace(/^0+/, '')
  return stripped.length > 0 ? stripped : '0'
}

/**
 * Formats a canonical numeric string ("1500000.50", "1500000.", "0", "")
 * into Indonesian display format ("1.500.000,50", "1.500.000,", "0", "").
 */
export function formatCurrencyInputValue(canonical: string | number | null | undefined): string {
  if (canonical === null || canonical === undefined) return ''
  const raw = String(canonical).trim()
  if (!raw) return ''

  // Normalize any comma to dot just in case a non-canonical string is passed
  const normalized = raw.replace(',', '.')
  const dotIndex = normalized.indexOf('.')
  const hasDecimal = dotIndex !== -1

  const rawInt = (hasDecimal ? normalized.slice(0, dotIndex) : normalized).replace(/\D/g, '')
  const rawFrac = hasDecimal ? normalized.slice(dotIndex + 1).replace(/\D/g, '') : ''

  if (!rawInt && !hasDecimal) return ''

  const cleanInt = rawInt ? stripLeadingZeros(rawInt) : '0'
  const groupedInt = cleanInt.replace(/\B(?=(\d{3})+(?!\d))/g, '.')

  if (hasDecimal) {
    return `${groupedInt},${rawFrac}`
  }

  return groupedInt
}

/**
 * Parses normal typed display text (where "." are auto-inserted thousands separators
 * and "," is the Indonesian decimal separator) into a canonical numeric string.
 */
export function parseTypedCurrencyInput(
  displayText: string,
  maxDecimals: number = DEFAULT_MAX_DECIMALS
): string {
  if (!displayText) return ''

  const commaIndex = displayText.indexOf(',')
  const hasComma = commaIndex !== -1 && maxDecimals > 0

  const intPartRaw = hasComma ? displayText.slice(0, commaIndex) : displayText
  const fracPartRaw = hasComma ? displayText.slice(commaIndex + 1) : ''

  const intDigits = intPartRaw.replace(/\D/g, '')
  const fracDigits = fracPartRaw.replace(/\D/g, '').slice(0, maxDecimals)

  if (!intDigits && !hasComma) return ''

  const cleanInt = intDigits ? stripLeadingZeros(intDigits) : '0'

  if (hasComma) {
    return `${cleanInt}.${fracDigits}`
  }

  return cleanInt
}

/**
 * Smartly parses pasted currency text from Indonesian ("Rp 1.500.000,50", "1.500.000")
 * or international/Excel ("1,500,000.50", "1500000.50") sources into a canonical numeric string.
 */
export function parsePastedCurrencyInput(
  pastedText: string,
  maxDecimals: number = DEFAULT_MAX_DECIMALS
): string {
  if (!pastedText) return ''

  // Keep only digits, dots, and commas
  const cleaned = pastedText.replace(/[^\d.,]/g, '')
  if (!cleaned) return ''

  const lastDot = cleaned.lastIndexOf('.')
  const lastComma = cleaned.lastIndexOf(',')
  const hasDot = lastDot !== -1
  const hasComma = lastComma !== -1

  let decimalSep: '.' | ',' | null = null

  if (hasDot && hasComma) {
    // Whichever separator appears last is the decimal separator
    decimalSep = lastComma > lastDot ? ',' : '.'
  } else if (hasComma) {
    const commaCount = (cleaned.match(/,/g) || []).length
    const digitsAfter = cleaned.slice(lastComma + 1).replace(/\D/g, '')
    // Treat single comma with <= maxDecimals digits after it (or trailing comma) as decimal
    if (commaCount === 1 && digitsAfter.length <= maxDecimals) {
      decimalSep = ','
    }
  } else if (hasDot) {
    const dotCount = (cleaned.match(/\./g) || []).length
    const digitsAfter = cleaned.slice(lastDot + 1).replace(/\D/g, '')
    // Treat single dot with 1..maxDecimals digits after it as decimal (e.g. "1500000.50" from Excel/API)
    // Dot with 3 digits after it (e.g. "1.500") is an Indonesian thousands separator
    if (dotCount === 1 && digitsAfter.length > 0 && digitsAfter.length <= maxDecimals) {
      decimalSep = '.'
    }
  }

  if (decimalSep && maxDecimals > 0) {
    const sepIdx = cleaned.lastIndexOf(decimalSep)
    const intDigits = cleaned.slice(0, sepIdx).replace(/\D/g, '')
    const fracDigits = cleaned.slice(sepIdx + 1).replace(/\D/g, '').slice(0, maxDecimals)
    if (!intDigits && !fracDigits) return ''
    const cleanInt = intDigits ? stripLeadingZeros(intDigits) : '0'
    return fracDigits.length > 0 ? `${cleanInt}.${fracDigits}` : `${cleanInt}.`
  }

  const allDigits = cleaned.replace(/\D/g, '')
  if (!allDigits) return ''
  return stripLeadingZeros(allDigits)
}

/**
 * Cleans up trailing decimal point on blur (e.g. "1500000." -> "1500000").
 */
export function finalizeCurrencyInputValue(canonical: string): string {
  if (!canonical) return ''
  if (canonical.endsWith('.')) {
    return canonical.slice(0, -1)
  }
  return canonical
}

/**
 * Counts significant editing tokens (digits and comma) before a caret offset.
 */
export function countCurrencyTokensBefore(text: string, caretIndex: number): number {
  let count = 0
  const limit = Math.min(Math.max(caretIndex, 0), text.length)
  for (let i = 0; i < limit; i++) {
    const ch = text[i]
    if ((ch >= '0' && ch <= '9') || ch === ',') {
      count++
    }
  }
  return count
}

/**
 * Finds the caret offset in a formatted string that sits right after `tokenCount` significant tokens.
 */
export function findCaretAfterCurrencyTokens(formatted: string, tokenCount: number): number {
  if (tokenCount <= 0) return 0
  let seen = 0
  for (let i = 0; i < formatted.length; i++) {
    const ch = formatted[i]
    if ((ch >= '0' && ch <= '9') || ch === ',') {
      seen++
      if (seen === tokenCount) {
        return i + 1
      }
    }
  }
  return formatted.length
}

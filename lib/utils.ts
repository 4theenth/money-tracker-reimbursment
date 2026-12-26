import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCurrency(amount: number): string {
  if (!Number.isFinite(amount)) {
    return 'Rp 0'
  }

  // Round to 2 decimal places to avoid IEEE-754 floating-point drift (e.g. 10000.000000000002)
  const rounded = Math.round(Math.abs(amount) * 100) / 100
  const isNegative = amount < 0 && rounded > 0

  const [integerPart, decimalPart] = rounded.toString().split('.')
  const formattedInt = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const formatted = decimalPart ? `${formattedInt},${decimalPart}` : formattedInt

  return `${isNegative ? '-' : ''}Rp ${formatted}`
}

export function formatDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  const day = d.getDate().toString().padStart(2, '0')
  const month = (d.getMonth() + 1).toString().padStart(2, '0')
  const year = d.getFullYear()
  return `${day}/${month}/${year}`
}

/**
 * Format local Date to 'YYYY-MM-DD' without UTC timezone offset shift
 */
export function formatLocalDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  const year = d.getFullYear()
  const month = (d.getMonth() + 1).toString().padStart(2, '0')
  const day = d.getDate().toString().padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Parses a date string (preferring YYYY-MM-DD in local time) into a start-of-day
 * (00:00:00.000) or end-of-day (23:59:59.999) local Date boundary.
 * Returns null if the input is invalid.
 */
export function parseLocalDateBoundary(
  dateStr: string,
  boundary: 'start' | 'end'
): Date | null {
  if (!dateStr || typeof dateStr !== 'string') {
    return null
  }

  const trimmed = dateStr.trim()
  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed)

  if (ymdMatch) {
    const year = Number(ymdMatch[1])
    const month = Number(ymdMatch[2])
    const day = Number(ymdMatch[3])

    const date =
      boundary === 'start'
        ? new Date(year, month - 1, day, 0, 0, 0, 0)
        : new Date(year, month - 1, day, 23, 59, 59, 999)

    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      return null
    }
    return date
  }

  const parsed = new Date(trimmed)
  if (Number.isNaN(parsed.getTime())) {
    return null
  }

  if (boundary === 'start') {
    parsed.setHours(0, 0, 0, 0)
  } else {
    parsed.setHours(23, 59, 59, 999)
  }
  return parsed
}

/**
 * Parses a route parameter into a positive integer ID, returning null if invalid.
 */
export function parsePositiveIntId(raw: string | undefined | null): number | null {
  if (!raw || typeof raw !== 'string' || !/^\d+$/.test(raw.trim())) {
    return null
  }
  const value = Number(raw.trim())
  if (!Number.isSafeInteger(value) || value <= 0) {
    return null
  }
  return value
}

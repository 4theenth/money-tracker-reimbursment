export const OPENING_BALANCES_SETTING_KEY = 'opening_balances'
export const CASH_LOCATION = 'Tunai / Dompet'
export const DEFAULT_ACCOUNT_LOCATIONS = [CASH_LOCATION, 'Bank BCA', 'Bank BRI']

export interface OpeningBalancesConfig {
  /** Optional YYYY-MM-DD reference date for when opening balances were recorded */
  effectiveDate: string | null
  /** Non-negative opening balance per account/location name */
  balances: Record<string, number>
}

export const EMPTY_OPENING_BALANCES: OpeningBalancesConfig = {
  effectiveDate: null,
  balances: {},
}

/**
 * Validates a strict YYYY-MM-DD date string representing a real calendar date.
 */
export function isValidIsoDateString(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return false

  const date = new Date(year, month - 1, day)
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  )
}

/**
 * Safely parses the JSON value stored under `app_settings.opening_balances`.
 */
export function parseOpeningBalances(raw: string | null | undefined): OpeningBalancesConfig {
  if (!raw) return { effectiveDate: null, balances: {} }

  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') {
      return { effectiveDate: null, balances: {} }
    }

    const obj = parsed as Record<string, unknown>
    const rawDate = typeof obj.effectiveDate === 'string' ? obj.effectiveDate.trim() : ''
    const effectiveDate = rawDate && isValidIsoDateString(rawDate) ? rawDate : null

    const balances: Record<string, number> = {}
    const rawBalances = obj.balances
    if (rawBalances && typeof rawBalances === 'object' && !Array.isArray(rawBalances)) {
      for (const [key, val] of Object.entries(rawBalances as Record<string, unknown>)) {
        const name = key.trim()
        const num = Number(val)
        if (name && Number.isFinite(num) && num >= 0) {
          balances[name] = Math.round(num * 100) / 100
        }
      }
    }

    return { effectiveDate, balances }
  } catch {
    return { effectiveDate: null, balances: {} }
  }
}

/**
 * Strictly validates API input for updating opening balances.
 */
export function validateOpeningBalancesInput(
  input: unknown
): { ok: true; data: OpeningBalancesConfig } | { ok: false; error: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'Format data saldo awal tidak valid' }
  }

  const body = input as Record<string, unknown>

  let effectiveDate: string | null = null
  if (body.effectiveDate !== undefined && body.effectiveDate !== null && body.effectiveDate !== '') {
    if (typeof body.effectiveDate !== 'string' || !isValidIsoDateString(body.effectiveDate.trim())) {
      return { ok: false, error: 'Format tanggal mulai tidak valid (gunakan YYYY-MM-DD)' }
    }
    effectiveDate = body.effectiveDate.trim()
  }

  if (!body.balances || typeof body.balances !== 'object' || Array.isArray(body.balances)) {
    return { ok: false, error: 'Daftar saldo awal per rekening wajib berupa objek' }
  }

  const balances: Record<string, number> = {}
  for (const [rawKey, rawVal] of Object.entries(body.balances as Record<string, unknown>)) {
    const key = rawKey.trim()
    if (!key) continue

    if (rawVal === '' || rawVal === null || rawVal === undefined) {
      balances[key] = 0
      continue
    }

    const num = Number(rawVal)
    if (!Number.isFinite(num) || num < 0) {
      return {
        ok: false,
        error: `Nominal saldo awal untuk "${key}" harus berupa angka 0 atau lebih`,
      }
    }

    balances[key] = Math.round(num * 100) / 100
  }

  return { ok: true, data: { effectiveDate, balances } }
}

/**
 * Computes the opening balance applicable to a passbook/account filter:
 * - 'all' or empty -> sum of all accounts
 * - 'savings' -> sum of all non-cash accounts
 * - specific account name -> opening balance of that account
 */
export function getOpeningBalanceForLocation(
  config: OpeningBalancesConfig,
  location: string = 'all'
): number {
  const entries = Object.entries(config.balances)
  if (!location || location === 'all') {
    return entries.reduce((sum, [, amount]) => sum + amount, 0)
  }
  if (location === 'savings') {
    return entries.reduce(
      (sum, [name, amount]) => (name === CASH_LOCATION ? sum : sum + amount),
      0
    )
  }
  return config.balances[location.trim()] ?? 0
}

export function getTotalOpeningBalance(config: OpeningBalancesConfig): number {
  return getOpeningBalanceForLocation(config, 'all')
}

export function hasAnyOpeningBalance(config: OpeningBalancesConfig): boolean {
  return (
    config.effectiveDate !== null ||
    Object.values(config.balances).some((amount) => amount > 0)
  )
}

/**
 * Formats an optional YYYY-MM-DD effective date as a short Indonesian label (e.g. "1 Jan 2027").
 */
export function formatOpeningDateLabel(effectiveDate: string | null): string | null {
  if (!effectiveDate || !isValidIsoDateString(effectiveDate)) return null
  const [year, month, day] = effectiveDate.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

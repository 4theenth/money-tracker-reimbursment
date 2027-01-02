import { prisma } from '@/lib/prisma'
import {
  CASH_LOCATION,
  DEFAULT_ACCOUNT_LOCATIONS,
  OPENING_BALANCES_SETTING_KEY,
  isValidIsoDateString,
  parseOpeningBalances,
  type OpeningBalancesConfig,
} from '@/lib/opening-balances-utils'

export * from '@/lib/opening-balances-utils'

export async function getOpeningBalances(): Promise<OpeningBalancesConfig> {
  try {
    const setting = await prisma.appSettings.findUnique({
      where: { key: OPENING_BALANCES_SETTING_KEY },
    })
    return parseOpeningBalances(setting?.value)
  } catch (error) {
    console.error('Error loading opening_balances setting:', error)
    return { effectiveDate: null, balances: {} }
  }
}

export async function getConfiguredLocationsWithOpeningBalances(): Promise<{
  locations: string[]
  config: OpeningBalancesConfig
}> {
  const [locSetting, config] = await Promise.all([
    prisma.appSettings.findUnique({ where: { key: 'savings_locations' } }),
    getOpeningBalances(),
  ])

  let configured = [...DEFAULT_ACCOUNT_LOCATIONS]
  if (locSetting?.value) {
    try {
      const parsed = JSON.parse(locSetting.value)
      if (Array.isArray(parsed) && parsed.length > 0) {
        configured = parsed
          .map((item) => (typeof item === 'string' ? item.trim() : ''))
          .filter(Boolean)
      }
    } catch {
      configured = [...DEFAULT_ACCOUNT_LOCATIONS]
    }
  }

  // Always keep Tunai / Dompet first, followed by configured locations and any keys with opening balances
  const ordered: string[] = [CASH_LOCATION]
  for (const loc of [...configured, ...Object.keys(config.balances)]) {
    if (loc && !ordered.includes(loc)) {
      ordered.push(loc)
    }
  }

  return { locations: ordered, config }
}

export async function saveOpeningBalances(
  config: OpeningBalancesConfig
): Promise<OpeningBalancesConfig> {
  const cleanedBalances: Record<string, number> = {}
  for (const [name, amount] of Object.entries(config.balances)) {
    const trimmed = name.trim()
    if (trimmed && Number.isFinite(amount) && amount >= 0) {
      cleanedBalances[trimmed] = Math.round(amount * 100) / 100
    }
  }

  const normalized: OpeningBalancesConfig = {
    effectiveDate:
      config.effectiveDate && isValidIsoDateString(config.effectiveDate)
        ? config.effectiveDate
        : null,
    balances: cleanedBalances,
  }

  await prisma.appSettings.upsert({
    where: { key: OPENING_BALANCES_SETTING_KEY },
    update: { value: JSON.stringify(normalized) },
    create: {
      key: OPENING_BALANCES_SETTING_KEY,
      value: JSON.stringify(normalized),
    },
  })

  return normalized
}

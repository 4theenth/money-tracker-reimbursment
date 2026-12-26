export interface SystemCategoryDefinition {
  name: string
  type: 'income' | 'expense'
}

/**
 * Core categories referenced by account transfer, passbook, and reimbursement logic.
 * Their name, type, and active status are protected so accounting logic cannot break silently.
 */
export const SYSTEM_CATEGORIES: readonly SystemCategoryDefinition[] = [
  { name: 'Tabungan', type: 'expense' },
  { name: 'Penarikan Tabungan', type: 'income' },
  { name: 'Reimbursement Kantor', type: 'expense' },
  { name: 'Reimbursement Diterima', type: 'income' },
] as const

export const TRANSFER_CATEGORY_NAMES = ['Tabungan', 'Penarikan Tabungan'] as const

export function isSystemCategory(name: string, type?: string): boolean {
  const normalized = name.trim()
  return SYSTEM_CATEGORIES.some(
    (cat) => cat.name === normalized && (type === undefined || cat.type === type)
  )
}

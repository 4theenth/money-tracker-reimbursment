'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Calendar, Landmark, Plus, Save, Wallet, X } from 'lucide-react'
import { formatCurrency } from '@/lib/utils'
import { useNotification } from '@/contexts/NotificationContext'
import DatePickerInput from '@/components/ui/DatePickerInput'

const CASH_LOCATION = 'Tunai / Dompet'

interface OpeningBalancesResponse {
  effectiveDate: string | null
  balances: Record<string, number>
  locations: string[]
  totalOpeningBalance: number
}

interface Props {
  /** Compact layout for modals vs spacious card layout for /pengaturan */
  compact?: boolean
  /** Called after balances are successfully saved */
  onSaved?: (data: OpeningBalancesResponse) => void
  /** Optional cancel handler (shown inside modal) */
  onCancel?: () => void
}

export default function OpeningBalanceEditor({ compact = false, onSaved, onCancel }: Props) {
  const { showSuccess, showError } = useNotification()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [locations, setLocations] = useState<string[]>([CASH_LOCATION, 'Bank BCA', 'Bank BRI'])
  const [effectiveDate, setEffectiveDate] = useState<string>('')
  const [values, setValues] = useState<Record<string, string>>({})
  const [addingAccount, setAddingAccount] = useState(false)
  const [newAccountName, setNewAccountName] = useState('')
  const [savingAccount, setSavingAccount] = useState(false)

  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch('/api/settings/opening-balances')
      if (!res.ok) throw new Error('Gagal memuat saldo awal')
      const data = (await res.json()) as OpeningBalancesResponse
      setLocations(data.locations.length > 0 ? data.locations : [CASH_LOCATION, 'Bank BCA', 'Bank BRI'])
      setEffectiveDate(data.effectiveDate || '')

      const mapped: Record<string, string> = {}
      for (const loc of data.locations) {
        const amt = data.balances[loc] ?? 0
        mapped[loc] = amt > 0 ? String(amt) : ''
      }
      setValues(mapped)
    } catch (error) {
      console.error('Error loading opening balances:', error)
      showError('Gagal memuat data saldo awal')
    } finally {
      setLoading(false)
    }
  }, [showError])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const totals = useMemo(() => {
    let cash = 0
    let savings = 0
    for (const loc of locations) {
      const num = Number(values[loc] || 0)
      if (!Number.isFinite(num) || num < 0) continue
      if (loc === CASH_LOCATION) {
        cash += num
      } else {
        savings += num
      }
    }
    return { cash, savings, total: cash + savings }
  }, [locations, values])

  const handleAddAccount = async () => {
    const trimmed = newAccountName.trim()
    if (!trimmed) return
    if (locations.some((loc) => loc.toLowerCase() === trimmed.toLowerCase())) {
      showError(`Rekening "${trimmed}" sudah ada`)
      return
    }

    setSavingAccount(true)
    try {
      const res = await fetch('/api/settings/savings-locations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ location: trimmed }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || 'Gagal menambah rekening')
      }
      setLocations((prev) => [...prev, trimmed])
      setValues((prev) => ({ ...prev, [trimmed]: '' }))
      setNewAccountName('')
      setAddingAccount(false)
      showSuccess(`Rekening "${trimmed}" berhasil ditambahkan`)
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Gagal menambah rekening')
    } finally {
      setSavingAccount(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const balancesPayload: Record<string, number> = {}
    for (const loc of locations) {
      const raw = (values[loc] ?? '').trim()
      const num = raw === '' ? 0 : Number(raw)
      if (!Number.isFinite(num) || num < 0) {
        showError(`Nominal saldo awal untuk "${loc}" harus berupa angka 0 atau lebih`)
        return
      }
      balancesPayload[loc] = num
    }

    setSaving(true)
    try {
      const res = await fetch('/api/settings/opening-balances', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          effectiveDate: effectiveDate.trim() || null,
          balances: balancesPayload,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menyimpan saldo awal')
      }
      showSuccess('Saldo awal rekening berhasil disimpan')
      onSaved?.(data as OpeningBalancesResponse)
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Gagal menyimpan saldo awal')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="py-6 text-center text-sm text-ink-muted">
        Memuat daftar rekening...
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Optional Effective Start Date */}
      <div className="rounded-lg bg-paper p-3.5">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
            <Calendar aria-hidden="true" className="size-3.5 text-accent" />
            Tanggal Mulai Saldo Awal <span className="font-normal text-ink-muted">(Opsional)</span>
          </label>
          {effectiveDate && (
            <button
              type="button"
              onClick={() => setEffectiveDate('')}
              className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink transition-colors cursor-pointer"
            >
              <X aria-hidden="true" className="size-3" />
              Hapus tanggal
            </button>
          )}
        </div>
        <DatePickerInput
          value={effectiveDate}
          onChange={setEffectiveDate}
          placeholder="Pilih tanggal mulai (opsional)"
          className="w-full"
        />
        <p className="mt-1.5 text-xs text-ink-muted">
          Ditampilkan sebagai catatan tanggal awal pencatatan saldo di Dashboard, Tabungan, dan Buku Tabungan.
        </p>
      </div>

      {/* Opening Balances Per Account */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Nominal Saldo Awal per Rekening
          </p>
          {!addingAccount && (
            <button
              type="button"
              onClick={() => setAddingAccount(true)}
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:text-accent-hover transition-colors cursor-pointer"
            >
              <Plus aria-hidden="true" className="size-3.5" />
              Tambah Rekening
            </button>
          )}
        </div>

        {addingAccount && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-accent/30 bg-paper p-2.5">
            <input
              type="text"
              value={newAccountName}
              onChange={(e) => setNewAccountName(e.target.value)}
              placeholder="Contoh: Bank Mandiri, GoPay, Dana Darurat"
              className="flex-1 min-w-0 rounded-md border border-gray-300 dark:border-gray-600 bg-surface px-3 py-1.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void handleAddAccount()
                }
              }}
            />
            <button
              type="button"
              onClick={() => void handleAddAccount()}
              disabled={savingAccount || !newAccountName.trim()}
              className="rounded-md bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              {savingAccount ? 'Menambah...' : 'Tambah'}
            </button>
            <button
              type="button"
              onClick={() => {
                setAddingAccount(false)
                setNewAccountName('')
              }}
              aria-label="Batal tambah rekening"
              className="rounded-md p-1.5 text-ink-muted hover:text-ink hover:bg-surface transition-colors cursor-pointer"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
        )}

        <div className={`space-y-2.5 ${compact ? 'max-h-[42vh] overflow-y-auto pr-1 custom-scrollbar' : ''}`}>
          {locations.map((loc) => {
            const isCash = loc === CASH_LOCATION
            return (
              <div
                key={loc}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-paper px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="inline-flex size-8 items-center justify-center rounded-lg bg-surface border border-gray-200 dark:border-gray-700 text-accent shrink-0">
                    {isCash ? (
                      <Wallet aria-hidden="true" className="size-4" />
                    ) : (
                      <Landmark aria-hidden="true" className="size-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink truncate">{loc}</p>
                    <p className="text-[11px] text-ink-muted">
                      {isCash ? 'Saldo kas tunai awal' : 'Saldo rekening / tabungan awal'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 sm:w-52 shrink-0">
                  <span className="text-xs font-medium text-ink-muted">Rp</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    value={values[loc] ?? ''}
                    onChange={(e) =>
                      setValues((prev) => ({
                        ...prev,
                        [loc]: e.target.value,
                      }))
                    }
                    placeholder="0"
                    aria-label={`Saldo awal ${loc}`}
                    className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-surface px-3 py-1.5 text-sm font-medium text-right text-ink focus:outline-none focus:ring-2 focus:ring-accent"
                  />
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Live Summary */}
      <div className="rounded-lg border border-accent/25 bg-status-info-light/60 dark:bg-paper p-3.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-ink-muted">Total Saldo Awal Keseluruhan</p>
            <p className="text-base font-bold text-ink mt-0.5">{formatCurrency(totals.total)}</p>
          </div>
          <div className="flex gap-4 text-right">
            <div>
              <p className="text-ink-muted">Tunai</p>
              <p className="font-semibold text-ink">{formatCurrency(totals.cash)}</p>
            </div>
            <div>
              <p className="text-ink-muted">Tabungan</p>
              <p className="font-semibold text-ink">{formatCurrency(totals.savings)}</p>
            </div>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-ink-muted leading-relaxed">
          Saldo awal otomatis menjadi titik mulai saldo rekening &amp; Buku Tabungan tanpa mengubah grafik Arus Kas 6 bulan maupun realisasi Anggaran bulanan.
        </p>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-2 pt-1">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="rounded-lg border border-gray-300 dark:border-gray-600 px-4 py-2 text-sm font-medium text-ink hover:bg-paper transition-colors cursor-pointer"
          >
            Batal
          </button>
        )}
        <button
          type="submit"
          disabled={saving}
          data-guide="opening-balance-save-btn"
          className="inline-flex items-center gap-2 rounded-lg bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-50 text-white px-4 py-2 text-sm font-semibold transition-colors cursor-pointer"
        >
          <Save aria-hidden="true" className="size-4" />
          {saving ? 'Menyimpan...' : 'Simpan Saldo Awal'}
        </button>
      </div>
    </form>
  )
}

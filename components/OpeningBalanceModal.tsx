'use client'

import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Wallet, X } from 'lucide-react'
import OpeningBalanceEditor from '@/components/OpeningBalanceEditor'

interface Props {
  isOpen: boolean
  onClose: () => void
  onSaved?: () => void
}

export default function OpeningBalanceModal({ isOpen, onClose, onSaved }: Props) {
  useEffect(() => {
    if (!isOpen) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.querySelector('[role="dialog"][aria-label="Pilih tanggal"]')) {
          return
        }
        onClose()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [isOpen, onClose])

  if (!isOpen || typeof document === 'undefined') return null

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="opening-balance-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <div
        className="relative z-10 w-full max-w-xl rounded-2xl border border-gray-200 dark:border-gray-700 bg-surface text-ink shadow-2xl p-5 sm:p-6 max-h-[92vh] overflow-y-auto custom-scrollbar"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex size-9 items-center justify-center rounded-lg bg-status-info-light text-accent shrink-0">
              <Wallet aria-hidden="true" className="size-5" />
            </span>
            <div>
              <h2 id="opening-balance-modal-title" className="text-lg font-bold">
                Atur Saldo Awal Rekening
              </h2>
              <p className="text-xs text-ink-muted">
                Masukkan saldo awal dompet dan setiap rekening sebelum pencatatan transaksi dimulai
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog saldo awal"
            className="rounded-lg p-1.5 text-ink-muted hover:text-ink hover:bg-paper transition-colors cursor-pointer"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>

        <OpeningBalanceEditor
          compact
          onCancel={onClose}
          onSaved={() => {
            onSaved?.()
            onClose()
          }}
        />
      </div>
    </div>,
    document.body
  )
}

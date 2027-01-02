'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { SlidersHorizontal } from 'lucide-react'
import OpeningBalanceModal from '@/components/OpeningBalanceModal'

interface Props {
  hasOpeningBalance: boolean
  variant?: 'on-brand' | 'subtle'
}

export default function DashboardOpeningBalanceButton({
  hasOpeningBalance,
  variant = 'on-brand',
}: Props) {
  const router = useRouter()
  const [open, setOpen] = useState(false)

  const className =
    variant === 'on-brand'
      ? 'inline-flex items-center gap-1.5 text-sm font-medium text-white/95 hover:text-white underline underline-offset-4 cursor-pointer'
      : 'inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:text-accent-hover cursor-pointer'

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-guide="dashboard-opening-btn"
        className={className}
      >
        <SlidersHorizontal aria-hidden="true" className="size-3.5" />
        {hasOpeningBalance ? 'Ubah saldo awal' : 'Atur saldo awal'}
      </button>

      <OpeningBalanceModal
        isOpen={open}
        onClose={() => setOpen(false)}
        onSaved={() => router.refresh()}
      />
    </>
  )
}

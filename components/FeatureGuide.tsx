'use client'

import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Info, X } from 'lucide-react'
import {
  FEATURE_GUIDES,
  ensureSeenGuidesLoaded,
  isFeatureGuideSeen,
  markFeatureGuideSeen,
  type FeatureGuideId,
  type GuidePlacement,
} from '@/lib/feature-guides'

interface Props {
  featureId: FeatureGuideId
  /** Automatically show the guide once on the user's first visit to this feature. Defaults to true. */
  autoShow?: boolean
  /** Visual button size next to headings or card titles. */
  size?: 'sm' | 'md'
  /** Accessible label override. */
  label?: string
}

interface PopoverGeometry {
  targetRect: { top: number; left: number; width: number; height: number } | null
  popoverTop: number
  popoverLeft: number
  placement: GuidePlacement
  arrowOffset: number
}

const POPOVER_WIDTH = 304
const POPOVER_EST_HEIGHT = 172
const VIEWPORT_MARGIN = 12
const GAP = 14

function computeGeometry(
  el: HTMLElement | null,
  preferred: GuidePlacement = 'bottom'
): PopoverGeometry {
  const vw = window.innerWidth
  const vh = window.innerHeight

  if (!el) {
    return {
      targetRect: null,
      popoverTop: Math.max(VIEWPORT_MARGIN, (vh - POPOVER_EST_HEIGHT) / 2),
      popoverLeft: Math.max(VIEWPORT_MARGIN, (vw - POPOVER_WIDTH) / 2),
      placement: 'bottom',
      arrowOffset: POPOVER_WIDTH / 2,
    }
  }

  const rect = el.getBoundingClientRect()
  const targetCenterX = rect.left + rect.width / 2
  const targetCenterY = rect.top + rect.height / 2

  const spaceBelow = vh - rect.bottom
  const spaceAbove = rect.top
  const spaceRight = vw - rect.right
  const spaceLeft = rect.left

  let placement: GuidePlacement = preferred
  if (placement === 'bottom' && spaceBelow < POPOVER_EST_HEIGHT + GAP && spaceAbove > spaceBelow) {
    placement = 'top'
  } else if (placement === 'top' && spaceAbove < POPOVER_EST_HEIGHT + GAP && spaceBelow > spaceAbove) {
    placement = 'bottom'
  } else if (placement === 'right' && spaceRight < POPOVER_WIDTH + GAP && spaceLeft > spaceRight) {
    placement = 'left'
  } else if (placement === 'left' && spaceLeft < POPOVER_WIDTH + GAP && spaceRight > spaceLeft) {
    placement = 'right'
  }

  // On narrow screens, fall back from horizontal to vertical placement
  if ((placement === 'left' || placement === 'right') && vw < 640) {
    placement = spaceBelow >= spaceAbove ? 'bottom' : 'top'
  }

  let popoverTop = 0
  let popoverLeft = 0
  let arrowOffset = POPOVER_WIDTH / 2

  if (placement === 'bottom') {
    popoverTop = Math.min(vh - POPOVER_EST_HEIGHT - VIEWPORT_MARGIN, rect.bottom + GAP)
    popoverLeft = clamp(targetCenterX - POPOVER_WIDTH / 2, VIEWPORT_MARGIN, vw - POPOVER_WIDTH - VIEWPORT_MARGIN)
    arrowOffset = clamp(targetCenterX - popoverLeft, 20, POPOVER_WIDTH - 20)
  } else if (placement === 'top') {
    popoverTop = Math.max(VIEWPORT_MARGIN, rect.top - POPOVER_EST_HEIGHT - GAP)
    popoverLeft = clamp(targetCenterX - POPOVER_WIDTH / 2, VIEWPORT_MARGIN, vw - POPOVER_WIDTH - VIEWPORT_MARGIN)
    arrowOffset = clamp(targetCenterX - popoverLeft, 20, POPOVER_WIDTH - 20)
  } else if (placement === 'right') {
    popoverLeft = Math.min(vw - POPOVER_WIDTH - VIEWPORT_MARGIN, rect.right + GAP)
    popoverTop = clamp(targetCenterY - POPOVER_EST_HEIGHT / 2, VIEWPORT_MARGIN, vh - POPOVER_EST_HEIGHT - VIEWPORT_MARGIN)
    arrowOffset = clamp(targetCenterY - popoverTop, 20, POPOVER_EST_HEIGHT - 20)
  } else {
    popoverLeft = Math.max(VIEWPORT_MARGIN, rect.left - POPOVER_WIDTH - GAP)
    popoverTop = clamp(targetCenterY - POPOVER_EST_HEIGHT / 2, VIEWPORT_MARGIN, vh - POPOVER_EST_HEIGHT - VIEWPORT_MARGIN)
    arrowOffset = clamp(targetCenterY - popoverTop, 20, POPOVER_EST_HEIGHT - 20)
  }

  return {
    targetRect: {
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
    },
    popoverTop,
    popoverLeft,
    placement,
    arrowOffset,
  }
}

function clamp(val: number, min: number, max: number): number {
  if (max < min) return min
  return Math.min(Math.max(val, min), max)
}

export default function FeatureGuideButton({
  featureId,
  autoShow = true,
  size = 'md',
  label = 'Panduan fitur',
}: Props) {
  const steps = FEATURE_GUIDES[featureId]
  const [isOpen, setIsOpen] = useState(false)
  const [stepIndex, setStepIndex] = useState(0)
  const [geometry, setGeometry] = useState<PopoverGeometry | null>(null)

  const currentStep = steps[stepIndex]

  const measureCurrentTarget = useCallback(() => {
    if (!currentStep) return
    const el = document.querySelector<HTMLElement>(`[data-guide="${currentStep.target}"]`)
    setGeometry(computeGeometry(el, currentStep.placement ?? 'bottom'))
  }, [currentStep])

  // Auto-open once on first visit to this feature after verifying persisted DB state
  useEffect(() => {
    if (!autoShow || !steps || steps.length === 0) return

    let cancelled = false
    let timer: number | undefined

    void ensureSeenGuidesLoaded().then(() => {
      if (cancelled || isFeatureGuideSeen(featureId)) return
      timer = window.setTimeout(() => {
        if (cancelled || isFeatureGuideSeen(featureId)) return
        setStepIndex(0)
        setIsOpen(true)
      }, 450)
    })

    return () => {
      cancelled = true
      if (timer !== undefined) {
        window.clearTimeout(timer)
      }
    }
  }, [autoShow, featureId, steps])

  // Scroll target into view and track resize/scroll while open
  useEffect(() => {
    if (!isOpen || !currentStep) return

    const el = document.querySelector<HTMLElement>(`[data-guide="${currentStep.target}"]`)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
    }

    const frame = window.requestAnimationFrame(() => {
      measureCurrentTarget()
    })
    const settleTimer = window.setTimeout(measureCurrentTarget, 260)

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        markFeatureGuideSeen(featureId)
        setIsOpen(false)
      }
    }

    window.addEventListener('resize', measureCurrentTarget)
    window.addEventListener('scroll', measureCurrentTarget, true)
    window.addEventListener('keydown', onKeyDown)

    return () => {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(settleTimer)
      window.removeEventListener('resize', measureCurrentTarget)
      window.removeEventListener('scroll', measureCurrentTarget, true)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen, currentStep, featureId, measureCurrentTarget])

  if (!steps || steps.length === 0) return null

  const handleOpen = () => {
    setStepIndex(0)
    setIsOpen(true)
  }

  const handleClose = () => {
    markFeatureGuideSeen(featureId)
    setIsOpen(false)
  }

  const handleNext = () => {
    if (stepIndex < steps.length - 1) {
      setStepIndex((prev) => prev + 1)
    } else {
      handleClose()
    }
  }

  const handlePrev = () => {
    if (stepIndex > 0) {
      setStepIndex((prev) => prev - 1)
    }
  }

  const arrowStyle = (): React.CSSProperties => {
    if (!geometry) return {}
    if (geometry.placement === 'bottom') {
      return { top: -7, left: geometry.arrowOffset - 6 }
    }
    if (geometry.placement === 'top') {
      return { bottom: -7, left: geometry.arrowOffset - 6 }
    }
    if (geometry.placement === 'right') {
      return { left: -7, top: geometry.arrowOffset - 6 }
    }
    return { right: -7, top: geometry.arrowOffset - 6 }
  }

  const arrowBorderClass = (): string => {
    if (!geometry) return ''
    if (geometry.placement === 'bottom') return 'border-l border-t'
    if (geometry.placement === 'top') return 'border-r border-b'
    if (geometry.placement === 'right') return 'border-l border-b'
    return 'border-r border-t'
  }

  const buttonSizeClass =
    size === 'sm' ? 'size-6 text-xs' : 'size-7 text-sm'

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        aria-label={label}
        title="Lihat panduan singkat fitur ini"
        className={`inline-flex ${buttonSizeClass} items-center justify-center rounded-full border border-gray-300 dark:border-gray-600 bg-surface text-ink-muted hover:text-accent hover:border-accent transition-colors shrink-0 print:hidden cursor-pointer`}
      >
        <Info aria-hidden="true" className={size === 'sm' ? 'size-3.5' : 'size-4'} />
      </button>

      {isOpen &&
        geometry &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9990] print:hidden" role="dialog" aria-modal="true" aria-label={currentStep.title}>
            {/* Subtle click-outside backdrop */}
            <div
              className="fixed inset-0 bg-black/25 dark:bg-black/45 animate-fadeIn"
              onClick={handleClose}
            />

            {/* Spotlight ring around target button */}
            {geometry.targetRect && (
              <div
                aria-hidden="true"
                className="fixed pointer-events-none rounded-xl ring-2 ring-accent ring-offset-2 ring-offset-surface shadow-[0_0_0_4px_rgba(43,99,133,0.18)] transition-all duration-200"
                style={{
                  top: geometry.targetRect.top - 4,
                  left: geometry.targetRect.left - 4,
                  width: geometry.targetRect.width + 8,
                  height: geometry.targetRect.height + 8,
                }}
              />
            )}

            {/* Anchored popover card with directional arrow */}
            <div
              className="fixed z-[9991] w-[304px] max-w-[calc(100vw-24px)] rounded-xl bg-surface text-ink border border-accent/40 shadow-2xl p-4 animate-scaleIn"
              style={{
                top: geometry.popoverTop,
                left: geometry.popoverLeft,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {geometry.targetRect && (
                <span
                  aria-hidden="true"
                  className={`absolute size-3 rotate-45 bg-surface border-accent/40 ${arrowBorderClass()}`}
                  style={arrowStyle()}
                />
              )}

              <div className="flex items-start justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="inline-flex size-5 items-center justify-center rounded-full bg-status-info-light text-accent shrink-0">
                    <Info aria-hidden="true" className="size-3.5" />
                  </span>
                  <h3 className="text-sm font-bold text-ink leading-snug">
                    {currentStep.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Tutup panduan"
                  className="rounded-md p-0.5 text-ink-muted hover:text-ink hover:bg-paper transition-colors cursor-pointer"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              </div>

              <p className="text-xs leading-relaxed text-ink-muted mb-4">
                {currentStep.description}
              </p>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-ink-muted">
                  {steps.length > 1 ? `Langkah ${stepIndex + 1} dari ${steps.length}` : 'Panduan singkat'}
                </span>
                <div className="flex items-center gap-1.5">
                  {stepIndex > 0 && (
                    <button
                      type="button"
                      onClick={handlePrev}
                      className="px-2.5 py-1 text-xs font-medium rounded-lg border border-gray-300 dark:border-gray-600 text-ink hover:bg-paper transition-colors cursor-pointer"
                    >
                      Kembali
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleNext}
                    className="px-3 py-1 text-xs font-semibold rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white transition-colors cursor-pointer"
                  >
                    {stepIndex < steps.length - 1 ? 'Lanjut' : 'Mengerti'}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}

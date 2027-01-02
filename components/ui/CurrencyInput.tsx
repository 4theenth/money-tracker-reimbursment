'use client'

import { useLayoutEffect, useRef } from 'react'
import {
  countCurrencyTokensBefore,
  finalizeCurrencyInputValue,
  findCaretAfterCurrencyTokens,
  formatCurrencyInputValue,
  parsePastedCurrencyInput,
  parseTypedCurrencyInput,
} from '@/lib/currency-input'

export interface CurrencyInputProps {
  /** Canonical numeric string (e.g. "1500000", "1500000.50", "0", or "") */
  value: string
  /** Emits canonical numeric string on edit */
  onValueChange: (value: string) => void
  /** Maximum decimal digits allowed after comma (default: 2) */
  maxDecimals?: number
  placeholder?: string
  className?: string
  required?: boolean
  disabled?: boolean
  autoFocus?: boolean
  id?: string
  name?: string
  'aria-label'?: string
}

/**
 * Formatted Rupiah input using type="text" + inputMode="decimal":
 * - Never renders browser spinner arrows and never mutates values on mouse wheel / touchpad scroll.
 * - Automatically inserts Indonesian thousands separators (".") while typing.
 * - Supports decimal input with comma (",") up to `maxDecimals` digits and preserves caret position.
 */
export default function CurrencyInput({
  value,
  onValueChange,
  maxDecimals = 2,
  placeholder = '0',
  className = '',
  required = false,
  disabled = false,
  autoFocus = false,
  id,
  name,
  'aria-label': ariaLabel,
}: CurrencyInputProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const pendingTokensRef = useRef<number | null>(null)

  const displayValue = formatCurrencyInputValue(value)

  useLayoutEffect(() => {
    if (pendingTokensRef.current === null || !inputRef.current) return
    const nextPos = findCaretAfterCurrencyTokens(displayValue, pendingTokensRef.current)
    pendingTokensRef.current = null
    try {
      inputRef.current.setSelectionRange(nextPos, nextPos)
    } catch {
      // Ignore if input is unfocused or unsupported
    }
  }, [displayValue])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawText = e.target.value
    const caret = e.target.selectionStart ?? rawText.length
    pendingTokensRef.current = countCurrencyTokensBefore(rawText, caret)
    const canonical = parseTypedCurrencyInput(rawText, maxDecimals)
    onValueChange(canonical)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const el = e.currentTarget
    const start = el.selectionStart ?? 0
    const end = el.selectionEnd ?? 0

    // Prevent Backspace from getting stuck on an auto-inserted thousands separator "."
    if (e.key === 'Backspace' && start === end && start > 0 && el.value[start - 1] === '.') {
      e.preventDefault()
      const digitIdx = start - 2
      if (digitIdx >= 0) {
        const nextDisplay = el.value.slice(0, digitIdx) + el.value.slice(start)
        pendingTokensRef.current = countCurrencyTokensBefore(nextDisplay, digitIdx)
        onValueChange(parseTypedCurrencyInput(nextDisplay, maxDecimals))
      }
      return
    }

    // Prevent Delete from getting stuck on an auto-inserted thousands separator "."
    if (e.key === 'Delete' && start === end && el.value[start] === '.') {
      e.preventDefault()
      const digitIdx = start + 1
      if (digitIdx < el.value.length) {
        const nextDisplay = el.value.slice(0, start) + el.value.slice(digitIdx + 1)
        pendingTokensRef.current = countCurrencyTokensBefore(nextDisplay, start)
        onValueChange(parseTypedCurrencyInput(nextDisplay, maxDecimals))
      }
      return
    }

    // Ignore ArrowUp/ArrowDown so keyboard navigation never accidentally alters numbers
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
    }
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text')
    if (!pasted) return

    e.preventDefault()
    const el = e.currentTarget
    const start = el.selectionStart ?? el.value.length
    const end = el.selectionEnd ?? el.value.length

    // If replacing the entire input (or empty), run full smart paste parser directly
    if (start === 0 && end === el.value.length) {
      const canonical = parsePastedCurrencyInput(pasted, maxDecimals)
      const formatted = formatCurrencyInputValue(canonical)
      pendingTokensRef.current = countCurrencyTokensBefore(formatted, formatted.length)
      onValueChange(canonical)
      return
    }

    // Otherwise splice pasted content into the existing text
    const spliced = el.value.slice(0, start) + pasted + el.value.slice(end)
    const canonical = parsePastedCurrencyInput(spliced, maxDecimals)
    const formatted = formatCurrencyInputValue(canonical)
    pendingTokensRef.current = countCurrencyTokensBefore(formatted, formatted.length)
    onValueChange(canonical)
  }

  const handleBlur = () => {
    const finalized = finalizeCurrencyInputValue(value)
    if (finalized !== value) {
      onValueChange(finalized)
    }
  }

  return (
    <input
      ref={inputRef}
      id={id}
      name={name}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      spellCheck={false}
      value={displayValue}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
      onBlur={handleBlur}
      placeholder={placeholder}
      required={required}
      disabled={disabled}
      autoFocus={autoFocus}
      aria-label={ariaLabel}
      className={className}
    />
  )
}

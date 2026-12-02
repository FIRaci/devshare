import React, { useState, useRef, useEffect } from 'react'
import { Minus, Plus, ChevronDown } from 'lucide-react'
import { PRESET_FONT_SIZES, MIN_FONT_SIZE, MAX_FONT_SIZE, clampFontSizeNum } from './rich-text-font-config'

const keepSelection = (e) => e.preventDefault()

export const FontSizePicker = React.memo(function FontSizePicker({
  sizeId = '16',
  onSelectSize
}) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(sizeId)
  const wrapRef = useRef(null)
  const inputRef = useRef(null)

  const numericSize = clampFontSizeNum(sizeId) || 16

  useEffect(() => {
    if (!editing) setDraft(String(numericSize))
  }, [numericSize, editing])

  useEffect(() => {
    if (!open) return undefined
    const onOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false)
    }
    const onEsc = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onOutside)
    window.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      window.removeEventListener('keydown', onEsc)
    }
  }, [open])

  const commitValue = (raw) => {
    const clamped = clampFontSizeNum(raw)
    if (clamped !== null) {
      onSelectSize(String(clamped))
      setDraft(String(clamped))
    } else {
      setDraft(String(numericSize))
    }
  }

  const stepSize = (delta) => {
    const next = Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, numericSize + delta))
    onSelectSize(String(next))
    setDraft(String(next))
  }

  return (
    <div className="docx-picker-wrap" ref={wrapRef}>
      <div className="docx-size-stepper" title={`Custom font size (${MIN_FONT_SIZE}–${MAX_FONT_SIZE}px)`}>
        <button
          type="button"
          className="docx-size-step-btn"
          aria-label="Decrease font size"
          disabled={numericSize <= MIN_FONT_SIZE}
          onMouseDown={keepSelection}
          onClick={() => stepSize(-1)}
        >
          <Minus size={11} />
        </button>

        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          aria-label="Font size in pixels"
          className="docx-size-input"
          value={editing ? draft : String(numericSize)}
          onFocus={e => {
            setEditing(true)
            setDraft(String(numericSize))
            e.target.select()
          }}
          onChange={e => setDraft(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
          onBlur={() => {
            setEditing(false)
            commitValue(draft)
          }}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault()
              setEditing(false)
              commitValue(draft)
              inputRef.current?.blur()
            } else if (e.key === 'Escape') {
              setEditing(false)
              setDraft(String(numericSize))
              inputRef.current?.blur()
            }
          }}
        />

        <button
          type="button"
          className="docx-size-dropdown-btn"
          aria-label="Choose preset font size"
          onMouseDown={keepSelection}
          onClick={() => setOpen(o => !o)}
        >
          <ChevronDown size={11} />
        </button>

        <button
          type="button"
          className="docx-size-step-btn"
          aria-label="Increase font size"
          disabled={numericSize >= MAX_FONT_SIZE}
          onMouseDown={keepSelection}
          onClick={() => stepSize(1)}
        >
          <Plus size={11} />
        </button>
      </div>

      {open && (
        <div className="docx-picker-popover docx-size-popover" role="listbox" aria-label="Font sizes">
          {PRESET_FONT_SIZES.map(s => (
            <button
              key={s}
              type="button"
              className={`docx-size-option ${String(numericSize) === s ? 'active' : ''}`}
              onMouseDown={keepSelection}
              onClick={() => {
                onSelectSize(s)
                setOpen(false)
              }}
            >
              {s}px
            </button>
          ))}
        </div>
      )}
    </div>
  )
})

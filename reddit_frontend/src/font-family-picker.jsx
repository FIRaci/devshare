import React, { useState, useRef, useEffect } from 'react'
import { ChevronDown, Check } from 'lucide-react'
import { FONT_OPTIONS } from './rich-text-font-config'

const CATEGORIES = ['Sans', 'Serif', 'Display', 'Mono']

export const FontFamilyPicker = React.memo(function FontFamilyPicker({
  fontId = 'sans',
  onSelectFont
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)
  const current = FONT_OPTIONS.find(f => f.id === fontId) || FONT_OPTIONS[0]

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

  return (
    <div className="docx-picker-wrap" ref={wrapRef}>
      <button
        type="button"
        className="docx-picker-trigger docx-font-trigger"
        title="Font family"
        onMouseDown={e => e.preventDefault()}
        onClick={() => setOpen(o => !o)}
      >
        <span className="docx-picker-label" style={{ fontFamily: current.css }}>
          {current.label}
        </span>
        <ChevronDown size={12} />
      </button>

      {open && (
        <div className="docx-picker-popover docx-font-popover" role="listbox" aria-label="Font family">
          {CATEGORIES.map(cat => {
            const group = FONT_OPTIONS.filter(f => f.category === cat)
            if (!group.length) return null
            return (
              <div key={cat} className="docx-font-group">
                <div className="docx-font-group-title">{cat}</div>
                {group.map(font => (
                  <button
                    key={font.id}
                    type="button"
                    className={`docx-font-option ${font.id === current.id ? 'active' : ''}`}
                    style={{ fontFamily: font.css }}
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => {
                      onSelectFont(font.id)
                      setOpen(false)
                    }}
                  >
                    <span>{font.label}</span>
                    {font.id === current.id && <Check size={12} />}
                  </button>
                ))}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
})

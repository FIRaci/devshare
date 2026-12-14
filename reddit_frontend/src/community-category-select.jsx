import React, { useState, useRef, useEffect, useMemo } from 'react'
import { ChevronDown, Check, Search, Plus, Tag } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { COMMUNITY_CATEGORY_LIST, getCategoryLabel, normalizeCategoryId } from './community-categories'

export default function CommunityCategorySelect({ value = 'general', onChange }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [customCategories, setCustomCategories] = useState([])
  const wrapRef = useRef(null)
  const searchRef = useRef(null)

  useEffect(() => {
    if (!open) return
    const onOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('keydown', onKey)
    const t = setTimeout(() => searchRef.current?.focus(), 40)
    return () => {
      clearTimeout(t)
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const allOptions = useMemo(() => {
    const map = new Map()
    for (const c of COMMUNITY_CATEGORY_LIST) map.set(c.id, c)
    for (const c of customCategories) {
      if (!map.has(c.id)) map.set(c.id, c)
    }
    if (value && !map.has(value)) {
      map.set(value, { id: value, label: getCategoryLabel(value) })
    }
    return Array.from(map.values())
  }, [customCategories, value])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return allOptions
    return allOptions.filter(c => c.label.toLowerCase().includes(q) || c.id.includes(q))
  }, [allOptions, query])

  const normalizedQueryId = normalizeCategoryId(query)
  const canCreateCustom = normalizedQueryId.length >= 2 && !allOptions.some(c => c.id === normalizedQueryId)

  const handleCreateCustom = () => {
    if (!canCreateCustom) return
    const label = query.trim()
    const newCat = { id: normalizedQueryId, label }
    setCustomCategories(prev => [...prev, newCat])
    onChange?.(normalizedQueryId)
    setQuery('')
    setOpen(false)
  }

  return (
    <div className="community-dropdown-wrap" ref={wrapRef} style={{ maxWidth: '100%', width: '100%' }}>
      <button
        type="button"
        className={`community-dropdown-trigger ${open ? 'open' : ''} selected`}
        onClick={() => setOpen(o => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="community-trigger-selected">
          <span className="community-mini-avatar" style={{ background: 'var(--primary)' }}>
            <Tag size={11} />
          </span>
          <span className="community-trigger-name">{getCategoryLabel(value)}</span>
        </span>
        <ChevronDown size={15} className={`community-chevron ${open ? 'rotated' : ''}`} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            className="community-dropdown-menu"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            role="listbox"
          >
            <div className="community-dropdown-search">
              <Search size={13} />
              <input
                ref={searchRef}
                type="text"
                placeholder="Search or type new category..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && canCreateCustom) {
                    e.preventDefault()
                    handleCreateCustom()
                  }
                }}
              />
            </div>

            <div className="community-dropdown-list">
              {canCreateCustom && (
                <button
                  type="button"
                  className="community-dropdown-item"
                  style={{ color: 'var(--primary)', fontWeight: 700 }}
                  onClick={handleCreateCustom}
                >
                  <span className="community-mini-avatar" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
                    <Plus size={12} />
                  </span>
                  <span className="community-item-main">
                    <span className="community-item-name">Create &ldquo;{query.trim()}&rdquo;</span>
                  </span>
                </button>
              )}

              {filtered.map((c) => {
                const isSelected = c.id === value
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`community-dropdown-item ${isSelected ? 'active' : ''}`}
                    onClick={() => {
                      onChange?.(c.id)
                      setOpen(false)
                      setQuery('')
                    }}
                  >
                    <span className="community-item-main">
                      <span className="community-item-name">{c.label}</span>
                    </span>
                    {isSelected && <Check size={14} className="community-item-check" />}
                  </button>
                )
              })}

              {filtered.length === 0 && !canCreateCustom && (
                <div className="community-dropdown-empty">Type a name (2+ chars) to create a new category</div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

import React, { useState, useRef, useEffect, useMemo } from 'react'
import { Lock, ChevronDown, Check, Search, Hash } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'

export function PostMetaSelectors({
  availableSubreddits = [],
  subredditId = '',
  onSubredditChange,
  currentSub,
  lockedSubreddit = null,
  isEdit = false,
  hasError = false
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const wrapRef = useRef(null)
  const searchRef = useRef(null)

  useEffect(() => {
    if (!open) return
    const onOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('keydown', onKey)
    const timer = setTimeout(() => searchRef.current?.focus(), 40)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const filteredSubs = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return availableSubreddits
    return availableSubreddits.filter((s) =>
      s.name?.toLowerCase().includes(q) || s.description?.toLowerCase().includes(q)
    )
  }, [availableSubreddits, query])

  if (lockedSubreddit) {
    return (
      <div className="blog-meta-select-bar">
        <span className="blog-picker-label">Publishing to:</span>
        <span className="blog-community-badge locked">
          <Lock size={12} /> d/{lockedSubreddit.name}
        </span>
        <span className="blog-locked-hint">
          {isEdit ? 'Original community (locked while editing)' : 'Posting in current community'}
        </span>
      </div>
    )
  }

  return (
    <div className="blog-meta-select-bar">
      <div className="blog-community-picker" ref={wrapRef}>
        <span className="blog-picker-label">Publishing to:</span>

        <div className="community-dropdown-wrap">
          <button
            type="button"
            className={`community-dropdown-trigger ${open ? 'open' : ''} ${currentSub ? 'selected' : ''} ${hasError ? 'input-error' : ''}`}
            onClick={() => {
              setOpen((o) => !o)
              if (open) setQuery('')
            }}
            aria-haspopup="listbox"
            aria-expanded={open}
          >
            {currentSub ? (
              <span className="community-trigger-selected">
                <span
                  className="community-mini-avatar"
                  style={{ background: currentSub.iconColor || 'var(--primary)' }}
                >
                  {currentSub.name?.[0]?.toUpperCase() || 'D'}
                </span>
                <span className="community-trigger-name">d/{currentSub.name}</span>
                {currentSub.isPrivate && <Lock size={12} className="community-lock-icon" />}
              </span>
            ) : (
              <span className="community-trigger-placeholder">
                <Hash size={13} /> Choose a community... *
              </span>
            )}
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
                {availableSubreddits.length > 4 && (
                  <div className="community-dropdown-search">
                    <Search size={13} />
                    <input
                      ref={searchRef}
                      type="text"
                      placeholder="Filter communities..."
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </div>
                )}

                <div className="community-dropdown-list">
                  {filteredSubs.length === 0 ? (
                    <div className="community-dropdown-empty">No matching community</div>
                  ) : (
                    filteredSubs.map((s) => {
                      const isSelected = s.id === subredditId
                      return (
                        <button
                          key={s.id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          className={`community-dropdown-item ${isSelected ? 'active' : ''}`}
                          onClick={() => {
                            onSubredditChange?.(s.id)
                            setOpen(false)
                            setQuery('')
                          }}
                        >
                          <span
                            className="community-mini-avatar"
                            style={{ background: s.iconColor || 'var(--primary)' }}
                          >
                            {s.name?.[0]?.toUpperCase() || 'D'}
                          </span>
                          <span className="community-item-main">
                            <span className="community-item-name">
                              d/{s.name}
                              {s.isPrivate && <Lock size={11} className="community-lock-icon" />}
                            </span>
                            {s._count?.posts !== undefined && (
                              <span className="community-item-meta">{s._count.posts} posts</span>
                            )}
                          </span>
                          {isSelected && <Check size={14} className="community-item-check" />}
                        </button>
                      )
                    })
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {currentSub && (
        <span className="blog-community-badge">
          {currentSub.isPrivate && <Lock size={11} />} d/{currentSub.name}
        </span>
      )}
    </div>
  )
}

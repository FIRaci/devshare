import React, { useState } from 'react'
import { Hash, Plus, X } from 'lucide-react'

function normalizeTagClient(raw = '') {
  return String(raw)
    .trim()
    .toLowerCase()
    .replace(/^#+/, '')
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-_]/g, '')
    .slice(0, 24)
}

/**
 * Reusable interactive #tag composer for Articles and Communities.
 */
export const PostTagInput = React.memo(function PostTagInput({
  tags = [],
  onChange,
  suggestions = [],
  maxTags = 6,
  label = 'Tags',
  placeholder = 'Add tag (e.g. react, docker) and press Enter...'
}) {
  const [input, setInput] = useState('')

  const addTag = (raw) => {
    const clean = normalizeTagClient(raw)
    if (clean.length < 2) return
    if (tags.includes(clean) || tags.length >= maxTags) return
    onChange?.([...tags, clean])
    setInput('')
  }

  const removeTag = (target) => {
    onChange?.(tags.filter(t => t !== target))
  }

  const quickSuggestions = suggestions
    .filter(s => !tags.includes(s))
    .filter(s => !input.trim() || s.includes(normalizeTagClient(input)))
    .slice(0, 6)

  return (
    <div className="tag-composer-box">
      <div className="tag-composer-header">
        <span className="tag-composer-label"><Hash size={13} /> {label}</span>
        <span className="tag-composer-limit">{tags.length}/{maxTags}</span>
      </div>

      <div className="tag-chips-input-row">
        {tags.map(tag => (
          <span key={tag} className="tag-pill-chip">
            #{tag}
            <button type="button" onClick={() => removeTag(tag)} aria-label={`Remove ${tag}`}>
              <X size={11} />
            </button>
          </span>
        ))}
        {tags.length < maxTags && (
          <div className="tag-input-inline-wrap">
            <input
              type="text"
              className="tag-inline-input"
              value={input}
              placeholder={tags.length ? 'Add another tag...' : placeholder}
              maxLength={24}
              onChange={e => {
                const v = e.target.value
                if (v.includes(',')) {
                  v.split(',').forEach(part => addTag(part))
                } else {
                  setInput(v)
                }
              }}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ',') {
                  e.preventDefault()
                  addTag(input)
                } else if (e.key === 'Backspace' && !input && tags.length > 0) {
                  removeTag(tags[tags.length - 1])
                }
              }}
            />
            {input.trim().length >= 2 && (
              <button type="button" className="tag-add-mini-btn" onClick={() => addTag(input)}>
                <Plus size={12} /> Add
              </button>
            )}
          </div>
        )}
      </div>

      {quickSuggestions.length > 0 && tags.length < maxTags && (
        <div className="tag-suggestions-row">
          <span className="tag-suggestions-hint">Popular:</span>
          {quickSuggestions.map(s => (
            <button
              key={s}
              type="button"
              className="tag-suggestion-pill"
              onClick={() => addTag(s)}
            >
              +#{s}
            </button>
          ))}
        </div>
      )}
    </div>
  )
})

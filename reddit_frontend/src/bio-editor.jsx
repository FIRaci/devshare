import React, { useState, useRef, useEffect } from 'react'
import {
  Bold,
  Italic,
  Code,
  List,
  Link2,
  Smile,
  ImagePlus,
  Eye,
  Edit3,
  Loader2,
  X,
} from 'lucide-react'
import toast from 'react-hot-toast'
import MarkdownRenderer from './MarkdownRenderer'
import { getToken } from './api'

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001'
const bearer = () => (getToken() ? { Authorization: `Bearer ${getToken()}` } : {})
const DEV_EMOJIS = ['🚀', '💻', '🔥', '⚡', '🛠️', '🎯', '📚', '✨', '👋', '💡', '🐍', '🦀']

/**
 * Reusable rich Markdown Bio editor with formatting toolbar, emoji picker, image upload, and live preview.
 */
const BioEditor = React.memo(function BioEditor({
  value = '',
  onChange,
  maxLength = 1000,
  rows = 4,
  placeholder = 'Share what you build, your tech stack, or interests...',
  label = 'Bio',
}) {
  const [mode, setMode] = useState('write')
  const [showEmojis, setShowEmojis] = useState(false)
  const [showLinkBar, setShowLinkBar] = useState(false)
  const [linkTitle, setLinkTitle] = useState('')
  const [linkUrl, setLinkUrl] = useState('')
  const [uploading, setUploading] = useState(false)

  const textareaRef = useRef(null)
  const fileRef = useRef(null)
  const wrapRef = useRef(null)

  useEffect(() => {
    if (!showEmojis) return
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setShowEmojis(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [showEmojis])

  const emitChange = (next, nextCursorPos) => {
    const clamped = next.slice(0, maxLength)
    onChange?.(clamped)
    if (typeof nextCursorPos === 'number') {
      requestAnimationFrame(() => {
        const el = textareaRef.current
        if (!el) return
        el.focus()
        const pos = Math.min(nextCursorPos, clamped.length)
        el.setSelectionRange(pos, pos)
      })
    }
  }

  const wrapSelection = (prefix, suffix = '', fallback = '') => {
    setMode('write')
    const el = textareaRef.current
    const start = el?.selectionStart ?? value.length
    const end = el?.selectionEnd ?? value.length
    const selected = value.slice(start, end)
    const inner = selected || fallback
    const inserted = `${prefix}${inner}${suffix}`
    const next = `${value.slice(0, start)}${inserted}${value.slice(end)}`
    emitChange(next, start + prefix.length + inner.length)
  }

  const insertLinePrefix = (prefix, fallback = 'List item') => {
    setMode('write')
    const el = textareaRef.current
    const start = el?.selectionStart ?? value.length
    const end = el?.selectionEnd ?? value.length
    const selected = value.slice(start, end) || fallback
    const needsLeadingNewline = start > 0 && value[start - 1] !== '\n'
    const inserted = `${needsLeadingNewline ? '\n' : ''}${prefix}${selected}`
    emitChange(`${value.slice(0, start)}${inserted}${value.slice(end)}`, start + inserted.length)
  }

  const insertSnippet = (snippet) => {
    setMode('write')
    const el = textareaRef.current
    const start = el?.selectionStart ?? value.length
    const end = el?.selectionEnd ?? value.length
    const next = `${value.slice(0, start)}${snippet}${value.slice(end)}`
    emitChange(next, start + snippet.length)
  }

  const handleInsertLink = (e) => {
    e?.preventDefault?.()
    const rawUrl = linkUrl.trim()
    if (!rawUrl) {
      toast.error('Please enter a link URL')
      return
    }
    const safeUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`
    const title = linkTitle.trim() || safeUrl.replace(/^https?:\/\//i, '')
    insertSnippet(`[${title}](${safeUrl})`)
    setLinkTitle('')
    setLinkUrl('')
    setShowLinkBar(false)
  }

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploading(true)
    const toastId = toast.loading('Uploading image...')
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch(`${API}/upload`, { method: 'POST', headers: bearer(), body: fd })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.url) throw new Error(data.error || 'Upload failed')
      const el = textareaRef.current
      const pos = el?.selectionStart ?? value.length
      const lead = pos > 0 && value[pos - 1] !== '\n' ? '\n' : ''
      const snippet = `${lead}![image](${data.url})\n`
      emitChange(`${value.slice(0, pos)}${snippet}${value.slice(pos)}`, pos + snippet.length)
      toast.success('Image added to bio!', { id: toastId })
    } catch {
      toast.error('Failed to upload image', { id: toastId })
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="bio-editor" ref={wrapRef}>
      <div className="bio-editor-head">
        <span className="bio-editor-label">{label}</span>
        <div className="bio-editor-head-right">
          <span className={`bio-char-count ${value.length >= maxLength ? 'limit' : ''}`}>
            {value.length}/{maxLength}
          </span>
          <div className="bio-mode-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'write'}
              className={`bio-mode-tab ${mode === 'write' ? 'active' : ''}`}
              onClick={() => setMode('write')}
            >
              <Edit3 size={12} /> Write
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'preview'}
              className={`bio-mode-tab ${mode === 'preview' ? 'active' : ''}`}
              onClick={() => {
                setShowEmojis(false)
                setShowLinkBar(false)
                setMode('preview')
              }}
            >
              <Eye size={12} /> Preview
            </button>
          </div>
        </div>
      </div>

      {mode === 'write' && (
        <div className="bio-toolbar">
          <button type="button" className="bio-tool-btn" title="Bold" onClick={() => wrapSelection('**', '**', 'bold text')}>
            <Bold size={14} />
          </button>
          <button type="button" className="bio-tool-btn" title="Italic" onClick={() => wrapSelection('*', '*', 'italic text')}>
            <Italic size={14} />
          </button>
          <button type="button" className="bio-tool-btn" title="Inline code" onClick={() => wrapSelection('`', '`', 'code')}>
            <Code size={14} />
          </button>
          <button type="button" className="bio-tool-btn" title="Bullet list" onClick={() => insertLinePrefix('- ', 'List item')}>
            <List size={14} />
          </button>
          <button
            type="button"
            className={`bio-tool-btn ${showLinkBar ? 'active' : ''}`}
            title="Insert link"
            onClick={() => {
              setShowEmojis(false)
              if (!showLinkBar && textareaRef.current) {
                const { selectionStart, selectionEnd } = textareaRef.current
                const sel = value.slice(selectionStart, selectionEnd).trim()
                if (sel) setLinkTitle(sel)
              }
              setShowLinkBar((s) => !s)
            }}
          >
            <Link2 size={14} />
          </button>
          <div className="bio-emoji-wrap">
            <button
              type="button"
              className={`bio-tool-btn ${showEmojis ? 'active' : ''}`}
              title="Insert emoji"
              onClick={() => {
                setShowLinkBar(false)
                setShowEmojis((s) => !s)
              }}
            >
              <Smile size={14} />
            </button>
            {showEmojis && (
              <div className="bio-emoji-popover" role="listbox" aria-label="Emoji picker">
                {DEV_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    className="bio-emoji-item"
                    onClick={() => {
                      insertSnippet(em)
                      setShowEmojis(false)
                    }}
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            className="bio-tool-btn"
            title="Upload image"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
          >
            {uploading ? <Loader2 size={14} className="spin" /> : <ImagePlus size={14} />}
          </button>
          <input ref={fileRef} type="file" hidden accept="image/*" onChange={handleImageUpload} />
        </div>
      )}

      {mode === 'write' && showLinkBar && (
        <div className="bio-link-bar">
          <input
            type="text"
            placeholder="Label (optional)"
            value={linkTitle}
            onChange={(e) => setLinkTitle(e.target.value)}
          />
          <input
            type="url"
            placeholder="https://github.com/username"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleInsertLink(e)
            }}
          />
          <button type="button" className="btn-post bio-link-insert-btn" onClick={handleInsertLink}>
            Insert
          </button>
          <button type="button" className="bio-tool-btn" onClick={() => setShowLinkBar(false)} aria-label="Cancel link">
            <X size={13} />
          </button>
        </div>
      )}

      {mode === 'write' ? (
        <textarea
          ref={textareaRef}
          className="bio-textarea"
          rows={rows}
          maxLength={maxLength}
          placeholder={placeholder}
          value={value}
          onChange={(e) => emitChange(e.target.value)}
        />
      ) : (
        <div className="bio-preview-box">
          {value.trim() ? (
            <MarkdownRenderer content={value} />
          ) : (
            <span className="bio-preview-empty">Nothing to preview yet.</span>
          )}
        </div>
      )}

      <div className="bio-editor-foot">
        Supports formatting, links, lists, emojis, and uploaded images.
      </div>
    </div>
  )
})

export default BioEditor

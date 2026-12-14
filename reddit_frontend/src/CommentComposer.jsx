import React, { useState, useRef, useEffect } from 'react'
import { Image as ImageIcon, Video, Link as LinkIcon, FileText, Send, X, Paperclip } from 'lucide-react'
import toast from 'react-hot-toast'
import MarkdownRenderer from './MarkdownRenderer'
import MediaRenderer from './MediaRenderer'
import CodeInsertModal from './code-insert-modal'
import { RichTextCellEditor } from './rich-text-cell-editor'
import { CommentFormatToolbar } from './comment-format-toolbar'
import { compressImageIfNeeded } from './image-compress-helper'
import ConfirmModal from './confirm-modal'
import { getToken } from './api'

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001'
const bearer = () => getToken() ? { Authorization: `Bearer ${getToken()}` } : {}

export default function CommentComposer({
  onSubmit,
  onCancel,
  placeholder = 'Share your thoughts…',
  initialContent = '',
  initialAttachments = [],
  submitLabel = 'Comment',
  submitting: externalSubmitting,
  autoExpand = false,
  confirmDiscard = false,
  onDirtyChange,
  onDraftChange
}) {
  const [content, setContent] = useState(initialContent)
  const [attachments, setAttachments] = useState(initialAttachments)
  const [preview, setPreview] = useState(false)
  const [expanded, setExpanded] = useState(Boolean(autoExpand || onCancel || initialContent || initialAttachments.length))
  const [showLinkInput, setShowLinkInput] = useState(false)
  const [linkInput, setLinkInput] = useState('')
  const [uploadingCount, setUploadingCount] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [showCodeModal, setShowCodeModal] = useState(false)
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false)
  const [formatState, setFormatState] = useState({})

  const richEditorRef = useRef(null)
  const imageRef = useRef(null)
  const videoRef = useRef(null)
  const fileRef = useRef(null)
  const composerRef = useRef(null)
  const isSubmitting = externalSubmitting ?? submitting

  const uploadFile = async (rawFile, type) => {
    const fileToUpload = type === 'IMAGE' ? await compressImageIfNeeded(rawFile) : rawFile
    if (fileToUpload.size >= 25 * 1024 * 1024) {
      throw new Error('File must be smaller than 25MB')
    }
    const fd = new FormData()
    fd.append('file', fileToUpload)
    const r = await fetch(`${API}/upload`, { method: 'POST', headers: bearer(), body: fd })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(d.error || 'Upload failed')
    return { type, url: d.url, name: fileToUpload.name, size: fileToUpload.size }
  }

  const handleFiles = async (fileList, forcedType = null) => {
    const files = Array.from(fileList || [])
    if (!files.length) return
    setUploadingCount(c => c + files.length)

    await Promise.all(
      files.map(async (file) => {
        const type = forcedType || (file.type?.startsWith('image/') ? 'IMAGE' : file.type?.startsWith('video/') ? 'VIDEO' : 'FILE')
        const tempId = `${Date.now()}-${Math.random().toString(36).slice(2)}`
        const localUrl = (type === 'IMAGE' || type === 'VIDEO') ? URL.createObjectURL(file) : ''

        setAttachments(prev => [...prev, { tempId, type, url: localUrl, name: file.name, size: file.size, uploading: true }])
        try {
          const uploaded = await uploadFile(file, type)
          setAttachments(prev => prev.map(a => (a.tempId === tempId ? uploaded : a)))
        } catch (err) {
          setAttachments(prev => prev.filter(a => a.tempId !== tempId))
          toast.error(err?.message || `Failed to upload ${file.name}`)
        } finally {
          if (localUrl) URL.revokeObjectURL(localUrl)
          setUploadingCount(c => Math.max(0, c - 1))
        }
      })
    )
  }

  const handlePaste = (e) => {
    const items = Array.from(e.clipboardData?.items || [])
    const mediaFiles = items
      .filter(item => item.kind === 'file' && (item.type.startsWith('image/') || item.type.startsWith('video/')))
      .map(item => item.getAsFile())
      .filter(Boolean)
    if (mediaFiles.length > 0) {
      e.preventDefault()
      handleFiles(mediaFiles)
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setIsDragging(false)
    if (e.dataTransfer?.files?.length) {
      handleFiles(e.dataTransfer.files)
    }
  }

  const addLink = () => {
    if (!linkInput.trim()) return
    let url = linkInput.trim()
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url
    setAttachments(prev => [...prev, { type: 'LINK', url, name: url }])
    setLinkInput('')
    setShowLinkInput(false)
  }

  const removeAttachment = (idx) => setAttachments(prev => prev.filter((_, i) => i !== idx))

  const handleInsertCodeSnippet = (formattedCode) => {
    const snippet = formattedCode.trim()
    setContent(c => (c && c.trim() ? `${c.trim()}\n\n${snippet}` : snippet))
  }

  const handleSubmit = async () => {
    if (uploadingCount > 0) {
      toast('Please wait for media upload to finish')
      return
    }
    const cleanAttachments = attachments.filter(a => !a.uploading && a.url)
    if (!content.trim() && !cleanAttachments.length) return
    setSubmitting(true)
    try {
      await onSubmit(content.trim() || ' ', cleanAttachments)
      if (submitLabel !== 'Save') {
        setContent('')
        setAttachments([])
        setPreview(false)
        if (!autoExpand && !onCancel) setExpanded(false)
      }
    } catch {
      toast.error('Failed to submit')
    } finally {
      setSubmitting(false)
    }
  }

  const handleKeyDownCapture = (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      handleSubmit()
    }
  }

  const isDirty =
    content !== initialContent ||
    attachments.length !== initialAttachments.length ||
    attachments.some((a, i) => a.url !== initialAttachments[i]?.url || Boolean(a.tempId))

  useEffect(() => {
    onDirtyChange?.(isDirty)
    onDraftChange?.({
      content,
      attachments: attachments.filter(a => !a.uploading && a.url),
      isDirty,
    })
  }, [content, attachments, isDirty, onDirtyChange, onDraftChange])

  const resetAndCollapse = () => {
    setContent('')
    setAttachments([])
    setPreview(false)
    setShowLinkInput(false)
    setLinkInput('')
    setExpanded(false)
  }

  const handleCancelClick = () => {
    const shouldConfirm = onCancel ? confirmDiscard : true
    if (shouldConfirm && isDirty) {
      setShowDiscardConfirm(true)
      return
    }
    if (onCancel) onCancel()
    else resetAndCollapse()
  }

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (composerRef.current && !composerRef.current.contains(e.target)) {
        if (!content.trim() && !attachments.length && !initialContent) {
          setExpanded(false)
        }
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [content, attachments, initialContent])

  const hasContent = content.trim().length > 0 || attachments.length > 0

  if (!expanded) {
    return (
      <div className="comment-composer collapsed" ref={composerRef}>
        <div className="comment-composer-bar" onClick={() => setExpanded(true)}>
          <div className="comment-composer-avatar" />
          <span className="comment-composer-placeholder">{placeholder}</span>
        </div>
      </div>
    )
  }

  return (
    <div
      className={`comment-composer expanded ${isDragging ? 'is-dragging' : ''}`}
      ref={composerRef}
      onKeyDownCapture={handleKeyDownCapture}
      onPaste={handlePaste}
      onDragOver={(e) => { e.preventDefault(); setIsDragging(true) }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      <CommentFormatToolbar
        formatState={formatState}
        preview={preview}
        onCommand={(action, param) => richEditorRef.current?.execAction(action, param)}
        onOpenCodeModal={() => setShowCodeModal(true)}
        onTogglePreview={() => setPreview(p => !p)}
      />

      {preview ? (
        <div className="comment-preview-area">
          {hasContent ? (
            <>
              {content.trim() && <MarkdownRenderer content={content} />}
              {attachments.length > 0 && <MediaRenderer post={{ attachments }} />}
            </>
          ) : (
            <span className="comment-preview-empty">Nothing to preview</span>
          )}
        </div>
      ) : (
        <div className="comment-wysiwyg-wrap">
          <RichTextCellEditor
            ref={richEditorRef}
            value={content}
            onChange={setContent}
            onFormatStateChange={setFormatState}
            placeholder={placeholder}
          />
        </div>
      )}

      {attachments.length > 0 && !preview && (
        <div className="comment-attachments">
          {attachments.map((att, i) => (
            <div key={att.tempId || i} className={`comment-att-chip ${att.uploading ? 'is-uploading' : ''}`}>
              {(att.type === 'IMAGE' || /\.(gif|jpe?g|png|webp|svg)(\?|$)/i.test(att.url || '')) && att.url && <img src={att.url} alt="" className="comment-att-thumb" />}
              {att.type === 'VIDEO' && att.url && <video src={att.url} className="comment-att-thumb" muted />}
              {att.type !== 'IMAGE' && att.type !== 'VIDEO' && (
                <div className="comment-att-icon">{att.type === 'LINK' ? <LinkIcon size={12} /> : <FileText size={12} />}</div>
              )}
              <span className="comment-att-name">{att.uploading ? 'Uploading…' : (att.name?.split('/').pop()?.slice(0, 22) || att.type)}</span>
              <button type="button" className="comment-att-remove" onClick={() => removeAttachment(i)}><X size={11} /></button>
            </div>
          ))}
        </div>
      )}

      {showLinkInput && (
        <div className="comment-link-row">
          <input
            type="url"
            placeholder="Paste a link..."
            value={linkInput}
            onChange={e => setLinkInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') { e.preventDefault(); addLink() }
              if (e.key === 'Escape') setShowLinkInput(false)
            }}
            autoFocus
          />
          <button type="button" className="comment-link-add" onClick={addLink}>Add</button>
          <button type="button" className="comment-link-cancel" onClick={() => setShowLinkInput(false)}><X size={13} /></button>
        </div>
      )}

      <div className="comment-composer-actions">
        <div className="comment-composer-tools">
          <button type="button" className="comment-tool-btn" title="Attach image" onClick={() => imageRef.current?.click()}>
            <ImageIcon size={14} /><span>Image</span>
          </button>
          <button type="button" className="comment-tool-btn" title="Attach video" onClick={() => videoRef.current?.click()}>
            <Video size={14} /><span>Video</span>
          </button>
          <button type="button" className="comment-tool-btn" title="Attach file" onClick={() => fileRef.current?.click()}>
            <Paperclip size={14} /><span>File</span>
          </button>
          <button type="button" className={`comment-tool-btn ${showLinkInput ? 'active' : ''}`} title="Add link" onClick={() => setShowLinkInput(v => !v)}>
            <LinkIcon size={14} /><span>Link</span>
          </button>
          <input ref={imageRef} type="file" accept="image/*" hidden multiple onChange={e => { handleFiles(e.target.files, 'IMAGE'); e.target.value = '' }} />
          <input ref={videoRef} type="file" accept="video/*" hidden multiple onChange={e => { handleFiles(e.target.files, 'VIDEO'); e.target.value = '' }} />
          <input ref={fileRef} type="file" accept=".pdf,.txt,.zip,.rar,application/pdf,text/plain,application/zip,application/x-zip-compressed,application/vnd.rar,application/x-rar-compressed" hidden multiple onChange={e => { handleFiles(e.target.files, 'FILE'); e.target.value = '' }} />
          {uploadingCount > 0 && <span className="comment-uploading">Uploading ({uploadingCount})...</span>}
        </div>
        <div className="comment-composer-submit">
          <button type="button" className="comment-cancel-btn" onClick={handleCancelClick}>Cancel</button>
          <span className="char-count">{content.length}</span>
          <button type="button" className="comment-submit-btn" disabled={isSubmitting || uploadingCount > 0 || !hasContent} onClick={handleSubmit}>
            <Send size={13} />{isSubmitting ? '…' : submitLabel}
          </button>
        </div>
      </div>

      <CodeInsertModal
        isOpen={showCodeModal}
        onClose={() => setShowCodeModal(false)}
        onInsert={handleInsertCodeSnippet}
      />
      {showDiscardConfirm && (
        <ConfirmModal
          dialog={{
            title: onCancel ? 'Discard reply?' : 'Discard comment?',
            message: onCancel
              ? 'You have unsaved changes. Are you sure you want to discard this reply?'
              : 'You have unsaved text in your comment. Are you sure you want to discard it?',
            confirmLabel: 'Discard',
            cancelLabel: onCancel ? 'Keep Editing' : 'Keep Writing',
            tone: 'danger',
            onConfirm: () => {
              if (onCancel) onCancel()
              else resetAndCollapse()
            },
          }}
          onClose={() => setShowDiscardConfirm(false)}
        />
      )}
    </div>
  )
}

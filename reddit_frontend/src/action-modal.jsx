import React, { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { X } from 'lucide-react'
import toast from 'react-hot-toast'
import CommentComposer from './CommentComposer'
import ConfirmModal from './confirm-modal'
import { ReportFormPanel } from './report-form-panel'
import { REPORT_REASON_OPTIONS } from './report-reasons'
import { getToken } from './api'

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001'
const bearer = () => getToken() ? { Authorization: `Bearer ${getToken()}` } : {}

const ActionModal = React.memo(function ActionModal({
  action,
  onClose,
  onSuccess
}) {
  const { type, post } = action || {}
  const [text, setText] = useState(type === 'EDIT_COMMENT' ? (post?.content || '') : '')
  const [attachments] = useState(type === 'EDIT_COMMENT' ? (post?.attachments || []) : [])
  const [selectedReasons, setSelectedReasons] = useState([])
  const [submitting, setSubmitting] = useState(false)
  const [editDirty, setEditDirty] = useState(false)
  const [editDraft, setEditDraft] = useState({ content: type === 'EDIT_COMMENT' ? (post?.content || '') : '', attachments: type === 'EDIT_COMMENT' ? (post?.attachments || []) : [] })
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false)

  const requestClose = React.useCallback(() => {
    if (type === 'EDIT_COMMENT' && editDirty && !submitting) {
      setShowDiscardConfirm(true)
      return
    }
    onClose()
  }, [type, editDirty, submitting, onClose])

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !showDiscardConfirm) requestClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [requestClose, showDiscardConfirm])

  if (!action || !type) return null

  const isReportAction = type === 'REPORT' || type === 'REPORT_SUB' || type === 'REPORT_COMMENT'
  const isDeleteAction = type.startsWith('DELETE')

  const getTitle = () => {
    switch (type) {
      case 'REPORT': return 'Report Post'
      case 'REPORT_COMMENT': return 'Report Comment'
      case 'REPORT_SUB': return `Report d/${post?.name || 'Community'}`
      case 'DELETE': return 'Confirm Post Deletion'
      case 'DELETE_SUB': return 'Delete Community'
      case 'DELETE_COMMENT': return 'Delete Comment'
      case 'EDIT_COMMENT': return 'Edit Comment'
      case 'NOTE': return 'Add Community Note'
      default: return 'Confirm Action'
    }
  }

  const toggleReasonId = (id) => {
    setSelectedReasons(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]))
  }

  const handleExecute = async () => {
    if (submitting) return
    const tid = toast.loading('Processing...')
    setSubmitting(true)

    try {
      if (isReportAction) {
        const reasonLabels = selectedReasons
          .map(id => REPORT_REASON_OPTIONS.find(o => o.id === id)?.label)
          .filter(Boolean)
        const extraNote = text.trim()
        if (!reasonLabels.length && !extraNote) {
          toast.error('Select at least one reason or enter details', { id: tid })
          setSubmitting(false)
          return
        }
        const combinedReason = [
          reasonLabels.join(' · '),
          extraNote ? `Note: ${extraNote}` : ''
        ].filter(Boolean).join(' — ')

        const reportType = type === 'REPORT_SUB' ? 'SUBREDDIT' : type === 'REPORT_COMMENT' ? 'COMMENT' : 'POST'
        const res = await fetch(`${API}/reports`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...bearer() },
          body: JSON.stringify({
            type: reportType,
            targetId: post.id,
            reasons: reasonLabels,
            reason: combinedReason
          })
        })
        const data = await res.json().catch(() => ({}))
        if (res.status === 404) {
          toast.error(data.error || 'This content was already deleted', { id: tid })
          onSuccess?.({ type: 'STALE_REMOVED', originalType: type, post })
          onClose()
          return
        }
        if (res.status === 409) {
          toast(data.error || 'You already reported this content', { id: tid })
          onClose()
          return
        }
        if (!res.ok) throw new Error(data.error || 'Failed to submit report')
        toast.success('Report submitted to Admins!', { id: tid })
        onSuccess?.({ type, post, reason: combinedReason })
      } else if (type === 'DELETE') {
        const res = await fetch(`${API}/posts/${post.id}`, { method: 'DELETE', headers: { ...bearer() } })
        const data = await res.json().catch(() => ({}))
        if (res.status === 404) {
          toast(data.error || 'Post was already deleted', { id: tid })
          onSuccess?.({ type, post })
          onClose()
          return
        }
        if (!res.ok) throw new Error(data.error || 'Failed to delete post')
        toast.success('Post deleted', { id: tid })
        onSuccess?.({ type, post })
      } else if (type === 'DELETE_COMMENT') {
        const res = await fetch(`${API}/comments/${post.id}`, { method: 'DELETE', headers: { ...bearer() } })
        const data = await res.json().catch(() => ({}))
        if (res.status === 404) {
          toast(data.error || 'Comment was already deleted', { id: tid })
          onSuccess?.({ type, post })
          onClose()
          return
        }
        if (!res.ok) throw new Error(data.error || 'Failed to delete comment')
        toast.success('Comment deleted', { id: tid })
        onSuccess?.({ type, post })
      } else if (type === 'DELETE_SUB') {
        const res = await fetch(`${API}/subreddits/${post.subreddit?.name || post.name}`, { method: 'DELETE', headers: { ...bearer() } })
        const data = await res.json().catch(() => ({}))
        if (res.status === 404) {
          toast(data.error || 'Community was already deleted', { id: tid })
          onSuccess?.({ type, post })
          onClose()
          return
        }
        if (!res.ok) throw new Error(data.error || 'Failed to delete community')
        toast.success('Community deleted', { id: tid })
        onSuccess?.({ type, post })
      } else if (type === 'NOTE') {
        const cleanNote = text.trim()
        if (!cleanNote) {
          toast.error('Note required', { id: tid })
          setSubmitting(false)
          return
        }
        const res = await fetch(`${API}/posts/${post.id}/note`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', ...bearer() },
          body: JSON.stringify({ communityNote: cleanNote })
        })
        const data = await res.json().catch(() => ({}))
        if (res.status === 404) {
          toast.error(data.error || 'Post was deleted and no longer exists', { id: tid })
          onSuccess?.({ type: 'STALE_REMOVED', originalType: 'NOTE', post })
          onClose()
          return
        }
        if (!res.ok) throw new Error(data.error || 'Failed to add note')
        toast.success('Note added!', { id: tid })
        onSuccess?.({ type, post, note: cleanNote })
      }
      onClose()
    } catch (err) {
      toast.error(err?.message || 'Action failed', { id: tid })
    } finally {
      setSubmitting(false)
    }
  }

  const handleEditCommentSubmit = async (content, updatedAttachments) => {
    const tid = toast.loading('Saving...')
    try {
      const payload = { content, ...(updatedAttachments.length ? { attachments: updatedAttachments } : {}) }
      const res = await fetch(`${API}/comments/${post.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...bearer() },
        body: JSON.stringify(payload)
      })
      const data = await res.json().catch(() => ({}))
      if (res.status === 404) {
        toast.error(data.error || 'Comment was deleted while you were editing', { id: tid })
        onSuccess?.({ type: 'STALE_REMOVED', originalType: 'EDIT_COMMENT', post })
        onClose()
        return
      }
      if (res.ok) {
        toast.success('Comment updated', { id: tid })
        onSuccess?.({ type: 'EDIT_COMMENT', post, content, attachments: updatedAttachments })
        onClose()
      } else {
        throw new Error(data.error || 'Failed to save')
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to save', { id: tid })
    }
  }

  return (
    <>
    <motion.div
      className="modal-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
      onClick={requestClose}
    >
      <motion.div
        className="modal"
        style={{ maxWidth: isReportAction ? 540 : type === 'EDIT_COMMENT' ? 680 : 500 }}
        initial={{ scale: 0.96, opacity: 0, y: 6 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.96, opacity: 0, y: 6 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h3>{getTitle()}</h3>
          <button type="button" onClick={requestClose} aria-label="Close dialog">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {isDeleteAction ? (
            <p style={{ margin: '8px 0 16px', color: 'var(--text-2)', lineHeight: 1.5 }}>
              Are you sure you want to permanently delete this? This action cannot be undone.
            </p>
          ) : isReportAction ? (
            <ReportFormPanel
              targetLabel={type === 'REPORT_SUB' ? 'community' : type === 'REPORT_COMMENT' ? 'comment' : 'post'}
              selectedIds={selectedReasons}
              onToggleId={toggleReasonId}
              note={text}
              onNoteChange={setText}
            />
          ) : type === 'EDIT_COMMENT' ? (
            <CommentComposer
              onSubmit={handleEditCommentSubmit}
              onCancel={requestClose}
              onDirtyChange={setEditDirty}
              onDraftChange={setEditDraft}
              initialContent={text}
              initialAttachments={attachments}
              submitLabel="Save"
              placeholder="Edit your comment…"
            />
          ) : (
            <textarea
              autoFocus
              placeholder="Enter your community note..."
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={4}
              maxLength={500}
              style={{ width: '100%', resize: 'vertical' }}
            />
          )}
        </div>

        {type !== 'EDIT_COMMENT' && (
          <div className="modal-footer">
            <button type="button" className="btn-outline" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-post"
              style={{ background: isDeleteAction ? 'var(--red)' : 'var(--primary)' }}
              disabled={submitting}
              onClick={handleExecute}
            >
              {isDeleteAction ? 'Delete' : isReportAction ? 'Submit Report' : 'Submit'}
            </button>
          </div>
        )}
      </motion.div>
    </motion.div>
    {showDiscardConfirm && (
      <ConfirmModal
        dialog={{
          title: 'Unsaved comment edits',
          message: 'You have unsaved changes to this comment. Would you like to save your changes, discard them, or keep editing?',
          confirmLabel: 'Discard Changes',
          cancelLabel: 'Keep Editing',
          tone: 'danger',
          onConfirm: onClose,
          secondaryAction: (editDraft.content.trim() || editDraft.attachments.length > 0)
            ? {
                label: 'Save & Exit',
                tone: 'primary',
                onClick: () => handleEditCommentSubmit(editDraft.content.trim() || ' ', editDraft.attachments),
              }
            : null,
        }}
        onClose={() => setShowDiscardConfirm(false)}
      />
    )}
    </>
  )
})

export default ActionModal

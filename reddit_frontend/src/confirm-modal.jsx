import React, { useState, useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { X, AlertTriangle } from 'lucide-react'

const TONE_COLORS = {
  danger: 'var(--red)',
  warning: '#D97706',
  primary: 'var(--primary)',
}

const ConfirmModal = React.memo(function ConfirmModal({ dialog, onClose }) {
  const [submitting, setSubmitting] = useState(false)
  const cancelBtnRef = useRef(null)

  useEffect(() => {
    if (!dialog) return
    cancelBtnRef.current?.focus()
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [dialog, submitting, onClose])

  if (!dialog) return null

  const {
    title = 'Confirm Action',
    message = 'Are you sure you want to continue?',
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    tone = 'danger',
    onConfirm,
    secondaryAction,
  } = dialog

  const accentColor = TONE_COLORS[tone] || TONE_COLORS.danger
  const secondaryColor = secondaryAction ? (TONE_COLORS[secondaryAction.tone] || TONE_COLORS.primary) : null

  const handleConfirm = async () => {
    if (submitting) return
    setSubmitting(true)
    try {
      await onConfirm?.()
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  const handleSecondary = async () => {
    if (submitting || !secondaryAction?.onClick) return
    setSubmitting(true)
    try {
      await secondaryAction.onClick()
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <motion.div
      className="modal-backdrop"
      style={{ zIndex: 1200 }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      aria-describedby="confirm-modal-desc"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
      onClick={(e) => { e.stopPropagation(); if (!submitting) onClose() }}
    >
      <motion.div
        className="modal"
        style={{ maxWidth: 460 }}
        initial={{ scale: 0.96, opacity: 0, y: 6 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.96, opacity: 0, y: 6 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h3 id="confirm-modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={17} color={accentColor} aria-hidden="true" />
            <span>{title}</span>
          </h3>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); if (!submitting) onClose() }}
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <p id="confirm-modal-desc" style={{ margin: '8px 0 12px', color: 'var(--text-2)', lineHeight: 1.55, fontSize: 14 }}>
            {message}
          </p>
        </div>

        <div className="modal-footer" style={{ flexWrap: 'wrap' }}>
          <button
            ref={cancelBtnRef}
            type="button"
            className="btn-outline"
            disabled={submitting}
            onClick={(e) => { e.stopPropagation(); onClose() }}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className="btn-post"
            style={{ background: accentColor }}
            disabled={submitting}
            onClick={handleConfirm}
          >
            {submitting ? 'Processing...' : confirmLabel}
          </button>
          {secondaryAction && (
            <button
              type="button"
              className="btn-post"
              style={{ background: secondaryColor }}
              disabled={submitting}
              onClick={handleSecondary}
            >
              {submitting ? 'Saving...' : secondaryAction.label}
            </button>
          )}
        </div>
      </motion.div>
    </motion.div>
  )
})

export default ConfirmModal

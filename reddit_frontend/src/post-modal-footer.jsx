import React from 'react'
import { AlertCircle } from 'lucide-react'

function formatDraftTime(ts) {
  if (!ts) return ''
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

export const PostModalFooter = React.memo(function PostModalFooter({
  wordCount = 0,
  readTimeMin = 1,
  isEdit = false,
  isDirty = false,
  lastSavedAt = null,
  submitting = false,
  formError = '',
  onClose
}) {
  const statusText = lastSavedAt
    ? `Draft saved ${formatDraftTime(lastSavedAt)}`
    : isDirty
      ? 'Unsaved changes'
      : 'Ready'

  return (
    <div className="modal-footer-wrap">
      {formError && (
        <div className="post-modal-error-banner" role="alert">
          <AlertCircle size={15} />
          <span>{formError}</span>
        </div>
      )}
      <div className="modal-footer">
        <div className="modal-footer-left">
          <span className="post-modal-stats-tag">
            {wordCount} words • ~{readTimeMin} min read
          </span>
          <span className={`post-modal-save-indicator ${isDirty && !lastSavedAt ? 'is-dirty' : ''}`}>
            {statusText}
          </span>
        </div>
        <div className="modal-footer-right">
          <button type="button" className="btn-outline" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className="btn-post"
            disabled={submitting}
          >
            {submitting
              ? (isEdit ? 'Saving...' : 'Publishing...')
              : (isEdit ? 'Save Changes' : 'Publish Article')}
          </button>
        </div>
      </div>
    </div>
  )
})

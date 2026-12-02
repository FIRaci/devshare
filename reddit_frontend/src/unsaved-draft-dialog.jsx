import React from 'react'
import { AlertTriangle, BookmarkCheck, Trash2, ArrowLeft } from 'lucide-react'

/**
 * Confirmation modal shown when closing the article editor with unsaved changes.
 */
export const UnsavedDraftDialog = React.memo(function UnsavedDraftDialog({
  isOpen,
  isEdit = false,
  onKeepEditing,
  onSaveDraftAndExit,
  onDiscardAndExit
}) {
  if (!isOpen) return null

  return (
    <div
      className="unsaved-dialog-backdrop"
      onClick={e => {
        e.stopPropagation()
        onKeepEditing()
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="unsaved-dialog-title"
    >
      <div className="unsaved-dialog-card" onClick={e => e.stopPropagation()}>
        <div className="unsaved-dialog-header">
          <div className="unsaved-dialog-icon">
            <AlertTriangle size={20} />
          </div>
          <div>
            <h4 id="unsaved-dialog-title" className="unsaved-dialog-title">
              Unsaved changes
            </h4>
            <p className="unsaved-dialog-desc">
              {isEdit
                ? 'You have unsaved edits on this post. Would you like to save them as a local draft before exiting?'
                : 'You have not published your article yet. Keep a saved local draft so you can resume right where you left off?'}
            </p>
          </div>
        </div>

        <div className="unsaved-dialog-actions">
          <button
            type="button"
            className="btn-outline"
            onClick={onKeepEditing}
          >
            <ArrowLeft size={14} /> Keep Editing
          </button>
          <button
            type="button"
            className="btn-danger-ghost"
            onClick={onDiscardAndExit}
          >
            <Trash2 size={14} /> Discard
          </button>
          <button
            type="button"
            className="btn-post"
            onClick={onSaveDraftAndExit}
          >
            <BookmarkCheck size={14} /> Save Draft &amp; Exit
          </button>
        </div>
      </div>
    </div>
  )
})

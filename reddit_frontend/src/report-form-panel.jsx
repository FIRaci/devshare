import React from 'react'
import { REPORT_REASON_OPTIONS } from './report-reasons'

/**
 * Multi-select violation checklist + optional note for reporting posts, comments, and communities.
 */
export const ReportFormPanel = React.memo(function ReportFormPanel({
  targetLabel = 'content',
  selectedIds = [],
  onToggleId,
  note = '',
  onNoteChange
}) {
  return (
    <div className="report-form-panel">
      <p className="report-form-intro">
        Select one or more violation reasons for this {targetLabel}:
      </p>

      <div className="report-checkbox-list">
        {REPORT_REASON_OPTIONS.map((opt) => {
          const checked = selectedIds.includes(opt.id)
          return (
            <label key={opt.id} className={`report-check-item ${checked ? 'checked' : ''}`}>
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggleId(opt.id)}
              />
              <span>{opt.label}</span>
            </label>
          )
        })}
      </div>

      <label className="report-note-label">
        Additional details (optional)
        <textarea
          value={note}
          onChange={(e) => onNoteChange(e.target.value)}
          rows={3}
          maxLength={400}
          placeholder="Describe what happened or which tags/posts violate rules..."
          style={{ marginTop: 6, width: '100%', resize: 'vertical' }}
        />
      </label>
    </div>
  )
})

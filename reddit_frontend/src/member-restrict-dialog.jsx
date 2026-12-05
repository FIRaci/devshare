import React, { useState } from 'react'
import { X, ShieldAlert } from 'lucide-react'

const DURATION_OPTIONS = [
  { label: 'Permanent (until lifted)', value: '' },
  { label: '24 hours', value: '24' },
  { label: '3 days', value: '72' },
  { label: '7 days', value: '168' },
  { label: '30 days', value: '720' },
]

/**
 * Dialog for configuring granular member restrictions inside a community.
 */
export const MemberRestrictDialog = React.memo(function MemberRestrictDialog({
  member,
  saving = false,
  onClose,
  onSave,
}) {
  const r = member?.restrictions || {}
  const [blockPost, setBlockPost] = useState(r.canPost === false)
  const [blockComment, setBlockComment] = useState(r.canComment === false)
  const [blockVote, setBlockVote] = useState(r.canVote === false)
  const [requireApproval, setRequireApproval] = useState(Boolean(r.requireApproval))
  const [isBanned, setIsBanned] = useState(Boolean(r.isBanned))
  const [durationHours, setDurationHours] = useState('')
  const [reason, setReason] = useState(r.reason || '')

  if (!member) return null

  const handleSubmit = (e) => {
    e.preventDefault()
    onSave({
      canPost: !isBanned && !blockPost,
      canComment: !isBanned && !blockComment,
      canVote: !isBanned && !blockVote,
      requireApproval,
      isBanned,
      durationHours: durationHours ? Number(durationHours) : null,
      reason: reason.trim(),
    })
  }

  return (
    <div className="member-restrict-backdrop" onClick={(e) => { e.stopPropagation(); onClose() }}>
      <form className="member-restrict-card" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="modal-head">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <ShieldAlert size={16} color="var(--primary)" />
            Restrictions for u/{member.username}
          </h3>
          <button type="button" onClick={onClose} aria-label="Close restrictions dialog">
            <X size={17} />
          </button>
        </div>

        <div className="modal-body" style={{ gap: 10 }}>
          <label className={`report-check-item ${blockPost ? 'checked' : ''}`}>
            <input
              type="checkbox"
              checked={isBanned || blockPost}
              disabled={isBanned}
              onChange={(e) => setBlockPost(e.target.checked)}
            />
            <span>Disable creating posts in this community</span>
          </label>

          <label className={`report-check-item ${blockComment ? 'checked' : ''}`}>
            <input
              type="checkbox"
              checked={isBanned || blockComment}
              disabled={isBanned}
              onChange={(e) => setBlockComment(e.target.checked)}
            />
            <span>Disable commenting &amp; replying</span>
          </label>

          <label className={`report-check-item ${blockVote ? 'checked' : ''}`}>
            <input
              type="checkbox"
              checked={isBanned || blockVote}
              disabled={isBanned}
              onChange={(e) => setBlockVote(e.target.checked)}
            />
            <span>Disable voting (Upvote / Downvote)</span>
          </label>

          <label className={`report-check-item ${requireApproval ? 'checked' : ''}`}>
            <input
              type="checkbox"
              checked={requireApproval}
              disabled={isBanned}
              onChange={(e) => setRequireApproval(e.target.checked)}
            />
            <span>Require manual moderator approval for this user&apos;s posts</span>
          </label>

          <label className={`report-check-item ${isBanned ? 'checked danger' : ''}`}>
            <input
              type="checkbox"
              checked={isBanned}
              onChange={(e) => setIsBanned(e.target.checked)}
            />
            <span style={{ color: isBanned ? 'var(--red)' : undefined, fontWeight: isBanned ? 700 : 500 }}>
              Ban permanently from community (kicks &amp; blocks re-joining)
            </span>
          </label>

          {!isBanned && (
            <div>
              <label className="settings-field-label">Duration</label>
              <select value={durationHours} onChange={(e) => setDurationHours(e.target.value)}>
                {DURATION_OPTIONS.map((opt) => (
                  <option key={opt.label} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="settings-field-label">Reason (sent in notification, optional)</label>
            <input
              type="text"
              maxLength={200}
              placeholder="e.g. Repeated off-topic spam or rule violation..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        </div>

        <div className="modal-footer" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-post" disabled={saving}>
            {saving ? 'Saving...' : 'Save Restrictions'}
          </button>
        </div>
      </form>
    </div>
  )
})

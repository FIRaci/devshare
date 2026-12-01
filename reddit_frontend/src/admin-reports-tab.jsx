import React, { useState } from 'react'
import { Check, Trash2, ExternalLink, RotateCcw, Flag, AlertTriangle } from 'lucide-react'
import UserAvatar from './UserAvatar'

const timeAgo = (d) => {
  const diff = Date.now() - new Date(d).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

export function AdminReportsTab({
  reports,
  filter,
  onFilterChange,
  onReportAction,
  onDeleteReport,
  onOpenPostById,
}) {
  const [confirmId, setConfirmId] = useState(null)

  const filtered = reports.filter((r) => {
    if (filter === 'pending') return !r.resolved
    if (filter === 'resolved') return r.resolved
    return true
  })

  const pendingCount = reports.filter((r) => !r.resolved).length
  const resolvedCount = reports.length - pendingCount

  return (
    <div className="admin-section">
      <div className="admin-toolbar">
        <div className="admin-filter-pills">
          <button type="button" className={filter === 'pending' ? 'active' : ''} onClick={() => onFilterChange('pending')}>
            Pending ({pendingCount})
          </button>
          <button type="button" className={filter === 'resolved' ? 'active' : ''} onClick={() => onFilterChange('resolved')}>
            Resolved ({resolvedCount})
          </button>
          <button type="button" className={filter === 'all' ? 'active' : ''} onClick={() => onFilterChange('all')}>
            All ({reports.length})
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-feed">
          <Flag size={36} />
          <p>{filter === 'pending' ? 'No pending reports — community is clean!' : 'No reports found'}</p>
        </div>
      ) : (
        <div className="admin-list">
          {filtered.map((r) => {
            const viewPostId = r.type === 'POST' ? r.targetId : r.target?.postId
            return (
              <div key={r.id} className={`admin-report-card ${r.resolved ? 'resolved' : ''}`}>
                <div className="admin-report-top">
                  <span className={`admin-type-pill ${r.type === 'POST' ? 'post' : 'comment'}`}>{r.type}</span>
                  <span className={`admin-status-pill ${r.resolved ? 'resolved' : 'pending'}`}>
                    {r.resolved ? 'Resolved' : 'Pending Review'}
                  </span>
                  <span className="admin-meta-user">
                    Reported by <UserAvatar user={r.reporter} size={16} /> <strong>u/{r.reporter?.username || 'unknown'}</strong> · {timeAgo(r.createdAt)}
                  </span>
                </div>

                <div className="admin-report-reason">
                  <AlertTriangle size={14} color="var(--red)" />
                  <span><strong>Reason:</strong> {r.reason}</span>
                </div>

                <div className="admin-report-target">
                  {r.targetDeleted ? (
                    <span className="admin-target-deleted">Target content has already been deleted.</span>
                  ) : r.type === 'POST' ? (
                    <>
                      <div className="admin-target-meta">d/{r.target.subreddit?.name} · u/{r.target.author?.username}</div>
                      <div className="admin-target-title">{r.target.title}</div>
                      {r.target.content && <p className="admin-target-excerpt">{r.target.content.slice(0, 180)}</p>}
                    </>
                  ) : (
                    <>
                      <div className="admin-target-meta">Comment by u/{r.target.author?.username}</div>
                      <p className="admin-target-excerpt">{r.target.content?.slice(0, 200)}</p>
                    </>
                  )}
                </div>

                <div className="admin-card-actions">
                  {viewPostId && !r.targetDeleted && (
                    <button type="button" className="admin-btn" onClick={() => onOpenPostById(viewPostId)}>
                      <ExternalLink size={13} /> View Post
                    </button>
                  )}

                  {!r.resolved && !r.targetDeleted && (
                    confirmId === `del-${r.id}` ? (
                      <button
                        type="button"
                        className="admin-btn danger solid"
                        onClick={() => { setConfirmId(null); onReportAction(r.id, 'DELETE_TARGET') }}
                      >
                        <Trash2 size={13} /> Confirm Delete Content
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="admin-btn danger"
                        onClick={() => setConfirmId(`del-${r.id}`)}
                      >
                        <Trash2 size={13} /> Delete Content & Resolve
                      </button>
                    )
                  )}

                  {!r.resolved ? (
                    <button type="button" className="admin-btn success" onClick={() => onReportAction(r.id, 'DISMISS')}>
                      <Check size={13} /> Dismiss / Approve
                    </button>
                  ) : (
                    <>
                      <button type="button" className="admin-btn" onClick={() => onReportAction(r.id, 'REOPEN')}>
                        <RotateCcw size={13} /> Reopen
                      </button>
                      <button type="button" className="admin-btn danger" onClick={() => onDeleteReport(r.id)}>
                        <Trash2 size={13} /> Remove Log
                      </button>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

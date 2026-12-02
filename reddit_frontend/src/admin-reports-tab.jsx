import React, { useState } from 'react'
import { Check, Trash2, ExternalLink, RotateCcw, Flag, AlertTriangle, Hash } from 'lucide-react'
import UserAvatar from './UserAvatar'
import { getCategoryLabel } from './community-categories'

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
  onOpenSubreddit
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
            const viewPostId = r.type === 'POST' ? r.targetId : r.type === 'COMMENT' ? r.target?.postId : null
            const isSub = r.type === 'SUBREDDIT'
            const hasTargetTags = Array.isArray(r.target?.tags) && r.target.tags.length > 0
            return (
              <div key={r.id} className={`admin-report-card ${r.resolved ? 'resolved' : ''}`}>
                <div className="admin-report-top">
                  <span className={`admin-type-pill ${r.type === 'POST' ? 'post' : isSub ? 'sub' : 'comment'}`}>
                    {isSub ? 'COMMUNITY' : r.type}
                  </span>
                  <span className={`admin-status-pill ${r.resolved ? 'resolved' : 'pending'}`}>
                    {r.resolved ? 'Resolved' : 'Pending Review'}
                  </span>
                  <span className="admin-meta-user">
                    Reported by <UserAvatar user={r.reporter} size={16} /> <strong>u/{r.reporter?.username || 'unknown'}</strong> · {timeAgo(r.createdAt)}
                  </span>
                </div>

                {Array.isArray(r.reasons) && r.reasons.length > 0 && (
                  <div className="admin-reason-pills">
                    {r.reasons.map((label, idx) => (
                      <span key={idx} className="admin-reason-pill">{label}</span>
                    ))}
                  </div>
                )}

                <div className="admin-report-reason">
                  <AlertTriangle size={14} color="var(--red)" />
                  <span><strong>Reason:</strong> {r.reason}</span>
                </div>

                <div className="admin-report-target">
                  {r.targetDeleted ? (
                    <span className="admin-target-deleted">Target {isSub ? 'community' : 'content'} has already been deleted.</span>
                  ) : r.type === 'POST' ? (
                    <>
                      <div className="admin-target-meta">d/{r.target.subreddit?.name} · u/{r.target.author?.username}</div>
                      <div className="admin-target-title">{r.target.title}</div>
                      {r.target.content && <p className="admin-target-excerpt">{r.target.content.slice(0, 180)}</p>}
                    </>
                  ) : isSub ? (
                    <>
                      <div className="admin-target-meta">
                        {getCategoryLabel(r.target.category)} · Owner: u/{r.target.creator?.username || 'unknown'} · {r.target._count?.posts ?? 0} posts · {r.target._count?.subscribers ?? 0} members
                      </div>
                      <div className="admin-target-title">d/{r.target.name}</div>
                      {r.target.description && <p className="admin-target-excerpt">{r.target.description.slice(0, 180)}</p>}
                    </>
                  ) : (
                    <>
                      <div className="admin-target-meta">Comment by u/{r.target.author?.username}</div>
                      <p className="admin-target-excerpt">{r.target.content?.slice(0, 200)}</p>
                    </>
                  )}

                  {hasTargetTags && !r.targetDeleted && (
                    <div className="post-tags-strip" style={{ marginTop: 8 }}>
                      {r.target.tags.map(t => <span key={t} className="post-tag-pill">#{t}</span>)}
                    </div>
                  )}
                </div>

                <div className="admin-card-actions">
                  {viewPostId && !r.targetDeleted && (
                    <button type="button" className="admin-btn" onClick={() => onOpenPostById(viewPostId)}>
                      <ExternalLink size={13} /> View Post
                    </button>
                  )}

                  {isSub && r.target?.name && !r.targetDeleted && (
                    <button type="button" className="admin-btn" onClick={() => onOpenSubreddit?.(r.target.name)}>
                      <ExternalLink size={13} /> Open d/{r.target.name}
                    </button>
                  )}

                  {!r.resolved && !r.targetDeleted && hasTargetTags && (
                    <button type="button" className="admin-btn" onClick={() => onReportAction(r.id, 'CLEAR_TAGS')}>
                      <Hash size={13} /> Clear Spam Tags &amp; Resolve
                    </button>
                  )}

                  {!r.resolved && !r.targetDeleted && (
                    confirmId === `del-${r.id}` ? (
                      <button
                        type="button"
                        className="admin-btn danger solid"
                        onClick={() => { setConfirmId(null); onReportAction(r.id, 'DELETE_TARGET') }}
                      >
                        <Trash2 size={13} /> Confirm Delete {isSub ? 'Community' : 'Content'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="admin-btn danger"
                        onClick={() => setConfirmId(`del-${r.id}`)}
                      >
                        <Trash2 size={13} /> Delete {isSub ? 'Community' : 'Content'} &amp; Resolve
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

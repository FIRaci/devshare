import React from 'react'
import { Check, X, ClipboardCheck, FileText, Paperclip, Eye } from 'lucide-react'
import UserAvatar from './UserAvatar'

function formatSnippet(content = '') {
  return String(content || '')
    .replace(/```[\s\S]*?```/g, '[code block]')
    .replace(/::(video|link)\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[\/?(span|align|u)[^\]]*\]/g, '')
    .trim()
    .slice(0, 220)
}

/**
 * Community Moderator / Owner post approval queue pane inside SubSettingsModal.
 */
export const SubApprovalsPane = React.memo(function SubApprovalsPane({
  pendingPosts = [],
  requirePostApproval = false,
  busyPostId = '',
  loading = false,
  onModeratePost,
  onViewPost,
}) {
  return (
    <div className="settings-pane-scroll">
      <div className="settings-approvals-topbar">
        <div>
          <h4 className="settings-pane-title" style={{ marginBottom: 2 }}>
            Post Approval Queue ({pendingPosts.length})
          </h4>
          <p className="settings-approval-desc">
            Mode:{' '}
            <strong>
              {requirePostApproval ? 'Manual Review Required' : 'Auto-Approve Enabled'}
            </strong>
          </p>
        </div>
      </div>

      {loading ? (
        <p style={{ color: 'var(--text-2)', fontSize: 13 }}>Loading pending posts...</p>
      ) : pendingPosts.length === 0 ? (
        <div className="settings-approvals-empty">
          <ClipboardCheck size={32} color="var(--text-3)" />
          <p>No posts waiting for approval right now.</p>
          {!requirePostApproval && (
            <small>Turn on &ldquo;Manual review required&rdquo; in Info tab to moderate new member posts.</small>
          )}
        </div>
      ) : (
        <div className="settings-approvals-list">
          {pendingPosts.map((post) => {
            const snippet = formatSnippet(post.content)
            const attCount = Array.isArray(post.attachments) ? post.attachments.length : 0
            const isBusy = busyPostId === post.id
            return (
              <div key={post.id} className="approval-post-card">
                <div className="approval-post-meta">
                  <UserAvatar user={post.author} size={22} />
                  <span className="approval-post-author">u/{post.author?.username || 'unknown'}</span>
                  <span className="approval-post-time">
                    · {new Date(post.createdAt).toLocaleString()}
                  </span>
                </div>

                <div className="approval-post-title">{post.title}</div>

                {Array.isArray(post.tags) && post.tags.length > 0 && (
                  <div className="approval-post-tags">
                    {post.tags.map((t) => (
                      <span key={t} className="post-tag-pill">#{t}</span>
                    ))}
                  </div>
                )}

                {snippet && (
                  <p className="approval-post-excerpt">
                    <FileText size={12} style={{ marginRight: 5, verticalAlign: 'text-bottom' }} />
                    {snippet}{post.content?.length > 220 ? '…' : ''}
                  </p>
                )}

                {attCount > 0 && (
                  <div className="approval-post-att">
                    <Paperclip size={12} /> {attCount} attachment(s)
                  </div>
                )}

                <div className="approval-post-actions">
                  {onViewPost && (
                    <button
                      type="button"
                      className="admin-btn"
                      onClick={() => onViewPost(post)}
                    >
                      <Eye size={13} /> Read & Review
                    </button>
                  )}
                  <button
                    type="button"
                    className="admin-btn danger"
                    disabled={isBusy}
                    onClick={() => onModeratePost(post.id, 'REJECT')}
                  >
                    <X size={13} /> Reject
                  </button>
                  <button
                    type="button"
                    className="admin-btn success"
                    disabled={isBusy}
                    onClick={() => onModeratePost(post.id, 'APPROVE')}
                  >
                    <Check size={13} /> Approve & Publish
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
})

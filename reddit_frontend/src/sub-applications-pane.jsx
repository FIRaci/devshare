import React from 'react'
import { Check, X, UserPlus, CheckCircle2 } from 'lucide-react'
import UserAvatar from './UserAvatar'

export const SubApplicationsPane = React.memo(function SubApplicationsPane({
  applications = [],
  joinPolicy = 'OPEN',
  busyId = '',
  loading = false,
  onReview,
}) {
  return (
    <div className="settings-pane-scroll">
      <div className="settings-approvals-topbar">
        <div>
          <h4 className="settings-pane-title" style={{ marginBottom: 2 }}>
            Join Applications ({applications.length})
          </h4>
          <p className="settings-approval-desc">
            Recruitment:{' '}
            <strong>
              {joinPolicy === 'APPROVAL_REQUIRED' ? 'Selective (Approval Required)' : 'Open Join'}
            </strong>
          </p>
        </div>
      </div>

      {loading ? (
        <p style={{ color: 'var(--text-2)', fontSize: 13 }}>Loading applications...</p>
      ) : applications.length === 0 ? (
        <div className="settings-approvals-empty">
          <UserPlus size={32} color="var(--text-3)" />
          <p>No pending join applications right now.</p>
          {joinPolicy !== 'APPROVAL_REQUIRED' && (
            <small>Enable &ldquo;Selective Approval&rdquo; in Rules &amp; Join tab to review applicants before joining.</small>
          )}
        </div>
      ) : (
        <div className="settings-approvals-list">
          {applications.map((app) => {
            const answers = Array.isArray(app.answers) ? app.answers : []
            const isBusy = busyId === app.id
            return (
              <div key={app.id} className="approval-post-card">
                <div className="approval-post-meta">
                  <UserAvatar user={app.user} size={24} />
                  <span className="approval-post-author">u/{app.user?.username || 'user'}</span>
                  <span>· {app.user?.karma ?? 0} karma</span>
                  <span className="approval-post-time">
                    · {new Date(app.createdAt).toLocaleString()}
                  </span>
                </div>

                {app.rulesAccepted && (
                  <div className="app-rules-accepted">
                    <CheckCircle2 size={12} /> Agreed to follow community rules
                  </div>
                )}

                {answers.length > 0 && (
                  <div className="app-answers-list">
                    {answers.map((qa, idx) => (
                      <div key={idx} className="app-answer-item">
                        <div className="app-q">Q{idx + 1}: {qa.question}</div>
                        <div className="app-a">{qa.answer}</div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="approval-post-actions">
                  <button
                    type="button"
                    className="admin-btn danger"
                    disabled={isBusy}
                    onClick={() => onReview(app.id, 'REJECT')}
                  >
                    <X size={13} /> Decline
                  </button>
                  <button
                    type="button"
                    className="admin-btn success"
                    disabled={isBusy}
                    onClick={() => onReview(app.id, 'APPROVE')}
                  >
                    <Check size={13} /> Approve Member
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

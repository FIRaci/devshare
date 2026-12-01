import React, { useState } from 'react'
import { ExternalLink, Trash2, Compass, Users, FileText, Shield } from 'lucide-react'

export function AdminCommunitiesTab({ subreddits, onOpenSubreddit, onDeleteSubreddit }) {
  const [confirmSub, setConfirmSub] = useState(null)

  return (
    <div className="admin-section">
      {subreddits.length === 0 ? (
        <div className="empty-feed">
          <Compass size={36} />
          <p>No communities created yet</p>
        </div>
      ) : (
        <div className="admin-list">
          {subreddits.map((s) => (
            <div key={s.id} className="admin-row-card">
              <div className="admin-row-main" onClick={() => onOpenSubreddit(s.name)} style={{ cursor: 'pointer' }}>
                <div className="sub-icon" style={{ width: 36, height: 36, fontSize: 15 }}>
                  {s.name[0].toUpperCase()}
                </div>
                <div className="admin-row-info">
                  <div className="admin-row-title">d/{s.name}</div>
                  <div className="admin-row-sub">
                    {s.description || 'No description'} · Created by u/{s.creator?.username || 'system'}
                  </div>
                  <div className="admin-sub-stats">
                    <span><Users size={12} /> {s._count?.subscribers ?? 0} members</span>
                    <span><FileText size={12} /> {s._count?.posts ?? 0} posts</span>
                    <span><Shield size={12} /> {s._count?.moderators ?? 0} mods</span>
                  </div>
                </div>
              </div>

              <div className="admin-card-actions">
                <button type="button" className="admin-btn" onClick={() => onOpenSubreddit(s.name)}>
                  <ExternalLink size={13} /> Open & Settings
                </button>
                {confirmSub === s.id ? (
                  <button
                    type="button"
                    className="admin-btn danger solid"
                    onClick={() => { setConfirmSub(null); onDeleteSubreddit(s.name) }}
                  >
                    <Trash2 size={13} /> Confirm Delete
                  </button>
                ) : (
                  <button
                    type="button"
                    className="admin-btn danger"
                    onClick={() => setConfirmSub(s.id)}
                  >
                    <Trash2 size={13} /> Delete
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

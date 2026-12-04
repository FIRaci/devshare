import React, { useState } from 'react'
import { Search, Shield, UserCheck, Trash2, Users } from 'lucide-react'
import UserAvatar from './UserAvatar'

export function AdminUsersTab({
  users,
  currentUserId,
  search,
  onSearchChange,
  onToggleRole,
  onDeleteUser,
  onOpenProfile,
}) {
  const [confirmUserId, setConfirmUserId] = useState(null)

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return u.username.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
  })

  return (
    <div className="admin-section">
      <div className="admin-toolbar">
        <div className="admin-search-box">
          <Search size={14} color="var(--text-2)" />
          <input
            type="text"
            placeholder="Search users by username or email..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
        <span className="admin-count-hint">{filtered.length} / {users.length} users</span>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-feed">
          <Users size={36} />
          <p>No matching users found</p>
        </div>
      ) : (
        <div className="admin-list">
          {filtered.map((u) => {
            const isSelf = u.id === currentUserId
            return (
              <div key={u.id} className="admin-row-card">
                <div className="admin-row-main" onClick={() => onOpenProfile(u.username)} style={{ cursor: 'pointer' }}>
                  <UserAvatar user={u} size={36} />
                  <div className="admin-row-info">
                    <div className="admin-row-title">
                      <span>u/{u.username}</span>
                      <span className={`role-badge ${u.role === 'ADMIN' ? 'admin' : 'user'}`}>{u.role}</span>
                      {u.isBot && <span className="admin-bot-pill">BOT</span>}
                      {isSelf && <span className="admin-self-tag">You</span>}
                    </div>
                    <div className="admin-row-sub">
                      {u.email} · {u.karma} karma · {u._count?.posts ?? 0} posts · {u._count?.comments ?? 0} comments
                    </div>
                  </div>
                </div>

                <div className="admin-card-actions">
                  <button
                    type="button"
                    className="admin-btn"
                    disabled={isSelf}
                    title={isSelf ? 'Cannot demote your own account' : 'Toggle role'}
                    onClick={() => onToggleRole(u)}
                  >
                    {u.role === 'ADMIN' ? <UserCheck size={13} /> : <Shield size={13} />}
                    {u.role === 'ADMIN' ? 'Set USER' : 'Make ADMIN'}
                  </button>

                  {!isSelf && (
                    confirmUserId === u.id ? (
                      <button
                        type="button"
                        className="admin-btn danger solid"
                        onClick={() => { setConfirmUserId(null); onDeleteUser(u) }}
                      >
                        <Trash2 size={13} /> Confirm Delete
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="admin-btn danger"
                        onClick={() => setConfirmUserId(u.id)}
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    )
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

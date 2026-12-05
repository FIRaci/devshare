import React, { useState, useEffect, useMemo } from 'react'
import {
  MoreVertical,
  Shield,
  ShieldOff,
  UserMinus,
  Ban,
  CheckCircle2,
  SlidersHorizontal,
  Crown,
  Search,
} from 'lucide-react'
import toast from 'react-hot-toast'
import UserAvatar from './UserAvatar'
import { getToken } from './api'
import { MemberRestrictDialog } from './member-restrict-dialog'

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001'
const bearer = () => (getToken() ? { Authorization: `Bearer ${getToken()}` } : {})

function getRestrictionPills(r = {}) {
  const pills = []
  if (r.isBanned) pills.push({ label: 'Banned', danger: true })
  if (!r.isBanned && r.canPost === false) pills.push({ label: 'No Post' })
  if (!r.isBanned && r.canComment === false) pills.push({ label: 'No Comment' })
  if (!r.isBanned && r.canVote === false) pills.push({ label: 'No Vote' })
  if (!r.isBanned && r.requireApproval) pills.push({ label: 'Pre-Approval' })
  return pills
}

export const SubMembersPane = React.memo(function SubMembersPane({
  subredditName,
  members = [],
  currentUser,
  isOwnerOrAdmin = false,
  isSubAdmin = false,
  onChanged,
}) {
  const [search, setSearch] = useState('')
  const [filterMode, setFilterMode] = useState('all')
  const [openMenuId, setOpenMenuId] = useState(null)
  const [restrictTarget, setRestrictTarget] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!openMenuId) return undefined
    const close = () => setOpenMenuId(null)
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [openMenuId])

  const restrictedCount = useMemo(
    () => members.filter((m) => getRestrictionPills(m.restrictions).length > 0).length,
    [members]
  )

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase()
    return members.filter((m) => {
      if (filterMode === 'restricted' && getRestrictionPills(m.restrictions).length === 0) return false
      if (filterMode === 'active' && !m.isMember) return false
      if (q && !m.username.toLowerCase().includes(q)) return false
      return true
    })
  }, [members, search, filterMode])

  const canActOn = (m) => {
    if (!isSubAdmin || !currentUser) return false
    if (m.id === currentUser.id || m.role === 'OWNER') return false
    if (m.role === 'MODERATOR' && !isOwnerOrAdmin) return false
    return true
  }

  const runMemberRequest = async ({ path, method = 'POST', body, loadingMsg, successMsg }) => {
    setBusy(true)
    const tid = toast.loading(loadingMsg)
    try {
      const res = await fetch(`${API}/subreddits/${subredditName}/members${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...bearer() },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error || 'Action failed')
      toast.success(successMsg || d.message || 'Done', { id: tid })
      setOpenMenuId(null)
      setRestrictTarget(null)
      onChanged?.()
    } catch (e) {
      toast.error(e.message || 'Action failed', { id: tid })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="settings-pane-scroll">
      <div className="member-filter-bar">
        <div className="member-search-wrap">
          <Search size={13} color="var(--text-2)" />
          <input
            type="text"
            className="member-search-input"
            placeholder="Search members..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="member-filter-pills">
          <button
            type="button"
            className={filterMode === 'all' ? 'active' : ''}
            onClick={() => setFilterMode('all')}
          >
            All ({members.length})
          </button>
          <button
            type="button"
            className={filterMode === 'restricted' ? 'active' : ''}
            onClick={() => setFilterMode('restricted')}
          >
            Restricted ({restrictedCount})
          </button>
        </div>
      </div>

      {filteredMembers.length === 0 ? (
        <p style={{ color: 'var(--text-2)', fontSize: 13, paddingTop: 12 }}>No matching members found.</p>
      ) : (
        filteredMembers.map((m, idx) => {
          const pills = getRestrictionPills(m.restrictions)
          const showMenu = canActOn(m)
          const isMenuOpen = openMenuId === m.id
          const openUpward = filteredMembers.length >= 3 && idx >= filteredMembers.length - 2

          return (
            <div key={m.id} className="settings-member-row">
              <UserAvatar user={m} size={30} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="member-name-row">
                  <span className="member-name-text">u/{m.username}</span>
                  <span className={`member-role-badge role-${(m.role || 'member').toLowerCase()}`}>
                    {m.role === 'OWNER' && <Crown size={10} />}
                    {m.role === 'NONE' ? 'OUTSIDE' : m.role}
                  </span>
                  {pills.map((p) => (
                    <span key={p.label} className={`member-restrict-pill ${p.danger ? 'danger' : ''}`}>
                      {p.label}
                    </span>
                  ))}
                </div>
                {m.restrictions?.mutedUntil && !m.restrictions?.isBanned && (
                  <div className="member-sub-note">
                    Until {new Date(m.restrictions.mutedUntil).toLocaleString()}
                  </div>
                )}
              </div>

              <span className="member-karma-text">{m.karma ?? 0} karma</span>

              {showMenu && (
                <div className="member-menu-wrap" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="member-more-btn"
                    aria-label={`Manage u/${m.username}`}
                    onClick={() => setOpenMenuId(isMenuOpen ? null : m.id)}
                  >
                    <MoreVertical size={15} />
                  </button>

                  {isMenuOpen && (
                    <div className={`member-actions-menu ${openUpward ? 'upward' : ''}`}>
                      {isOwnerOrAdmin && m.isMember && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runMemberRequest({
                              path: `/${m.id}/role`,
                              method: 'PATCH',
                              body: { role: m.role === 'MODERATOR' ? 'MEMBER' : 'MODERATOR' },
                              loadingMsg: 'Updating role...',
                              successMsg:
                                m.role === 'MODERATOR'
                                  ? `u/${m.username} set to Member`
                                  : `u/${m.username} promoted to Moderator`,
                            })
                          }
                        >
                          {m.role === 'MODERATOR' ? <ShieldOff size={13} /> : <Shield size={13} />}
                          {m.role === 'MODERATOR' ? 'Demote to Member' : 'Make Moderator'}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null)
                          setRestrictTarget(m)
                        }}
                      >
                        <SlidersHorizontal size={13} /> Restrict / Mute...
                      </button>

                      {pills.length > 0 && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runMemberRequest({
                              path: `/${m.id}/restrictions`,
                              method: 'PATCH',
                              body: {
                                canPost: true,
                                canComment: true,
                                canVote: true,
                                requireApproval: false,
                                isBanned: false,
                              },
                              loadingMsg: 'Clearing restrictions...',
                              successMsg: `Cleared restrictions for u/${m.username}`,
                            })
                          }
                        >
                          <CheckCircle2 size={13} color="#10B981" />
                          {m.restrictions?.isBanned ? 'Unban User' : 'Clear Restrictions'}
                        </button>
                      )}

                      {m.isMember && !m.restrictions?.isBanned && (
                        <button
                          type="button"
                          className="danger"
                          disabled={busy}
                          onClick={() =>
                            runMemberRequest({
                              path: `/${m.id}/kick`,
                              method: 'POST',
                              body: {},
                              loadingMsg: `Kicking u/${m.username}...`,
                              successMsg: `Removed u/${m.username} from community`,
                            })
                          }
                        >
                          <UserMinus size={13} /> Kick Member
                        </button>
                      )}

                      {!m.restrictions?.isBanned && (
                        <button
                          type="button"
                          className="danger"
                          disabled={busy}
                          onClick={() =>
                            runMemberRequest({
                              path: `/${m.id}/restrictions`,
                              method: 'PATCH',
                              body: {
                                canPost: false,
                                canComment: false,
                                canVote: false,
                                requireApproval: false,
                                isBanned: true,
                              },
                              loadingMsg: `Banning u/${m.username}...`,
                              successMsg: `Banned u/${m.username}`,
                            })
                          }
                        >
                          <Ban size={13} /> Ban from Community
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })
      )}

      {restrictTarget && (
        <MemberRestrictDialog
          member={restrictTarget}
          saving={busy}
          onClose={() => setRestrictTarget(null)}
          onSave={(payload) =>
            runMemberRequest({
              path: `/${restrictTarget.id}/restrictions`,
              method: 'PATCH',
              body: payload,
              loadingMsg: 'Applying restrictions...',
              successMsg: `Updated restrictions for u/${restrictTarget.username}`,
            })
          }
        />
      )}
    </div>
  )
})

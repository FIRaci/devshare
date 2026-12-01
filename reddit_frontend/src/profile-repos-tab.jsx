import React, { useState, useEffect } from 'react'
import { GitBranch, Star, Globe, Lock, Plus, Clock } from 'lucide-react'
import { getToken } from './api'

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001'

const timeAgo = (d) => {
  if (!d) return ''
  const diff = Date.now() - new Date(d).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

export function ProfileReposTab({ username, isMe, onOpenRepo, onCreateRepo }) {
  const [repos, setRepos] = useState([])
  const [loadedUser, setLoadedUser] = useState('')
  const loading = loadedUser !== username

  useEffect(() => {
    let ignore = false
    const token = getToken()
    fetch(`${API}/repos?owner=${encodeURIComponent(username)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
      .then(r => r.json())
      .then(d => {
        if (!ignore) {
          setRepos(Array.isArray(d) ? d : [])
          setLoadedUser(username)
        }
      })
      .catch(() => { if (!ignore) setLoadedUser(username) })
    return () => { ignore = true }
  }, [username])

  if (loading) return <div className="repo-tree-empty">Loading repositories...</div>

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {isMe && onCreateRepo && (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn-post" onClick={onCreateRepo}>
            <Plus size={14} /> New repository
          </button>
        </div>
      )}

      {repos.length === 0 ? (
        <div className="empty-feed">
          <GitBranch size={36} />
          <p>No repositories yet.</p>
        </div>
      ) : (
        <div className="repo-card-grid">
          {repos.map(r => (
            <div
              key={r.id}
              className="repo-card-item"
              onClick={() => onOpenRepo?.(r.owner?.username || username, r.name)}
            >
              <div className="repo-card-head">
                <span className="repo-card-title"><strong>{r.name}</strong></span>
                <span className={`repo-badge-vis ${r.isPrivate ? 'private' : 'public'}`}>
                  {r.isPrivate ? <Lock size={10} /> : <Globe size={10} />}
                  {r.isPrivate ? 'Private' : 'Public'}
                </span>
              </div>
              {r.description && <p className="repo-card-desc">{r.description}</p>}
              <div className="repo-card-meta">
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Star size={13} /> {r.stars || 0}
                </span>
                <span>•</span>
                <span>{r._count?.commits || 1} commits</span>
                <span>•</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Clock size={11} style={{ opacity: 0.6 }} /> {timeAgo(r.updatedAt)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

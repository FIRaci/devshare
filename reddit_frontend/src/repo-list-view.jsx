import React, { useState, useEffect } from 'react';
import { GitBranch, Search, Plus, Star, Globe, Lock, Clock } from 'lucide-react';
import UserAvatar from './UserAvatar';
import { getToken } from './api';

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001';

const timeAgo = (d) => {
  if (!d) return '';
  const diff = Date.now() - new Date(d).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
};

export default function RepoListView({
  onSelectRepo,
  onCreateRepo,
  currentUser
}) {
  const [repos, setRepos] = useState([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all'); // 'all' | 'mine'
  const queryKey = `${search.trim()}|${filter}|${currentUser?.username || ''}`;
  const [loadedKey, setLoadedKey] = useState('');
  const loading = loadedKey !== queryKey;

  useEffect(() => {
    let ignore = false;
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (filter === 'mine' && currentUser?.username) params.set('mine', 'true');

    const token = getToken();
    fetch(`${API}/repos?${params.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
      .then((res) => res.json())
      .then((data) => {
        if (!ignore) {
          setRepos(Array.isArray(data) ? data : []);
          setLoadedKey(queryKey);
        }
      })
      .catch(() => {
        if (!ignore) setLoadedKey(queryKey);
      });

    return () => { ignore = true; };
  }, [search, filter, currentUser, queryKey]);

  return (
    <div className="repo-list-view">
      <div className="repo-list-header">
        <div>
          <h2 style={{ fontSize: 20, fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <GitBranch size={22} color="var(--primary)" />
            Repositories
          </h2>
          <p style={{ fontSize: 13, color: 'var(--text-2)', margin: '4px 0 0' }}>
            Explore open-source source code and projects shared by developers.
          </p>
        </div>

        {currentUser && (
          <button
            type="button"
            className="btn-post"
            onClick={onCreateRepo}
          >
            <Plus size={15} />
            <span>New repository</span>
          </button>
        )}
      </div>

      <div className="repo-list-filter-bar">
        <div className="repo-search-box">
          <Search size={15} color="var(--text-2)" />
          <input
            type="text"
            placeholder="Search repositories by name or description..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {currentUser && (
          <div className="repo-filter-pills">
            <button
              type="button"
              className={`repo-filter-pill ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              All Repos
            </button>
            <button
              type="button"
              className={`repo-filter-pill ${filter === 'mine' ? 'active' : ''}`}
              onClick={() => setFilter('mine')}
            >
              My Repos
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="repo-tree-empty">Loading repositories...</div>
      ) : repos.length === 0 ? (
        <div className="repo-tree-empty">
          No repositories found. {currentUser ? 'Create the first one!' : ''}
        </div>
      ) : (
        <div className="repo-card-grid">
          {repos.map((r) => (
            <div
              key={r.id}
              className="repo-card-item"
              onClick={() => onSelectRepo?.(r.owner?.username, r.name)}
            >
              <div className="repo-card-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  <UserAvatar user={r.owner} size={18} />
                  <span className="repo-card-title">
                    {r.owner?.username} / <strong>{r.name}</strong>
                  </span>
                </div>
                <span className={`repo-badge-vis ${r.isPrivate ? 'private' : 'public'}`}>
                  {r.isPrivate ? <Lock size={10} /> : <Globe size={10} />}
                  {r.isPrivate ? 'Private' : 'Public'}
                </span>
              </div>

              {r.description && (
                <p className="repo-card-desc">{r.description}</p>
              )}

              <div className="repo-card-meta">
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Star size={13} color="var(--text-2)" />
                  <span>{r.stars || 0}</span>
                </div>
                <span>•</span>
                <span>{r._count?.commits || 1} commits</span>
                <span>•</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Clock size={11} style={{ opacity: 0.6 }} />
                  {timeAgo(r.updatedAt)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

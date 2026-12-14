import React, { useState, useEffect, useMemo } from 'react'
import { Hash, Search, FileText, Users, Flame, Clock, X } from 'lucide-react'

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001'

/**
 * Platform Tag Directory letting users discover all available post & community tags and browse tagged posts.
 */
export const TagsDirectoryPage = React.memo(function TagsDirectoryPage({ onSelectTag }) {
  const [tags, setTags] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('')
  const [sortBy, setSortBy] = useState('hot')

  useEffect(() => {
    let active = true
    fetch(`${API}/posts/tags`)
      .then(r => (r.ok ? r.json() : []))
      .then(data => {
        if (active && Array.isArray(data)) setTags(data)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const visibleTags = useMemo(() => {
    const q = filter.trim().toLowerCase().replace(/^#/, '')
    const filtered = q ? tags.filter(t => t.tag.toLowerCase().includes(q)) : [...tags]
    if (sortBy === 'new') {
      return filtered.sort((a, b) => {
        const diff = new Date(b.latestAt || 0).getTime() - new Date(a.latestAt || 0).getTime()
        if (diff !== 0) return diff
        return (b.postCount + b.communityCount) - (a.postCount + a.communityCount)
      })
    }
    return filtered.sort(
      (a, b) => (b.postCount + b.communityCount) - (a.postCount + a.communityCount) || b.postCount - a.postCount
    )
  }, [tags, filter, sortBy])

  return (
    <div className="tags-directory-page">
      <div className="tags-dir-header">
        <div>
          <h2><Hash size={20} style={{ verticalAlign: 'middle', marginRight: 6 }} /> Explore Tags</h2>
          <p>Browse topics attached to articles &amp; communities across DevShare. Click any tag to view its posts.</p>
        </div>
        <div className="tags-dir-controls">
          <div className="tags-dir-search">
            <Search size={15} aria-hidden="true" />
            <input
              type="text"
              aria-label="Filter tags"
              placeholder="Filter tags (e.g. react, typescript, python)..."
              value={filter}
              onChange={e => setFilter(e.target.value)}
              onKeyDown={e => { if (e.key === 'Escape' && filter) setFilter('') }}
            />
            {filter && (
              <button
                type="button"
                className="tags-dir-clear"
                onClick={() => setFilter('')}
                aria-label="Clear tag search"
              >
                <X size={13} />
              </button>
            )}
          </div>
          <div className="tags-dir-sort-pills" role="group" aria-label="Sort tags">
            <button
              type="button"
              aria-pressed={sortBy === 'hot'}
              className={`tags-sort-pill ${sortBy === 'hot' ? 'active' : ''}`}
              onClick={() => setSortBy('hot')}
            >
              <Flame size={13} aria-hidden="true" /> Hot
            </button>
            <button
              type="button"
              aria-pressed={sortBy === 'new'}
              className={`tags-sort-pill ${sortBy === 'new' ? 'active' : ''}`}
              onClick={() => setSortBy('new')}
            >
              <Clock size={13} aria-hidden="true" /> Newest
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="skeleton-list">
          {[1, 2, 3].map(n => <div key={n} className="skeleton" style={{ height: 90 }} />)}
        </div>
      ) : visibleTags.length === 0 ? (
        <div className="empty-feed">
          <Hash size={36} />
          <p>{filter ? `No tags matching "${filter}"` : 'No tags created yet — add tags when creating a post!'}</p>
        </div>
      ) : (
        <div className="tags-dir-grid">
          {visibleTags.map(item => (
            <button
              key={item.tag}
              type="button"
              className="tag-dir-card"
              onClick={() => onSelectTag?.(item.tag)}
            >
              <div className="tag-dir-name">#{item.tag}</div>
              <div className="tag-dir-counts">
                <span><FileText size={12} /> {item.postCount} posts</span>
                {item.communityCount > 0 && (
                  <span><Users size={12} /> {item.communityCount} communities</span>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
})

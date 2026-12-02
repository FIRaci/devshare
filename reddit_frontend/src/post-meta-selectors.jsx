import React from 'react'
import { Lock } from 'lucide-react'

export function PostMetaSelectors({
  availableSubreddits = [],
  subredditId = '',
  onSubredditChange,
  currentSub,
  lockedSubreddit = null
}) {
  if (lockedSubreddit) {
    return (
      <div className="blog-meta-select-bar">
        <span className="blog-picker-label">Publishing to:</span>
        <span className="blog-community-badge locked">
          <Lock size={12} /> d/{lockedSubreddit.name}
        </span>
        <span className="blog-locked-hint">Posting in current community</span>
      </div>
    )
  }

  return (
    <div className="blog-meta-select-bar">
      <label className="blog-community-picker">
        <span className="blog-picker-label">Publishing to:</span>
        <select
          className="blog-community-select"
          value={subredditId}
          onChange={e => onSubredditChange?.(e.target.value)}
          required
        >
          <option value="">Choose a community... *</option>
          {availableSubreddits.map(s => (
            <option key={s.id} value={s.id}>d/{s.name}</option>
          ))}
        </select>
      </label>

      {currentSub && (
        <span className="blog-community-badge">d/{currentSub.name}</span>
      )}
    </div>
  )
}

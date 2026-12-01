import React from 'react'

export function PostMetaSelectors({
  availableSubreddits = [],
  subredditId = '',
  onSubredditChange,
  currentSub
}) {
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

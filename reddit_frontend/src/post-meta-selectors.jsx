import React from 'react'
import { GitBranch } from 'lucide-react'

export function PostMetaSelectors({
  availableSubreddits = [],
  subredditId = '',
  onSubredditChange,
  currentSub,
  repositories = [],
  repositoryId = '',
  onRepositoryChange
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

      {repositories.length > 0 && (
        <label className="blog-community-picker blog-repo-picker">
          <GitBranch size={13} color="var(--primary)" />
          <select
            className="blog-community-select"
            value={repositoryId}
            onChange={e => onRepositoryChange?.(e.target.value)}
            aria-label="Attach Repository"
          >
            <option value="">No repository attached</option>
            {repositories.map(r => (
              <option key={r.id} value={r.id}>
                {r.owner?.username}/{r.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}

import React from 'react';
import { GitBranch, Star, ArrowUpRight } from 'lucide-react';

export default function RepoPostBadge({ repo, onOpenRepo }) {
  if (!repo) return null;

  return (
    <div
      className="repo-post-badge"
      onClick={(e) => {
        e.stopPropagation();
        onOpenRepo?.(repo.owner?.username, repo.name);
      }}
      title={`Open repository ${repo.name}`}
    >
      <div className="repo-badge-left">
        <GitBranch size={16} color="var(--primary)" />
        <span className="repo-badge-title">
          {repo.owner?.username ? `${repo.owner.username}/` : ''}<strong>{repo.name}</strong>
        </span>
      </div>

      {repo.description && (
        <span className="repo-badge-desc">{repo.description}</span>
      )}

      <div className="repo-badge-right">
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--text-2)' }}>
          <Star size={12} />
          <span>{repo.stars || 0}</span>
        </div>
        <ArrowUpRight size={13} color="var(--primary)" />
      </div>
    </div>
  );
}

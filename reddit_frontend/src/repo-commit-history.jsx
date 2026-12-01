import React from 'react';
import { GitCommit, Clock, ArrowRight } from 'lucide-react';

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

export default function RepoCommitHistory({
  commits = [],
  onSelectCommit,
  loading = false
}) {
  if (loading) {
    return <div className="repo-tree-empty">Loading commit history...</div>;
  }

  if (commits.length === 0) {
    return <div className="repo-tree-empty">No commits found for this repository.</div>;
  }

  return (
    <div className="repo-commit-history-view">
      <div className="repo-commit-list">
        {commits.map((c) => (
          <div
            key={c.id || c.hash}
            className="repo-commit-row"
            onClick={() => onSelectCommit?.(c)}
          >
            <div className="repo-commit-icon-col">
              <GitCommit size={16} color="var(--primary)" />
            </div>

            <div className="repo-commit-info-col">
              <div className="repo-commit-msg">{c.message}</div>
              <div className="repo-commit-meta">
                <span className="repo-commit-author">{c.authorName || 'Developer'}</span>
                <span>committed</span>
                <span className="repo-commit-time">
                  <Clock size={11} style={{ opacity: 0.6 }} />
                  {timeAgo(c.createdAt)}
                </span>
              </div>
            </div>

            <div className="repo-commit-actions-col">
              <span className="repo-commit-hash">{c.hash}</span>
              <button
                type="button"
                className="repo-view-diff-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectCommit?.(c);
                }}
                title="View changes and diff"
              >
                <span>View diff</span>
                <ArrowRight size={12} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

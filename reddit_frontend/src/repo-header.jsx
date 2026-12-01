import React from 'react';
import { GitBranch, Star, Code, GitCommit, Lock, Globe, Plus, Upload, Share2, Trash2 } from 'lucide-react';
import UserAvatar from './UserAvatar';

export default function RepoHeader({
  repo,
  activeTab = 'code',
  onTabChange,
  onNewFile,
  onUploadFile,
  onSharePost,
  onDeleteRepo,
  isOwner,
  onStar,
  isStarred = false
}) {
  if (!repo) return null;

  return (
    <div className="repo-header-container">
      <div className="repo-header-top">
        <div className="repo-header-title-row">
          <UserAvatar user={repo.owner} size={24} />
          <span className="repo-header-owner">u/{repo.owner?.username}</span>
          <span className="repo-header-sep">/</span>
          <h2 className="repo-header-name">{repo.name}</h2>
          <span className={`repo-badge-vis ${repo.isPrivate ? 'private' : 'public'}`}>
            {repo.isPrivate ? <Lock size={11} /> : <Globe size={11} />}
            {repo.isPrivate ? 'Private' : 'Public'}
          </span>
        </div>

        <div className="repo-header-actions">
          <button
            type="button"
            className={`repo-action-btn ${isStarred ? 'starred' : ''}`}
            onClick={onStar}
            title={isStarred ? 'Unstar repository' : 'Star repository'}
          >
            <Star size={14} fill={isStarred ? '#F59E0B' : 'none'} color={isStarred ? '#F59E0B' : 'currentColor'} />
            <span>{isStarred ? 'Starred' : 'Star'}</span>
            <span className="repo-action-count">{repo.stars || 0}</span>
          </button>

          {!repo.isPrivate && onSharePost && (
            <button
              type="button"
              className="repo-action-btn"
              onClick={() => onSharePost(repo)}
              title="Share repository as a community post"
            >
              <Share2 size={14} color="var(--primary)" />
              <span>Share to Feed</span>
            </button>
          )}

          {isOwner && activeTab === 'code' && (
            <>
              <label className="repo-action-btn" title="Upload source file from computer" style={{ cursor: 'pointer' }}>
                <Upload size={14} />
                <span>Upload</span>
                <input
                  type="file"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onUploadFile?.(f);
                    e.target.value = '';
                  }}
                />
              </label>

              <button
                type="button"
                className="repo-action-btn primary"
                onClick={onNewFile}
                title="Create new file in repository"
              >
                <Plus size={14} />
                <span>Create file</span>
              </button>
            </>
          )}

          {isOwner && onDeleteRepo && (
            <button
              type="button"
              className="repo-action-btn danger"
              onClick={onDeleteRepo}
              title="Delete repository"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>

      {repo.description && <p className="repo-header-desc">{repo.description}</p>}

      <div className="repo-nav-tabs">
        <button
          type="button"
          className={`repo-nav-tab ${activeTab === 'code' ? 'active' : ''}`}
          onClick={() => onTabChange?.('code')}
        >
          <Code size={15} />
          <span>Code</span>
        </button>

        <button
          type="button"
          className={`repo-nav-tab ${activeTab === 'commits' ? 'active' : ''}`}
          onClick={() => onTabChange?.('commits')}
        >
          <GitCommit size={15} />
          <span>Commits</span>
          {repo._count?.commits > 0 && (
            <span className="repo-tab-badge">{repo._count.commits}</span>
          )}
        </button>

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-2)' }}>
          <GitBranch size={13} />
          <span style={{ fontWeight: 600 }}>main</span>
        </div>
      </div>
    </div>
  );
}

import React from 'react';
import { Folder, FileCode, FileText, ArrowLeft, BookOpen, Clock } from 'lucide-react';
import MarkdownRenderer from './MarkdownRenderer';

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

const getFileIcon = (fileName) => {
  if (fileName.endsWith('.md')) return <FileText size={16} color="var(--primary)" />;
  if (fileName.endsWith('.json') || fileName.endsWith('.yaml') || fileName.endsWith('.yml')) {
    return <FileCode size={16} color="#F59E0B" />;
  }
  return <FileCode size={16} color="var(--text-2)" />;
};

export default function RepoFileTree({
  items = [],
  currentPath = '',
  onNavigateDir,
  onSelectFile,
  readmeContent = null,
  loading = false
}) {
  const pathParts = currentPath ? currentPath.split('/').filter(Boolean) : [];

  const handleBreadcrumbClick = (idx) => {
    if (idx === -1) {
      onNavigateDir?.('');
    } else {
      const nextPath = pathParts.slice(0, idx + 1).join('/');
      onNavigateDir?.(nextPath);
    }
  };

  return (
    <div className="repo-tree-view">
      {/* Breadcrumb Path Bar */}
      <div className="repo-tree-breadcrumb">
        <button
          type="button"
          className="repo-path-btn root"
          onClick={() => handleBreadcrumbClick(-1)}
        >
          root
        </button>
        {pathParts.map((part, idx) => (
          <React.Fragment key={part}>
            <span className="repo-path-sep">/</span>
            <button
              type="button"
              className={`repo-path-btn ${idx === pathParts.length - 1 ? 'active' : ''}`}
              onClick={() => handleBreadcrumbClick(idx)}
            >
              {part}
            </button>
          </React.Fragment>
        ))}

        {currentPath && (
          <button
            type="button"
            className="repo-up-btn"
            onClick={() => {
              const parentPath = pathParts.slice(0, -1).join('/');
              onNavigateDir?.(parentPath);
            }}
            title="Go up to parent directory"
          >
            <ArrowLeft size={13} />
            <span>Up</span>
          </button>
        )}
      </div>

      {/* Directory & File Table */}
      <div className="repo-tree-table">
        {loading ? (
          <div className="repo-tree-empty">Loading directory tree...</div>
        ) : items.length === 0 ? (
          <div className="repo-tree-empty">This directory is empty.</div>
        ) : (
          items.map((item) => (
            <div
              key={item.path}
              className="repo-tree-row"
              onClick={() => {
                if (item.type === 'dir') {
                  onNavigateDir?.(item.path);
                } else {
                  onSelectFile?.(item.path);
                }
              }}
            >
              <div className="repo-row-name">
                {item.type === 'dir' ? (
                  <Folder size={16} color="var(--primary)" fill="rgba(92,124,250,0.15)" />
                ) : (
                  getFileIcon(item.name)
                )}
                <span className={`repo-item-label ${item.type === 'dir' ? 'dir' : 'file'}`}>
                  {item.name}
                </span>
              </div>

              <div className="repo-row-commit" title={item.lastCommit?.message || ''}>
                {item.lastCommit?.message || 'Update file'}
              </div>

              <div className="repo-row-time">
                <Clock size={11} style={{ opacity: 0.6 }} />
                <span>{timeAgo(item.lastCommit?.createdAt)}</span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* README.md Preview Section at root */}
      {!currentPath && readmeContent && (
        <div className="repo-readme-card">
          <div className="repo-readme-head">
            <BookOpen size={16} color="var(--primary)" />
            <span style={{ fontWeight: 700, fontSize: 13 }}>README.md</span>
          </div>
          <div className="repo-readme-body">
            <MarkdownRenderer content={readmeContent} />
          </div>
        </div>
      )}
    </div>
  );
}

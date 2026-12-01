import React from 'react';
import { ArrowLeft, GitCommit, FileDiff } from 'lucide-react';

export default function RepoCommitDiffViewer({ commit, onBack }) {
  if (!commit) return null;

  const changes = Array.isArray(commit.changes) ? commit.changes : [];
  let totalAdditions = 0;
  let totalDeletions = 0;
  changes.forEach((ch) => {
    totalAdditions += ch.additions || 0;
    totalDeletions += ch.deletions || 0;
  });

  return (
    <div className="repo-diff-viewer">
      <div className="repo-diff-header">
        <button
          type="button"
          className="repo-back-btn"
          onClick={onBack}
          title="Back to commit history"
        >
          <ArrowLeft size={14} />
          <span>Commits</span>
        </button>

        <div className="repo-diff-title-block">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <GitCommit size={17} color="var(--primary)" />
            <h3 className="repo-diff-msg">{commit.message}</h3>
          </div>
          <div className="repo-diff-meta">
            <span>Authored by <strong>{commit.authorName}</strong></span>
            <span>•</span>
            <span>Commit <code>{commit.hash}</code></span>
          </div>
        </div>

        <div className="repo-diff-summary-badges">
          <span className="repo-diff-stat add">+{totalAdditions}</span>
          <span className="repo-diff-stat del">-{totalDeletions}</span>
          <span className="repo-diff-files-count">{changes.length} files changed</span>
        </div>
      </div>

      <div className="repo-diff-files-list">
        {changes.map((fileChange, fIdx) => (
          <div key={fIdx} className="repo-file-diff-card">
            <div className="repo-file-diff-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <FileDiff size={15} color="var(--primary)" />
                <span className="repo-diff-filepath">{fileChange.path}</span>
                <span className={`repo-diff-action-tag ${fileChange.type?.toLowerCase() || 'update'}`}>
                  {fileChange.type || 'MODIFY'}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6, fontSize: 12, fontWeight: 700 }}>
                <span style={{ color: '#10B981' }}>+{fileChange.additions || 0}</span>
                <span style={{ color: '#EF4444' }}>-{fileChange.deletions || 0}</span>
              </div>
            </div>

            <div className="repo-diff-body">
              {fileChange.diffLines && fileChange.diffLines.length > 0 ? (
                fileChange.diffLines.map((line, lIdx) => (
                  <div
                    key={lIdx}
                    className={`repo-diff-line ${line.type}`}
                  >
                    <span className="diff-ln old">{line.oldLineNumber || ''}</span>
                    <span className="diff-ln new">{line.newLineNumber || ''}</span>
                    <span className="diff-sign">
                      {line.type === 'add' ? '+' : line.type === 'delete' ? '-' : ' '}
                    </span>
                    <pre className="diff-code">{line.content}</pre>
                  </div>
                ))
              ) : (
                <div style={{ padding: '12px 16px', fontSize: 13, color: 'var(--text-2)' }}>
                  {fileChange.type === 'DELETE' ? 'File was removed.' : 'Binary or summary change.'}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

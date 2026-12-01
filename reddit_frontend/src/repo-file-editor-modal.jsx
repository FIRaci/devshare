import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { X, GitCommit, FileCode } from 'lucide-react';
import toast from 'react-hot-toast';
import { getToken } from './api';

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001';

export default function RepoFileEditorModal({
  isOpen,
  onClose,
  repoOwner,
  repoName,
  initialPath = '',
  initialContent = '',
  isEdit = false,
  onSuccess
}) {
  const [filePath, setFilePath] = useState(initialPath || '');
  const [content, setContent] = useState(initialContent || '');
  const [message, setMessage] = useState(
    isEdit ? `Update ${initialPath}` : (initialPath ? `Create ${initialPath}` : '')
  );
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanPath = filePath.trim().replace(/^\/+/, '');
    if (!cleanPath) return toast.error('File path is required');
    const finalMsg = message.trim() || (isEdit ? `Update ${cleanPath}` : `Create ${cleanPath}`);

    setSubmitting(true);
    const token = getToken();
    try {
      const res = await fetch(`${API}/repos/${repoOwner}/${repoName}/commit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          action: isEdit ? 'UPDATE' : 'CREATE',
          path: cleanPath,
          content,
          message: finalMsg
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Commit failed');

      toast.success(isEdit ? 'Changes committed!' : `Created ${cleanPath}!`);
      onSuccess?.(cleanPath, data);
      onClose();
    } catch (err) {
      toast.error(err.message || 'Failed to commit');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      className="modal-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className="modal modal-wide modal-repo-editor"
        initial={{ scale: 0.96, opacity: 0, y: 10 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.96, opacity: 0, y: 10 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FileCode size={18} color="var(--primary)" />
            <h3>{isEdit ? `Editing ${initialPath}` : 'Create new file'}</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-post-form">
          <div className="modal-body modal-scroll-area">
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 5 }}>
                File path <span style={{ color: 'var(--primary)' }}>*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. src/index.ts or docs/guide.md"
                value={filePath}
                onChange={(e) => {
                  setFilePath(e.target.value);
                  if (!isEdit && (!message || message.startsWith('Create '))) {
                    setMessage(`Create ${e.target.value.trim()}`);
                  }
                }}
                disabled={isEdit}
                required
              />
            </div>

            <div style={{ flex: 1, minHeight: 220, display: 'flex', flexDirection: 'column' }}>
              <label style={{ fontSize: 12, fontWeight: 700, marginBottom: 5 }}>
                File content
              </label>
              <textarea
                className="repo-editor-textarea"
                placeholder="Write your code or document text here..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={12}
                style={{ flex: 1, resize: 'vertical' }}
              />
            </div>

            {/* Commit Form Section */}
            <div className="repo-commit-box">
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13, marginBottom: 8 }}>
                <GitCommit size={16} color="var(--primary)" />
                <span>Commit changes</span>
              </div>
              <input
                type="text"
                placeholder="Commit message summary (e.g. Add user authentication helper)... *"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn-cancel" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn-post"
              disabled={submitting || !filePath.trim() || !message.trim()}
            >
              {submitting ? 'Committing...' : 'Commit changes'}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

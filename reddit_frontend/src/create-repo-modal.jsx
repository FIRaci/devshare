import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { X, GitBranch, Lock, Globe, FileText } from 'lucide-react';
import toast from 'react-hot-toast';
import { getToken } from './api';

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001';

export default function CreateRepoModal({ isOpen, onClose, onSuccess }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [initReadme, setInitReadme] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return toast.error('Repository name is required');

    setSubmitting(true);
    const token = getToken();
    try {
      const res = await fetch(`${API}/repos`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          isPrivate,
          initReadme
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create repository');

      toast.success(`Repository ${data.name} created!`);
      setName('');
      setDescription('');
      onSuccess?.(data);
      onClose();
    } catch (err) {
      toast.error(err.message || 'Creation failed');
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
        className="modal modal-repo-create"
        initial={{ scale: 0.95, opacity: 0, y: 10 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0, y: 10 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <GitBranch size={18} color="var(--primary)" />
            <h3>Create a new repository</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-post-form">
          <div className="modal-body" style={{ gap: 14 }}>
            <p style={{ fontSize: 13, color: 'var(--text-2)', lineHeight: 1.5 }}>
              A repository contains all project files, including the revision history and commit logs.
            </p>

            <div>
              <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 5 }}>
                Repository name <span style={{ color: 'var(--primary)' }}>*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. awesome-devtools"
                value={name}
                onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9-_.]/g, '-'))}
                required
                maxLength={80}
              />
              <span className="input-hint">Use lowercase letters, numbers, hyphens, and periods.</span>
            </div>

            <div>
              <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 5 }}>
                Description <span style={{ fontSize: 11, color: 'var(--text-2)', fontWeight: 400 }}>(optional)</span>
              </label>
              <input
                type="text"
                placeholder="Short description of your project..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={240}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px', background: 'var(--surface-2)', borderRadius: 8, border: '1px solid var(--border)' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
                <input
                  type="radio"
                  name="visibility"
                  checked={!isPrivate}
                  onChange={() => setIsPrivate(false)}
                />
                <Globe size={16} color="var(--primary)" />
                <div>
                  <div>Public</div>
                  <div style={{ fontSize: 11, color: 'var(--text-2)', fontWeight: 400 }}>Anyone on DevShare can see this repository.</div>
                </div>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 13, fontWeight: 600, borderTop: '1px solid var(--border)', paddingTop: 8 }}>
                <input
                  type="radio"
                  name="visibility"
                  checked={isPrivate}
                  onChange={() => setIsPrivate(true)}
                />
                <Lock size={16} color="var(--text-2)" />
                <div>
                  <div>Private</div>
                  <div style={{ fontSize: 11, color: 'var(--text-2)', fontWeight: 400 }}>Only you can view and commit to this repository.</div>
                </div>
              </label>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={initReadme}
                onChange={(e) => setInitReadme(e.target.checked)}
              />
              <FileText size={15} color="var(--primary)" />
              <span>Initialize this repository with a README</span>
            </label>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn-cancel" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-post" disabled={submitting || !name.trim()}>
              {submitting ? 'Creating...' : 'Create repository'}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

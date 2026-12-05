import React, { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { X } from 'lucide-react'
import toast from 'react-hot-toast'
import { getToken } from './api'
import { COMMUNITY_CATEGORY_LIST } from './community-categories'
import { PostTagInput } from './post-tag-input'

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001'
const bearer = () => getToken() ? { Authorization: `Bearer ${getToken()}` } : {}

const DEFAULT_TAG_SUGGESTIONS = ['react', 'typescript', 'backend', 'ai', 'devops', 'opensource']

const CreateCommunityModal = React.memo(function CreateCommunityModal({ onClose, onSuccess }) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('general')
  const [tags, setTags] = useState([])
  const [requirePostApproval, setRequirePostApproval] = useState(false)
  const [isPrivate, setIsPrivate] = useState(false)
  const [selectiveJoin, setSelectiveJoin] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const submitSub = async (e) => {
    e.preventDefault()
    const cleanName = name.trim().replace(/\s/g, '_')
    if (!cleanName || cleanName.length < 3) {
      toast.error('Community name must be at least 3 characters')
      return
    }
    if (submitting) return
    setSubmitting(true)
    const tId = toast.loading('Creating community...')

    try {
      const res = await fetch(`${API}/subreddits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...bearer() },
        body: JSON.stringify({
          name: cleanName,
          description: description.trim(),
          category,
          tags,
          requirePostApproval,
          isPrivate,
          joinPolicy: selectiveJoin ? 'APPROVAL_REQUIRED' : 'OPEN'
        })
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error ?? 'Failed to create community', { id: tId })
        return
      }
      toast.success(`d/${cleanName} created!`, { id: tId })
      onSuccess?.(data, cleanName)
      onClose()
    } catch {
      toast.error('Failed to connect to server', { id: tId })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <motion.div
      className="modal-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
      onClick={onClose}
    >
      <motion.div
        className="modal"
        initial={{ scale: 0.96, opacity: 0, y: 6 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.96, opacity: 0, y: 6 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h3>Create Community</h3>
          <button type="button" onClick={onClose} aria-label="Close dialog">
            <X size={18} />
          </button>
        </div>
        <form onSubmit={submitSub} className="modal-post-form">
          <div className="modal-body" style={{ gap: 12 }}>
            <div className="prefix-input">
              <span>d/</span>
              <input
                type="text"
                placeholder="community_name"
                value={name}
                onChange={(e) => setName(e.target.value.replace(/\s/g, '_'))}
                required
                minLength={3}
                maxLength={21}
                autoFocus
              />
            </div>
            <small className="input-hint">{name.length}/21 · Creates route /d/{name || 'community_name'}</small>

            <label className="settings-field-label" style={{ marginBottom: 0 }}>
              Category
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                style={{ marginTop: 4 }}
              >
                {COMMUNITY_CATEGORY_LIST.map(c => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </label>

            <textarea
              placeholder="Description (optional)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={300}
            />

            <label className="report-check-item" style={{ padding: '9px 12px' }}>
              <input
                type="checkbox"
                checked={requirePostApproval}
                onChange={(e) => setRequirePostApproval(e.target.checked)}
              />
              <span>Require manual moderator approval before member posts publish</span>
            </label>

            <label className="report-check-item" style={{ padding: '9px 12px' }}>
              <input
                type="checkbox"
                checked={isPrivate}
                onChange={(e) => setIsPrivate(e.target.checked)}
              />
              <span>Hidden / Private community (hidden from non-members)</span>
            </label>

            <label className="report-check-item" style={{ padding: '9px 12px' }}>
              <input
                type="checkbox"
                checked={selectiveJoin}
                onChange={(e) => setSelectiveJoin(e.target.checked)}
              />
              <span>Selective recruitment (applicants require moderator approval to join)</span>
            </label>

            <PostTagInput
              tags={tags}
              onChange={setTags}
              suggestions={DEFAULT_TAG_SUGGESTIONS}
              label="Community Tags (optional)"
              placeholder="Type a topic tag (e.g. react, cloud) & Enter"
            />
          </div>
          <div className="modal-footer">
            <button type="button" className="btn-outline" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-post" disabled={submitting || name.trim().length < 3}>
              {submitting ? 'Creating...' : 'Create Community'}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  )
})

export default CreateCommunityModal

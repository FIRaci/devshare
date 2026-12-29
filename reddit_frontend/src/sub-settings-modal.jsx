import React, { useState, useEffect, useRef, useCallback } from 'react'
import { motion } from 'framer-motion'
import { Settings as SettingsIcon, X, Edit3, Users, Shield, Crown, ClipboardCheck, Scale, UserPlus } from 'lucide-react'
import toast from 'react-hot-toast'
import UserAvatar from './UserAvatar'
import { getToken } from './api'
import { COMMUNITY_CATEGORY_LIST } from './community-categories'
import { PostTagInput } from './post-tag-input'
import { SubApprovalsPane } from './sub-approvals-pane'
import { SubMembersPane } from './sub-members-pane'
import { SubRecruitmentPane } from './sub-recruitment-pane'
import { SubApplicationsPane } from './sub-applications-pane'

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001'
const bearer = () => getToken() ? { Authorization: `Bearer ${getToken()}` } : {}

/**
 * Isolated Subreddit Settings Modal.
 * Localizes tab switching, moderator adding/removal, description, category & tags edits.
 */
const SubSettingsModal = React.memo(function SubSettingsModal({
  subredditName,
  user,
  subreddits = [],
  initialTab = 'info',
  onClose,
  onSaved,
  onViewPost
}) {
  const [tab, setTab] = useState(initialTab)
  const [desc, setDesc] = useState('')
  const [category, setCategory] = useState('general')
  const [tags, setTags] = useState([])
  const [requirePostApproval, setRequirePostApproval] = useState(false)
  const [members, setMembers] = useState([])
  const [pendingPosts, setPendingPosts] = useState([])
  const [pendingApps, setPendingApps] = useState([])
  const [loadingPending, setLoadingPending] = useState(false)
  const [loadingApps, setLoadingApps] = useState(false)
  const [busyPostId, setBusyPostId] = useState('')
  const [busyAppId, setBusyAppId] = useState('')
  const [saving, setSaving] = useState(false)
  const modAddRef = useRef(null)

  const currentSub = subreddits.find((s) => s.name === subredditName)
  const isOwnerOrAdmin =
    user?.role === 'ADMIN' ||
    currentSub?.creator?.id === user?.id ||
    currentSub?.creatorId === user?.id
  const isSubAdmin = Boolean(
    isOwnerOrAdmin || currentSub?.moderators?.some((m) => m.id === user?.id)
  )

  useEffect(() => {
    setTab(initialTab || (isOwnerOrAdmin ? 'info' : 'approvals'))
  }, [initialTab, isOwnerOrAdmin])

  const fetchPendingPosts = useCallback(async () => {
    if (!isSubAdmin) return
    setLoadingPending(true)
    try {
      const res = await fetch(`${API}/subreddits/${subredditName}/pending-posts`, {
        headers: { ...bearer() }
      })
      if (res.ok) setPendingPosts(await res.json())
    } catch {
      // Ignored
    } finally {
      setLoadingPending(false)
    }
  }, [subredditName, isSubAdmin])

  const fetchPendingApps = useCallback(async () => {
    if (!isSubAdmin) return
    setLoadingApps(true)
    try {
      const res = await fetch(`${API}/subreddits/${subredditName}/join-requests`, {
        headers: { ...bearer() }
      })
      if (res.ok) setPendingApps(await res.json())
    } catch {
      // Ignored
    } finally {
      setLoadingApps(false)
    }
  }, [subredditName, isSubAdmin])

  // Fetch initial subreddit details & member roster
  const fetchMembers = useCallback(async () => {
    try {
      const res = await fetch(`${API}/subreddits/${subredditName}/members`, {
        headers: { ...bearer() }
      })
      if (res.ok) {
        const data = await res.json()
        setMembers(data)
      }
    } catch {
      // Ignored
    }
  }, [subredditName])

  useEffect(() => {
    if (currentSub) {
      setDesc(currentSub.description || '')
      setCategory(currentSub.category || 'general')
      setTags(Array.isArray(currentSub.tags) ? currentSub.tags : [])
      setRequirePostApproval(Boolean(currentSub.requirePostApproval))
    }
    fetchMembers()
    fetchPendingPosts()
    fetchPendingApps()
  }, [currentSub, fetchMembers, fetchPendingPosts, fetchPendingApps])

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const handleSaveDescription = async () => {
    setSaving(true)
    const tid = toast.loading('Saving...')
    try {
      const r = await fetch(`${API}/subreddits/${subredditName}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...bearer() },
        body: JSON.stringify({
          description: desc,
          category,
          tags,
          requirePostApproval,
          ...(currentSub?.updatedAt ? { expectedUpdatedAt: currentSub.updatedAt } : {}),
        })
      })
      const d = await r.json().catch(() => ({}))
      if (r.status === 404 || r.status === 409) {
        toast.error(d.error || (r.status === 404 ? 'This community was deleted' : 'Settings were updated elsewhere. Refreshing...'), { id: tid })
        onSaved?.()
        onClose()
        return
      }
      if (r.ok) {
        toast.success('Saved!', { id: tid })
        onSaved?.()
        onClose()
      } else {
        throw new Error(d.error || 'Failed to save')
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to save', { id: tid })
    } finally {
      setSaving(false)
    }
  }

  const handleModeratePost = async (postId, action) => {
    setBusyPostId(postId)
    const tid = toast.loading(action === 'APPROVE' ? 'Approving post...' : 'Declining post...')
    try {
      const res = await fetch(`${API}/subreddits/${subredditName}/posts/${postId}/moderate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...bearer() },
        body: JSON.stringify({ action })
      })
      const d = await res.json().catch(() => ({}))
      if (res.status === 404 || res.status === 409) {
        toast(d.error || 'Post was already handled or deleted', { id: tid })
        setPendingPosts((prev) => prev.filter((p) => p.id !== postId))
        onSaved?.()
        return
      }
      if (!res.ok) throw new Error(d.error || 'Action failed')
      toast.success(action === 'APPROVE' ? 'Post approved & published!' : 'Post rejected', { id: tid })
      setPendingPosts((prev) => prev.filter((p) => p.id !== postId))
      onSaved?.()
    } catch (e) {
      toast.error(e.message || 'Failed to moderate post', { id: tid })
    } finally {
      setBusyPostId('')
    }
  }

  const handleSaveRecruitment = async (payload) => {
    setSaving(true)
    const tid = toast.loading('Saving rules & policy...')
    try {
      const r = await fetch(`${API}/subreddits/${subredditName}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...bearer() },
        body: JSON.stringify({
          ...payload,
          ...(currentSub?.updatedAt ? { expectedUpdatedAt: currentSub.updatedAt } : {}),
        })
      })
      const d = await r.json().catch(() => ({}))
      if (r.status === 404 || r.status === 409) {
        toast.error(d.error || (r.status === 404 ? 'This community was deleted' : 'Settings were updated elsewhere. Refreshing...'), { id: tid })
        onSaved?.()
        onClose()
        return
      }
      if (!r.ok) throw new Error(d.error || 'Failed to save rules & policy')
      toast.success('Rules & recruitment settings saved!', { id: tid })
      onSaved?.()
      onClose()
    } catch (err) {
      toast.error(err?.message || 'Failed to save rules & policy', { id: tid })
    } finally {
      setSaving(false)
    }
  }

  const handleReviewApplication = async (requestId, action) => {
    setBusyAppId(requestId)
    const tid = toast.loading(action === 'APPROVE' ? 'Approving applicant...' : 'Declining applicant...')
    try {
      const r = await fetch(`${API}/subreddits/${subredditName}/join-requests/${requestId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...bearer() },
        body: JSON.stringify({ action })
      })
      const d = await r.json().catch(() => ({}))
      if (r.status === 404 || r.status === 409) {
        toast(d.error || 'Application was already handled or withdrawn', { id: tid })
        setPendingApps((prev) => prev.filter((a) => a.id !== requestId))
        fetchMembers()
        onSaved?.()
        return
      }
      if (!r.ok) throw new Error(d.error || 'Action failed')
      toast.success(action === 'APPROVE' ? 'Applicant approved!' : 'Application declined', { id: tid })
      setPendingApps((prev) => prev.filter((a) => a.id !== requestId))
      fetchMembers()
      onSaved?.()
    } catch (e) {
      toast.error(e.message || 'Failed', { id: tid })
    } finally {
      setBusyAppId('')
    }
  }

  const handleAddModerator = async () => {
    const inp = modAddRef.current
    if (!inp) return
    const uid = inp.value.trim()
    if (!uid) return
    const tid = toast.loading('Adding moderator...')
    try {
      const r = await fetch(`${API}/subreddits/${subredditName}/moderators`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...bearer() },
        body: JSON.stringify({ userId: uid })
      })
      const d = await r.json()
      if (r.ok) {
        toast.success(d.message || 'Moderator added', { id: tid })
        inp.value = ''
        fetchMembers()
      } else {
        toast.error(d.error || 'Failed to add moderator', { id: tid })
      }
    } catch {
      toast.error('Failed to add moderator', { id: tid })
    }
  }

  const handleRemoveModerator = async (memberId) => {
    const tid = toast.loading('Removing...')
    try {
      const r = await fetch(`${API}/subreddits/${subredditName}/moderators/${memberId}`, {
        method: 'DELETE',
        headers: { ...bearer() }
      })
      if (r.ok) {
        toast.success('Removed', { id: tid })
        fetchMembers()
      } else {
        throw new Error()
      }
    } catch {
      toast.error('Failed to remove moderator', { id: tid })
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
        className="modal modal-settings"
        initial={{ scale: 0.96, opacity: 0, y: 6 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.96, opacity: 0, y: 6 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h3>
            <SettingsIcon size={16} style={{ marginRight: 6, display: 'inline', verticalAlign: 'text-bottom' }} />
            d/{subredditName} Settings
          </h3>
          <button type="button" onClick={onClose} aria-label="Close settings">
            <X size={18} />
          </button>
        </div>

        <div className="settings-modal-body">
          {/* Settings Left Tabs */}
          <div className="settings-tabs">
            {[
              ...(isOwnerOrAdmin ? [{ id: 'info', label: 'Info', icon: <Edit3 size={14} /> }] : []),
              ...(isOwnerOrAdmin ? [{ id: 'recruitment', label: 'Rules & Join', icon: <Scale size={14} /> }] : []),
              ...(isSubAdmin ? [{ id: 'approvals', label: 'Approvals', icon: <ClipboardCheck size={14} />, badge: pendingPosts.length }] : []),
              ...(isSubAdmin ? [{ id: 'applications', label: 'Requests', icon: <UserPlus size={14} />, badge: pendingApps.length }] : []),
              { id: 'members', label: 'Members', icon: <Users size={14} /> },
              { id: 'moderators', label: 'Moderators', icon: <Shield size={14} /> }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`settings-tab ${tab === t.id ? 'active' : ''}`}
              >
                {t.icon}
                <span style={{ flex: 1 }}>{t.label}</span>
                {t.badge > 0 && <span className="settings-tab-badge">{t.badge}</span>}
              </button>
            ))}
          </div>

          {/* Settings Right Tab Pane */}
          <div className="settings-pane">
            {tab === 'info' && isOwnerOrAdmin && (
              <div className="settings-pane-inner">
                <div className="settings-pane-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div>
                    <label className="settings-field-label">Category</label>
                    <select value={category} onChange={(e) => setCategory(e.target.value)}>
                      {COMMUNITY_CATEGORY_LIST.map((c) => (
                        <option key={c.id} value={c.id}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="settings-field-label">Description</label>
                    <textarea
                      value={desc}
                      onChange={(e) => setDesc(e.target.value)}
                      rows={3}
                      maxLength={500}
                      placeholder="Describe your community rules, mission, and topics..."
                    />
                  </div>
                  <div className="settings-approval-card">
                    <div className="settings-approval-head">
                      <div>
                        <div className="settings-approval-title">Post Approval Mode</div>
                        <div className="settings-approval-desc">
                          {requirePostApproval
                            ? 'Manual review: member posts require moderator approval.'
                            : 'Auto-approve: member posts publish immediately.'}
                        </div>
                      </div>
                      {isSubAdmin && (
                        <button
                          type="button"
                          className="btn-outline settings-open-queue-btn"
                          onClick={() => setTab('approvals')}
                        >
                          <ClipboardCheck size={13} /> Queue ({pendingPosts.length})
                        </button>
                      )}
                    </div>
                    <div className="settings-approval-options">
                      <label className={`settings-approval-opt ${!requirePostApproval ? 'active' : ''}`}>
                        <input
                          type="radio"
                          name="approvalMode"
                          checked={!requirePostApproval}
                          onChange={() => setRequirePostApproval(false)}
                        />
                        <span>Auto-approve posts</span>
                      </label>
                      <label className={`settings-approval-opt ${requirePostApproval ? 'active' : ''}`}>
                        <input
                          type="radio"
                          name="approvalMode"
                          checked={requirePostApproval}
                          onChange={() => setRequirePostApproval(true)}
                        />
                        <span>Manual review required</span>
                      </label>
                    </div>
                  </div>
                  <PostTagInput
                    tags={tags}
                    onChange={setTags}
                    suggestions={['react', 'typescript', 'backend', 'ai', 'devops', 'opensource']}
                    label="Community Tags"
                    placeholder="Add tag & press Enter..."
                  />
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn-outline" onClick={onClose}>
                    Cancel
                  </button>
                  <button type="button" className="btn-post" disabled={saving} onClick={handleSaveDescription}>
                    {saving ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            )}

            {tab === 'approvals' && isSubAdmin && (
              <SubApprovalsPane
                pendingPosts={pendingPosts}
                requirePostApproval={requirePostApproval}
                busyPostId={busyPostId}
                loading={loadingPending}
                onModeratePost={handleModeratePost}
                onViewPost={onViewPost && ((post) => { onClose(); onViewPost(post) })}
              />
            )}

            {tab === 'recruitment' && isOwnerOrAdmin && (
              <SubRecruitmentPane
                initialIsPrivate={currentSub?.isPrivate}
                initialJoinPolicy={currentSub?.joinPolicy}
                initialRules={currentSub?.rules}
                initialQuestions={currentSub?.joinQuestions}
                pendingAppsCount={pendingApps.length}
                saving={saving}
                onOpenApplications={() => setTab('applications')}
                onSave={handleSaveRecruitment}
                onCancel={onClose}
              />
            )}

            {tab === 'applications' && isSubAdmin && (
              <SubApplicationsPane
                applications={pendingApps}
                joinPolicy={currentSub?.joinPolicy}
                busyId={busyAppId}
                loading={loadingApps}
                onReview={handleReviewApplication}
              />
            )}

            {tab === 'members' && (
              <SubMembersPane
                subredditName={subredditName}
                members={members}
                currentUser={user}
                isOwnerOrAdmin={isOwnerOrAdmin}
                isSubAdmin={isSubAdmin}
                onChanged={() => {
                  fetchMembers()
                  onSaved?.()
                }}
              />
            )}

            {tab === 'moderators' && (
              <div className="settings-pane-scroll">
                <h4 className="settings-pane-title">Moderators</h4>
                {members
                  .filter((m) => m.role === 'OWNER' || m.role === 'MODERATOR')
                  .map((m) => (
                    <div key={m.id} className="settings-member-row">
                      <UserAvatar user={m} size={28} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ fontSize: 13, fontWeight: 600 }}>u/{m.username}</span>
                        <span style={{ fontSize: 11, color: 'var(--text-2)', marginLeft: 6 }}>
                          {m.role === 'OWNER' ? (
                            <>
                              <Crown size={11} style={{ color: '#f59e0b', display: 'inline', marginRight: 3 }} />
                              Owner
                            </>
                          ) : (
                            'Moderator'
                          )}
                        </span>
                      </div>
                      {m.role === 'MODERATOR' && isOwnerOrAdmin && (
                        <button
                          type="button"
                          className="btn-outline"
                          style={{ padding: '4px 10px', fontSize: 11, color: 'var(--red)' }}
                          onClick={() => handleRemoveModerator(m.id)}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}

                {isOwnerOrAdmin && (
                  <div style={{ marginTop: 18 }}>
                    <p style={{ fontSize: 12, color: 'var(--text-2)', marginBottom: 8 }}>
                      Add a moderator by user ID:
                    </p>
                    <div className="settings-add-mod-row">
                      <input
                        ref={modAddRef}
                        placeholder="User ID..."
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            handleAddModerator()
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="btn-post"
                        style={{ padding: '8px 14px', fontSize: 12.5, flexShrink: 0 }}
                        onClick={handleAddModerator}
                      >
                        Add
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  )
})

export default SubSettingsModal

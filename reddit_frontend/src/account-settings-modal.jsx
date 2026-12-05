import React, { useState, useEffect, useCallback } from 'react'
import { motion } from 'framer-motion'
import {
  Settings as SettingsIcon,
  X,
  User,
  Shield,
  Sliders,
  AlertTriangle,
  Upload,
  Check,
  Sun,
  Moon,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from './AuthContext'
import { getToken } from './api'
import { AccountSecurityPane, AccountDangerPane } from './account-security-pane'

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001'
const bearer = () => (getToken() ? { Authorization: `Bearer ${getToken()}` } : {})
const bearerJson = () => ({ 'Content-Type': 'application/json', ...bearer() })

const AVATAR_COLORS = [
  '#5C7CFA', '#7950F2', '#F06595', '#FF6B6B', '#FCC419',
  '#51CF66', '#20C997', '#15AABF', '#339AF0', '#F76707',
]

const AccountSettingsModal = React.memo(function AccountSettingsModal({
  isDark = false,
  onToggleTheme,
  onClose,
  onSaved,
}) {
  const { user, updateUser, logout } = useAuth()
  const [tab, setTab] = useState('profile')
  const [account, setAccount] = useState(user)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)

  const [username, setUsername] = useState(user?.username || '')
  const [bio, setBio] = useState(user?.bio || '')
  const [avatarColor, setAvatarColor] = useState(user?.avatarColor || '#5C7CFA')
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '')
  const [bannerUrl, setBannerUrl] = useState(user?.bannerUrl || '')

  const [defaultFeedSort, setDefaultFeedSort] = useState(user?.defaultFeedSort || 'new')
  const [notifyComments, setNotifyComments] = useState(user?.notifyComments !== false)
  const [notifyUpvotes, setNotifyUpvotes] = useState(user?.notifyUpvotes !== false)
  const [notifyPosts, setNotifyPosts] = useState(user?.notifyPosts !== false)
  const [showOnlineStats, setShowOnlineStats] = useState(user?.showOnlineStats !== false)

  const loadAccount = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`${API}/auth/account`, { headers: bearer() })
      if (res.ok) {
        const d = await res.json()
        setAccount(d)
        setUsername(d.username || '')
        setBio(d.bio || '')
        setAvatarColor(d.avatarColor || '#5C7CFA')
        setAvatarUrl(d.avatarUrl || '')
        setBannerUrl(d.bannerUrl || '')
        setDefaultFeedSort(d.defaultFeedSort || 'new')
        setNotifyComments(d.notifyComments !== false)
        setNotifyUpvotes(d.notifyUpvotes !== false)
        setNotifyPosts(d.notifyPosts !== false)
        setShowOnlineStats(d.showOnlineStats !== false)
      }
    } catch {
      // Fallback to context user
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAccount()
  }, [loadAccount])

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const patchAccount = async (payload, successMsg = 'Settings saved!') => {
    setSaving(true)
    const tid = toast.loading('Saving...')
    try {
      const res = await fetch(`${API}/auth/account`, {
        method: 'PATCH',
        headers: bearerJson(),
        body: JSON.stringify(payload),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error || 'Failed to save')
      setAccount(d)
      updateUser(d)
      toast.success(successMsg, { id: tid })
      onSaved?.(d)
      return d
    } catch (err) {
      toast.error(err.message || 'Save failed', { id: tid })
      return null
    } finally {
      setSaving(false)
    }
  }

  const handleUpload = async (e, target) => {
    const file = e.target.files?.[0]
    if (!file) return
    const fd = new FormData()
    fd.append('file', file)
    setUploading(true)
    const tid = toast.loading('Uploading image...')
    try {
      const res = await fetch(`${API}/upload`, { method: 'POST', headers: bearer(), body: fd })
      const d = await res.json()
      if (!res.ok || !d.url) throw new Error()
      if (target === 'avatar') setAvatarUrl(d.url)
      else setBannerUrl(d.url)
      toast.success('Uploaded!', { id: tid })
    } catch {
      toast.error('Upload failed', { id: tid })
    } finally {
      setUploading(false)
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
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <SettingsIcon size={16} />
            Account Settings
          </h3>
          <button type="button" onClick={onClose} aria-label="Close account settings">
            <X size={18} />
          </button>
        </div>

        <div className="settings-modal-body">
          <div className="settings-tabs">
            {[
              { id: 'profile', label: 'Profile', icon: <User size={14} /> },
              { id: 'security', label: 'Security', icon: <Shield size={14} /> },
              { id: 'preferences', label: 'Preferences', icon: <Sliders size={14} /> },
              { id: 'danger', label: 'Account', icon: <AlertTriangle size={14} /> },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`settings-tab ${tab === t.id ? 'active' : ''}`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          <div className="settings-pane">
            {tab === 'profile' && (
              <div className="settings-pane-inner">
                <div className="settings-pane-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div>
                    <label className="settings-field-label">Username</label>
                    <input
                      type="text"
                      minLength={3}
                      maxLength={20}
                      value={username}
                      onChange={(e) => setUsername(e.target.value.replace(/\s/g, '_'))}
                    />
                  </div>
                  <div>
                    <label className="settings-field-label">Bio ({bio.length}/1000)</label>
                    <textarea
                      rows={3}
                      maxLength={1000}
                      placeholder="Write a short developer bio..."
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                    />
                  </div>
                  <div className="account-card-box">
                    <div className="account-card-title">Avatar &amp; Color</div>
                    <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                      <div
                        className="avatar-preview"
                        style={{
                          marginTop: 0,
                          width: 54,
                          height: 54,
                          borderRadius: '50%',
                          background: avatarUrl ? `url(${avatarUrl}) center/cover no-repeat` : avatarColor,
                        }}
                      >
                        {!avatarUrl && (username?.[0]?.toUpperCase() || 'U')}
                      </div>
                      <div style={{ flex: 1, minWidth: 180 }}>
                        <div className="color-picker-row" style={{ marginBottom: 8 }}>
                          {AVATAR_COLORS.map((c) => (
                            <button
                              key={c}
                              type="button"
                              className={`color-swatch ${avatarColor === c ? 'selected' : ''}`}
                              style={{ background: c }}
                              onClick={() => setAvatarColor(c)}
                            >
                              {avatarColor === c && <Check size={12} color="#fff" strokeWidth={3} />}
                            </button>
                          ))}
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <label className="btn-outline" style={{ padding: '5px 10px', fontSize: 12, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <Upload size={13} /> {uploading ? 'Uploading...' : 'Upload Avatar'}
                            <input type="file" hidden accept="image/*" onChange={(e) => handleUpload(e, 'avatar')} disabled={uploading} />
                          </label>
                          {avatarUrl && (
                            <button type="button" className="btn-outline" style={{ padding: '5px 10px', fontSize: 12, color: 'var(--red)' }} onClick={() => setAvatarUrl('')}>
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="account-card-box">
                    <div className="account-card-title">Profile Banner</div>
                    <div
                      style={{
                        height: 82,
                        borderRadius: 10,
                        border: '1px solid var(--border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        background: bannerUrl ? `url(${bannerUrl}) center/cover no-repeat` : 'var(--surface)',
                      }}
                    >
                      <label className="btn-outline" style={{ padding: '5px 11px', fontSize: 12, cursor: 'pointer', background: 'var(--surface)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <Upload size={13} /> {bannerUrl ? 'Change Banner' : 'Upload Banner'}
                        <input type="file" hidden accept="image/*" onChange={(e) => handleUpload(e, 'banner')} disabled={uploading} />
                      </label>
                      {bannerUrl && (
                        <button type="button" className="btn-outline" style={{ padding: '5px 11px', fontSize: 12, background: 'var(--surface)', color: 'var(--red)' }} onClick={() => setBannerUrl('')}>
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
                  <button
                    type="button"
                    className="btn-post"
                    disabled={saving || username.trim().length < 3}
                    onClick={() => patchAccount({ username: username.trim(), bio, avatarColor, avatarUrl, bannerUrl }, 'Profile updated!')}
                  >
                    {saving ? 'Saving...' : 'Save Profile'}
                  </button>
                </div>
              </div>
            )}

            {tab === 'security' && !loading && (
              <AccountSecurityPane
                account={account}
                onEmailSaved={(p) => patchAccount(p, 'Email updated!')}
              />
            )}

            {tab === 'preferences' && (
              <div className="settings-pane-inner">
                <div className="settings-pane-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="account-card-box">
                    <div className="account-card-title">Appearance</div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: 13, color: 'var(--text-2)' }}>
                        Current theme: <strong>{isDark ? 'Dark Mode' : 'Light Mode'}</strong>
                      </span>
                      <button type="button" className="btn-outline" style={{ padding: '6px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }} onClick={onToggleTheme}>
                        {isDark ? <Sun size={14} /> : <Moon size={14} />}
                        Switch to {isDark ? 'Light' : 'Dark'}
                      </button>
                    </div>
                  </div>

                  <div className="account-card-box">
                    <div className="account-card-title">Default Feed Sort</div>
                    <div className="settings-approval-options" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                      {[
                        { id: 'hot', label: 'Hot' },
                        { id: 'new', label: 'New' },
                        { id: 'top', label: 'Top' },
                      ].map((opt) => (
                        <label key={opt.id} className={`settings-approval-opt ${defaultFeedSort === opt.id ? 'active' : ''}`}>
                          <input
                            type="radio"
                            name="defaultFeedSort"
                            checked={defaultFeedSort === opt.id}
                            onChange={() => setDefaultFeedSort(opt.id)}
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="account-card-box">
                    <div className="account-card-title">Notifications &amp; Privacy</div>
                    <label className={`report-check-item ${notifyComments ? 'checked' : ''}`}>
                      <input type="checkbox" checked={notifyComments} onChange={(e) => setNotifyComments(e.target.checked)} />
                      <span>Notify me on new comments &amp; replies</span>
                    </label>
                    <label className={`report-check-item ${notifyUpvotes ? 'checked' : ''}`}>
                      <input type="checkbox" checked={notifyUpvotes} onChange={(e) => setNotifyUpvotes(e.target.checked)} />
                      <span>Notify me when someone upvotes my posts</span>
                    </label>
                    <label className={`report-check-item ${notifyPosts ? 'checked' : ''}`}>
                      <input type="checkbox" checked={notifyPosts} onChange={(e) => setNotifyPosts(e.target.checked)} />
                      <span>Notify me on new posts in joined communities</span>
                    </label>
                    <label className={`report-check-item ${showOnlineStats ? 'checked' : ''}`}>
                      <input type="checkbox" checked={showOnlineStats} onChange={(e) => setShowOnlineStats(e.target.checked)} />
                      <span>Show activity stats publicly on my profile</span>
                    </label>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
                  <button
                    type="button"
                    className="btn-post"
                    disabled={saving}
                    onClick={() =>
                      patchAccount(
                        { defaultFeedSort, notifyComments, notifyUpvotes, notifyPosts, showOnlineStats },
                        'Preferences saved!'
                      )
                    }
                  >
                    {saving ? 'Saving...' : 'Save Preferences'}
                  </button>
                </div>
              </div>
            )}

            {tab === 'danger' && (
              <AccountDangerPane
                account={account}
                onAccountDeleted={() => {
                  logout()
                  onClose?.()
                }}
              />
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  )
})

export { AccountSettingsModal }
export default AccountSettingsModal

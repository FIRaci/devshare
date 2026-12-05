import React, { useState } from 'react'
import { Mail, Lock, Eye, EyeOff, Trash2, ShieldAlert } from 'lucide-react'
import toast from 'react-hot-toast'
import { getToken } from './api'

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001'
const bearerJson = () => ({
  'Content-Type': 'application/json',
  ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
})

export const AccountSecurityPane = React.memo(function AccountSecurityPane({
  account,
  onEmailSaved,
}) {
  const [email, setEmail] = useState(account?.email || '')
  const [savingEmail, setSavingEmail] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [savingPw, setSavingPw] = useState(false)

  const handleSaveEmail = async (e) => {
    e.preventDefault()
    if (!email.trim()) return
    setSavingEmail(true)
    try {
      await onEmailSaved({ email: email.trim() })
    } finally {
      setSavingEmail(false)
    }
  }

  const handleChangePassword = async (e) => {
    e.preventDefault()
    if (newPassword.length < 6) {
      toast.error('New password must be at least 6 characters')
      return
    }
    if (newPassword !== confirmPassword) {
      toast.error('New passwords do not match')
      return
    }
    setSavingPw(true)
    const tid = toast.loading('Updating password...')
    try {
      const res = await fetch(`${API}/auth/account/password`, {
        method: 'PATCH',
        headers: bearerJson(),
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error || 'Could not update password')
      toast.success('Password updated!', { id: tid })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      toast.error(err.message || 'Password update failed', { id: tid })
    } finally {
      setSavingPw(false)
    }
  }

  return (
    <div className="settings-pane-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <form className="account-card-box" onSubmit={handleSaveEmail}>
        <div className="account-card-title">
          <Mail size={15} color="var(--primary)" /> Email Address
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
          <button type="submit" className="btn-post" style={{ flexShrink: 0 }} disabled={savingEmail}>
            {savingEmail ? 'Saving...' : 'Update Email'}
          </button>
        </div>
      </form>

      <form className="account-card-box" onSubmit={handleChangePassword}>
        <div className="account-card-title">
          <Lock size={15} color="var(--primary)" /> Change Password
        </div>
        <div>
          <label className="settings-field-label">Current Password</label>
          <div className="pw-wrap">
            <input
              type={showPw ? 'text' : 'password'}
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter current password"
            />
            <button type="button" className="pw-toggle" onClick={() => setShowPw((s) => !s)}>
              {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
        </div>
        <div>
          <label className="settings-field-label">New Password</label>
          <input
            type={showPw ? 'text' : 'password'}
            required
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Min. 6 characters"
          />
        </div>
        <div>
          <label className="settings-field-label">Confirm New Password</label>
          <input
            type={showPw ? 'text' : 'password'}
            required
            minLength={6}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter new password"
          />
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn-post" disabled={savingPw}>
            {savingPw ? 'Updating...' : 'Update Password'}
          </button>
        </div>
      </form>
    </div>
  )
})

export const AccountDangerPane = React.memo(function AccountDangerPane({
  account,
  onAccountDeleted,
}) {
  const [confirmPassword, setConfirmPassword] = useState('')
  const [deleting, setDeleting] = useState(false)

  const handleDelete = async (e) => {
    e.preventDefault()
    if (!confirmPassword) return
    setDeleting(true)
    const tid = toast.loading('Deleting account...')
    try {
      const res = await fetch(`${API}/auth/account`, {
        method: 'DELETE',
        headers: bearerJson(),
        body: JSON.stringify({ password: confirmPassword }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error || 'Could not delete account')
      toast.success('Account deleted', { id: tid })
      onAccountDeleted?.()
    } catch (err) {
      toast.error(err.message || 'Verification failed', { id: tid })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="settings-pane-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="account-card-box">
        <div className="account-card-title">Account Summary</div>
        <div className="account-stats-mini">
          <div><span>Role</span><strong>{account?.role || 'USER'}</strong></div>
          <div><span>Karma</span><strong>{account?.karma ?? 0}</strong></div>
          <div><span>Posts</span><strong>{account?._count?.posts ?? 0}</strong></div>
          <div><span>Comments</span><strong>{account?._count?.comments ?? 0}</strong></div>
          <div><span>Saved</span><strong>{account?._count?.bookmarks ?? 0}</strong></div>
          <div><span>Joined</span><strong>{account?._count?.subscriptions ?? 0}</strong></div>
        </div>
        <p className="settings-approval-desc">
          Member since {account?.createdAt ? new Date(account.createdAt).toLocaleDateString() : '—'}
        </p>
      </div>

      <form className="account-card-box danger" onSubmit={handleDelete}>
        <div className="account-card-title" style={{ color: 'var(--red)' }}>
          <ShieldAlert size={15} /> Danger Zone — Delete Account
        </div>
        <p className="settings-approval-desc">
          Permanently deletes your account, posts, comments, votes, and saved bookmarks. This cannot be undone.
        </p>
        <input
          type="password"
          required
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Enter your password to confirm deletion"
        />
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="submit"
            className="admin-btn danger solid"
            disabled={deleting || !confirmPassword}
          >
            <Trash2 size={13} /> {deleting ? 'Deleting...' : 'Delete My Account'}
          </button>
        </div>
      </form>
    </div>
  )
})

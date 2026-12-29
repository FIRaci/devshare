import { useState, useEffect, useCallback } from 'react'
import toast from 'react-hot-toast'
import { getToken } from './api'

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001'
const bearer = () => (getToken() ? { Authorization: `Bearer ${getToken()}` } : {})
const bearerJson = () => ({ 'Content-Type': 'application/json', ...bearer() })

/**
 * Isolated hook managing Admin Dashboard stats, reports, users, and communities.
 */
export function useAdminDashboard({ isAdmin, onDataChanged }) {
  const [stats, setStats] = useState(null)
  const [reports, setReports] = useState([])
  const [users, setUsers] = useState([])
  const [subreddits, setSubreddits] = useState([])
  const [botData, setBotData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [reportFilter, setReportFilter] = useState('pending')
  const [userSearch, setUserSearch] = useState('')

  const fetchAllAdminData = useCallback(async () => {
    if (!isAdmin) return
    setLoading(true)
    try {
      const headers = bearer()
      const [sRes, rRes, uRes, cRes, bRes] = await Promise.all([
        fetch(`${API}/admin/stats`, { headers }),
        fetch(`${API}/admin/reports?status=all`, { headers }),
        fetch(`${API}/admin/users`, { headers }),
        fetch(`${API}/admin/subreddits`, { headers }),
        fetch(`${API}/admin/bots`, { headers }),
      ])
      if (sRes.ok) setStats(await sRes.json())
      if (rRes.ok) setReports(await rRes.json())
      if (uRes.ok) setUsers(await uRes.json())
      if (cRes.ok) setSubreddits(await cRes.json())
      if (bRes.ok) setBotData(await bRes.json())
    } catch {
      toast.error('Failed to load admin data')
    } finally {
      setLoading(false)
    }
  }, [isAdmin])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) fetchAllAdminData()
    })
    return () => { active = false }
  }, [fetchAllAdminData])

  const handleReportAction = async (reportId, action) => {
    const tid = toast.loading(
      action === 'DELETE_TARGET'
        ? 'Removing target...'
        : action === 'CLEAR_TAGS'
          ? 'Clearing tags...'
          : 'Updating report...'
    )
    try {
      const res = await fetch(`${API}/admin/reports/${reportId}`, {
        method: 'PATCH',
        headers: bearerJson(),
        body: JSON.stringify({ action }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.status === 404 || res.status === 409) {
        toast(data.error || 'Report was already handled by another admin', { id: tid })
        await fetchAllAdminData()
        onDataChanged?.()
        return
      }
      if (!res.ok) throw new Error(data.error || 'Action failed')
      toast.success(
        data.message ||
          (action === 'DELETE_TARGET'
            ? 'Target removed & report resolved!'
            : action === 'CLEAR_TAGS'
              ? 'Spam tags cleared & report resolved!'
              : action === 'REOPEN'
                ? 'Report reopened'
                : 'Report resolved'),
        { id: tid }
      )
      await fetchAllAdminData()
      if (action === 'DELETE_TARGET' || action === 'CLEAR_TAGS') onDataChanged?.()
    } catch (e) {
      toast.error(e.message || 'Action failed', { id: tid })
    }
  }

  const handleDeleteReport = async (reportId) => {
    const tid = toast.loading('Deleting report...')
    try {
      const res = await fetch(`${API}/admin/reports/${reportId}`, { method: 'DELETE', headers: bearer() })
      const data = await res.json().catch(() => ({}))
      if (res.status === 404) {
        toast(data.error || 'Report was already deleted', { id: tid })
        await fetchAllAdminData()
        return
      }
      if (!res.ok) throw new Error(data.error || 'Failed to delete report')
      toast.success('Report removed', { id: tid })
      await fetchAllAdminData()
    } catch (e) {
      toast.error(e.message, { id: tid })
    }
  }

  const handleToggleUserRole = async (targetUser) => {
    const nextRole = targetUser.role === 'ADMIN' ? 'USER' : 'ADMIN'
    const tid = toast.loading(`Changing role to ${nextRole}...`)
    try {
      const res = await fetch(`${API}/admin/users/${targetUser.id}/role`, {
        method: 'PATCH',
        headers: bearerJson(),
        body: JSON.stringify({ role: nextRole }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to update role')
      toast.success(`u/${targetUser.username} is now ${nextRole}`, { id: tid })
      await fetchAllAdminData()
    } catch (e) {
      toast.error(e.message, { id: tid })
    }
  }

  const handleDeleteUser = async (targetUser) => {
    const tid = toast.loading(`Deleting u/${targetUser.username}...`)
    try {
      const res = await fetch(`${API}/admin/users/${targetUser.id}`, { method: 'DELETE', headers: bearer() })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to delete user')
      toast.success(`Deleted u/${targetUser.username}`, { id: tid })
      await fetchAllAdminData()
      onDataChanged?.()
    } catch (e) {
      toast.error(e.message, { id: tid })
    }
  }

  const handleDeleteSubreddit = async (subName) => {
    const tid = toast.loading(`Deleting d/${subName}...`)
    try {
      const res = await fetch(`${API}/subreddits/${subName}`, { method: 'DELETE', headers: bearer() })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to delete community')
      toast.success(`Deleted d/${subName}`, { id: tid })
      await fetchAllAdminData()
      onDataChanged?.()
    } catch (e) {
      toast.error(e.message, { id: tid })
    }
  }

  const handleSaveBotConfig = async (payload) => {
    const tid = toast.loading('Saving bot schedule...')
    try {
      const res = await fetch(`${API}/admin/bots/config`, {
        method: 'PATCH',
        headers: bearerJson(),
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to update schedule')
      toast.success('Bot schedule updated', { id: tid })
      await fetchAllAdminData()
    } catch (e) {
      toast.error(e.message, { id: tid })
    }
  }

  const handleRunBots = async (mode) => {
    const tid = toast.loading(`Running bot cycle (${mode})...`)
    try {
      const res = await fetch(`${API}/admin/bots/run`, {
        method: 'POST',
        headers: bearerJson(),
        body: JSON.stringify({ mode }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Bot run failed')
      const postMsg = data.result?.postResult?.executed ? `1 post (${data.result.postResult.subreddit})` : ''
      const eng = data.result?.engageResult
      const engMsg = eng?.executed ? `${eng.commentsCreated} comment, ${eng.votesCreated} votes (${eng.upVotes}↑/${eng.downVotes}↓)` : ''
      toast.success([postMsg, engMsg].filter(Boolean).join(' · ') || 'Cycle completed', { id: tid })
      await fetchAllAdminData()
      onDataChanged?.()
    } catch (e) {
      toast.error(e.message, { id: tid })
    }
  }

  return {
    stats,
    reports,
    users,
    subreddits,
    botData,
    loading,
    reportFilter,
    setReportFilter,
    userSearch,
    setUserSearch,
    refresh: fetchAllAdminData,
    handleReportAction,
    handleDeleteReport,
    handleToggleUserRole,
    handleDeleteUser,
    handleDeleteSubreddit,
    handleSaveBotConfig,
    handleRunBots,
  }
}

import React, { useState } from 'react'
import { motion } from 'framer-motion'
import { Shield, Users, FileText, MessageSquare, Compass, Flag, RefreshCw, ArrowLeft, Bot } from 'lucide-react'
import { useAdminDashboard } from './use-admin-dashboard'
import { AdminReportsTab } from './admin-reports-tab'
import { AdminUsersTab } from './admin-users-tab'
import { AdminCommunitiesTab } from './admin-communities-tab'
import { AdminBotsTab } from './admin-bots-tab'

export default function AdminDashboard({ user, onBack, onOpenPostById, onOpenProfile, onOpenSubreddit, onDataChanged }) {
  const isAdmin = user?.role === 'ADMIN'
  const [tab, setTab] = useState('reports')

  const {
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
    refresh,
    handleReportAction,
    handleDeleteReport,
    handleToggleUserRole,
    handleDeleteUser,
    handleDeleteSubreddit,
    handleSaveBotConfig,
    handleRunBots,
  } = useAdminDashboard({ isAdmin, onDataChanged })

  if (!isAdmin) {
    return (
      <div className="admin-page">
        <button type="button" className="back-btn" onClick={onBack}><ArrowLeft size={15} /> Back</button>
        <div className="empty-feed">
          <Shield size={40} color="var(--red)" />
          <p>Administrator access required.</p>
        </div>
      </div>
    )
  }

  const statCards = [
    { label: 'Total Users', value: stats?.users ?? '—', icon: Users, accent: 'primary' },
    { label: 'Total Posts', value: stats?.posts ?? '—', icon: FileText, accent: 'green' },
    { label: 'Comments', value: stats?.comments ?? '—', icon: MessageSquare, accent: 'purple' },
    { label: 'Communities', value: stats?.subreddits ?? '—', icon: Compass, accent: 'cyan' },
    { label: 'Pending Reports', value: stats?.pendingReports ?? '—', icon: Flag, accent: (stats?.pendingReports ?? 0) > 0 ? 'red' : 'muted' },
  ]

  return (
    <motion.div className="admin-page" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <div className="admin-header">
        <div>
          <button type="button" className="back-btn" style={{ marginBottom: 8 }} onClick={onBack}>
            <ArrowLeft size={15} /> Back to Feed
          </button>
          <div className="admin-title-row">
            <div className="admin-shield-icon"><Shield size={20} /></div>
            <div>
              <h2>Admin Control Center</h2>
              <p>Platform metrics, content moderation queue, users & communities</p>
            </div>
          </div>
        </div>
        <button type="button" className="admin-btn" onClick={refresh} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
        </button>
      </div>

      <div className="admin-kpi-grid">
        {statCards.map((c) => {
          const Icon = c.icon
          return (
            <div key={c.label} className={`admin-kpi-card ${c.accent}`}>
              <div className="admin-kpi-head">
                <span>{c.label}</span>
                <Icon size={16} />
              </div>
              <div className="admin-kpi-val">{c.value}</div>
            </div>
          )
        })}
      </div>

      <div className="admin-tab-bar">
        <button type="button" className={tab === 'reports' ? 'active' : ''} onClick={() => setTab('reports')}>
          <Flag size={14} /> Reports Queue
          {(stats?.pendingReports ?? 0) > 0 && <span className="admin-tab-badge">{stats.pendingReports}</span>}
        </button>
        <button type="button" className={tab === 'users' ? 'active' : ''} onClick={() => setTab('users')}>
          <Users size={14} /> Users ({users.length})
        </button>
        <button type="button" className={tab === 'communities' ? 'active' : ''} onClick={() => setTab('communities')}>
          <Compass size={14} /> Communities ({subreddits.length})
        </button>
        <button type="button" className={tab === 'bots' ? 'active' : ''} onClick={() => setTab('bots')}>
          <Bot size={14} /> Bots ({botData?.bots?.length ?? 0})
        </button>
      </div>

      {tab === 'reports' && (
        <AdminReportsTab
          reports={reports}
          filter={reportFilter}
          onFilterChange={setReportFilter}
          onReportAction={handleReportAction}
          onDeleteReport={handleDeleteReport}
          onOpenPostById={onOpenPostById}
          onOpenSubreddit={onOpenSubreddit}
        />
      )}

      {tab === 'users' && (
        <AdminUsersTab
          users={users}
          currentUserId={user.id}
          search={userSearch}
          onSearchChange={setUserSearch}
          onToggleRole={handleToggleUserRole}
          onDeleteUser={handleDeleteUser}
          onOpenProfile={onOpenProfile}
        />
      )}

      {tab === 'communities' && (
        <AdminCommunitiesTab
          subreddits={subreddits}
          onOpenSubreddit={onOpenSubreddit}
          onDeleteSubreddit={handleDeleteSubreddit}
        />
      )}

      {tab === 'bots' && (
        <AdminBotsTab
          botData={botData}
          onSaveConfig={handleSaveBotConfig}
          onRunCycle={handleRunBots}
          onOpenProfile={onOpenProfile}
        />
      )}
    </motion.div>
  )
}

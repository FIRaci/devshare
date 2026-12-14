import React, { useState } from 'react'
import { Bot, Play, Save, FileText, MessageSquare, ThumbsUp, Clock } from 'lucide-react'
import UserAvatar from './UserAvatar'

function formatTs(ts) {
  if (!ts) return 'Never'
  const d = new Date(ts)
  return Number.isNaN(d.getTime()) ? 'Never' : d.toLocaleString()
}

export function AdminBotsTab({
  botData,
  onSaveConfig,
  onRunCycle,
  onOpenProfile,
}) {
  const config = botData?.config
  const bots = botData?.bots || []

  const [prevConfig, setPrevConfig] = useState(config)
  const [enabled, setEnabled] = useState(Boolean(config?.enabled ?? true))
  const [postIntervalHours, setPostIntervalHours] = useState(Number(config?.postIntervalHours ?? 2))
  const [engageIntervalMinutes, setEngageIntervalMinutes] = useState(Number(config?.engageIntervalMinutes ?? 20))
  const [maxBotPosts, setMaxBotPosts] = useState(Number(config?.maxBotPosts ?? 500))
  const [busyMode, setBusyMode] = useState('')

  if (config && config !== prevConfig) {
    setPrevConfig(config)
    setEnabled(Boolean(config.enabled))
    setPostIntervalHours(Number(config.postIntervalHours ?? 2))
    setEngageIntervalMinutes(Number(config.engageIntervalMinutes ?? 20))
    setMaxBotPosts(Number(config.maxBotPosts ?? 500))
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setBusyMode('save')
    try {
      await onSaveConfig({
        enabled,
        postIntervalHours: Math.max(1, Math.min(168, Number(postIntervalHours) || 2)),
        engageIntervalMinutes: Math.max(5, Math.min(1440, Number(engageIntervalMinutes) || 20)),
        maxBotPosts: Math.max(20, Math.min(2000, Number(maxBotPosts) || 500)),
      })
    } finally {
      setBusyMode('')
    }
  }

  const trigger = async (mode) => {
    setBusyMode(mode)
    try {
      await onRunCycle(mode)
    } finally {
      setBusyMode('')
    }
  }

  return (
    <div className="admin-section">
      <div className="admin-bots-grid">
        <div className="admin-report-card">
          <div className="admin-row-title" style={{ marginBottom: 10 }}>
            <Bot size={16} color="var(--primary)" />
            <span>Periodic Bot Scheduler</span>
            <span className={`admin-status-pill ${config?.enabled ? 'resolved' : 'pending'}`}>
              {config?.enabled ? 'Active' : 'Paused'}
            </span>
          </div>

          <div className="admin-sub-stats" style={{ flexWrap: 'wrap', marginBottom: 12 }}>
            <span><FileText size={13} /> {config?.totalBotPosts ?? 0} bot posts</span>
            <span><MessageSquare size={13} /> {config?.totalBotComments ?? 0} comments</span>
            <span><ThumbsUp size={13} /> {config?.totalBotVotes ?? 0} votes</span>
          </div>

          <div className="admin-row-sub" style={{ marginBottom: 12, lineHeight: 1.6 }}>
            <div><Clock size={12} style={{ verticalAlign: 'middle', marginRight: 5 }} />Last Post Run: <strong>{formatTs(config?.lastPostRunAt)}</strong></div>
            <div><Clock size={12} style={{ verticalAlign: 'middle', marginRight: 5 }} />Last Engage Run: <strong>{formatTs(config?.lastEngageRunAt)}</strong></div>
          </div>

          <div className="admin-card-actions">
            <button type="button" className="admin-btn success" disabled={!!busyMode} onClick={() => trigger('post')}>
              <Play size={13} /> Run Daily Post
            </button>
            <button type="button" className="admin-btn" disabled={!!busyMode} onClick={() => trigger('engage')}>
              <Play size={13} /> Run Comment & Vote
            </button>
            <button type="button" className="admin-btn primary" disabled={!!busyMode} onClick={() => trigger('all')}>
              <Play size={13} /> Run Full Cycle
            </button>
          </div>
        </div>

        <form className="admin-report-card admin-bots-form" onSubmit={handleSave}>
          <div className="admin-row-title" style={{ marginBottom: 10 }}>
            <span>Cycle Configuration</span>
          </div>

          <label className="admin-bot-toggle">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
            <span>Enable automatic scheduled cycles</span>
          </label>

          <div className="admin-bots-inputs">
            <label>
              <span>Post interval (hours)</span>
              <input
                type="number"
                min={1}
                max={168}
                value={postIntervalHours}
                onChange={(e) => setPostIntervalHours(e.target.value)}
              />
            </label>
            <label>
              <span>Engage interval (minutes)</span>
              <input
                type="number"
                min={5}
                max={1440}
                value={engageIntervalMinutes}
                onChange={(e) => setEngageIntervalMinutes(e.target.value)}
              />
            </label>
            <label>
              <span>Max bot posts cap</span>
              <input
                type="number"
                min={20}
                max={2000}
                value={maxBotPosts}
                onChange={(e) => setMaxBotPosts(e.target.value)}
              />
            </label>
          </div>

          <button type="submit" className="admin-btn primary" disabled={!!busyMode}>
            <Save size={13} /> Save Schedule
          </button>
        </form>
      </div>

      <div className="admin-toolbar" style={{ marginTop: 14 }}>
        <span className="admin-count-hint">{bots.length} automated bot accounts (hidden badge outside Admin)</span>
      </div>

      <div className="admin-list">
        {bots.map((b) => (
          <div key={b.id} className="admin-row-card">
            <div className="admin-row-main" onClick={() => onOpenProfile(b.username)} style={{ cursor: 'pointer' }}>
              <UserAvatar user={b} size={34} />
              <div className="admin-row-info">
                <div className="admin-row-title">
                  <span>u/{b.username}</span>
                  <span className="admin-bot-pill">BOT</span>
                </div>
                <div className="admin-row-sub">
                  {b.karma} karma · {b._count?.posts ?? 0} posts · {b._count?.comments ?? 0} comments · {b._count?.votes ?? 0} votes
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

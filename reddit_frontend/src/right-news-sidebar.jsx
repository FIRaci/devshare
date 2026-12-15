import React, { useState } from 'react'
import { Flame, Clock, ArrowBigUp, MessageSquare, Sparkles } from 'lucide-react'
import { sanitizeUrl } from './markdown-inline-parser'
import RightAiChatbot from './right-ai-chatbot'

function extractPostThumbnail(post) {
  if (!post) return null
  if (post.mediaUrl && (!post.mediaType || post.mediaType === 'IMAGE')) {
    const safe = sanitizeUrl(post.mediaUrl)
    if (safe !== 'about:blank') return safe
  }
  if (Array.isArray(post.attachments)) {
    const imgAtt = post.attachments.find((a) => a?.type === 'IMAGE' && a?.url)
    if (imgAtt) {
      const safe = sanitizeUrl(imgAtt.url)
      if (safe !== 'about:blank') return safe
    }
  }
  const mdMatch = String(post.content || '').match(/!\[[^\]]*\]\(([^)\s]+)\)/)
  if (mdMatch?.[1]) {
    const safe = sanitizeUrl(mdMatch[1])
    if (safe !== 'about:blank') return safe
  }
  return null
}

function getNetVotes(votes = []) {
  return votes.reduce((sum, v) => sum + (v.type === 'UP' ? 1 : -1), 0)
}

function formatAge(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.max(1, Math.floor(diff / 60000))
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h`
  return `${Math.floor(hours / 24)}d`
}

/**
 * Sticky Reddit-style right news panel surfacing latest & trending posts with thumbnails.
 */
const RightNewsSidebar = React.memo(function RightNewsSidebar({
  highlights = { hot: [], latest: [] },
  loading = false,
  activePostId = null,
  chatContext = {},
  onOpenPostById,
  onSelectSubreddit,
}) {
  const [tab, setTab] = useState('latest')
  const items = tab === 'hot' ? (highlights.hot || []) : (highlights.latest || [])

  return (
    <aside className="sidebar-right" aria-label="Hot and breaking news">
      <div className="right-news-card">
        <div className="right-news-head">
          <div className="right-news-title">
            <Sparkles size={15} color="var(--primary)" />
            <span>Breaking &amp; Hot</span>
          </div>
          <div className="right-news-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'latest'}
              className={`right-news-tab ${tab === 'latest' ? 'active' : ''}`}
              onClick={() => setTab('latest')}
            >
              <Clock size={12} /> Latest
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'hot'}
              className={`right-news-tab ${tab === 'hot' ? 'active' : ''}`}
              onClick={() => setTab('hot')}
            >
              <Flame size={12} /> Hot
            </button>
          </div>
        </div>

        <div className="right-news-list">
          {loading && items.length === 0 ? (
            [1, 2, 3, 4].map((n) => <div key={n} className="right-news-skeleton" />)
          ) : items.length === 0 ? (
            <p className="right-news-empty">No highlights yet.</p>
          ) : (
            items.map((post) => {
              const thumb = extractPostThumbnail(post)
              const score = getNetVotes(post.votes)
              const comments = post._count?.comments ?? 0
              const subName = post.subreddit?.name || 'general'
              const isActive = activePostId && activePostId === post.id

              return (
                <div
                  key={post.id}
                  role="button"
                  tabIndex={0}
                  className={`right-news-item ${isActive ? 'active' : ''}`}
                  onClick={() => onOpenPostById?.(post.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onOpenPostById?.(post.id)
                    }
                  }}
                >
                  <div className="right-news-item-body">
                    <div className="right-news-item-meta">
                      <button
                        type="button"
                        className="right-news-sub"
                        onClick={(e) => {
                          e.stopPropagation()
                          onSelectSubreddit?.(subName)
                        }}
                      >
                        d/{subName}
                      </button>
                      <span>· {formatAge(post.createdAt)}</span>
                    </div>
                    <h4 className="right-news-item-title">{post.title}</h4>
                    <div className="right-news-item-stats">
                      <span><ArrowBigUp size={13} /> {score}</span>
                      <span><MessageSquare size={11} /> {comments}</span>
                    </div>
                  </div>
                  {thumb && (
                    <div className="right-news-thumb">
                      <img src={thumb} alt="" loading="lazy" />
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      </div>

      <RightAiChatbot context={chatContext} onOpenPostById={onOpenPostById} />
    </aside>
  )
})

export default RightNewsSidebar

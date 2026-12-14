import React, { useState, useMemo } from 'react'
import { motion } from 'framer-motion'
import { Compass, Search, Users, MessageSquare, Check, Plus, Flag, Star, Crown, Lock, Clock } from 'lucide-react'
import { COMMUNITY_CATEGORY_LIST, getCategoryLabel } from './community-categories'

const THEME_PRESETS = [
  { match: /web|frontend|react|vue|html|css/i, banner: 'linear-gradient(135deg, #06b6d4 0%, #3b82f6 100%)', iconBg: '#0284c7', icon: '🌐' },
  { match: /type|ts|js|node|bun|deno/i, banner: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)', iconBg: '#1e40af', icon: '⚡' },
  { match: /python|ai|ml|data/i, banner: 'linear-gradient(135deg, #f59e0b 0%, #3b82f6 100%)', iconBg: '#d97706', icon: '🐍' },
  { match: /announce|general|devshare/i, banner: 'linear-gradient(135deg, #8b5cf6 0%, #ec4899 100%)', iconBg: '#7c3aed', icon: '✨' },
  { match: /devops|docker|k8s|cloud|linux/i, banner: 'linear-gradient(135deg, #10b981 0%, #06b6d4 100%)', iconBg: '#059669', icon: '☁️' },
  { match: /rust|cpp|c|go|systems/i, banner: 'linear-gradient(135deg, #f97316 0%, #ef4444 100%)', iconBg: '#c2410c', icon: '⚙️' },
  { match: /db|sql|postgres|mongo/i, banner: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)', iconBg: '#4338ca', icon: '🗄️' }
]

function getCommunityTheme(name = '') {
  for (const preset of THEME_PRESETS) {
    if (preset.match.test(name)) return preset
  }
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash)
  const colors = [
    'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
    'linear-gradient(135deg, #ec4899 0%, #f43f5e 100%)',
    'linear-gradient(135deg, #14b8a6 0%, #06b6d4 100%)',
    'linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)',
    'linear-gradient(135deg, #8b5cf6 0%, #3b82f6 100%)'
  ]
  return { banner: colors[Math.abs(hash) % colors.length], iconBg: '#4f46e5', icon: '💻' }
}

const EXPLORE_PILLS = [
  { id: 'all', label: 'All Communities' },
  { id: 'favorites', label: '★ Favorites' },
  { id: 'owned', label: 'Owned by Me' },
  { id: 'fav_owned', label: '★ Favorites & Owned' },
  { id: 'joined', label: 'Joined' },
  ...COMMUNITY_CATEGORY_LIST,
]

const ExploreCommunities = React.memo(function ExploreCommunities({
  subreddits = [],
  joinedSubs = new Set(),
  pendingJoinSubs = new Set(),
  favoriteSubs = new Set(),
  currentUserId = null,
  onJoinToggle,
  onFavoriteToggle,
  onSelectSubreddit,
  onCreateSubClick,
  onReportCommunity
}) {
  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('all')

  const isOwnedByMe = (sub) => Boolean(currentUserId && (sub.creatorId === currentUserId || sub.creator?.id === currentUserId))

  const filterCounts = useMemo(() => {
    let fav = 0
    let own = 0
    let favOwn = 0
    for (const s of subreddits) {
      const f = favoriteSubs.has(s.name)
      const o = Boolean(currentUserId && (s.creatorId === currentUserId || s.creator?.id === currentUserId))
      if (f) fav++
      if (o) own++
      if (f || o) favOwn++
    }
    return {
      favorites: fav,
      owned: own,
      fav_owned: favOwn,
      joined: joinedSubs.size,
    }
  }, [subreddits, favoriteSubs, joinedSubs, currentUserId])

  const filteredSubs = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/^#/, '')
    return subreddits.filter((sub) => {
      if (q) {
        const nameMatch = sub.name.toLowerCase().includes(q)
        const descMatch = sub.description?.toLowerCase().includes(q)
        const catMatch = getCategoryLabel(sub.category).toLowerCase().includes(q)
        const tagMatch = (sub.tags || []).some(t => t.toLowerCase().includes(q))
        if (!nameMatch && !descMatch && !catMatch && !tagMatch) return false
      }
      if (selectedCategory === 'favorites') return favoriteSubs.has(sub.name)
      if (selectedCategory === 'owned') return Boolean(currentUserId && (sub.creatorId === currentUserId || sub.creator?.id === currentUserId))
      if (selectedCategory === 'fav_owned') {
        return favoriteSubs.has(sub.name) || Boolean(currentUserId && (sub.creatorId === currentUserId || sub.creator?.id === currentUserId))
      }
      if (selectedCategory === 'joined') return joinedSubs.has(sub.name)
      if (selectedCategory !== 'all') {
        return (sub.category || 'general') === selectedCategory
      }
      return true
    })
  }, [subreddits, search, selectedCategory, joinedSubs, favoriteSubs, currentUserId])

  return (
    <div className="explore-page">
      <div className="explore-hero">
        <div className="explore-hero-content">
          <div className="explore-hero-badge">
            <Compass size={14} />
            <span>DISCOVER COMMUNITIES</span>
          </div>
          <h1>Find your community on DevShare</h1>
          <p>
            Browse by real category or community #tags — or launch your own hub in seconds.
          </p>

          <div className="explore-search-wrap">
            <Search size={18} className="explore-search-icon" />
            <input
              type="text"
              placeholder="Search communities, topics, or #tags..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="explore-search-input"
            />
            {search && (
              <button type="button" className="explore-search-clear" onClick={() => setSearch('')}>
                ✕
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="explore-nav-bar">
        <div className="explore-categories-marquee" aria-label="Community categories billboard">
          <div className="explore-marquee-track">
            {[0, 1].map((dupIdx) => (
              <div key={dupIdx} className="explore-marquee-group" aria-hidden={dupIdx === 1}>
                {EXPLORE_PILLS.map((cat) => (
                  <button
                    key={`${dupIdx}-${cat.id}`}
                    type="button"
                    tabIndex={dupIdx === 1 ? -1 : undefined}
                    className={`explore-cat-pill ${selectedCategory === cat.id ? 'active' : ''}`}
                    aria-pressed={selectedCategory === cat.id}
                    onClick={() => setSelectedCategory((prev) => (prev === cat.id && cat.id !== 'all' ? 'all' : cat.id))}
                  >
                    {cat.label}
                    {filterCounts[cat.id] > 0 && (
                      <span className="cat-count-badge">{filterCounts[cat.id]}</span>
                    )}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>

        <button type="button" className="btn-post btn-create-community" onClick={onCreateSubClick}>
          <Plus size={15} /> Create Community
        </button>
      </div>

      {filteredSubs.length === 0 ? (
        <div className="explore-empty">
          <Compass size={48} color="var(--text-3)" />
          <h3>No communities found</h3>
          <p>Try another keyword, category, or create your own community!</p>
          <button type="button" className="btn-post" style={{ marginTop: 12 }} onClick={onCreateSubClick}>
            <Plus size={15} /> Create Community
          </button>
        </div>
      ) : (
        <div className="explore-grid">
          {filteredSubs.map((sub) => {
            const isJoined = joinedSubs.has(sub.name)
            const isFavorited = favoriteSubs.has(sub.name)
            const isOwned = isOwnedByMe(sub)
            const theme = getCommunityTheme(sub.name)
            const memberCount = sub._count?.subscribers ?? (isJoined ? 1 : 0)
            const postCount = sub._count?.posts ?? 0

            return (
              <motion.div
                key={sub.id || sub.name}
                className="discord-community-card"
                whileHover={{ y: -3 }}
                transition={{ duration: 0.15 }}
                onClick={() => onSelectSubreddit(sub.name)}
              >
                <div className="discord-card-banner" style={{ background: theme.banner }} />

                <div className="discord-card-header">
                  <div className="discord-card-icon" style={{ background: theme.iconBg }}>
                    {theme.icon}
                  </div>
                  <div className="discord-card-meta">
                    <span className="discord-card-tag">{getCategoryLabel(sub.category)}</span>
                    {sub.isPrivate && (
                      <span className="discord-owned-badge" title="Hidden private community">
                        <Lock size={11} /> Private
                      </span>
                    )}
                    {sub.joinPolicy === 'APPROVAL_REQUIRED' && (
                      <span className="discord-owned-badge" title="Requires moderator approval to join">
                        Selective
                      </span>
                    )}
                    {isOwned && (
                      <span className="discord-owned-badge" title="Created by you">
                        <Crown size={11} /> Owned
                      </span>
                    )}
                    {sub.creator && <span className="verified-badge" title="Verified Creator">✓</span>}
                  </div>
                </div>

                <div className="discord-card-body">
                  <h3 className="discord-card-title">d/{sub.name}</h3>
                  <p className="discord-card-desc">
                    {sub.description || 'Welcome to the developer hub for sharing, coding, and connecting.'}
                  </p>

                  {Array.isArray(sub.tags) && sub.tags.length > 0 && (
                    <div className="community-card-tags" onClick={(e) => e.stopPropagation()}>
                      {sub.tags.slice(0, 4).map(t => (
                        <button
                          key={t}
                          type="button"
                          className="community-tag-pill"
                          onClick={() => setSearch(t)}
                        >
                          #{t}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="discord-card-stats">
                    <span className="stat-item">
                      <Users size={13} /> {memberCount} {memberCount === 1 ? 'member' : 'members'}
                    </span>
                    <span className="stat-dot">·</span>
                    <span className="stat-item">
                      <MessageSquare size={13} /> {postCount} posts
                    </span>
                  </div>
                </div>

                <div className="discord-card-footer" style={{ display: 'flex', gap: 8 }} onClick={(e) => e.stopPropagation()}>
                  {(() => {
                    const isPending = !isJoined && pendingJoinSubs.has(sub.name)
                    const isSelective = sub.joinPolicy === 'APPROVAL_REQUIRED'
                    return (
                      <button
                        type="button"
                        aria-pressed={isJoined}
                        className={`discord-join-btn ${isJoined ? 'joined' : isPending ? 'pending' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          onJoinToggle(sub.name)
                        }}
                      >
                        {isJoined
                          ? <><Check size={14} /> Joined</>
                          : isPending
                            ? <><Clock size={14} /> Pending</>
                            : isSelective
                              ? <><Plus size={14} /> Apply</>
                              : <><Plus size={14} /> Join</>}
                      </button>
                    )
                  })()}
                  <button
                    type="button"
                    aria-pressed={isFavorited}
                    aria-label={isFavorited ? `Remove d/${sub.name} from favorites` : `Favorite d/${sub.name}`}
                    className={`discord-fav-btn ${isFavorited ? 'active' : ''}`}
                    title={isFavorited ? `Remove d/${sub.name} from favorites` : `Favorite d/${sub.name}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      onFavoriteToggle?.(sub.name)
                    }}
                  >
                    <Star size={14} fill={isFavorited ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    className="discord-report-btn"
                    title={`Report d/${sub.name}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      onReportCommunity?.(sub)
                    }}
                  >
                    <Flag size={13} />
                  </button>
                </div>
              </motion.div>
            )
          })}
        </div>
      )}
    </div>
  )
})

export default ExploreCommunities

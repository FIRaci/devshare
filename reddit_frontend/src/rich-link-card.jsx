import React, { useState, useEffect, useMemo } from 'react'
import { ExternalLink, Play, Link2, Film, Image as ImageIcon, MessageSquare, ArrowBigUp } from 'lucide-react'
import { API, getToken } from './api'

const previewCache = new Map()
const inflightMap = new Map()
const internalPostCache = new Map()

const PLATFORM_STYLES = {
  youtube: { label: 'YouTube', color: '#FF0000' },
  vimeo: { label: 'Vimeo', color: '#1AB7EA' },
  twitter: { label: 'X / Twitter', color: '#1DA1F2' },
  facebook: { label: 'Facebook', color: '#1877F2' },
  instagram: { label: 'Instagram', color: '#E1306C' },
  tiktok: { label: 'TikTok', color: '#00B8D9' },
  github: { label: 'GitHub', color: '#6E5494' },
  codepen: { label: 'CodePen', color: '#47CF73' },
  stackblitz: { label: 'StackBlitz', color: '#1389FD' },
  figma: { label: 'Figma', color: '#F24E1E' },
  website: { label: 'Website', color: 'var(--primary)' },
}

function extractYoutubeId(url = '') {
  const m = String(url).match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|v\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i)
  return m ? m[1] : null
}

function extractInternalPostId(url = '') {
  try {
    const u = new URL(url, window.location.origin)
    const isDevShareHost =
      u.origin === window.location.origin ||
      u.hostname.includes('devshare') ||
      u.hostname === 'localhost'
    if (!isDevShareHost) return null
    const combined = `${u.pathname}${u.hash}`
    const m = combined.match(/(?:^|\/|#\/)(?:p|post)\/([a-zA-Z0-9_-]{8,})/i)
    return m ? m[1] : null
  } catch {
    return null
  }
}

function extractOriginalPostMedia(post) {
  if (!post) return null
  const atts = Array.isArray(post.attachments) ? post.attachments : []

  for (const att of atts) {
    if (att.type === 'VIDEO' && att.url) return { kind: 'video', url: att.url }
    if (att.type === 'LINK' && att.url) {
      const yt = att.linkPreview?.videoId || extractYoutubeId(att.url)
      if (yt) return { kind: 'youtube', ytId: yt, url: att.url, title: att.linkPreview?.title }
    }
  }
  if (post.mediaUrl && post.mediaType === 'VIDEO') return { kind: 'video', url: post.mediaUrl }

  const content = post.content || ''
  const ytInContent = extractYoutubeId(content)
  if (ytInContent) return { kind: 'youtube', ytId: ytInContent, url: `https://www.youtube.com/watch?v=${ytInContent}` }

  const vidTag = content.match(/::video\[[^\]]*\]\(([^\s)]+)\)/i)
  if (vidTag) return { kind: 'video', url: vidTag[1] }

  for (const att of atts) {
    if (att.type === 'IMAGE' && att.url) return { kind: 'image', url: att.url }
  }
  if (post.mediaUrl) return { kind: 'image', url: post.mediaUrl }

  const imgMatch = content.match(/!\[[^\]]*\]\(([^\s)]+)\)/)
  if (imgMatch) return { kind: 'image', url: imgMatch[1] }

  return null
}

function stripMarkdownSnippet(text = '') {
  return String(text)
    .replace(/```[\s\S]*?```/g, '[code]')
    .replace(/::(video|link)\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[(\/?(span|align|u)[^\]]*)\]/g, '')
    .replace(/[#>*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180)
}

function getHostname(url = '') {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

function fetchPreviewCached(url) {
  if (!url || !/^https?:\/\//i.test(url)) return Promise.resolve(null)
  if (previewCache.has(url)) return Promise.resolve(previewCache.get(url))
  if (inflightMap.has(url)) return inflightMap.get(url)

  const req = fetch(`${API}/posts/link-preview?url=${encodeURIComponent(url)}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (data) previewCache.set(url, data)
      inflightMap.delete(url)
      return data
    })
    .catch(() => {
      inflightMap.delete(url)
      return null
    })

  inflightMap.set(url, req)
  return req
}

export function RichLinkCard({ url, title = '', initialPreview = null, compact = false }) {
  const internalPostId = useMemo(() => extractInternalPostId(url), [url])
  const ytId = useMemo(() => (internalPostId ? null : extractYoutubeId(url)), [url, internalPostId])
  const isDirectImgExt = useMemo(() => /\.(png|jpe?g|gif|webp|svg|avif|bmp)(\?.*)?$/i.test(url || ''), [url])
  const isDirectVidExt = useMemo(() => /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(url || ''), [url])

  const [prevUrl, setPrevUrl] = useState(url)
  const [fetchedPreview, setFetchedPreview] = useState(() => previewCache.get(url) || null)
  const [quotedPost, setQuotedPost] = useState(() => (internalPostId ? internalPostCache.get(internalPostId) || null : null))
  const [playingYt, setPlayingYt] = useState(false)
  const [imgFailed, setImgFailed] = useState(false)

  if (prevUrl !== url) {
    setPrevUrl(url)
    setImgFailed(false)
    setPlayingYt(false)
    setFetchedPreview(previewCache.get(url) || null)
    setQuotedPost(internalPostId ? internalPostCache.get(internalPostId) || null : null)
  }

  const preview = initialPreview || fetchedPreview

  useEffect(() => {
    if (!internalPostId || internalPostCache.has(internalPostId)) return
    let active = true
    const token = getToken()
    fetch(`${API}/posts/${internalPostId}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && !data.error) {
          internalPostCache.set(internalPostId, data)
          setQuotedPost(data)
        }
      })
      .catch(() => {})
    return () => { active = false }
  }, [internalPostId])

  useEffect(() => {
    if (internalPostId || initialPreview || previewCache.has(url) || isDirectImgExt || isDirectVidExt) return

    let active = true
    fetchPreviewCached(url).then(async (data) => {
      if (!active) return
      if (data && (!ytId || (data.title && data.title !== 'YouTube Video'))) {
        setFetchedPreview(data)
        return
      }
      if (ytId) {
        try {
          const r = await fetch(`https://noembed.com/embed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${ytId}`)}`)
          if (r.ok) {
            const ne = await r.json()
            if (active && ne?.title) {
              const enriched = {
                ...(data || {}),
                url,
                platform: 'youtube',
                videoId: ytId,
                title: ne.title,
                authorName: ne.author_name || data?.authorName,
                image: ne.thumbnail_url || data?.image || `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
                siteName: 'YouTube',
              }
              previewCache.set(url, enriched)
              setFetchedPreview(enriched)
              return
            }
          }
        } catch { /* Ignored */ }
      }
      if (active && data) setFetchedPreview(data)
    })
    return () => { active = false }
  }, [url, initialPreview, isDirectImgExt, isDirectVidExt, ytId, internalPostId])

  if (!url) return null

  // Internal DevShare post link -> Quote / Crosspost embed with original post's video/image
  if (internalPostId && quotedPost) {
    const media = extractOriginalPostMedia(quotedPost)
    const snippet = stripMarkdownSnippet(quotedPost.content)
    const score = (quotedPost.votes || []).reduce((acc, v) => acc + (v.type === 'UP' ? 1 : -1), 0)
    const commentCount = quotedPost._count?.comments ?? 0
    const postHref = `/p/${quotedPost.id}`

    return (
      <div
        className={`discord-embed-card devshare-quote-card ${compact ? 'compact' : ''}`}
        style={{ '--embed-accent': 'var(--primary)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="discord-embed-header">
          <span className="discord-embed-site">
            d/{quotedPost.subreddit?.name || 'devshare'} · u/{quotedPost.author?.username || 'user'}
          </span>
          <a href={postHref} className="discord-embed-ext" title="Open original post">
            <ExternalLink size={13} />
          </a>
        </div>

        <a href={postHref} className="discord-embed-title">
          {quotedPost.title}
        </a>

        {snippet && <p className="discord-embed-desc">{snippet}</p>}

        {media?.kind === 'youtube' && (
          <div className="discord-yt-media">
            {playingYt ? (
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${media.ytId}?autoplay=1`}
                title={media.title || quotedPost.title}
                className="discord-yt-iframe"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <button
                type="button"
                className="discord-yt-thumb-btn"
                onClick={() => setPlayingYt(true)}
                aria-label={`Play ${quotedPost.title}`}
              >
                <img
                  src={`https://i.ytimg.com/vi/${media.ytId}/hqdefault.jpg`}
                  alt={quotedPost.title}
                  className="discord-yt-thumb-img"
                  loading="lazy"
                />
                <span className="discord-yt-play-overlay">
                  <Play size={22} fill="#fff" color="#fff" />
                </span>
              </button>
            )}
          </div>
        )}

        {media?.kind === 'video' && (
          <div className="discord-direct-video-wrap" style={{ margin: '4px 0 0' }}>
            <video src={media.url} controls className="discord-direct-video" preload="metadata" />
          </div>
        )}

        {media?.kind === 'image' && (
          <a href={postHref} className="devshare-quote-img-wrap">
            <img src={media.url} alt={quotedPost.title} className="devshare-quote-img" loading="lazy" />
          </a>
        )}

        <div className="devshare-quote-stats">
          <span><ArrowBigUp size={13} /> {score}</span>
          <span><MessageSquare size={12} /> {commentCount}</span>
        </div>
      </div>
    )
  }

  // Direct Image URL -> renders image directly like Discord
  if (isDirectImgExt || preview?.isDirectImage) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="discord-direct-image-link"
        onClick={(e) => e.stopPropagation()}
        title="Open full image"
      >
        {!imgFailed ? (
          <img
            src={preview?.image || url}
            alt={title || 'Embedded image'}
            className="discord-direct-image"
            loading="lazy"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <span className="discord-fallback-pill">
            <ImageIcon size={14} /> {title || getHostname(url)} <ExternalLink size={12} />
          </span>
        )}
      </a>
    )
  }

  // Direct Video URL -> renders playable video inline
  if (isDirectVidExt || preview?.isDirectVideo) {
    return (
      <div className="discord-direct-video-wrap" onClick={(e) => e.stopPropagation()}>
        <video src={preview?.videoUrl || url} controls className="discord-direct-video" preload="metadata" />
        <a href={url} target="_blank" rel="noreferrer" className="discord-video-source-link">
          <Film size={12} /> {title || getHostname(url)} <ExternalLink size={11} />
        </a>
      </div>
    )
  }

  // YouTube (m.youtube.com, youtube.com, shorts, youtu.be) -> Discord-style card + clickable thumbnail/play
  if (ytId) {
    const thumbUrl = preview?.image || `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`
    const displayTitle = preview?.title || title || 'YouTube Video'
    const channelLabel = preview?.authorName || ''

    return (
      <div
        className={`discord-embed-card platform-youtube ${compact ? 'compact' : ''}`}
        style={{ '--embed-accent': '#FF0000' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="discord-embed-header">
          <span className="discord-embed-site">
            <Play size={11} fill="#FF0000" color="#FF0000" /> YouTube
          </span>
          <a href={url} target="_blank" rel="noreferrer" className="discord-embed-ext" title="Open on YouTube">
            <ExternalLink size={13} />
          </a>
        </div>

        <a href={url} target="_blank" rel="noreferrer" className="discord-embed-title">
          {displayTitle}
        </a>
        {channelLabel && <div className="discord-embed-meta">{channelLabel}</div>}

        <div className="discord-yt-media">
          {playingYt ? (
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1`}
              title={displayTitle}
              className="discord-yt-iframe"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <button
              type="button"
              className="discord-yt-thumb-btn"
              onClick={() => setPlayingYt(true)}
              aria-label={`Play ${displayTitle}`}
            >
              <img src={thumbUrl} alt={displayTitle} className="discord-yt-thumb-img" loading="lazy" />
              <span className="discord-yt-play-overlay">
                <Play size={22} fill="#fff" color="#fff" />
              </span>
            </button>
          )}
        </div>
      </div>
    )
  }

  // Generic OpenGraph / Social / Repo / Article Link -> Discord-style embed card with thumbnail
  const platformKey = preview?.platform || 'website'
  const pStyle = PLATFORM_STYLES[platformKey] || PLATFORM_STYLES.website
  const hostname = getHostname(url)
  const displaySite = preview?.siteName || (platformKey !== 'website' ? pStyle.label : hostname)
  const displayTitle = (preview?.title && preview.title !== url ? preview.title : '') || title || hostname
  const displayDesc = preview?.description && preview.description !== displayTitle ? preview.description : ''
  const thumbSrc = !imgFailed ? preview?.image : null

  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className={`discord-embed-card platform-${platformKey} ${compact ? 'compact' : ''}`}
      style={{ '--embed-accent': pStyle.color }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="discord-embed-body-row">
        <div className="discord-embed-text-col">
          <div className="discord-embed-header">
            <span className="discord-embed-site">
              <Link2 size={12} /> {displaySite}
            </span>
            <ExternalLink size={12} className="discord-embed-ext" />
          </div>
          <div className="discord-embed-title">{displayTitle}</div>
          {displayDesc && <p className="discord-embed-desc">{displayDesc}</p>}
          {displaySite.toLowerCase() !== hostname.toLowerCase() && (
            <div className="discord-embed-url">{hostname}</div>
          )}
        </div>

        {thumbSrc && (
          <div className="discord-embed-thumb-box">
            <img
              src={thumbSrc}
              alt={displayTitle}
              className="discord-embed-thumb-img"
              loading="lazy"
              onError={() => setImgFailed(true)}
            />
          </div>
        )}
      </div>
    </a>
  )
}

export default RichLinkCard

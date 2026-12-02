import React, { useMemo } from 'react'
import { Link2, ExternalLink } from 'lucide-react'
import CodeBlockViewer from './code-block-viewer'
import { parseInlineTokens, sanitizeUrl, parseMediaMeta } from './markdown-inline-parser'

function extractYoutubeId(url = '') {
  const m = String(url).match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-z0-9_-]{11})/i)
  return m ? m[1] : null
}

function getHostname(url = '') {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

function renderBlock(block, idx, compact) {
  const alignStyle = block.align && block.align !== 'left' ? { textAlign: block.align } : undefined
  if (block.type === 'code') return <CodeBlockViewer key={idx} content={block.content} lang={block.lang} />
  if (block.type === 'image') {
    return (
      <figure key={idx} className={`md-media-figure align-${block.align || 'center'}`}>
        <img src={sanitizeUrl(block.url)} alt={block.caption} className="md-inline-img" loading="lazy" />
        {block.caption && <figcaption className="md-media-caption">{block.caption}</figcaption>}
      </figure>
    )
  }
  if (block.type === 'video') {
    const ytId = extractYoutubeId(block.url)
    return (
      <figure key={idx} className={`md-media-figure md-video-figure align-${block.align || 'center'}`}>
        {ytId ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${ytId}`}
            title={block.caption || 'Video'}
            className="md-inline-video-iframe"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            loading="lazy"
          />
        ) : (
          <video src={sanitizeUrl(block.url)} controls className="md-inline-video" />
        )}
        {block.caption && <figcaption className="md-media-caption">{block.caption}</figcaption>}
      </figure>
    )
  }
  if (block.type === 'link') {
    const url = sanitizeUrl(block.url)
    return (
      <a key={idx} href={url} target="_blank" rel="noreferrer" className="md-inline-link-card" onClick={e => e.stopPropagation()}>
        <span className="md-inline-link-icon"><Link2 size={16} /></span>
        <span className="md-inline-link-info">
          <strong>{block.title || getHostname(url)}</strong>
          <small>{url}</small>
        </span>
        <ExternalLink size={14} className="md-inline-link-ext" />
      </a>
    )
  }
  if (block.type === 'blockquote') {
    return <blockquote key={idx} className="md-blockquote">{block.lines.map((l, k) => <div key={k}>{parseInlineTokens(l)}</div>)}</blockquote>
  }
  if (block.type === 'heading') {
    const Tag = `h${block.level}`
    return <Tag key={idx} className={`md-h${block.level}`} style={alignStyle}>{parseInlineTokens(block.text)}</Tag>
  }
  if (block.type === 'hr') return <hr key={idx} className="md-hr" />
  if (block.type === 'ul') return <ul key={idx} className="md-ul">{block.items.map((item, k) => <li key={k}>{parseInlineTokens(item)}</li>)}</ul>
  if (block.type === 'ol') return <ol key={idx} className="md-ol">{block.items.map((item, k) => <li key={k}>{parseInlineTokens(item)}</li>)}</ol>
  if (block.type === 'paragraph') {
    if (compact) return <span key={idx}>{parseInlineTokens(block.text)} </span>
    return <p key={idx} className="md-p" style={alignStyle}>{parseInlineTokens(block.text)}</p>
  }
  return null
}

const MarkdownRenderer = React.memo(function MarkdownRenderer({ content, compact = false }) {
  const renderedContent = useMemo(() => {
    if (!content) return []
    const lines = content.split('\n')
    const blocks = []
    let i = 0
    while (i < lines.length) {
      let line = lines[i]
      if (line.trimStart().startsWith('```')) {
        const lang = line.replace(/^```/, '').trim()
        const codeLines = []
        i++
        while (i < lines.length && !lines[i].trimStart().startsWith('```')) {
          codeLines.push(lines[i]); i++
        }
        blocks.push({ type: 'code', lang, content: codeLines.join('\n') })
        i++; continue
      }
      const trimmed = line.trim()
      if (!trimmed) { i++; continue }

      const vidM = trimmed.match(/^::video\[(.*?)\]\(([^\s)]+)\)$/)
      if (vidM) { blocks.push({ type: 'video', ...parseMediaMeta(vidM[1]), url: vidM[2] }); i++; continue }
      const linkM = trimmed.match(/^::link\[(.*?)\]\(([^\s)]+)\)$/)
      if (linkM) { blocks.push({ type: 'link', title: linkM[1], url: linkM[2] }); i++; continue }
      const imgM = trimmed.match(/^!\[(.*?)\]\(([^\s)]+)\)$/)
      if (imgM) { blocks.push({ type: 'image', ...parseMediaMeta(imgM[1]), url: imgM[2] }); i++; continue }

      let align = null
      const alignM = trimmed.match(/^\[align=(left|center|right)\]([\s\S]*)\[\/align\]$/)
      if (alignM) { align = alignM[1]; line = alignM[2] }

      const headingMatch = line.match(/^(#{1,6})\s+(.+)/)
      if (headingMatch) { blocks.push({ type: 'heading', level: headingMatch[1].length, text: headingMatch[2], align }); i++; continue }
      if (/^[-*_]{3,}$/.test(line.trim())) { blocks.push({ type: 'hr' }); i++; continue }
      if (line.startsWith('>')) {
        const bqLines = []
        while (i < lines.length && lines[i].startsWith('>')) { bqLines.push(lines[i].replace(/^>\s?/, '')); i++ }
        blocks.push({ type: 'blockquote', lines: bqLines }); continue
      }
      if (/^[-*+]\s/.test(line)) {
        const items = []
        while (i < lines.length && /^[-*+]\s/.test(lines[i])) { items.push(lines[i].replace(/^[-*+]\s/, '')); i++ }
        blocks.push({ type: 'ul', items }); continue
      }
      if (/^\d+\.\s/.test(line)) {
        const items = []
        while (i < lines.length && /^\d+\.\s/.test(lines[i])) { items.push(lines[i].replace(/^\d+\.\s/, '')); i++ }
        blocks.push({ type: 'ol', items }); continue
      }
      if (align) { blocks.push({ type: 'paragraph', text: line, align }); i++; continue }
      const paraLines = []
      while (i < lines.length && lines[i].trim() && !lines[i].startsWith('#') && !lines[i].startsWith('>') && !/^[-*+]\s/.test(lines[i]) && !/^\d+\.\s/.test(lines[i]) && !lines[i].trimStart().startsWith('```') && !/^[-*_]{3,}$/.test(lines[i].trim()) && !/^(\[align=|!\[.*?\]\(|::(video|link)\[)/.test(lines[i].trim())) {
        paraLines.push(lines[i]); i++
      }
      if (paraLines.length) blocks.push({ type: 'paragraph', text: paraLines.join(' ') })
    }
    return blocks.map((b, idx) => renderBlock(b, idx, compact))
  }, [content, compact])

  if (!content) return null
  return <div className="md-body">{renderedContent}</div>
})

export default MarkdownRenderer

import React from 'react'
import { resolveFontCss, resolveSizePx } from './rich-text-serializer'

export function sanitizeUrl(url = '') {
  const s = String(url).trim()
  return /^(https?:\/\/|\/uploads\/|\/covers\/)/i.test(s) ? s : 'about:blank'
}

export function parseMediaMeta(rawLabel = '') {
  const m = rawLabel.match(/\|align=(left|center|right)$/i)
  if (!m) return { caption: rawLabel, align: 'center' }
  return { caption: rawLabel.slice(0, m.index), align: m[1].toLowerCase() }
}

/**
 * Parse inline Markdown and safe styled tokens into pure React elements.
 */
export function parseInlineTokens(text) {
  const tokens = []
  let i = 0
  while (i < text.length) {
    if (text[i] === '`' && text[i + 1] !== '`') {
      const end = text.indexOf('`', i + 1)
      if (end !== -1) {
        tokens.push(<code key={i} className="md-inline-code">{text.slice(i + 1, end)}</code>)
        i = end + 1; continue
      }
    }
    if (text.startsWith('[u]', i)) {
      const end = text.indexOf('[/u]', i + 3)
      if (end !== -1) {
        tokens.push(<u key={i}>{parseInlineTokens(text.slice(i + 3, end))}</u>)
        i = end + 4; continue
      }
    }
    if (text.startsWith('[span ', i)) {
      const tagClose = text.indexOf(']', i + 6)
      if (tagClose !== -1) {
        let depth = 1
        let scan = tagClose + 1
        while (depth > 0 && scan < text.length) {
          const nextOpen = text.indexOf('[span ', scan)
          const nextClose = text.indexOf('[/span]', scan)
          if (nextClose === -1) { scan = -1; break }
          if (nextOpen !== -1 && nextOpen < nextClose) {
            depth++
            scan = nextOpen + 6
          } else {
            depth--
            scan = nextClose + 7
          }
        }
        if (scan !== -1) {
          const end = scan - 7
          const attrs = text.slice(i + 6, tagClose)
          const fontM = attrs.match(/font="([a-z0-9-]+)"/i)
          const sizeM = attrs.match(/size="(\d+)"/i)
          const style = {}
          if (fontM) {
            const css = resolveFontCss(fontM[1])
            if (css) style.fontFamily = css
          }
          if (sizeM) {
            const px = resolveSizePx(sizeM[1])
            if (px) style.fontSize = px
          }
          tokens.push(<span key={i} style={style}>{parseInlineTokens(text.slice(tagClose + 1, end))}</span>)
          i = scan; continue
        }
      }
    }
    if (text.startsWith('***', i)) {
      const end = text.indexOf('***', i + 3)
      if (end !== -1) {
        tokens.push(<strong key={i}><em>{parseInlineTokens(text.slice(i + 3, end))}</em></strong>)
        i = end + 3; continue
      }
    }
    if (text.startsWith('**', i)) {
      let end = text.indexOf('**', i + 2)
      if (end !== -1 && text[end + 2] === '*') {
        const inner = text.slice(i + 2, end)
        const singleStars = (inner.match(/(?<!\*)\*(?!\*)/g) || []).length
        if (singleStars % 2 === 1) end += 1
      }
      if (end !== -1) {
        tokens.push(<strong key={i}>{parseInlineTokens(text.slice(i + 2, end))}</strong>)
        i = end + 2; continue
      }
    }
    if (text[i] === '*' && text[i + 1] !== '*') {
      const end = text.indexOf('*', i + 1)
      if (end !== -1 && text[end + 1] !== '*') {
        tokens.push(<em key={i}>{parseInlineTokens(text.slice(i + 1, end))}</em>)
        i = end + 1; continue
      }
    }
    if (text.startsWith('~~', i)) {
      const end = text.indexOf('~~', i + 2)
      if (end !== -1) {
        tokens.push(<del key={i}>{parseInlineTokens(text.slice(i + 2, end))}</del>)
        i = end + 2; continue
      }
    }
    if (text.startsWith('==', i)) {
      const end = text.indexOf('==', i + 2)
      if (end !== -1) {
        tokens.push(<mark key={i} className="md-highlight">{parseInlineTokens(text.slice(i + 2, end))}</mark>)
        i = end + 2; continue
      }
    }
    if (text[i] === '!' && text[i + 1] === '[') {
      const altEnd = text.indexOf(']', i + 2)
      if (altEnd !== -1 && text[altEnd + 1] === '(') {
        const urlEnd = text.indexOf(')', altEnd + 2)
        if (urlEnd !== -1) {
          const { caption, align } = parseMediaMeta(text.slice(i + 2, altEnd))
          const sanitized = sanitizeUrl(text.slice(altEnd + 2, urlEnd))
          tokens.push(<img key={i} src={sanitized} alt={caption} className={`md-inline-img align-${align}`} />)
          i = urlEnd + 1; continue
        }
      }
    }
    if (text[i] === '[') {
      const labelEnd = text.indexOf(']', i + 1)
      if (labelEnd !== -1 && text[labelEnd + 1] === '(') {
        const urlEnd = text.indexOf(')', labelEnd + 2)
        if (urlEnd !== -1) {
          const label = text.slice(i + 1, labelEnd)
          const sanitized = sanitizeUrl(text.slice(labelEnd + 2, urlEnd))
          tokens.push(<a key={i} href={sanitized} target="_blank" rel="noreferrer" className="md-link">{label}</a>)
          i = urlEnd + 1; continue
        }
      }
    }
    if (text[i] === '@' && (i === 0 || /[\s(]/.test(text[i - 1]))) {
      const m = text.slice(i + 1).match(/^[a-zA-Z0-9_.-]{2,30}/)
      if (m) {
        tokens.push(<span key={i} className="md-mention">@{m[0]}</span>)
        i += 1 + m[0].length
        continue
      }
    }
    const start = i
    while (i < text.length && !['*', '`', '[', '!', '~', '=', '@'].includes(text[i])) i++
    if (i === start) i++
    tokens.push(text.slice(start, i))
  }
  return tokens
}

import {
  FONT_OPTIONS,
  MIN_FONT_SIZE,
  MAX_FONT_SIZE,
  clampFontSizeNum
} from './rich-text-font-config'

export { FONT_OPTIONS, PRESET_FONT_SIZES, MIN_FONT_SIZE, MAX_FONT_SIZE, clampFontSizeNum } from './rich-text-font-config'

const ALLOWED_FONT_IDS = new Set(FONT_OPTIONS.map(f => f.id))
const ALLOWED_ALIGNS = new Set(['left', 'center', 'right'])

export function resolveFontCss(fontId) {
  return FONT_OPTIONS.find(f => f.id === fontId)?.css || null
}

export function resolveSizePx(size) {
  const clamped = clampFontSizeNum(size)
  return clamped !== null ? `${clamped}px` : null
}

export function inferFontId(fontFamily = '') {
  const f = (fontFamily || '').toLowerCase()
  if (!f) return 'sans'
  for (const opt of FONT_OPTIONS) {
    if (opt.id !== 'sans' && opt.match.some(m => f.includes(m))) {
      return opt.id
    }
  }
  return 'sans'
}

export function inferSizeId(fontSize = '') {
  const clamped = clampFontSizeNum(fontSize)
  return clamped !== null ? String(clamped) : '16'
}

function escapeHtml(str = '') {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function sanitizeText(str = '') {
  return str.replace(/\u200B/g, '').replace(/\u00A0/g, ' ')
}

function serializeInlineNode(node) {
  if (!node) return ''
  if (node.nodeType === 3) return sanitizeText(node.nodeValue || '')
  if (node.nodeType !== 1) return ''

  const tag = node.nodeName.toUpperCase()
  if (tag === 'BR') return '\n'

  let inner = ''
  for (const child of node.childNodes) {
    inner += serializeInlineNode(child)
  }
  if (!inner) return ''
  if (tag === 'CODE') return `\`${inner.replace(/`/g, '')}\``

  let out = inner
  const st = node.style || {}
  const fontAttr = node.getAttribute?.('data-font') || (st.fontFamily ? inferFontId(st.fontFamily) : 'sans')
  const sizeNum = node.getAttribute?.('data-size')
    ? clampFontSizeNum(node.getAttribute('data-size'))
    : (st.fontSize ? clampFontSizeNum(st.fontSize) : 16)
  const hasFont = ALLOWED_FONT_IDS.has(fontAttr) && fontAttr !== 'sans'
  const hasSize = sizeNum !== null && sizeNum !== 16 && sizeNum >= MIN_FONT_SIZE && sizeNum <= MAX_FONT_SIZE

  if ((tag === 'SPAN' || tag === 'FONT') && (hasFont || hasSize)) {
    const parts = []
    if (hasFont) parts.push(`font="${fontAttr}"`)
    if (hasSize) parts.push(`size="${sizeNum}"`)
    out = `[span ${parts.join(' ')}]${out}[/span]`
  }

  const lead = out.match(/^\s*/)[0]
  const trail = out.match(/\s*$/)[0]
  const core = out.slice(lead.length, out.length - trail.length)
  if (!core) return out

  const isUnderline = tag === 'U' || (st.textDecorationLine || st.textDecoration || '').includes('underline')
  const isItalic = tag === 'EM' || tag === 'I' || st.fontStyle === 'italic'
  const isBold = tag === 'STRONG' || tag === 'B' || Number(st.fontWeight) >= 600 || st.fontWeight === 'bold'

  let wrapped = core
  if (isUnderline) wrapped = `[u]${wrapped}[/u]`
  if (isItalic) wrapped = `*${wrapped}*`
  if (isBold) wrapped = `**${wrapped}**`
  return `${lead}${wrapped}${trail}`
}

function getAlign(el) {
  const align = el?.style?.textAlign || el?.getAttribute?.('align') || ''
  return ALLOWED_ALIGNS.has(align) && align !== 'left' ? align : null
}

function wrapAlign(text, align) {
  return align ? `[align=${align}]${text}[/align]` : text
}

export function domToRichMarkdown(root) {
  if (!root) return ''
  const blocks = []
  let inlineBuf = ''

  const flushInline = () => {
    const cleaned = inlineBuf.replace(/\n+$/g, '').trimEnd()
    if (cleaned) blocks.push(cleaned)
    inlineBuf = ''
  }

  for (const node of root.childNodes) {
    if (node.nodeType === 3) {
      inlineBuf += sanitizeText(node.nodeValue || '')
      continue
    }
    if (node.nodeType !== 1) continue

    const tag = node.nodeName.toUpperCase()
    if (tag === 'HR') { flushInline(); blocks.push('---'); continue }
    if (tag === 'PRE') {
      flushInline()
      const lang = (node.getAttribute?.('data-lang') || 'text').trim() || 'text'
      const codeText = sanitizeText(node.textContent || '').replace(/\r\n/g, '\n').trimEnd()
      if (codeText) blocks.push(`\`\`\`${lang}\n${codeText}\n\`\`\``)
      continue
    }
    if (tag === 'UL' || tag === 'OL') {
      flushInline()
      const items = []
      let idx = 1
      for (const li of node.children) {
        if (li.nodeName.toUpperCase() !== 'LI') continue
        const txt = Array.from(li.childNodes).map(serializeInlineNode).join('').trim()
        if (txt) items.push(tag === 'OL' ? `${idx++}. ${txt}` : `- ${txt}`)
      }
      if (items.length) blocks.push(items.join('\n'))
      continue
    }
    if (tag === 'H1' || tag === 'H2' || tag === 'H3' || tag === 'BLOCKQUOTE' || tag === 'P' || tag === 'DIV') {
      flushInline()
      const align = getAlign(node)
      const content = Array.from(node.childNodes).map(serializeInlineNode).join('').replace(/\n+$/g, '')
      if (!content.trim()) {
        if (blocks.length && tag === 'P') blocks.push('')
        continue
      }
      if (tag === 'H1') blocks.push(wrapAlign(`# ${content}`, align))
      else if (tag === 'H2') blocks.push(wrapAlign(`## ${content}`, align))
      else if (tag === 'H3') blocks.push(wrapAlign(`### ${content}`, align))
      else if (tag === 'BLOCKQUOTE') blocks.push(content.split('\n').map(l => `> ${l}`).join('\n'))
      else blocks.push(wrapAlign(content, align))
      continue
    }
    inlineBuf += serializeInlineNode(node)
  }

  flushInline()
  return blocks.join('\n\n').replace(/\n{3,}/g, '\n\n').trim()
}

function inlineMarkdownToHtml(raw = '') {
  let s = escapeHtml(raw)
  s = s.replace(/`([^`]+)`/g, (_, code) => `<code>${code}</code>`)
  const innerSpanRe = /\[span\s+([^\]]+)\]((?:(?!\[span\s)[\s\S])*?)\[\/span\]/g
  while (innerSpanRe.test(s)) {
    s = s.replace(innerSpanRe, (_, attrs, inner) => {
      const fontM = attrs.match(/font=&quot;([a-z0-9-]+)&quot;/i)
      const sizeM = attrs.match(/size=&quot;(\d+)&quot;/i)
      const styles = []
      const dataAttrs = []
      if (fontM && ALLOWED_FONT_IDS.has(fontM[1])) {
        styles.push(`font-family:${resolveFontCss(fontM[1])}`)
        dataAttrs.push(`data-font="${fontM[1]}"`)
      }
      if (sizeM) {
        const clamped = clampFontSizeNum(sizeM[1])
        if (clamped !== null) {
          styles.push(`font-size:${clamped}px`)
          dataAttrs.push(`data-size="${clamped}"`)
        }
      }
      return styles.length ? `<span ${dataAttrs.join(' ')} style="${styles.join(';')}">${inner}</span>` : inner
    })
  }
  s = s.replace(/\[u\]([\s\S]*?)\[\/u\]/g, '<u>$1</u>')
  s = s.replace(/\*\*\*([\s\S]+?)\*\*\*/g, '<strong><em>$1</em></strong>')
  s = s.replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>')
  s = s.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>')
  return s
}

export function richMarkdownToHtml(markdown = '') {
  if (!markdown || !markdown.trim()) return ''
  const lines = markdown.split('\n')
  const out = []
  let i = 0

  while (i < lines.length) {
    let line = lines[i]
    if (!line.trim()) { i++; continue }

    if (line.trimStart().startsWith('```')) {
      const lang = escapeHtml(line.trimStart().slice(3).trim() || 'text')
      const codeLines = []
      i++
      while (i < lines.length && !lines[i].trimStart().startsWith('```')) {
        codeLines.push(escapeHtml(lines[i]))
        i++
      }
      out.push(`<pre class="rich-code-fence" data-lang="${lang}"><code>${codeLines.join('\n')}</code></pre>`)
      i++
      continue
    }

    let alignAttr = ''
    const alignMatch = line.match(/^\[align=(left|center|right)\]([\s\S]*)\[\/align\]$/)
    if (alignMatch) {
      if (alignMatch[1] !== 'left') alignAttr = ` style="text-align:${alignMatch[1]}"`
      line = alignMatch[2]
    }
    if (/^---+$/.test(line.trim())) { out.push('<hr>'); i++; continue }
    if (line.startsWith('### ')) { out.push(`<h3${alignAttr}>${inlineMarkdownToHtml(line.slice(4))}</h3>`); i++; continue }
    if (line.startsWith('## ')) { out.push(`<h2${alignAttr}>${inlineMarkdownToHtml(line.slice(3))}</h2>`); i++; continue }
    if (line.startsWith('# ')) { out.push(`<h1${alignAttr}>${inlineMarkdownToHtml(line.slice(2))}</h1>`); i++; continue }
    if (line.startsWith('> ')) {
      const qLines = []
      while (i < lines.length && lines[i].startsWith('> ')) { qLines.push(inlineMarkdownToHtml(lines[i].slice(2))); i++ }
      out.push(`<blockquote>${qLines.join('<br>')}</blockquote>`)
      continue
    }
    if (/^[-*] /.test(line)) {
      const liItems = []
      while (i < lines.length && /^[-*] /.test(lines[i])) { liItems.push(`<li>${inlineMarkdownToHtml(lines[i].slice(2))}</li>`); i++ }
      out.push(`<ul>${liItems.join('')}</ul>`)
      continue
    }
    if (/^\d+\. /.test(line)) {
      const liItems = []
      while (i < lines.length && /^\d+\. /.test(lines[i])) { liItems.push(`<li>${inlineMarkdownToHtml(lines[i].replace(/^\d+\. /, ''))}</li>`); i++ }
      out.push(`<ol>${liItems.join('')}</ol>`)
      continue
    }
    out.push(`<p${alignAttr}>${inlineMarkdownToHtml(line)}</p>`)
    i++
  }

  return out.length ? out.join('') : ''
}

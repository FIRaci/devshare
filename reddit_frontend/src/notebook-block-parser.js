/**
 * Notebook Block Parser:
 * Bi-directional converter between structured Markdown and blog/notebook blocks.
 * Supports: 'text', 'code', 'image' (center default), 'video' (center default), and 'link'.
 */

let blockCounter = 1

export function generateBlockId() {
  return `block_${Date.now()}_${blockCounter++}`
}

function parseMediaMeta(rawLabel = '') {
  const alignMatch = rawLabel.match(/\|align=(left|center|right)$/i)
  if (!alignMatch) {
    return { caption: rawLabel, align: 'center' }
  }
  return {
    caption: rawLabel.slice(0, alignMatch.index),
    align: alignMatch[1].toLowerCase()
  }
}

function formatMediaMeta(caption = '', align = 'center') {
  const cleanCaption = (caption || '').trim()
  const safeAlign = align === 'left' || align === 'right' ? align : 'center'
  return safeAlign === 'center' ? cleanCaption : `${cleanCaption}|align=${safeAlign}`
}

export function parseMarkdownToBlocks(markdown = '') {
  if (!markdown || typeof markdown !== 'string') {
    return [{ id: generateBlockId(), type: 'text', content: '' }]
  }

  const tokens = []
  let match

  const codeBlockRegex = /```(\w+)?\r?\n([\s\S]*?)```/g
  while ((match = codeBlockRegex.exec(markdown)) !== null) {
    tokens.push({
      type: 'code',
      startIndex: match.index,
      endIndex: match.index + match[0].length,
      lang: (match[1] || 'python').toLowerCase(),
      content: (match[2] || '').replace(/\r\n/g, '\n').trim()
    })
  }

  const isInsideCode = (s, e) => tokens.some(t => t.type === 'code' && s >= t.startIndex && e <= t.endIndex)

  const videoRegex = /::video\[(.*?)\]\(([^\s)]+)\)/g
  while ((match = videoRegex.exec(markdown)) !== null) {
    const s = match.index
    const e = s + match[0].length
    if (!isInsideCode(s, e)) {
      const { caption, align } = parseMediaMeta(match[1] || '')
      tokens.push({ type: 'video', startIndex: s, endIndex: e, caption, align, url: match[2] || '' })
    }
  }

  const linkRegex = /::link\[(.*?)\]\(([^\s)]+)\)/g
  while ((match = linkRegex.exec(markdown)) !== null) {
    const s = match.index
    const e = s + match[0].length
    if (!isInsideCode(s, e)) {
      tokens.push({ type: 'link', startIndex: s, endIndex: e, title: match[1] || '', url: match[2] || '' })
    }
  }

  const imageRegex = /!\[(.*?)\]\(([^\s)]+)\)/g
  while ((match = imageRegex.exec(markdown)) !== null) {
    const s = match.index
    const e = s + match[0].length
    if (!isInsideCode(s, e)) {
      const { caption, align } = parseMediaMeta(match[1] || '')
      tokens.push({ type: 'image', startIndex: s, endIndex: e, caption, align, url: match[2] || '' })
    }
  }

  tokens.sort((a, b) => a.startIndex - b.startIndex)

  const blocks = []
  let lastIndex = 0

  for (const token of tokens) {
    const textBefore = markdown.slice(lastIndex, token.startIndex).trim()
    if (textBefore) {
      blocks.push({ id: generateBlockId(), type: 'text', content: textBefore })
    }

    if (token.type === 'code') {
      blocks.push({ id: generateBlockId(), type: 'code', lang: token.lang, content: token.content })
    } else if (token.type === 'image' || token.type === 'video') {
      blocks.push({
        id: generateBlockId(),
        type: token.type,
        caption: token.caption,
        align: token.align,
        url: token.url
      })
    } else if (token.type === 'link') {
      blocks.push({ id: generateBlockId(), type: 'link', title: token.title, url: token.url })
    }

    lastIndex = token.endIndex
  }

  const remainingText = markdown.slice(lastIndex).trim()
  if (remainingText) {
    blocks.push({ id: generateBlockId(), type: 'text', content: remainingText })
  }

  if (blocks.length === 0) {
    blocks.push({ id: generateBlockId(), type: 'text', content: '' })
  }

  return blocks
}

export function compileBlocksToMarkdown(blocks = []) {
  if (!Array.isArray(blocks) || blocks.length === 0) return ''

  return blocks
    .map((block) => {
      if (block.type === 'code') {
        const lang = block.lang || 'python'
        const code = (block.content || '').trim()
        return `\`\`\`${lang}\n${code}\n\`\`\``
      }
      if (block.type === 'image') {
        if (!block.url) return ''
        return `![${formatMediaMeta(block.caption, block.align)}](${block.url.trim()})`
      }
      if (block.type === 'video') {
        if (!block.url) return ''
        return `::video[${formatMediaMeta(block.caption, block.align)}](${block.url.trim()})`
      }
      if (block.type === 'link') {
        if (!block.url) return ''
        return `::link[${(block.title || '').trim()}](${block.url.trim()})`
      }
      return (block.content || '').trim()
    })
    .filter(Boolean)
    .join('\n\n')
}

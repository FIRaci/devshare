import React, { useRef, useEffect, useCallback, useImperativeHandle, forwardRef } from 'react'
import {
  domToRichMarkdown,
  richMarkdownToHtml,
  resolveFontCss,
  resolveSizePx,
  inferFontId,
  inferSizeId
} from './rich-text-serializer'

function closestTag(node, tags, boundary) {
  let cur = node && node.nodeType === 3 ? node.parentElement : node
  while (cur && cur !== boundary) {
    if (tags.includes(cur.nodeName)) return cur
    cur = cur.parentElement
  }
  return null
}

function wrapRangeInElement(range, el, keepSelected = false) {
  const frag = range.extractContents()
  el.appendChild(frag)
  range.insertNode(el)
  const sel = window.getSelection()
  const newRange = document.createRange()
  newRange.selectNodeContents(el)
  if (!keepSelected) newRange.collapse(false)
  sel.removeAllRanges()
  sel.addRange(newRange)
  return newRange
}

function insertCollapsedStyledNode(range, el) {
  const zwsp = document.createTextNode('\u200B')
  el.appendChild(zwsp)
  range.insertNode(el)
  const sel = window.getSelection()
  const newRange = document.createRange()
  newRange.setStart(zwsp, 1)
  newRange.collapse(true)
  sel.removeAllRanges()
  sel.addRange(newRange)
}

export const RichTextCellEditor = forwardRef(function RichTextCellEditor(
  { value = '', onChange, onFormatStateChange, placeholder = 'Start writing your article...' },
  ref
) {
  const editorRef = useRef(null)
  const lastSerializedRef = useRef(null)
  const savedRangeRef = useRef(null)

  useEffect(() => {
    const el = editorRef.current
    if (!el) return
    if (lastSerializedRef.current === value) return
    lastSerializedRef.current = value
    el.innerHTML = richMarkdownToHtml(value)
  }, [value])

  const emitChange = useCallback(() => {
    const el = editorRef.current
    if (!el) return
    const md = domToRichMarkdown(el)
    if (md !== lastSerializedRef.current) {
      lastSerializedRef.current = md
      onChange?.(md)
    }
  }, [onChange])

  const readFormatState = useCallback(() => {
    const el = editorRef.current
    if (!el) return
    const sel = window.getSelection()
    if (!sel || !sel.rangeCount || !el.contains(sel.anchorNode)) return

    savedRangeRef.current = sel.getRangeAt(0).cloneRange()
    const anchorEl = sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode
    const computed = anchorEl ? window.getComputedStyle(anchorEl) : null

    const blockEl = closestTag(sel.anchorNode, ['H1', 'H2', 'H3', 'BLOCKQUOTE', 'LI', 'P', 'DIV'], el)
    let blockType = 'p'
    if (blockEl) {
      const n = blockEl.nodeName
      if (n === 'H1') blockType = 'h1'
      else if (n === 'H2') blockType = 'h2'
      else if (n === 'BLOCKQUOTE') blockType = 'blockquote'
    }

    const textAlign = blockEl?.style?.textAlign || computed?.textAlign || 'left'
    const align = textAlign === 'center' || textAlign === 'right' ? textAlign : 'left'
    const fontSpan = closestTag(sel.anchorNode, ['SPAN'], el)

    onFormatStateChange?.({
      bold: document.queryCommandState('bold'),
      italic: document.queryCommandState('italic'),
      underline: document.queryCommandState('underline'),
      code: Boolean(closestTag(sel.anchorNode, ['CODE'], el)),
      ul: document.queryCommandState('insertUnorderedList'),
      ol: document.queryCommandState('insertOrderedList'),
      blockType,
      align,
      fontId: fontSpan?.getAttribute('data-font') || inferFontId(computed?.fontFamily),
      sizeId: fontSpan?.getAttribute('data-size') || inferSizeId(computed?.fontSize)
    })
  }, [onFormatStateChange])

  useEffect(() => {
    const onSel = () => readFormatState()
    document.addEventListener('selectionchange', onSel)
    return () => document.removeEventListener('selectionchange', onSel)
  }, [readFormatState])

  const restoreOrFocusEnd = useCallback(() => {
    const el = editorRef.current
    if (!el) return null
    el.focus()
    const sel = window.getSelection()
    if (sel.rangeCount && el.contains(sel.anchorNode)) {
      return sel.getRangeAt(0)
    }
    if (savedRangeRef.current && el.contains(savedRangeRef.current.startContainer)) {
      sel.removeAllRanges()
      sel.addRange(savedRangeRef.current)
      return savedRangeRef.current
    }
    const r = document.createRange()
    r.selectNodeContents(el)
    r.collapse(false)
    sel.removeAllRanges()
    sel.addRange(r)
    return r
  }, [])

  useImperativeHandle(ref, () => ({
    execAction(action, param) {
      const el = editorRef.current
      if (!el) return
      const range = restoreOrFocusEnd()
      if (!range) return

      if (action === 'bold' || action === 'italic' || action === 'underline') {
        document.execCommand(action, false)
      } else if (action === 'ul') {
        document.execCommand('insertUnorderedList', false)
      } else if (action === 'ol') {
        document.execCommand('insertOrderedList', false)
      } else if (action === 'hr') {
        document.execCommand('insertHorizontalRule', false)
      } else if (action === 'align') {
        const cmd = param === 'center' ? 'justifyCenter' : param === 'right' ? 'justifyRight' : 'justifyLeft'
        document.execCommand(cmd, false)
      } else if (action === 'block') {
        const currentBlock = closestTag(range.startContainer, ['H1', 'H2', 'BLOCKQUOTE'], el)
        const target = (currentBlock && currentBlock.nodeName.toLowerCase() === param) ? 'p' : param
        document.execCommand('formatBlock', false, `<${target}>`)
      } else if (action === 'code') {
        const existingCode = closestTag(range.startContainer, ['CODE'], el)
        if (existingCode) {
          const textNode = document.createTextNode(existingCode.textContent.replace(/\u200B/g, ''))
          existingCode.replaceWith(textNode)
        } else {
          const codeEl = document.createElement('code')
          if (range.collapsed) insertCollapsedStyledNode(range, codeEl)
          else wrapRangeInElement(range, codeEl)
        }
      } else if (action === 'font' || action === 'size') {
        const existingSpan = closestTag(range.startContainer, ['SPAN'], el)
        if (existingSpan && (range.collapsed || existingSpan.textContent.trim() === '' || range.toString() === existingSpan.textContent)) {
          if (action === 'font') {
            const css = resolveFontCss(param)
            if (css && param !== 'sans') {
              existingSpan.setAttribute('data-font', param)
              existingSpan.style.fontFamily = css
            } else {
              existingSpan.removeAttribute('data-font')
              existingSpan.style.fontFamily = ''
            }
          } else {
            const px = resolveSizePx(param)
            if (px && param !== '16') {
              existingSpan.setAttribute('data-size', param)
              existingSpan.style.fontSize = px
            } else {
              existingSpan.removeAttribute('data-size')
              existingSpan.style.fontSize = ''
            }
          }
        } else {
          const span = document.createElement('span')
          if (action === 'font') {
            const css = resolveFontCss(param)
            if (css && (param !== 'sans' || existingSpan)) {
              span.setAttribute('data-font', param)
              span.style.fontFamily = css
            }
          } else {
            const px = resolveSizePx(param)
            if (px && (param !== '16' || existingSpan)) {
              span.setAttribute('data-size', param)
              span.style.fontSize = px
            }
          }
          if (range.collapsed) insertCollapsedStyledNode(range, span)
          else savedRangeRef.current = wrapRangeInElement(range, span, true).cloneRange()
        }
      }

      emitChange()
      setTimeout(readFormatState, 0)
    }
  }), [restoreOrFocusEnd, emitChange, readFormatState])

  const handleKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey) {
      const k = e.key.toLowerCase()
      if (k === 'b' || k === 'i' || k === 'u') {
        e.preventDefault()
        document.execCommand(k === 'b' ? 'bold' : k === 'i' ? 'italic' : 'underline', false)
        emitChange()
        setTimeout(readFormatState, 0)
      }
    }
  }

  const handlePaste = (e) => {
    e.preventDefault()
    const text = e.clipboardData?.getData('text/plain') || ''
    document.execCommand('insertText', false, text)
    emitChange()
  }

  return (
    <div
      ref={editorRef}
      className="rich-text-editor-surface"
      contentEditable
      suppressContentEditableWarning
      data-placeholder={placeholder}
      onInput={emitChange}
      onKeyDown={handleKeyDown}
      onKeyUp={readFormatState}
      onMouseUp={readFormatState}
      onBlur={emitChange}
      onPaste={handlePaste}
    />
  )
})

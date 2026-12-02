import React, { useState, useEffect, useRef, useCallback } from 'react'
import toast from 'react-hot-toast'
import { NotebookCellItem } from './notebook-cell-item'
import { NotebookInsertStrip } from './notebook-add-controls'
import { NotebookViewTabs } from './notebook-view-tabs'
import { parseMarkdownToBlocks, compileBlocksToMarkdown, generateBlockId } from './notebook-block-parser'
import { getLanguageOption } from './language-options'
import { getToken } from './api'

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001'

export default function NotebookEditor({ value = '', onChange }) {
  const [mode, setMode] = useState('notebook')
  const [blocks, setBlocks] = useState(() => parseMarkdownToBlocks(value))
  const lastEmittedValue = useRef(value)

  useEffect(() => {
    if (value !== lastEmittedValue.current) {
      lastEmittedValue.current = value
      setBlocks(parseMarkdownToBlocks(value))
    }
  }, [value])

  const commitBlocks = useCallback((updater) => {
    setBlocks(prev => {
      const next = updater(prev)
      if (!next || next === prev) return prev
      const compiled = compileBlocksToMarkdown(next)
      lastEmittedValue.current = compiled
      queueMicrotask(() => onChange?.(compiled))
      return next
    })
  }, [onChange])

  const handleUpdateContent = useCallback((blockId, content) => {
    commitBlocks(prev => prev.map(b => b.id === blockId ? { ...b, content } : b))
  }, [commitBlocks])

  const handleUpdateLang = useCallback((blockId, lang, sampleCode) => {
    const template = sampleCode || getLanguageOption(lang)?.sample || ''
    commitBlocks(prev => prev.map(b => b.id === blockId ? { ...b, lang, content: template } : b))
  }, [commitBlocks])

  const handleLoadTemplate = useCallback((blockId, sampleCode) => {
    commitBlocks(prev => prev.map(b => b.id === blockId ? { ...b, content: sampleCode } : b))
  }, [commitBlocks])

  const handleUpdateMedia = useCallback((blockId, updates) => {
    commitBlocks(prev => prev.map(b => b.id === blockId ? { ...b, ...updates } : b))
  }, [commitBlocks])

  const handleUploadMediaFile = useCallback(async (file, blockId, mediaKind = 'image') => {
    const token = getToken()
    const fd = new FormData()
    fd.append('file', file)
    const label = mediaKind === 'video' ? 'video' : 'image'
    const tId = toast.loading(`Uploading ${label}...`)
    try {
      const res = await fetch(`${API}/upload`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd
      })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || 'Upload failed')
      toast.success(`${label.charAt(0).toUpperCase() + label.slice(1)} uploaded!`, { id: tId })
      handleUpdateMedia(blockId, { url: d.url })
    } catch (err) {
      toast.error(err.message || 'Upload failed', { id: tId })
    }
  }, [handleUpdateMedia])

  const handleMoveBlock = useCallback((index, direction) => {
    commitBlocks(prev => {
      const targetIndex = index + direction
      if (targetIndex < 0 || targetIndex >= prev.length) return prev
      const next = [...prev]
      const [moved] = next.splice(index, 1)
      next.splice(targetIndex, 0, moved)
      return next
    })
  }, [commitBlocks])

  const handleRemoveBlock = useCallback((blockId) => {
    commitBlocks(prev => (prev.length <= 1 ? prev : prev.filter(b => b.id !== blockId)))
  }, [commitBlocks])

  const handleAddBlock = useCallback((index, type, lang = 'python') => {
    const defaultSample = type === 'code' ? (getLanguageOption(lang)?.sample || '') : ''
    const isMedia = type === 'image' || type === 'video'
    const newBlock = {
      id: generateBlockId(),
      type,
      lang: type === 'code' ? lang : undefined,
      content: defaultSample,
      url: isMedia || type === 'link' ? '' : undefined,
      caption: isMedia ? '' : undefined,
      align: isMedia ? 'center' : undefined,
      title: type === 'link' ? '' : undefined
    }
    commitBlocks(prev => {
      const next = [...prev]
      next.splice(index, 0, newBlock)
      return next
    })
  }, [commitBlocks])

  const handleSwitchMode = (newMode) => {
    if (newMode === 'notebook') setBlocks(parseMarkdownToBlocks(value))
    setMode(newMode)
  }

  const textCount = blocks.filter(b => b.type === 'text').length
  const codeCount = blocks.filter(b => b.type === 'code').length
  const mediaCount = blocks.filter(b => b.type === 'image' || b.type === 'video' || b.type === 'link').length

  return (
    <div className="notebook-editor-container">
      <NotebookViewTabs
        mode={mode}
        onSwitchMode={handleSwitchMode}
        textCount={textCount}
        codeCount={codeCount}
        mediaCount={mediaCount}
      />

      {mode === 'raw' ? (
        <textarea
          className="md-editor notebook-raw-textarea"
          value={value}
          onChange={e => {
            lastEmittedValue.current = e.target.value
            onChange?.(e.target.value)
          }}
          placeholder="Write raw markdown or structured blocks (```lang, ![caption](url), ::video[caption](url), ::link[title](url))..."
          rows={14}
        />
      ) : (
        <div className="notebook-cells-list">
          {blocks.map((block, idx) => (
            <React.Fragment key={block.id}>
              <NotebookCellItem
                block={block}
                index={idx}
                totalBlocks={blocks.length}
                onUpdateContent={handleUpdateContent}
                onUpdateLang={handleUpdateLang}
                onLoadTemplate={handleLoadTemplate}
                onUpdateMedia={handleUpdateMedia}
                onUploadMediaFile={handleUploadMediaFile}
                onMoveBlock={handleMoveBlock}
                onRemoveBlock={handleRemoveBlock}
              />
              {idx < blocks.length - 1 && (
                <NotebookInsertStrip
                  isEnd={false}
                  onAdd={(type, lang) => handleAddBlock(idx + 1, type, lang)}
                />
              )}
            </React.Fragment>
          ))}
          <NotebookInsertStrip
            isEnd={true}
            onAdd={(type, lang) => handleAddBlock(blocks.length, type, lang)}
          />
        </div>
      )}
    </div>
  )
}

import React, { useRef, useState } from 'react'
import { Upload, Link as LinkIcon, RefreshCw } from 'lucide-react'
import { MediaAlignControl } from './notebook-media-align-control'

export const NotebookImageCell = React.memo(function NotebookImageCell({
  block,
  onUpdateMedia,
  onUploadMediaFile
}) {
  const fileInputRef = useRef(null)
  const [urlInput, setUrlInput] = useState(block.url || '')
  const [dragOver, setDragOver] = useState(false)
  const [uploading, setUploading] = useState(false)
  const align = block.align || 'center'

  const handleFileSelected = async (file) => {
    if (!file || !file.type.startsWith('image/')) return
    setUploading(true)
    await onUploadMediaFile(file, block.id, 'image')
    setUploading(false)
  }

  const applyUrl = () => {
    let trimmed = urlInput.trim()
    if (!trimmed) return
    if (!trimmed.startsWith('/') && !/^https?:\/\//i.test(trimmed)) {
      trimmed = `https://${trimmed}`
    }
    onUpdateMedia(block.id, { url: trimmed })
  }

  if (block.url) {
    return (
      <div className="notebook-image-preview-box">
        <div className="notebook-media-toolbar-row">
          <span className="notebook-media-label">Alignment:</span>
          <MediaAlignControl
            align={align}
            onChange={(nextAlign) => onUpdateMedia(block.id, { align: nextAlign })}
          />
          <button
            type="button"
            className="notebook-image-change-btn"
            onClick={() => {
              onUpdateMedia(block.id, { url: '' })
              setUrlInput('')
            }}
          >
            <RefreshCw size={12} /> Change Image
          </button>
        </div>

        <div className={`notebook-media-stage align-${align}`}>
          <img
            src={block.url}
            alt={block.caption || 'Blog image'}
            className="notebook-image-preview-img"
          />
        </div>

        <input
          type="text"
          className="notebook-image-caption-input"
          placeholder="Add an optional image caption..."
          value={block.caption || ''}
          onChange={e => onUpdateMedia(block.id, { caption: e.target.value })}
        />
      </div>
    )
  }

  return (
    <div
      className={`notebook-image-dropzone ${dragOver ? 'drag-over' : ''}`}
      onDragOver={e => { e.preventDefault(); setDragOver(true) }}
      onDragLeave={() => setDragOver(false)}
      onDrop={e => {
        e.preventDefault()
        setDragOver(false)
        handleFileSelected(e.dataTransfer.files?.[0])
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={e => handleFileSelected(e.target.files?.[0])}
      />
      <div className="notebook-image-dropzone-content">
        <Upload size={20} color="var(--primary)" />
        <p className="notebook-image-drop-title">
          {uploading ? 'Uploading image...' : 'Drop image here or browse'}
        </p>
        <div className="notebook-image-actions-row">
          <button
            type="button"
            className="btn-outline"
            style={{ padding: '6px 14px', fontSize: 12 }}
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
          >
            Choose File
          </button>
          <span className="notebook-or-divider">or</span>
          <div className="notebook-url-input-group">
            <LinkIcon size={13} color="var(--text-2)" />
            <input
              type="url"
              placeholder="Paste image URL (https://...)"
              value={urlInput}
              onChange={e => setUrlInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') { e.preventDefault(); applyUrl() }
              }}
            />
            <button type="button" className="btn-post" style={{ padding: '5px 10px', fontSize: 11 }} onClick={applyUrl}>
              Embed
            </button>
          </div>
        </div>
      </div>
    </div>
  )
})

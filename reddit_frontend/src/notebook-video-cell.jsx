import React, { useRef, useState } from 'react'
import { Video, Link as LinkIcon, RefreshCw } from 'lucide-react'
import { MediaAlignControl } from './notebook-media-align-control'

function extractYoutubeId(url = '') {
  const m = String(url).match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-z0-9_-]{11})/i)
  return m ? m[1] : null
}

export const NotebookVideoCell = React.memo(function NotebookVideoCell({
  block,
  onUpdateMedia,
  onUploadMediaFile
}) {
  const fileInputRef = useRef(null)
  const [urlInput, setUrlInput] = useState(block.url || '')
  const [uploading, setUploading] = useState(false)
  const align = block.align || 'center'

  const handleFileSelected = async (file) => {
    if (!file || !file.type.startsWith('video/')) return
    setUploading(true)
    await onUploadMediaFile(file, block.id, 'video')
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
    const ytId = extractYoutubeId(block.url)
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
            <RefreshCw size={12} /> Change Video
          </button>
        </div>

        <div className={`notebook-media-stage align-${align}`}>
          {ytId ? (
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${ytId}`}
              title={block.caption || 'YouTube Video'}
              className="notebook-video-iframe"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <video src={block.url} controls className="notebook-video-player" />
          )}
        </div>

        <input
          type="text"
          className="notebook-image-caption-input"
          placeholder="Add an optional video caption..."
          value={block.caption || ''}
          onChange={e => onUpdateMedia(block.id, { caption: e.target.value })}
        />
      </div>
    )
  }

  return (
    <div className="notebook-image-dropzone">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        hidden
        onChange={e => handleFileSelected(e.target.files?.[0])}
      />
      <div className="notebook-image-dropzone-content">
        <Video size={20} color="#F59E0B" />
        <p className="notebook-image-drop-title">
          {uploading ? 'Uploading video (up to 50MB)...' : 'Upload MP4/WebM or embed a YouTube link'}
        </p>
        <div className="notebook-image-actions-row">
          <button
            type="button"
            className="btn-outline"
            style={{ padding: '6px 14px', fontSize: 12 }}
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
          >
            Upload Video
          </button>
          <span className="notebook-or-divider">or</span>
          <div className="notebook-url-input-group">
            <LinkIcon size={13} color="var(--text-2)" />
            <input
              type="url"
              placeholder="Paste YouTube or .mp4 URL..."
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

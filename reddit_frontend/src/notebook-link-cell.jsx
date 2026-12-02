import React from 'react'
import { Link as LinkIcon, ExternalLink } from 'lucide-react'

function getHostname(url = '') {
  try {
    return new URL(url.startsWith('http') ? url : `https://${url}`).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export const NotebookLinkCell = React.memo(function NotebookLinkCell({ block, onUpdateMedia }) {
  const rawUrl = block.url || ''
  const title = block.title || ''
  const hostname = rawUrl ? getHostname(rawUrl) : ''

  const normalizeOnBlur = () => {
    const trimmed = rawUrl.trim()
    if (trimmed && !/^https?:\/\//i.test(trimmed)) {
      onUpdateMedia(block.id, { url: `https://${trimmed}` })
    }
  }

  return (
    <div className="notebook-link-cell">
      <div className="notebook-link-inputs">
        <div className="notebook-url-input-group">
          <LinkIcon size={14} color="#06B6D4" />
          <input
            type="url"
            placeholder="Paste URL (https://github.com/..., https://...)"
            value={rawUrl}
            onChange={e => onUpdateMedia(block.id, { url: e.target.value })}
            onBlur={normalizeOnBlur}
          />
        </div>
        <input
          type="text"
          className="notebook-image-caption-input"
          placeholder="Optional link label / title (defaults to domain)"
          value={title}
          onChange={e => onUpdateMedia(block.id, { title: e.target.value })}
        />
      </div>

      {rawUrl && (
        <div className="notebook-link-preview-card">
          <div className="notebook-link-preview-icon">
            <LinkIcon size={16} />
          </div>
          <div className="notebook-link-preview-meta">
            <strong>{title || hostname}</strong>
            <span>{rawUrl}</span>
          </div>
          <ExternalLink size={14} color="var(--text-2)" />
        </div>
      )}
    </div>
  )
})

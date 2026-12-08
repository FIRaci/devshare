import React from 'react'
import { Link as LinkIcon } from 'lucide-react'
import RichLinkCard from './rich-link-card'

export const NotebookLinkCell = React.memo(function NotebookLinkCell({ block, onUpdateMedia }) {
  const rawUrl = block.url || ''
  const title = block.title || ''
  const previewUrl = rawUrl.trim() ? (rawUrl.trim().match(/^https?:\/\//i) ? rawUrl.trim() : `https://${rawUrl.trim()}`) : ''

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

      {previewUrl && (
        <RichLinkCard url={previewUrl} title={title} compact />
      )}
    </div>
  )
})

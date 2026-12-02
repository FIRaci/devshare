import React from 'react'
import { Type, Code, Image as ImageIcon, Video, Link as LinkIcon } from 'lucide-react'

const INSERT_OPTIONS = [
  { type: 'text', label: 'Text', Icon: Type, cls: 'text' },
  { type: 'code', label: 'Code', Icon: Code, cls: 'code', arg: 'python' },
  { type: 'image', label: 'Image', Icon: ImageIcon, cls: 'image' },
  { type: 'video', label: 'Video', Icon: Video, cls: 'video' },
  { type: 'link', label: 'Link', Icon: LinkIcon, cls: 'link' }
]

/**
 * Unified block insertion strip displayed cleanly between cells and at the article bottom.
 */
export const NotebookInsertStrip = React.memo(function NotebookInsertStrip({
  onAdd,
  isEnd = false
}) {
  return (
    <div className={`notebook-insert-strip ${isEnd ? 'is-end' : 'is-inter'}`}>
      {isEnd && <span className="notebook-insert-label">Add section:</span>}
      <div className="notebook-insert-buttons">
        {INSERT_OPTIONS.map(({ type, label, Icon, cls, arg }) => (
          <button
            key={type}
            type="button"
            className={`notebook-inter-btn ${isEnd ? `btn-end-${cls}` : ''}`}
            onClick={() => onAdd(type, arg)}
          >
            <Icon size={isEnd ? 13 : 11} />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </div>
  )
})

import React from 'react'
import { AlignLeft, AlignCenter, AlignRight } from 'lucide-react'

const ALIGN_OPTIONS = [
  { id: 'left', label: 'Left', Icon: AlignLeft },
  { id: 'center', label: 'Center', Icon: AlignCenter },
  { id: 'right', label: 'Right', Icon: AlignRight }
]

/**
 * Reusable alignment control for Image and Video notebook cells (defaults to center).
 */
export const MediaAlignControl = React.memo(function MediaAlignControl({ align = 'center', onChange }) {
  return (
    <div className="media-align-group" role="group" aria-label="Media alignment">
      {ALIGN_OPTIONS.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          className={`media-align-btn ${align === id ? 'active' : ''}`}
          title={`Align ${label}`}
          onClick={() => onChange(id)}
        >
          <Icon size={13} />
          <span>{label}</span>
        </button>
      ))}
    </div>
  )
})

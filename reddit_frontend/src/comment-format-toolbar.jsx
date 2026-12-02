import React from 'react'
import {
  Bold,
  Italic,
  Underline,
  Code,
  Code2,
  Hash,
  Quote,
  List,
  ListOrdered,
  Minus,
  Eye
} from 'lucide-react'

const keepSelection = (e) => e.preventDefault()

/**
 * Compact WYSIWYG formatting bar for comments (intentionally excludes font family and font size).
 */
export const CommentFormatToolbar = React.memo(function CommentFormatToolbar({
  formatState = {},
  preview = false,
  onCommand,
  onOpenCodeModal,
  onTogglePreview
}) {
  const {
    bold = false,
    italic = false,
    underline = false,
    code = false,
    ul = false,
    ol = false,
    blockType = 'p'
  } = formatState

  return (
    <div className="md-toolbar comment-md-toolbar" role="toolbar" aria-label="Comment formatting">
      <button type="button" className={`md-tool ${bold ? 'active' : ''}`} title="Bold (Ctrl+B)" onMouseDown={keepSelection} onClick={() => onCommand('bold')}>
        <Bold size={13} />
      </button>
      <button type="button" className={`md-tool ${italic ? 'active' : ''}`} title="Italic (Ctrl+I)" onMouseDown={keepSelection} onClick={() => onCommand('italic')}>
        <Italic size={13} />
      </button>
      <button type="button" className={`md-tool ${underline ? 'active' : ''}`} title="Underline (Ctrl+U)" onMouseDown={keepSelection} onClick={() => onCommand('underline')}>
        <Underline size={13} />
      </button>
      <button type="button" className={`md-tool ${code ? 'active' : ''}`} title="Inline Code" onMouseDown={keepSelection} onClick={() => onCommand('code')}>
        <Code size={13} />
      </button>
      <button type="button" className="md-tool md-tool-code" title="Insert Code Snippet" onMouseDown={keepSelection} onClick={onOpenCodeModal}>
        <Code2 size={13} color="var(--primary)" />
      </button>

      <div className="md-tool-sep" />

      <button type="button" className={`md-tool ${blockType === 'h2' ? 'active' : ''}`} title="Heading" onMouseDown={keepSelection} onClick={() => onCommand('block', 'h2')}>
        <Hash size={13} />
      </button>
      <button type="button" className={`md-tool ${blockType === 'blockquote' ? 'active' : ''}`} title="Quote" onMouseDown={keepSelection} onClick={() => onCommand('block', 'blockquote')}>
        <Quote size={13} />
      </button>
      <button type="button" className={`md-tool ${ul ? 'active' : ''}`} title="Bullet List" onMouseDown={keepSelection} onClick={() => onCommand('ul')}>
        <List size={13} />
      </button>
      <button type="button" className={`md-tool ${ol ? 'active' : ''}`} title="Numbered List" onMouseDown={keepSelection} onClick={() => onCommand('ol')}>
        <ListOrdered size={13} />
      </button>
      <button type="button" className="md-tool" title="Divider" onMouseDown={keepSelection} onClick={() => onCommand('hr')}>
        <Minus size={13} />
      </button>

      <div className="md-tool-sep" />

      <button
        type="button"
        className={`md-tool comment-preview-toggle ${preview ? 'active' : ''}`}
        title={preview ? 'Back to Edit' : 'Preview Comment'}
        onClick={onTogglePreview}
      >
        <Eye size={13} />
        <span>Preview</span>
      </button>
    </div>
  )
})

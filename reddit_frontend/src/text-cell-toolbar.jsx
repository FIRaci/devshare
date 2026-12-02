import React from 'react'
import {
  Bold,
  Italic,
  Underline,
  Code,
  Quote,
  List,
  ListOrdered,
  Minus,
  AlignLeft,
  AlignCenter,
  AlignRight
} from 'lucide-react'
import { FontFamilyPicker } from './font-family-picker'
import { FontSizePicker } from './font-size-picker'

const keepSelection = (e) => e.preventDefault()

export const TextCellToolbar = React.memo(function TextCellToolbar({
  formatState = {},
  onCommand
}) {
  const {
    bold = false,
    italic = false,
    underline = false,
    code = false,
    ul = false,
    ol = false,
    blockType = 'p',
    align = 'left',
    fontId = 'sans',
    sizeId = '16'
  } = formatState

  return (
    <div className="text-cell-toolbar docx-toolbar" role="toolbar" aria-label="Text formatting">
      <select
        className="docx-toolbar-select docx-style-select"
        value={blockType}
        onChange={e => onCommand('block', e.target.value)}
        title="Text style"
      >
        <option value="p">Normal</option>
        <option value="h1">Heading 1</option>
        <option value="h2">Heading 2</option>
        <option value="blockquote">Quote</option>
      </select>

      <FontFamilyPicker
        fontId={fontId}
        onSelectFont={font => onCommand('font', font)}
      />

      <FontSizePicker
        sizeId={sizeId}
        onSelectSize={size => onCommand('size', size)}
      />

      <span className="text-cell-tool-sep" />

      <button
        type="button"
        className={`text-cell-tool-btn ${bold ? 'active' : ''}`}
        title="Bold (Ctrl+B)"
        onMouseDown={keepSelection}
        onClick={() => onCommand('bold')}
      >
        <Bold size={13} />
      </button>
      <button
        type="button"
        className={`text-cell-tool-btn ${italic ? 'active' : ''}`}
        title="Italic (Ctrl+I)"
        onMouseDown={keepSelection}
        onClick={() => onCommand('italic')}
      >
        <Italic size={13} />
      </button>
      <button
        type="button"
        className={`text-cell-tool-btn ${underline ? 'active' : ''}`}
        title="Underline (Ctrl+U)"
        onMouseDown={keepSelection}
        onClick={() => onCommand('underline')}
      >
        <Underline size={13} />
      </button>
      <button
        type="button"
        className={`text-cell-tool-btn ${code ? 'active' : ''}`}
        title="Inline Code"
        onMouseDown={keepSelection}
        onClick={() => onCommand('code')}
      >
        <Code size={13} />
      </button>

      <span className="text-cell-tool-sep" />

      <button
        type="button"
        className={`text-cell-tool-btn ${align === 'left' ? 'active' : ''}`}
        title="Align Left"
        onMouseDown={keepSelection}
        onClick={() => onCommand('align', 'left')}
      >
        <AlignLeft size={13} />
      </button>
      <button
        type="button"
        className={`text-cell-tool-btn ${align === 'center' ? 'active' : ''}`}
        title="Align Center"
        onMouseDown={keepSelection}
        onClick={() => onCommand('align', 'center')}
      >
        <AlignCenter size={13} />
      </button>
      <button
        type="button"
        className={`text-cell-tool-btn ${align === 'right' ? 'active' : ''}`}
        title="Align Right"
        onMouseDown={keepSelection}
        onClick={() => onCommand('align', 'right')}
      >
        <AlignRight size={13} />
      </button>

      <span className="text-cell-tool-sep" />

      <button
        type="button"
        className={`text-cell-tool-btn ${blockType === 'blockquote' ? 'active' : ''}`}
        title="Quote"
        onMouseDown={keepSelection}
        onClick={() => onCommand('block', 'blockquote')}
      >
        <Quote size={13} />
      </button>
      <button
        type="button"
        className={`text-cell-tool-btn ${ul ? 'active' : ''}`}
        title="Bullet List"
        onMouseDown={keepSelection}
        onClick={() => onCommand('ul')}
      >
        <List size={13} />
      </button>
      <button
        type="button"
        className={`text-cell-tool-btn ${ol ? 'active' : ''}`}
        title="Numbered List"
        onMouseDown={keepSelection}
        onClick={() => onCommand('ol')}
      >
        <ListOrdered size={13} />
      </button>
      <button
        type="button"
        className="text-cell-tool-btn"
        title="Horizontal Divider"
        onMouseDown={keepSelection}
        onClick={() => onCommand('hr')}
      >
        <Minus size={13} />
      </button>
    </div>
  )
})

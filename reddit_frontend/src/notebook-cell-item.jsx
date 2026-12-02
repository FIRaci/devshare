import React, { useRef, useState } from 'react'
import { Lock, ArrowUp, ArrowDown, Trash2, Sparkles, Image as ImageIcon, Video, Link as LinkIcon } from 'lucide-react'
import { LanguageCombobox } from './language-combobox'
import { TextCellToolbar } from './text-cell-toolbar'
import { RichTextCellEditor } from './rich-text-cell-editor'
import { NotebookImageCell } from './notebook-image-cell'
import { NotebookVideoCell } from './notebook-video-cell'
import { NotebookLinkCell } from './notebook-link-cell'
import { getLanguageOption } from './language-options'

const BADGE_LABELS = {
  text: 'Text',
  code: 'Code',
  image: 'Image',
  video: 'Video',
  link: 'Link'
}

export const NotebookCellItem = React.memo(function NotebookCellItem({
  block,
  index,
  totalBlocks,
  onUpdateContent,
  onUpdateLang,
  onLoadTemplate,
  onUpdateMedia,
  onUploadMediaFile,
  onMoveBlock,
  onRemoveBlock
}) {
  const { type } = block
  const isCode = type === 'code'
  const isImage = type === 'image'
  const isVideo = type === 'video'
  const isLink = type === 'link'
  const lang = block.lang || 'python'
  const currentOption = getLanguageOption(lang)
  const richEditorRef = useRef(null)
  const [formatState, setFormatState] = useState({})

  return (
    <div className={`notebook-cell notebook-cell-${type}`}>
      <div className="notebook-cell-header">
        <div className="notebook-cell-meta">
          <span className="notebook-cell-badge">
            [{index + 1}] {BADGE_LABELS[type] || 'Text'}
          </span>

          {isCode ? (
            <div className="notebook-lang-select-group">
              <LanguageCombobox
                selectedLang={lang}
                onSelectLang={(newLang, sample) => onUpdateLang(block.id, newLang, sample)}
              />
              <span className="notebook-locked-pill">
                <Lock size={11} />
                <code>```{lang}</code>
              </span>
            </div>
          ) : isImage ? (
            <span className="notebook-text-label" style={{ color: '#8B5CF6' }}>
              <ImageIcon size={14} style={{ marginRight: 5 }} />
              Inline Image
            </span>
          ) : isVideo ? (
            <span className="notebook-text-label" style={{ color: '#F59E0B' }}>
              <Video size={14} style={{ marginRight: 5 }} />
              Inline Video
            </span>
          ) : isLink ? (
            <span className="notebook-text-label" style={{ color: '#06B6D4' }}>
              <LinkIcon size={14} style={{ marginRight: 5 }} />
              Inline Link Card
            </span>
          ) : (
            <TextCellToolbar
              formatState={formatState}
              onCommand={(action, param) => richEditorRef.current?.execAction(action, param)}
            />
          )}
        </div>

        <div className="notebook-cell-actions">
          {isCode && (
            <button
              type="button"
              className="notebook-cell-btn notebook-cell-template-btn"
              title="Load example boilerplate code"
              onClick={() => onLoadTemplate(block.id, currentOption.sample)}
            >
              <Sparkles size={12} color="var(--primary)" />
              <span>Example</span>
            </button>
          )}

          <button
            type="button"
            className="notebook-cell-btn"
            disabled={index === 0}
            title="Move section up"
            onClick={() => onMoveBlock(index, -1)}
          >
            <ArrowUp size={13} />
          </button>

          <button
            type="button"
            className="notebook-cell-btn"
            disabled={index === totalBlocks - 1}
            title="Move section down"
            onClick={() => onMoveBlock(index, 1)}
          >
            <ArrowDown size={13} />
          </button>

          {totalBlocks > 1 && (
            <button
              type="button"
              className="notebook-cell-btn notebook-cell-btn-delete"
              title="Delete section"
              onClick={() => onRemoveBlock(block.id)}
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>

      <div className="notebook-cell-body">
        {isCode ? (
          <div className="notebook-code-wrapper">
            <div className="notebook-line-gutter">
              <span>&gt;</span>
            </div>
            <textarea
              className="notebook-code-textarea"
              placeholder={`Enter ${currentOption.label} code here...`}
              value={block.content || ''}
              onChange={e => onUpdateContent(block.id, e.target.value)}
              rows={Math.max(4, (block.content || '').split('\n').length)}
              spellCheck={false}
            />
          </div>
        ) : isImage ? (
          <NotebookImageCell
            block={block}
            onUpdateMedia={onUpdateMedia}
            onUploadMediaFile={onUploadMediaFile}
          />
        ) : isVideo ? (
          <NotebookVideoCell
            block={block}
            onUpdateMedia={onUpdateMedia}
            onUploadMediaFile={onUploadMediaFile}
          />
        ) : isLink ? (
          <NotebookLinkCell
            block={block}
            onUpdateMedia={onUpdateMedia}
          />
        ) : (
          <RichTextCellEditor
            ref={richEditorRef}
            value={block.content || ''}
            onChange={val => onUpdateContent(block.id, val)}
            onFormatStateChange={setFormatState}
            placeholder="Write directly like Google Docs / Word — highlight or toggle B, I, U, Font, Size, Align above..."
          />
        )}
      </div>

      {isCode && (
        <div className="notebook-code-footer">
          <span className="notebook-locked-pill">
            <Lock size={11} />
            <code>```</code> (Fixed Boundary)
          </span>
          <span className="notebook-code-hint">Code is automatically wrapped in ```</span>
        </div>
      )}
    </div>
  )
})

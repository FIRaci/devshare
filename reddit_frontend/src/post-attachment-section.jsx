import React, { useState, useRef } from 'react'
import { Paperclip, FileText, Link as LinkIcon, X } from 'lucide-react'

export const AttachmentThumb = React.memo(function AttachmentThumb({ att, i, onRemove }) {
  const isImage = att.type === 'IMAGE'
  const isVideo = att.type === 'VIDEO'
  return (
    <div className="att-preview-chip">
      {isImage && <img src={att.url} alt="" className="att-thumb" />}
      {isVideo && <video src={att.url} className="att-thumb" muted />}
      {!isImage && !isVideo && (
        <div className="att-chip-icon">{att.type === 'LINK' ? <LinkIcon size={14} /> : <FileText size={14} />}</div>
      )}
      <span className="att-chip-name">{att.name?.split('/').pop()?.slice(0, 28) || att.type}</span>
      <button type="button" className="att-chip-remove" onClick={() => onRemove(i)} title="Remove attachment">
        <X size={12} />
      </button>
    </div>
  )
})

/**
 * Compact footer attachment bar reserved solely for downloadable files (PDF/ZIP/Docs),
 * since Images, Videos, and Links now live inline inside NotebookEditor cells.
 */
export const PostAttachmentSection = React.memo(function PostAttachmentSection({
  attachments = [],
  onAddAttachment,
  onRemoveAttachment,
  uploadFile
}) {
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef(null)

  const handleFiles = async (files) => {
    setUploading(true)
    try {
      for (const file of Array.from(files)) {
        const att = await uploadFile(file, 'FILE')
        if (att) onAddAttachment(att)
      }
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="post-attachments-wrapper">
      {attachments.length > 0 && (
        <div className="att-preview-strip">
          {attachments.map((att, i) => (
            <AttachmentThumb key={i} att={att} i={i} onRemove={onRemoveAttachment} />
          ))}
        </div>
      )}

      <div className="post-attach-bar post-attach-bar-compact">
        <label className="attach-btn" title="Attach downloadable file (PDF, TXT, ZIP, RAR · max 25MB)">
          <Paperclip size={14} />
          <span>{uploading ? 'Uploading file...' : 'Attach Downloadable File (PDF / TXT / ZIP / RAR · max 25MB)'}</span>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.txt,.zip,.rar,application/pdf,text/plain,application/zip,application/x-zip-compressed,application/vnd.rar,application/x-rar-compressed"
            hidden
            multiple
            onChange={e => handleFiles(e.target.files)}
          />
        </label>
      </div>
    </div>
  )
})

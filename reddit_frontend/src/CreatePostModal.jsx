import React, { useState, useMemo, useEffect, useCallback } from 'react'
import { motion } from 'framer-motion'
import toast from 'react-hot-toast'
import { History, RotateCcw } from 'lucide-react'
import CodeInsertModal from './code-insert-modal'
import NotebookEditor from './notebook-editor'
import { PostPreviewCard } from './post-preview-card'
import { PostAttachmentSection } from './post-attachment-section'
import { PostModalHeader } from './post-modal-header'
import { PostModalFooter } from './post-modal-footer'
import { PostModalCommunityPrompt } from './post-modal-community-prompt'
import { PostMetaSelectors } from './post-meta-selectors'
import { PostTagInput } from './post-tag-input'
import { UnsavedDraftDialog } from './unsaved-draft-dialog'
import { useCreatePostForm } from './use-create-post-form'

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001'

const CreatePostModal = React.memo(function CreatePostModal({
  subreddits = [],
  joinedSubs = new Set(),
  lockedSubreddit = null,
  user,
  onClose,
  onSuccess,
  onExploreRedirect,
  initialPost = null
}) {
  const [viewMode, setViewMode] = useState('editor')
  const [showCodeModal, setShowCodeModal] = useState(false)
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false)
  const [tagSuggestions, setTagSuggestions] = useState(['react', 'typescript', 'nodejs', 'docker', 'bun', 'postgres'])

  const {
    isEdit,
    newPost,
    setNewPost,
    attachments,
    setAttachments,
    setAttachmentsTouched,
    isDirty,
    restoredDraftAt,
    lastSavedAt,
    saveDraftNow,
    discardDraft,
    submitting,
    missingFields,
    formError,
    wordCount,
    readTimeMin,
    uploadFile,
    handleInsertCodeSnippet,
    submit
  } = useCreatePostForm({ initialPost, lockedSubreddit, userId: user?.id, onSuccess, onClose })

  useEffect(() => {
    fetch(`${API}/posts/tags`)
      .then(r => (r.ok ? r.json() : []))
      .then(list => {
        if (Array.isArray(list) && list.length) {
          setTagSuggestions(list.slice(0, 12).map(x => x.tag))
        }
      })
      .catch(() => {})
  }, [])

  const handleRequestClose = useCallback(() => {
    if (isDirty) {
      setShowUnsavedConfirm(true)
      return
    }
    onClose()
  }, [isDirty, onClose])

  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prevOverflow }
  }, [])

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return
      if (showUnsavedConfirm) { setShowUnsavedConfirm(false); return }
      handleRequestClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleRequestClose, showUnsavedConfirm])

  useEffect(() => {
    if (!isDirty) return undefined
    const onBeforeUnload = (e) => {
      saveDraftNow()
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [isDirty, saveDraftNow])

  const availableSubreddits = useMemo(() => {
    const joined = subreddits.filter(s => joinedSubs.has(s.name))
    if (isEdit) {
      const origId = initialPost?.subredditId || initialPost?.subreddit?.id
      if (origId && !joined.some(s => s.id === origId)) {
        const origSub = subreddits.find(s => s.id === origId) || initialPost?.subreddit
        if (origSub) return [origSub, ...joined]
      }
    }
    return joined
  }, [subreddits, joinedSubs, isEdit, initialPost])

  const editLockedSub = useMemo(() => {
    if (!isEdit) return null
    const origId = initialPost?.subredditId || initialPost?.subreddit?.id
    return subreddits.find(s => s.id === origId) || initialPost?.subreddit || null
  }, [isEdit, initialPost, subreddits])

  const effectiveLockedSub = isEdit ? editLockedSub : lockedSubreddit
  const currentSub = effectiveLockedSub || availableSubreddits.find(s => s.id === newPost.subredditId)
  const canRenderForm = Boolean(effectiveLockedSub) || availableSubreddits.length > 0

  const renderMetaFields = () => (
    <>
      <PostMetaSelectors
        availableSubreddits={availableSubreddits}
        subredditId={newPost.subredditId}
        onSubredditChange={subredditId => setNewPost(p => ({ ...p, subredditId }))}
        currentSub={currentSub}
        lockedSubreddit={effectiveLockedSub}
        isEdit={isEdit}
        hasError={missingFields.includes('community')}
      />

      {!isEdit && currentSub?.requirePostApproval && !(
        user?.role === 'ADMIN' ||
        currentSub.creator?.id === user?.id ||
        currentSub.creatorId === user?.id ||
        currentSub.moderators?.some(m => m.id === user?.id)
      ) && (
        <div className="post-approval-notice">
          Moderators in d/{currentSub.name} review new posts before they appear in the public feed.
        </div>
      )}

      <div className="blog-title-group">
        <input
          type="text"
          className={`blog-title-input ${missingFields.includes('title') ? 'input-error' : ''}`}
          placeholder="Title of your article... *"
          value={newPost.title}
          onChange={e => setNewPost(p => ({ ...p, title: e.target.value }))}
          required
          maxLength={300}
        />
        <span className="blog-title-counter">{newPost.title.length}/300</span>
      </div>

      <PostTagInput
        tags={newPost.tags}
        onChange={tags => setNewPost(p => ({ ...p, tags }))}
        suggestions={tagSuggestions}
        label="Article Tags (optional)"
        placeholder="Add up to 6 tags (e.g. react, backend)..."
      />
    </>
  )

  const renderEditorWorkspace = () => (
    <>
      <NotebookEditor
        value={newPost.content}
        onChange={val => setNewPost(p => ({ ...p, content: val }))}
      />
      <PostAttachmentSection
        attachments={attachments}
        onAddAttachment={att => {
          setAttachments(prev => [...prev, att])
          setAttachmentsTouched(true)
        }}
        onRemoveAttachment={idx => {
          setAttachments(prev => prev.filter((_, i) => i !== idx))
          setAttachmentsTouched(true)
        }}
        uploadFile={uploadFile}
      />
    </>
  )

  return (
    <motion.div
      className="modal-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
      onClick={handleRequestClose}
    >
      <motion.div
        className="modal modal-wide modal-blog-editor"
        initial={{ scale: 0.96, opacity: 0, y: 6 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.96, opacity: 0, y: 6 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        onClick={e => e.stopPropagation()}
      >
        <PostModalHeader
          isEdit={isEdit}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onClose={handleRequestClose}
        />

        {!canRenderForm ? (
          <PostModalCommunityPrompt onClose={handleRequestClose} onExploreRedirect={onExploreRedirect} />
        ) : (
          <form onSubmit={submit} className="modal-post-form">
            <div className={`modal-body modal-scroll-area ${viewMode === 'split' ? 'is-split-mode' : ''}`}>
              {restoredDraftAt && (
                <div className="draft-restored-banner">
                  <span className="draft-restored-info">
                    <History size={14} />
                    Restored unsaved draft from {new Date(restoredDraftAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  <button
                    type="button"
                    className="draft-discard-btn"
                    onClick={() => { discardDraft(); toast.success('Draft discarded') }}
                  >
                    <RotateCcw size={12} /> Start Fresh
                  </button>
                </div>
              )}

              {viewMode === 'split' ? (
                <div className="post-split-layout full-split">
                  <div className="post-split-col post-split-editor-col">
                    {renderMetaFields()}
                    {renderEditorWorkspace()}
                  </div>
                  <div className="post-split-col post-split-preview-col">
                    <PostPreviewCard
                      title={newPost.title}
                      content={newPost.content}
                      tags={newPost.tags}
                      subredditName={currentSub?.name || ''}
                      authorName={user?.username || 'you'}
                      attachments={attachments}
                    />
                  </div>
                </div>
              ) : viewMode === 'preview' ? (
                <PostPreviewCard
                  title={newPost.title}
                  content={newPost.content}
                  tags={newPost.tags}
                  subredditName={currentSub?.name || ''}
                  authorName={user?.username || 'you'}
                  attachments={attachments}
                />
              ) : (
                <>
                  {renderMetaFields()}
                  {renderEditorWorkspace()}
                </>
              )}
            </div>

            <PostModalFooter
              wordCount={wordCount}
              readTimeMin={readTimeMin}
              isEdit={isEdit}
              isDirty={isDirty}
              lastSavedAt={lastSavedAt}
              submitting={submitting}
              formError={formError}
              onClose={handleRequestClose}
            />
          </form>
        )}
      </motion.div>

      <CodeInsertModal
        isOpen={showCodeModal}
        onClose={() => setShowCodeModal(false)}
        onInsert={handleInsertCodeSnippet}
      />

      <UnsavedDraftDialog
        isOpen={showUnsavedConfirm}
        isEdit={isEdit}
        onKeepEditing={() => setShowUnsavedConfirm(false)}
        onSaveDraftAndExit={() => {
          saveDraftNow()
          setShowUnsavedConfirm(false)
          toast.success('Draft saved locally')
          onClose()
        }}
        onDiscardAndExit={() => {
          discardDraft()
          setShowUnsavedConfirm(false)
          onClose()
        }}
      />
    </motion.div>
  )
})

export default CreatePostModal

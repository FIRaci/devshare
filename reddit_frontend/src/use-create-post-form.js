import { useState, useRef, useMemo, useEffect, useCallback } from 'react'
import toast from 'react-hot-toast'
import { getToken } from './api'
import {
  getDraftStorageKey,
  loadArticleDraft,
  saveArticleDraft,
  clearArticleDraft,
  isArticleDirty,
  hasDraftContent
} from './article-draft-storage'

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001'
const bearer = () => getToken() ? { Authorization: `Bearer ${getToken()}` } : {}
const bearerJson = () => getToken()
  ? { Authorization: `Bearer ${getToken()}`, 'Content-Type': 'application/json' }
  : { 'Content-Type': 'application/json' }

function getInitialAttachments(post) {
  if (post?.attachments && Array.isArray(post.attachments)) return post.attachments
  if (post?.mediaUrl) {
    return [{
      type: post.mediaType || 'IMAGE',
      url: post.mediaUrl,
      name: post.mediaUrl.split('/').pop() || ''
    }]
  }
  return []
}

function buildBaseline(post, lockedSubId = '') {
  return {
    title: post?.title || '',
    content: post?.content || '',
    tags: Array.isArray(post?.tags) ? post.tags : [],
    subredditId: post?.subredditId || post?.subreddit?.id || lockedSubId || '',
    attachments: getInitialAttachments(post)
  }
}

export function useCreatePostForm({ initialPost = null, lockedSubreddit = null, userId = null, onSuccess, onClose }) {
  const isEdit = Boolean(initialPost)
  const lockedSubId = isEdit
    ? (initialPost?.subredditId || initialPost?.subreddit?.id || '')
    : (lockedSubreddit?.id || '')
  const draftKey = getDraftStorageKey(userId, initialPost?.id || null)
  const baseline = useMemo(() => buildBaseline(initialPost, lockedSubId), [initialPost, lockedSubId])

  const initialHydration = useMemo(() => {
    const saved = loadArticleDraft(draftKey)
    if (saved && hasDraftContent(saved) && isArticleDirty(saved, baseline)) {
      return {
        post: {
          title: saved.title,
          content: saved.content,
          tags: Array.isArray(saved.tags) ? saved.tags : [],
          subredditId: lockedSubId || saved.subredditId || baseline.subredditId
        },
        attachments: saved.attachments.length ? saved.attachments : baseline.attachments,
        restoredAt: saved.savedAt
      }
    }
    return {
      post: { title: baseline.title, content: baseline.content, tags: baseline.tags, subredditId: baseline.subredditId },
      attachments: baseline.attachments,
      restoredAt: null
    }
  }, [draftKey, baseline, lockedSubId])

  const [newPost, setNewPost] = useState(() => initialHydration.post)
  const [attachments, setAttachments] = useState(() => initialHydration.attachments)
  const [attachmentsTouched, setAttachmentsTouched] = useState(false)
  const [restoredDraftAt, setRestoredDraftAt] = useState(() => initialHydration.restoredAt)
  const [lastSavedAt, setLastSavedAt] = useState(() => initialHydration.restoredAt)
  const [submitting, setSubmitting] = useState(false)
  const prevKeyRef = useRef(draftKey)

  useEffect(() => {
    if (prevKeyRef.current !== draftKey) {
      prevKeyRef.current = draftKey
      setNewPost(initialHydration.post)
      setAttachments(initialHydration.attachments)
      setAttachmentsTouched(false)
      setRestoredDraftAt(initialHydration.restoredAt)
      setLastSavedAt(initialHydration.restoredAt)
    }
  }, [draftKey, initialHydration])

  const currentSnapshot = useMemo(() => ({
    title: newPost.title,
    content: newPost.content,
    tags: newPost.tags,
    subredditId: lockedSubId || newPost.subredditId,
    attachments
  }), [newPost.title, newPost.content, newPost.tags, newPost.subredditId, lockedSubId, attachments])

  const isDirty = useMemo(
    () => isArticleDirty(currentSnapshot, baseline),
    [currentSnapshot, baseline]
  )

  useEffect(() => {
    if (!isDirty || !hasDraftContent(currentSnapshot)) return undefined
    const timer = setTimeout(() => {
      const ts = saveArticleDraft(draftKey, currentSnapshot)
      if (ts) setLastSavedAt(ts)
    }, 450)
    return () => clearTimeout(timer)
  }, [isDirty, currentSnapshot, draftKey])

  const saveDraftNow = useCallback(() => {
    if (!hasDraftContent(currentSnapshot)) return false
    const ts = saveArticleDraft(draftKey, currentSnapshot)
    if (ts) {
      setLastSavedAt(ts)
      return true
    }
    return false
  }, [draftKey, currentSnapshot])

  const discardDraft = useCallback(() => {
    clearArticleDraft(draftKey)
    setNewPost({ title: baseline.title, content: baseline.content, tags: baseline.tags, subredditId: baseline.subredditId })
    setAttachments(baseline.attachments)
    setAttachmentsTouched(false)
    setRestoredDraftAt(null)
    setLastSavedAt(null)
  }, [draftKey, baseline])

  const uploadFile = async (file, type) => {
    if (file.size >= 25 * 1024 * 1024) {
      toast.error('File must be smaller than 25MB')
      return null
    }
    const fd = new FormData()
    fd.append('file', file)
    const tId = toast.loading('Uploading media...')
    try {
      const r = await fetch(`${API}/upload`, { method: 'POST', headers: bearer(), body: fd })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error || 'Upload failed')
      toast.success('Uploaded!', { id: tId })
      return { type, url: d.url, name: file.name, size: file.size }
    } catch (err) {
      toast.error(err?.message || 'Upload failed', { id: tId })
      return null
    }
  }

  const handleInsertCodeSnippet = (formattedCode) => {
    setNewPost(p => ({
      ...p,
      content: p.content ? `${p.content.trim()}\n\n${formattedCode.trim()}` : formattedCode.trim()
    }))
  }

  const wordCount = useMemo(() => {
    const plain = `${newPost.title} ${newPost.content}`
      .replace(/::(video|link)\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[(\/?(span|align|u)[^\]]*)\]/g, ' ')
      .trim()
    return plain ? plain.split(/\s+/).filter(Boolean).length : 0
  }, [newPost.title, newPost.content])

  const readTimeMin = Math.max(1, Math.ceil(wordCount / 200))

  const [submittedMissing, setSubmittedMissing] = useState([])
  const [serverError, setServerError] = useState('')

  const missingFields = useMemo(() => {
    const targetSubId = lockedSubId || newPost.subredditId
    return submittedMissing.filter((k) => (k === 'community' ? !targetSubId : k === 'title' ? !newPost.title.trim() : true))
  }, [submittedMissing, lockedSubId, newPost.subredditId, newPost.title])

  const formError = useMemo(() => {
    if (serverError) return serverError
    if (!missingFields.length) return ''
    const labels = missingFields.map((k) => (k === 'community' ? 'Community (Publishing to)' : 'Article Title'))
    return `Missing required fields: ${labels.join(', ')}`
  }, [serverError, missingFields])

  const submit = async (e) => {
    e.preventDefault()
    const targetSubId = lockedSubId || newPost.subredditId
    const missing = []
    if (!targetSubId) missing.push({ key: 'community', label: 'Community (Publishing to)' })
    if (!newPost.title.trim()) missing.push({ key: 'title', label: 'Article Title' })

    if (missing.length > 0) {
      const msg = `Missing required fields: ${missing.map((m) => m.label).join(', ')}`
      setServerError('')
      setSubmittedMissing(missing.map((m) => m.key))
      toast.error(msg)
      if (missing.some((m) => m.key === 'title')) {
        document.querySelector('.blog-title-input')?.focus()
      }
      return
    }
    setSubmittedMissing([])
    setServerError('')
    setSubmitting(true)
    const tId = toast.loading(isEdit ? 'Saving changes...' : 'Publishing article...')
    try {
      const payload = {
        title: newPost.title,
        content: newPost.content,
        tags: Array.isArray(newPost.tags) ? newPost.tags : [],
        subredditId: targetSubId,
        ...(isEdit
          ? {
              ...(attachmentsTouched ? { attachments } : {}),
              ...(initialPost?.updatedAt ? { expectedUpdatedAt: initialPost.updatedAt } : {}),
            }
          : { attachments: attachments.length ? attachments : undefined }
        )
      }

      const res = await fetch(`${API}/posts${isEdit ? `/${initialPost.id}` : ''}`, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: bearerJson(),
        body: JSON.stringify(payload)
      })
      const d = await res.json().catch(() => ({}))
      if (isEdit && res.status === 404) {
        clearArticleDraft(draftKey)
        toast.error(d.error || 'This post was deleted and can no longer be edited', { id: tId })
        onSuccess?.({ _deleted: true, id: initialPost.id })
        onClose()
        return
      }
      if (!res.ok) {
        const errMsg = d.error || 'Failed to publish article'
        setServerError(errMsg)
        toast.error(errMsg, { id: tId })
        return
      }
      clearArticleDraft(draftKey)
      if (d?.status === 'PENDING') {
        toast.success('Submitted for moderator approval! You will be notified once reviewed.', { id: tId })
      } else {
        toast.success(isEdit ? 'Article updated!' : 'Article published!', { id: tId })
      }
      onSuccess?.(d)
      onClose()
    } catch {
      toast.error('Failed to connect to server', { id: tId })
    } finally {
      setSubmitting(false)
    }
  }

  return {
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
  }
}

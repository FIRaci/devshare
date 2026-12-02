const DRAFT_PREFIX = 'devshare:article_draft:'

/**
 * Compute deterministic localStorage key for create or edit article drafts.
 */
export function getDraftStorageKey(userId, postId = null) {
  const scope = userId || 'anon'
  return postId ? `${DRAFT_PREFIX}${scope}:edit:${postId}` : `${DRAFT_PREFIX}${scope}:create`
}

/**
 * Load persisted article draft from localStorage if valid.
 */
export function loadArticleDraft(key) {
  if (!key || typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    return {
      title: typeof parsed.title === 'string' ? parsed.title : '',
      content: typeof parsed.content === 'string' ? parsed.content : '',
      subredditId: typeof parsed.subredditId === 'string' ? parsed.subredditId : '',
      tags: Array.isArray(parsed.tags) ? parsed.tags : [],
      attachments: Array.isArray(parsed.attachments) ? parsed.attachments : [],
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now()
    }
  } catch {
    return null
  }
}

/**
 * Persist article draft payload into localStorage safely.
 */
export function saveArticleDraft(key, data) {
  if (!key || typeof window === 'undefined') return false
  try {
    const payload = {
      title: data.title || '',
      content: data.content || '',
      subredditId: data.subredditId || '',
      tags: Array.isArray(data.tags) ? data.tags : [],
      attachments: Array.isArray(data.attachments) ? data.attachments : [],
      savedAt: Date.now()
    }
    window.localStorage.setItem(key, JSON.stringify(payload))
    return payload.savedAt
  } catch {
    return false
  }
}

/**
 * Remove persisted article draft from localStorage.
 */
export function clearArticleDraft(key) {
  if (!key || typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(key)
  } catch {
    // ignore storage failures
  }
}

/**
 * Compare current form state with baseline values to detect unsaved edits.
 */
export function isArticleDirty(current, baseline) {
  if (!current || !baseline) return false
  if ((current.title || '') !== (baseline.title || '')) return true
  if ((current.content || '') !== (baseline.content || '')) return true
  if ((current.subredditId || '') !== (baseline.subredditId || '')) return true
  if (JSON.stringify(current.tags || []) !== JSON.stringify(baseline.tags || [])) return true
  return JSON.stringify(current.attachments || []) !== JSON.stringify(baseline.attachments || [])
}

export function hasDraftContent(data) {
  if (!data) return false
  return Boolean(
    (data.title && data.title.trim()) ||
    (data.content && data.content.trim()) ||
    (Array.isArray(data.tags) && data.tags.length > 0) ||
    (Array.isArray(data.attachments) && data.attachments.length > 0)
  )
}

import { API, getToken } from './api'

const CHAT_ENDPOINT = import.meta.env.VITE_AI_CHAT_URL || `${API}/ai/chat`
const HEALTH_ENDPOINT = import.meta.env.VITE_AI_HEALTH_URL || `${API}/ai/health`

/**
 * Checks whether an external/backend AI chat service is currently connected.
 * Returns { online: boolean, model?: string }.
 */
export async function checkAiHealth(signal) {
  try {
    const res = await fetch(HEALTH_ENDPOINT, {
      headers: getToken() ? { Authorization: `Bearer ${getToken()}` } : {},
      signal,
    })
    if (!res.ok) return { online: false }
    const data = await res.json().catch(() => ({}))
    return {
      online: Boolean(data?.ok ?? data?.ready ?? data?.loaded ?? true),
      model: data?.model || data?.name || '',
    }
  } catch {
    return { online: false }
  }
}

/**
 * Sends a conversation turn to the pluggable AI chat endpoint (`POST /api/ai/chat`).
 * Never returns hardcoded/mocked answers; surfaces endpoint status cleanly if not wired yet.
 */
export async function sendAiChatMessage({ messages, context = {}, signal }) {
  try {
    const res = await fetch(CHAT_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
      },
      body: JSON.stringify({ messages, context }),
      signal,
    })

    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      return {
        ok: false,
        unavailable: res.status === 404 || res.status === 501 || res.status === 503,
        status: res.status,
        error: data?.error || data?.detail || `HTTP ${res.status}`,
      }
    }

    const reply = data?.reply ?? data?.content ?? data?.message ?? ''
    if (!String(reply).trim()) {
      return { ok: false, unavailable: true, error: 'Empty response from AI endpoint' }
    }

    return {
      ok: true,
      reply: String(reply),
      model: data?.model || '',
      sources: Array.isArray(data?.sources) ? data.sources : [],
    }
  } catch (err) {
    if (err?.name === 'AbortError') {
      return { ok: false, aborted: true }
    }
    return {
      ok: false,
      unavailable: true,
      error: err?.message || 'AI endpoint unreachable',
    }
  }
}

import React, { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Bot, Send, Trash2, X, Square, RotateCcw, Sparkles,
  AlertCircle, Maximize2, Minimize2, History, Plus, Flame
} from 'lucide-react'
import MarkdownRenderer from './MarkdownRenderer'
import { checkAiHealth, sendAiChatMessage } from './ai-chat-service'

const SUGGESTED_PROMPTS = [
  'Summarize recent discussions',
  'Explain this code / post',
  'Suggest related topics',
]

const STORAGE_KEY = 'ds:ai_chat_sessions'

// Maps a thread message to the API payload; `intent`/`subreddit` carry the quick "highlights" action.
const toPayloadMessage = (m) => ({
  role: m.role,
  content: m.content,
  ...(m.intent ? { intent: m.intent } : {}),
  ...(m.subreddit ? { subreddit: m.subreddit } : {}),
})

const aiErrorText = (result) =>
  result.error && (result.status || !result.unavailable)
    ? `Không thể kết nối tới AI (${result.error})`
    : result.unavailable
      ? 'AI endpoint chưa được kết nối (/ai/chat). Hãy gắn model AI ở backend để kích hoạt trả lời trực tiếp.'
      : 'Không thể kết nối tới AI.'

function loadSessions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveSessions(sessions) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions.slice(0, 20)))
  } catch {
    // Ignored
  }
}

export default function RightAiChatbot({ context = {}, onOpenPostById, externalRequest = null }) {
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [sessions, setSessions] = useState(() => loadSessions())
  const [activeSessionId, setActiveSessionId] = useState(() => {
    const existing = loadSessions()
    return existing[0]?.id || 'chat-initial'
  })
  const [messages, setMessages] = useState(() => {
    const existing = loadSessions()
    return existing[0]?.messages || []
  })
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [aiStatus, setAiStatus] = useState({ online: false, model: '' })

  const listRef = useRef(null)
  const abortRef = useRef(null)
  const idSeqRef = useRef(0)
  const handledRequestRef = useRef(null)

  useEffect(() => {
    const controller = new AbortController()
    checkAiHealth(controller.signal).then(setAiStatus)
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight
    }
  }, [open, messages, sending])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const syncSessionMessages = (nextMessages, sessionId = activeSessionId) => {
    if (!nextMessages.length) return
    const firstUser = nextMessages.find((m) => m.role === 'user')
    const title = firstUser
      ? `${firstUser.content.slice(0, 34)}${firstUser.content.length > 34 ? '…' : ''}`
      : 'New Chat'
    const order = ++idSeqRef.current

    setSessions((prev) => {
      const filtered = prev.filter((s) => s.id !== sessionId)
      const updated = [{ id: sessionId, title, updatedAt: order, messages: nextMessages }, ...filtered]
      saveSessions(updated)
      return updated
    })
  }

  const startNewChat = () => {
    abortRef.current?.abort()
    setSending(false)
    const newId = `chat-${++idSeqRef.current}`
    setActiveSessionId(newId)
    setMessages([])
    setInput('')
  }

  const selectSession = (session) => {
    abortRef.current?.abort()
    setSending(false)
    setActiveSessionId(session.id)
    setMessages(session.messages || [])
  }

  const deleteSession = (e, sessionId) => {
    e.stopPropagation()
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== sessionId)
      saveSessions(next)
      if (sessionId === activeSessionId) {
        if (next[0]) {
          setActiveSessionId(next[0].id)
          setMessages(next[0].messages || [])
        } else {
          setActiveSessionId(`chat-${++idSeqRef.current}`)
          setMessages([])
        }
      }
      return next
    })
  }

  const submitPrompt = async (rawText, extra = {}) => {
    const text = (rawText ?? input).trim()
    if (!text || sending) return

    const userMsg = { id: `u-${++idSeqRef.current}`, role: 'user', content: text, ...extra }
    const nextThread = [...messages, userMsg]
    setMessages(nextThread)
    syncSessionMessages(nextThread)
    setInput('')
    setSending(true)

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    const payloadMessages = nextThread
      .filter((m) => !m.isError)
      .map(toPayloadMessage)

    const result = await sendAiChatMessage({
      messages: payloadMessages,
      context,
      signal: controller.signal,
    })

    setSending(false)
    if (result.aborted) return

    const replyMsg = result.ok
      ? {
          id: `a-${++idSeqRef.current}`,
          role: 'assistant',
          content: result.reply,
          sources: result.sources || [],
        }
      : {
          id: `e-${++idSeqRef.current}`,
          role: 'assistant',
          isError: true,
          retryText: text,
          content: aiErrorText(result),
        }

    if (result.ok && result.model) setAiStatus({ online: true, model: result.model })

    setMessages((prev) => {
      const finalThread = [...prev, replyMsg]
      syncSessionMessages(finalThread)
      return finalThread
    })
  }

  const retryInPlace = async (msgId) => {
    if (sending) return
    const targetIdx = messages.findIndex((m) => m.id === msgId)
    if (targetIdx === -1) return

    // Build payload strictly up to this message's preceding user turn
    const payloadMessages = messages
      .slice(0, targetIdx)
      .filter((m) => !m.isError)
      .map(toPayloadMessage)

    if (!payloadMessages.length) return

    // Show loading spinner cleanly at THIS exact slot without adding a new message below
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, retrying: true } : m))
    )
    setSending(true)

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    const result = await sendAiChatMessage({
      messages: payloadMessages,
      context,
      signal: controller.signal,
    })

    setSending(false)
    if (result.aborted) {
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, retrying: false } : m))
      )
      return
    }

    if (result.ok && result.model) setAiStatus({ online: true, model: result.model })

    setMessages((prev) => {
      const updated = prev.map((m) => {
        if (m.id !== msgId) return m
        if (result.ok) {
          return {
            id: m.id,
            role: 'assistant',
            content: result.reply,
            sources: result.sources || [],
          }
        }
        return {
          ...m,
          retrying: false,
          isError: true,
          content: aiErrorText(result),
        }
      })
      syncSessionMessages(updated)
      return updated
    })
  }

  const handleStop = () => {
    abortRef.current?.abort()
    setSending(false)
  }

  const askHighlights = (subreddit) =>
    submitPrompt(
      subreddit ? `Summarize today's highlights of d/${subreddit}` : "Summarize today's highlights",
      { intent: 'digest', ...(subreddit ? { subreddit } : {}) }
    )

  // Community header button: open the chat and run the highlights for that community.
  useEffect(() => {
    if (!externalRequest || handledRequestRef.current === externalRequest.nonce) return
    handledRequestRef.current = externalRequest.nonce
    setOpen(true)
    if (externalRequest.intent === 'digest') askHighlights(externalRequest.subreddit)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalRequest])

  const contextLabel = context?.postTitle
    ? `Post: ${context.postTitle.slice(0, 30)}${context.postTitle.length > 30 ? '…' : ''}`
    : context?.subreddit
      ? `d/${context.subreddit}`
      : 'DevShare Feed'

  const isRetryingAny = messages.some((m) => m.retrying)

  return (
    <div className="ai-fab-root">
      <AnimatePresence>
        {open && (
          <motion.div
            className={`ai-chat-popover ${expanded ? 'is-expanded' : ''} ${showHistory ? 'with-history' : ''}`}
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-label="DevShare AI Assistant"
          >
            <div className="right-chatbot-head">
              <div className="right-chatbot-title-group">
                <span className="right-chatbot-icon">
                  <Bot size={16} />
                </span>
                <div className="right-chatbot-title-meta">
                  <strong>DevShare AI</strong>
                  <span className={`right-chatbot-status ${aiStatus.online ? 'online' : 'standby'}`}>
                    <span className="status-dot" />
                    {aiStatus.online ? (aiStatus.model || 'Online') : 'Ready for AI'}
                  </span>
                </div>
              </div>

              <div className="right-chatbot-head-actions">
                <button
                  type="button"
                  className={`right-chatbot-icon-btn ${showHistory ? 'active' : ''}`}
                  onClick={() => setShowHistory((h) => !h)}
                  title="Chat history"
                >
                  <History size={13} />
                </button>
                <button
                  type="button"
                  className="right-chatbot-icon-btn"
                  onClick={startNewChat}
                  title="New chat"
                >
                  <Plus size={14} />
                </button>
                <button
                  type="button"
                  className="right-chatbot-icon-btn"
                  onClick={() => setExpanded((e) => !e)}
                  title={expanded ? 'Compact size' : 'Expand chat'}
                >
                  {expanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                </button>
                <button
                  type="button"
                  className="right-chatbot-icon-btn"
                  onClick={() => setOpen(false)}
                  title="Close chat"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            <div className="ai-chat-body-split">
              {showHistory && (
                <aside className="ai-history-sidebar" aria-label="Chat history">
                  <button type="button" className="ai-history-new-btn" onClick={startNewChat}>
                    <Plus size={12} /> New Chat
                  </button>
                  <div className="ai-history-list">
                    {sessions.length === 0 ? (
                      <p className="ai-history-empty">No history yet</p>
                    ) : (
                      sessions.map((s) => (
                        <div
                          key={s.id}
                          className={`ai-history-item ${s.id === activeSessionId ? 'active' : ''}`}
                          onClick={() => selectSession(s)}
                        >
                          <span className="ai-history-title">{s.title}</span>
                          <button
                            type="button"
                            className="ai-history-del-btn"
                            onClick={(e) => deleteSession(e, s.id)}
                            title="Delete"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </aside>
              )}

              <div className="ai-chat-main-pane">
                <div className="right-chatbot-context-bar">
                  <Sparkles size={11} />
                  <span>Context: {contextLabel}</span>
                </div>

                <div className="right-chatbot-messages" ref={listRef}>
                  {messages.length === 0 ? (
                    <div className="right-chatbot-empty">
                      <Bot size={26} className="right-chatbot-empty-icon" />
                      <p>Ask anything about DevShare posts, code, or tech news.</p>
                      <div className="right-chatbot-chips">
                        {SUGGESTED_PROMPTS.map((prompt) => (
                          <button
                            key={prompt}
                            type="button"
                            className="right-chatbot-chip"
                            onClick={() => submitPrompt(prompt)}
                          >
                            {prompt}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    messages.map((m) => (
                      <div
                        key={m.id}
                        className={`right-chatbot-msg ${m.role === 'user' ? 'is-user' : 'is-assistant'} ${m.isError && !m.retrying ? 'is-error' : ''} ${m.retrying ? 'is-typing' : ''}`}
                      >
                        {m.role === 'user' ? (
                          <span>{m.content}</span>
                        ) : m.retrying ? (
                          <span className="typing-dots">
                            <i /><i /><i />
                          </span>
                        ) : m.isError ? (
                          <div className="right-chatbot-error-box">
                            <AlertCircle size={13} />
                            <div>
                              <span>{m.content}</span>
                              {m.retryText && (
                                <button
                                  type="button"
                                  className="right-chatbot-retry-btn"
                                  onClick={() => retryInPlace(m.id)}
                                >
                                  <RotateCcw size={11} /> Retry
                                </button>
                              )}
                            </div>
                          </div>
                        ) : (
                          <>
                            <MarkdownRenderer content={m.content} compact />
                            {Array.isArray(m.sources) && m.sources.length > 0 && (
                              <div className="right-chatbot-sources">
                                {m.sources.map((s, idx) => (
                                  <button
                                    key={s.postId || idx}
                                    type="button"
                                    className="right-chatbot-source-pill"
                                    onClick={() => {
                                      if (s.postId) onOpenPostById?.(s.postId)
                                    }}
                                  >
                                    {s.title || 'Source post'}
                                  </button>
                                ))}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    ))
                  )}

                  {sending && !isRetryingAny && (
                    <div className="right-chatbot-msg is-assistant is-typing">
                      <span className="typing-dots">
                        <i /><i /><i />
                      </span>
                    </div>
                  )}
                </div>

                <div className="right-chatbot-quick">
                  <button
                    type="button"
                    className="right-chatbot-chip right-chatbot-chip-hot"
                    disabled={sending}
                    onClick={() => askHighlights('')}
                  >
                    <Flame size={11} /> Today's highlights
                  </button>
                  {context?.subreddit && (
                    <button
                      type="button"
                      className="right-chatbot-chip right-chatbot-chip-hot"
                      disabled={sending}
                      onClick={() => askHighlights(context.subreddit)}
                    >
                      <Flame size={11} /> Highlights d/{context.subreddit}
                    </button>
                  )}
                </div>

                <form
                  className="right-chatbot-composer"
                  onSubmit={(e) => {
                    e.preventDefault()
                    submitPrompt()
                  }}
                >
                  <textarea
                    rows={1}
                    value={input}
                    placeholder="Ask DevShare AI..."
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        submitPrompt()
                      }
                    }}
                  />
                  {sending ? (
                    <button type="button" className="right-chatbot-send-btn stop" onClick={handleStop} title="Stop">
                      <Square size={12} fill="currentColor" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className="right-chatbot-send-btn"
                      disabled={!input.trim()}
                      title="Send message"
                    >
                      <Send size={13} />
                    </button>
                  )}
                </form>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        type="button"
        className={`ai-fab-btn ${open ? 'active' : ''}`}
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.94 }}
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? 'Close DevShare AI' : 'Open DevShare AI'}
        title="DevShare AI Assistant"
      >
        {open ? <X size={22} /> : <Bot size={23} />}
        <span className={`ai-fab-dot ${aiStatus.online ? 'online' : 'standby'}`} />
      </motion.button>
    </div>
  )
}

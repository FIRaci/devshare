import React, { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Bot, Send, Trash2, X, Square, RotateCcw, Sparkles, AlertCircle, Maximize2, Minimize2 } from 'lucide-react'
import MarkdownRenderer from './MarkdownRenderer'
import { checkAiHealth, sendAiChatMessage } from './ai-chat-service'

const SUGGESTED_PROMPTS = [
  'Summarize recent discussions',
  'Explain this code / post',
  'Suggest related topics',
]

export default function RightAiChatbot({ context = {}, onOpenPostById }) {
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [aiStatus, setAiStatus] = useState({ online: false, model: '' })

  const listRef = useRef(null)
  const abortRef = useRef(null)
  const idSeqRef = useRef(0)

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

  const submitPrompt = async (rawText) => {
    const text = (rawText ?? input).trim()
    if (!text || sending) return

    const userMsg = { id: `u-${++idSeqRef.current}`, role: 'user', content: text }
    const nextThread = [...messages, userMsg]
    setMessages(nextThread)
    setInput('')
    setSending(true)

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    const payloadMessages = nextThread
      .filter((m) => !m.isError)
      .map((m) => ({ role: m.role, content: m.content }))

    const result = await sendAiChatMessage({
      messages: payloadMessages,
      context,
      signal: controller.signal,
    })

    setSending(false)
    if (result.aborted) return

    if (result.ok) {
      if (result.model) setAiStatus({ online: true, model: result.model })
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${++idSeqRef.current}`,
          role: 'assistant',
          content: result.reply,
          sources: result.sources || [],
        },
      ])
    } else {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${++idSeqRef.current}`,
          role: 'assistant',
          isError: true,
          retryText: text,
          content: result.unavailable
            ? 'AI endpoint chưa được kết nối (/ai/chat). Hãy gắn model AI ở backend để kích hoạt trả lời trực tiếp.'
            : `Không thể kết nối tới AI (${result.error || 'Unknown error'}).`,
        },
      ])
    }
  }

  const handleStop = () => {
    abortRef.current?.abort()
    setSending(false)
  }

  const contextLabel = context?.postTitle
    ? `Post: ${context.postTitle.slice(0, 30)}${context.postTitle.length > 30 ? '…' : ''}`
    : context?.subreddit
      ? `d/${context.subreddit}`
      : 'DevShare Feed'

  return (
    <div className="ai-fab-root">
      <AnimatePresence>
        {open && (
          <motion.div
            className={`ai-chat-popover ${expanded ? 'is-expanded' : ''}`}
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
                {messages.length > 0 && (
                  <button
                    type="button"
                    className="right-chatbot-icon-btn"
                    onClick={() => setMessages([])}
                    title="Clear conversation"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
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
                    className={`right-chatbot-msg ${m.role === 'user' ? 'is-user' : 'is-assistant'} ${m.isError ? 'is-error' : ''}`}
                  >
                    {m.role === 'user' ? (
                      <span>{m.content}</span>
                    ) : m.isError ? (
                      <div className="right-chatbot-error-box">
                        <AlertCircle size={13} />
                        <div>
                          <span>{m.content}</span>
                          {m.retryText && (
                            <button
                              type="button"
                              className="right-chatbot-retry-btn"
                              onClick={() => submitPrompt(m.retryText)}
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

              {sending && (
                <div className="right-chatbot-msg is-assistant is-typing">
                  <span className="typing-dots">
                    <i /><i /><i />
                  </span>
                </div>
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

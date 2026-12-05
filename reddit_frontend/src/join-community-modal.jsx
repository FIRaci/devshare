import React, { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { X, Lock, UserPlus, BookOpen, HelpCircle } from 'lucide-react'

/**
 * Interactive community join / recruitment screening dialog showing rules and join questions.
 */
const JoinCommunityModal = React.memo(function JoinCommunityModal({
  sub,
  submitting = false,
  onClose,
  onSubmit,
}) {
  const rules = Array.isArray(sub?.rules) ? sub.rules : []
  const questions = Array.isArray(sub?.joinQuestions) ? sub.joinQuestions : []
  const isSelective = sub?.joinPolicy === 'APPROVAL_REQUIRED'

  const [rulesAccepted, setRulesAccepted] = useState(rules.length === 0)
  const [answers, setAnswers] = useState(() => questions.map((q) => ({ question: q, answer: '' })))

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  if (!sub) return null

  const allQuestionsAnswered = questions.every((_, idx) => Boolean(answers[idx]?.answer?.trim()))
  const canSubmit = (!rules.length || rulesAccepted) && allQuestionsAnswered && !submitting

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!canSubmit) return
    onSubmit({
      rulesAccepted,
      answers: answers.map((a, idx) => ({
        question: questions[idx] || a.question,
        answer: a.answer.trim(),
      })),
    })
  }

  return (
    <motion.div
      className="modal-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className="modal"
        style={{ maxWidth: 540 }}
        initial={{ scale: 0.96, opacity: 0, y: 6 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.96, opacity: 0, y: 6 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            {sub.isPrivate ? <Lock size={16} color="var(--primary)" /> : <UserPlus size={16} color="var(--primary)" />}
            {isSelective ? `Apply to join d/${sub.name}` : `Join d/${sub.name}`}
          </h3>
          <button type="button" onClick={onClose} aria-label="Close join dialog">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-post-form">
          <div className="modal-body" style={{ gap: 14 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {sub.isPrivate && <span className="community-category-chip"><Lock size={11} /> Hidden / Private</span>}
              {isSelective && <span className="community-category-chip">Selective Approval Required</span>}
            </div>

            {sub.description && (
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-2)', lineHeight: 1.5 }}>
                {sub.description}
              </p>
            )}

            {rules.length > 0 && (
              <div className="account-card-box">
                <div className="account-card-title">
                  <BookOpen size={14} color="var(--primary)" /> Community Rules
                </div>
                <div className="rule-builder-list">
                  {rules.map((r, idx) => (
                    <div key={r.id || idx} className="rule-builder-item">
                      <div>
                        <strong>{idx + 1}. {r.title}</strong>
                        {r.description && <p>{r.description}</p>}
                      </div>
                    </div>
                  ))}
                </div>
                <label className={`report-check-item ${rulesAccepted ? 'checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={rulesAccepted}
                    onChange={(e) => setRulesAccepted(e.target.checked)}
                  />
                  <span>I have read and agree to follow all community rules</span>
                </label>
              </div>
            )}

            {questions.length > 0 && (
              <div className="account-card-box">
                <div className="account-card-title">
                  <HelpCircle size={14} color="var(--primary)" /> Screening Questions
                </div>
                {questions.map((q, idx) => (
                  <div key={idx}>
                    <label className="settings-field-label">Q{idx + 1}: {q} *</label>
                    <textarea
                      rows={2}
                      required
                      placeholder="Write your answer..."
                      value={answers[idx]?.answer || ''}
                      onChange={(e) =>
                        setAnswers((prev) =>
                          questions.map((questionText, i) => ({
                            question: questionText,
                            answer: i === idx ? e.target.value : (prev[i]?.answer || ''),
                          }))
                        )
                      }
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-post" disabled={!canSubmit}>
              {submitting ? 'Submitting...' : isSelective ? 'Submit Application' : 'Agree & Join'}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  )
})

export default JoinCommunityModal

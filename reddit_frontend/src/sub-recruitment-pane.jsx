import React, { useState } from 'react'
import { Plus, Trash2, Lock, Globe, UserPlus, BookOpen, HelpCircle } from 'lucide-react'

export const SubRecruitmentPane = React.memo(function SubRecruitmentPane({
  initialIsPrivate = false,
  initialJoinPolicy = 'OPEN',
  initialRules = [],
  initialQuestions = [],
  pendingAppsCount = 0,
  saving = false,
  onOpenApplications,
  onSave,
  onCancel,
}) {
  const [isPrivate, setIsPrivate] = useState(Boolean(initialIsPrivate))
  const [joinPolicy, setJoinPolicy] = useState(initialJoinPolicy === 'APPROVAL_REQUIRED' ? 'APPROVAL_REQUIRED' : 'OPEN')
  const [rules, setRules] = useState(Array.isArray(initialRules) ? initialRules : [])
  const [ruleTitle, setRuleTitle] = useState('')
  const [ruleDesc, setRuleDesc] = useState('')

  const [questions, setQuestions] = useState(Array.isArray(initialQuestions) ? initialQuestions : [])
  const [questionText, setQuestionText] = useState('')

  const addRule = () => {
    const cleanTitle = ruleTitle.trim().slice(0, 100)
    if (!cleanTitle || rules.length >= 10) return
    setRules((prev) => [
      ...prev,
      { id: `rule-${Date.now()}`, title: cleanTitle, description: ruleDesc.trim().slice(0, 300) },
    ])
    setRuleTitle('')
    setRuleDesc('')
  }

  const removeRule = (idx) => setRules((prev) => prev.filter((_, i) => i !== idx))

  const addQuestion = () => {
    const q = questionText.trim().slice(0, 200)
    if (q.length < 3 || questions.length >= 5) return
    if (questions.some((x) => x.toLowerCase() === q.toLowerCase())) return
    setQuestions((prev) => [...prev, q])
    setQuestionText('')
  }

  const removeQuestion = (idx) => setQuestions((prev) => prev.filter((_, i) => i !== idx))

  return (
    <div className="settings-pane-inner">
      <div className="settings-pane-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* Visibility */}
        <div className="settings-approval-card">
          <div className="settings-approval-title">Community Visibility</div>
          <div className="settings-approval-options">
            <label className={`settings-approval-opt ${!isPrivate ? 'active' : ''}`}>
              <input type="radio" name="subVis" checked={!isPrivate} onChange={() => setIsPrivate(false)} />
              <Globe size={13} />
              <span>Public (Visible to everyone)</span>
            </label>
            <label className={`settings-approval-opt ${isPrivate ? 'active' : ''}`}>
              <input type="radio" name="subVis" checked={isPrivate} onChange={() => setIsPrivate(true)} />
              <Lock size={13} />
              <span>Hidden / Private (Members only)</span>
            </label>
          </div>
        </div>

        {/* Join Policy */}
        <div className="settings-approval-card">
          <div className="settings-approval-head">
            <div>
              <div className="settings-approval-title">Member Recruitment Mode</div>
              <div className="settings-approval-desc">
                {joinPolicy === 'APPROVAL_REQUIRED'
                  ? 'Selective: applicants must be approved by owner/moderators.'
                  : 'Open: users join immediately after agreeing to rules/questions.'}
              </div>
            </div>
            <button type="button" className="btn-outline settings-open-queue-btn" onClick={onOpenApplications}>
              <UserPlus size={13} /> Applications ({pendingAppsCount})
            </button>
          </div>
          <div className="settings-approval-options">
            <label className={`settings-approval-opt ${joinPolicy === 'OPEN' ? 'active' : ''}`}>
              <input type="radio" name="joinPol" checked={joinPolicy === 'OPEN'} onChange={() => setJoinPolicy('OPEN')} />
              <span>Open Join</span>
            </label>
            <label className={`settings-approval-opt ${joinPolicy === 'APPROVAL_REQUIRED' ? 'active' : ''}`}>
              <input
                type="radio"
                name="joinPol"
                checked={joinPolicy === 'APPROVAL_REQUIRED'}
                onChange={() => setJoinPolicy('APPROVAL_REQUIRED')}
              />
              <span>Selective Approval</span>
            </label>
          </div>
        </div>

        {/* Community Rules */}
        <div className="settings-approval-card">
          <div className="settings-approval-head">
            <span className="settings-approval-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <BookOpen size={14} color="var(--primary)" /> Community Rules ({rules.length}/10)
            </span>
          </div>
          {rules.length > 0 && (
            <div className="rule-builder-list">
              {rules.map((r, idx) => (
                <div key={r.id || idx} className="rule-builder-item">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong>{idx + 1}. {r.title}</strong>
                    {r.description && <p>{r.description}</p>}
                  </div>
                  <button type="button" className="rule-del-btn" onClick={() => removeRule(idx)} aria-label="Remove rule">
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
          {rules.length < 10 && (
            <div className="rule-add-inputs">
              <input
                type="text"
                placeholder="Rule title (e.g. No spam or self-promotion)"
                value={ruleTitle}
                maxLength={100}
                onChange={(e) => setRuleTitle(e.target.value)}
              />
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  placeholder="Details (optional)..."
                  value={ruleDesc}
                  maxLength={300}
                  onChange={(e) => setRuleDesc(e.target.value)}
                />
                <button type="button" className="btn-outline" style={{ padding: '6px 12px', fontSize: 12, flexShrink: 0 }} onClick={addRule}>
                  <Plus size={13} /> Add Rule
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Join Screening Questions */}
        <div className="settings-approval-card">
          <div className="settings-approval-head">
            <span className="settings-approval-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <HelpCircle size={14} color="var(--primary)" /> Screening Questions on Join ({questions.length}/5)
            </span>
          </div>
          {questions.length > 0 && (
            <div className="rule-builder-list">
              {questions.map((q, idx) => (
                <div key={idx} className="rule-builder-item">
                  <span style={{ flex: 1, fontSize: 12.5 }}><strong>Q{idx + 1}:</strong> {q}</span>
                  <button type="button" className="rule-del-btn" onClick={() => removeQuestion(idx)} aria-label="Remove question">
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
          {questions.length < 5 && (
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                type="text"
                placeholder="Ask applicants a question (e.g. What stack do you use?)"
                value={questionText}
                maxLength={200}
                onChange={(e) => setQuestionText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addQuestion()
                  }
                }}
              />
              <button type="button" className="btn-outline" style={{ padding: '6px 12px', fontSize: 12, flexShrink: 0 }} onClick={addQuestion}>
                <Plus size={13} /> Add
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="modal-footer">
        <button type="button" className="btn-outline" onClick={onCancel}>Cancel</button>
        <button
          type="button"
          className="btn-post"
          disabled={saving}
          onClick={() => onSave({ isPrivate, joinPolicy, rules, joinQuestions: questions })}
        >
          {saving ? 'Saving...' : 'Save Rules & Policy'}
        </button>
      </div>
    </div>
  )
})

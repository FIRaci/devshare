import React from 'react'
import { tokenizeLineCached } from './code-syntax-tokenizer'

// Render a highlighted line with line tokens (memoized for performance)
const HighlightedLine = React.memo(function HighlightedLine({ line, lang = 'javascript' }) {
  if (!line) return <span>{'\n'}</span>
  const tokens = tokenizeLineCached(line, lang)

  return (
    <>
      {tokens.map((tok, idx) => {
        if (tok.type === 'keyword') return <span key={idx} className="hl-keyword">{tok.text}</span>
        if (tok.type === 'string') return <span key={idx} className="hl-string">{tok.text}</span>
        if (tok.type === 'comment') return <span key={idx} className="hl-comment">{tok.text}</span>
        if (tok.type === 'number') return <span key={idx} className="hl-number">{tok.text}</span>
        if (tok.type === 'boolean') return <span key={idx} className="hl-boolean">{tok.text}</span>
        if (tok.type === 'func') return <span key={idx} className="hl-func">{tok.text}</span>
        if (tok.type === 'type') return <span key={idx} className="hl-type">{tok.text}</span>
        if (tok.type === 'operator') return <span key={idx} className="hl-operator">{tok.text}</span>
        return <span key={idx}>{tok.text}</span>
      })}
    </>
  )
})

export default HighlightedLine

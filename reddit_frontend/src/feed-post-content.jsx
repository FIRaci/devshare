import React, { useRef, useState, useEffect } from 'react'
import { ArrowRight } from 'lucide-react'
import MarkdownRenderer from './MarkdownRenderer'

const MAX_FEED_BODY_HEIGHT = 440

/**
 * Renders full formatted article body (images, embedded videos, inline links, code)
 * on feed cards cleanly, capping tall posts with a gradient fade and a "Hiển thị thêm" button.
 */
export const FeedPostContent = React.memo(function FeedPostContent({ content, onReadMore }) {
  const wrapRef = useRef(null)
  const [isOverflowing, setIsOverflowing] = useState(false)

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return undefined

    const checkHeight = () => {
      setIsOverflowing(el.scrollHeight > MAX_FEED_BODY_HEIGHT + 16)
    }

    checkHeight()
    let ro = null
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(checkHeight)
      ro.observe(el)
    }
    return () => ro?.disconnect()
  }, [content])

  if (!content) return null

  return (
    <div className="feed-post-content-shell">
      <div
        ref={wrapRef}
        className={`feed-post-content ${isOverflowing ? 'is-clipped' : ''}`}
      >
        <MarkdownRenderer content={content} />
      </div>

      {isOverflowing && (
        <div className="feed-post-fade-bar">
          <button
            type="button"
            className="feed-read-more-btn"
            onClick={(e) => {
              e.stopPropagation()
              onReadMore?.()
            }}
          >
            <span>Hiển thị thêm</span>
            <ArrowRight size={13} />
          </button>
        </div>
      )}
    </div>
  )
})

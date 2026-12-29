import React, { useState, useEffect, useCallback, useRef, useMemo, useDeferredValue } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import toast, { Toaster } from 'react-hot-toast'
import { Search, Plus, MessageSquare, ArrowBigUp, ArrowBigDown, Share2, Bookmark, Home, LayoutGrid, Moon, Sun, Bell, X, ArrowLeft, Clock, Flame, Award, Layers, ChevronDown, ChevronRight, LogIn, PanelLeftClose, PanelLeftOpen, Settings as SettingsIcon, Shield, Users, Crown, ArrowUpDown, Compass, Hash, Flag, Star, ClipboardCheck, Lock, BookOpen, UserPlus, Check, Info } from 'lucide-react'
import { useAuth } from './AuthContext'
import AuthPage from './AuthPage'
import ProfilePage from './ProfilePage'
import MediaRenderer from './MediaRenderer'
import MarkdownRenderer from './MarkdownRenderer'
import { FeedPostContent } from './feed-post-content'
import { TagsDirectoryPage } from './tags-directory-page'
import CreatePostModal from './CreatePostModal'
import CreateCommunityModal from './create-community-modal'
import SubSettingsModal from './sub-settings-modal'
import JoinCommunityModal from './join-community-modal'
import ActionModal from './action-modal'
import ConfirmModal from './confirm-modal'
import ExploreCommunities from './ExploreCommunities'
import AdminDashboard from './AdminDashboard'
import AccountSettingsModal from './account-settings-modal'
import RightNewsSidebar from './right-news-sidebar'
import RightAiChatbot from './right-ai-chatbot'
import AboutPoliciesPage from './about-policies-page'
import CommentComposer from './CommentComposer'
import UserAvatar from './UserAvatar'
import { getCategoryLabel } from './community-categories'
import { getToken } from './api'
import './App.css'

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001'
const bearer = () => getToken() ? { Authorization: `Bearer ${getToken()}` } : {}
const bearerJson = () => getToken() ? { Authorization: `Bearer ${getToken()}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' }
const timeAgo = (d) => { const diff=Date.now()-new Date(d).getTime(),m=Math.floor(diff/60000); if(m<1)return 'just now'; if(m<60)return `${m}m`; const h=Math.floor(m/60); if(h<24)return `${h}h`; return `${Math.floor(h/24)}d` }
const applyVote = (votes, type, uid) => { if(!uid)return votes; const ex=votes.find(v=>v.userId===uid); if(ex?.type===type) return votes.filter(v=>v.userId!==uid); return [...votes.filter(v=>v.userId!==uid),{type,userId:uid}] }
const getScore = (votes=[]) => votes.reduce((a,v)=>a+(v.type==='UP'?1:-1),0)
const myVote = (votes, uid) => votes?.find(v=>v.userId===uid)?.type??null

// ── VoteButtons (filled icons when active) ───────────────────────────────────
const VoteButtons = React.memo(function VoteButtons({ votes, onVote, onAuthRequired, size=22, vertical=true }) {
  const { user } = useAuth()
  const score = getScore(votes)
  const my = myVote(votes, user?.id)
  const Wrap = vertical ? 'div' : React.Fragment
  const wrapProps = vertical ? { className:'vote-col' } : {}
  const handleClick = (e, type) => {
    e.stopPropagation()
    if (!user) { onAuthRequired?.(); return }
    onVote(type)
  }
  return (
    <Wrap {...wrapProps}>
      <motion.button whileTap={{scale:1.35}} className={`v-btn up ${my==='UP'?'voted-up':''}`} onClick={e=>handleClick(e,'UP')}>
        <ArrowBigUp size={size} fill={my==='UP'?'currentColor':'none'} strokeWidth={my==='UP'?2:1.5}/>
      </motion.button>
      <motion.span key={score} initial={{scale:1.3}} animate={{scale:1}} className={`v-count ${score>0?'hot':score<0?'cold':''}`}>
        {Math.abs(score)>=1000?`${(score/1000).toFixed(1)}k`:score}
      </motion.span>
      <motion.button whileTap={{scale:1.35}} className={`v-btn down ${my==='DOWN'?'voted-down':''}`} onClick={e=>handleClick(e,'DOWN')}>
        <ArrowBigDown size={size} fill={my==='DOWN'?'currentColor':'none'} strokeWidth={my==='DOWN'?2:1.5}/>
      </motion.button>
    </Wrap>
  )
})

// ── CommentItem ──────────────────────────────────────────────────────────────
const CommentItem = React.memo(function CommentItem({ comment, depth=1, onReply, onAuthRequired, onAction, onUserClick, isMod, isPostAuthor }) {
  const { user } = useAuth()
  const [showReply, setShowReply] = useState(false)
  const [localVotes, setLocalVotes] = useState(comment.votes??[])

  const handleVote = async (type) => {
    if (!user) { onAuthRequired?.(); return }
    const prev=localVotes; setLocalVotes(applyVote(localVotes,type,user.id))
    try {
      const res=await fetch(`${API}/comments/${comment.id}/vote`,{method:'POST',headers:{'Content-Type':'application/json',...bearer()},body:JSON.stringify({type})});
      if(!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || 'Vote failed') }
    }
    catch (err) { setLocalVotes(prev); toast.error(err?.message || 'Vote failed') }
  }

  const submitReply = async (content, attachments) => {
    const payload = { content, postId: comment.postId, parentId: comment.id, attachments: attachments.length ? attachments : undefined }
    const res=await fetch(`${API}/comments`,{method:'POST',headers:{'Content-Type':'application/json',...bearer()},body:JSON.stringify(payload)})
    if(res.ok){toast.success('Reply posted!');setShowReply(false);onReply()}
    else {
      const d = await res.json().catch(() => ({}))
      toast.error(d.error || 'Reply failed')
      if (res.status === 404) {
        setShowReply(false)
        onReply()
      }
    }
  }

  const my=myVote(localVotes,user?.id),score=getScore(localVotes)
  const replyCount = comment.replies?.length ?? 0
  const tierDepth = depth > 1 ? 2 : 1
  const replyPingPrefix = comment.author?.username ? `@${comment.author.username} ` : ''
  const showReplyBadge =
    tierDepth === 2 &&
    comment.replyToUsername &&
    !String(comment.content || '').trim().toLowerCase().startsWith(`@${comment.replyToUsername.toLowerCase()}`)
  return (
    <div className={`comment-item depth-${tierDepth}`}>
      <div className="comment-vote-bar">
        <button className={`c-vote up ${my==='UP'?'active-up':''}`} onClick={()=>handleVote('UP')}><ArrowBigUp size={13} fill={my==='UP'?'currentColor':'none'} strokeWidth={my==='UP'?2:1.5}/></button>
        <span className={`c-score ${score>0?'pos':score<0?'neg':''}`}>{score}</span>
        <button className={`c-vote down ${my==='DOWN'?'active-down':''}`} onClick={()=>handleVote('DOWN')}><ArrowBigDown size={13} fill={my==='DOWN'?'currentColor':'none'} strokeWidth={my==='DOWN'?2:1.5}/></button>
      </div>
      <div className="comment-body">
        <div className="comment-meta">
          <span
            className="c-author clickable"
            style={{display:'inline-flex',alignItems:'center',gap:4}}
            onClick={() => comment.author?.username && onUserClick?.(comment.author.username)}
          >
            <UserAvatar user={comment.author} size={16} />u/{comment.author?.username}
          </span>
          {showReplyBadge && (
            <span className="c-reply-target clickable" onClick={() => onUserClick?.(comment.replyToUsername)}>
              ↳ @{comment.replyToUsername}
            </span>
          )}
          <span className="c-time">{timeAgo(comment.createdAt)}</span>
        </div>
        <div className="c-content"><MarkdownRenderer content={comment.content} compact /></div>
        <MediaRenderer post={comment} />
        <div className="comment-actions">
          <button className="reply-btn" onClick={()=>{if(!user){onAuthRequired?.();return}setShowReply(s=>!s)}}><MessageSquare size={11}/> Reply</button>
          <button className="reply-btn" onClick={()=>{if(!user){onAuthRequired?.();return}onAction?.('REPORT_COMMENT', comment)}} style={{color:'var(--red)'}}>Report</button>
          {(user?.role === 'ADMIN' || user?.username === comment.author?.username || isMod || isPostAuthor) && (
            <>
              {user?.username === comment.author?.username && <button className="reply-btn" onClick={() => onAction?.('EDIT_COMMENT', comment)} style={{color:'var(--text-2)'}}>Edit</button>}
              <button className="reply-btn" onClick={() => onAction?.('DELETE_COMMENT', comment)} style={{color:'var(--red)'}}>Delete</button>
            </>
          )}
        </div>
        <AnimatePresence>
          {showReply&&<motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:'auto'}} exit={{opacity:0,height:0}} className="reply-box">
            <CommentComposer
              autoExpand
              confirmDiscard
              initialContent={replyPingPrefix}
              onSubmit={submitReply}
              onCancel={()=>setShowReply(false)}
              placeholder={`Reply to @${comment.author?.username || 'user'}…`}
              submitLabel="Reply"
            />
          </motion.div>}
        </AnimatePresence>
        {replyCount>0&&<div className="replies">{comment.replies.map(r=><CommentItem key={r.id} comment={{...r,postId:comment.postId}} depth={2} onReply={onReply} onAuthRequired={onAuthRequired} onAction={onAction} onUserClick={onUserClick} isMod={isMod} isPostAuthor={isPostAuthor}/>)}</div>}
      </div>
    </div>
  )
})

// ── PostCard ─────────────────────────────────────────────────────────────────
const PostCard = React.memo(function PostCard({ post:init, onClick, onAuthRequired, onAction, onUserClick, onTagClick }) {
  const { user } = useAuth()
  const [post, setPost] = useState(init)
  const [prevInit, setPrevInit] = useState(init)
  if (init !== prevInit) {
    setPrevInit(init)
    setPost(init)
  }
  const invalidateCache = (nextBookmarks) => {
    const cached = sessionStorage.getItem('ds:posts')
    if (cached) {
      try {
        const posts = JSON.parse(cached)
        const idx = posts.findIndex(p => p.id === post.id)
        if (idx !== -1) posts[idx] = { ...posts[idx], bookmarks: nextBookmarks }
        sessionStorage.setItem('ds:posts', JSON.stringify(posts))
      } catch {
        // Ignored
      }
    }
  }
  const handleVote=async(type)=>{
    const prev=post.votes; setPost(p=>({...p,votes:applyVote(p.votes,type,user?.id)}))
    try{const res=await fetch(`${API}/posts/${post.id}/vote`,{method:'POST',headers:{'Content-Type':'application/json',...bearer()},body:JSON.stringify({type})}); if(!res.ok){const d=await res.json().catch(()=>({})); throw new Error(d.error || 'Vote failed')}}
    catch(err){setPost(p=>({...p,votes:prev}));toast.error(err?.message || 'Vote failed')}
  }
  const handleSave = async (e) => {
    e.stopPropagation()
    if (!user) { onAuthRequired?.(); return }
    const prev = post.bookmarks
    const isSaved = post.bookmarks?.some(b => b.userId === user.id)
    const nextBookmarks = isSaved ? post.bookmarks.filter(b => b.userId !== user.id) : [...(post.bookmarks||[]), { userId: user.id }]
    setPost(p => ({ ...p, bookmarks: nextBookmarks }))
    try {
      const res = await fetch(`${API}/posts/${post.id}/save`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...bearer() } })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d.error || 'Failed to save')
      }
      const data = await res.json()
      invalidateCache(nextBookmarks)
      if (data.saved) toast.success('Saved!')
      else toast('Removed')
    } catch (err) { setPost(p => ({ ...p, bookmarks: prev })); toast.error(err?.message || 'Failed to save') }
  }

  const isSaved = post.bookmarks?.some(b => b.userId === user?.id)

  return (
    <motion.div className="post-card" initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} whileHover={{y:-1}}>
      <VoteButtons votes={post.votes} onVote={handleVote} onAuthRequired={onAuthRequired}/>
      <div className="post-body" onClick={onClick}>
        <div className="post-meta"><span className="sub-badge">d/{post.subreddit?.name}</span><span className="meta-dot">·</span><span className="meta-user" style={{display:'inline-flex',alignItems:'center',gap:4}} onClick={e=>{e.stopPropagation(); onUserClick?.(post.author?.username)}}><UserAvatar user={post.author} size={16} />u/{post.author?.username}</span><span className="meta-dot">·</span><span className="meta-text">{timeAgo(post.createdAt)}</span></div>
        <h3 className="post-title">{post.title}</h3>
        {Array.isArray(post.tags) && post.tags.length > 0 && (
          <div className="post-tags-strip" onClick={e => e.stopPropagation()}>
            {post.tags.map(t => (
              <button key={t} type="button" className="post-tag-pill clickable" onClick={() => onTagClick?.(t)}>
                #{t}
              </button>
            ))}
          </div>
        )}
        {post.content && <FeedPostContent content={post.content} onReadMore={onClick} />}
        <MediaRenderer post={post} isFeed={true} />
        {post.communityNote && (
          <div className="community-note">
            <strong>Community Note:</strong> {post.communityNote}
          </div>
        )}
        <div className="post-actions">
          <button className="action-btn" onClick={e=>{e.stopPropagation();onClick()}}><MessageSquare size={13}/>{post._count?.comments??0} Comments</button>
            <button className="action-btn" onClick={e=>{e.stopPropagation();navigator.clipboard.writeText(`${window.location.origin}#/post/${post.id}`);toast.success('Link copied!')}}><Share2 size={13}/> Share</button>
          <button className={`action-btn ${isSaved?'saved':''}`} onClick={handleSave}><Bookmark size={13} fill={isSaved?'currentColor':'none'}/> {isSaved?'Saved':'Save'}</button>
          <button className="action-btn" onClick={e=>{e.stopPropagation(); if(!user){onAuthRequired?.();return} onAction('REPORT', post)}} style={{color:'var(--red)'}}>Report</button>
          {user?.role === 'ADMIN' && (
            <>
              <button className="action-btn" onClick={e=>{e.stopPropagation(); onAction('DELETE', post)}} style={{color:'var(--red)'}}>Delete</button>
              <button className="action-btn" onClick={e=>{e.stopPropagation(); onAction('NOTE', post)}} style={{color:'var(--primary)'}}>Add Note</button>
            </>
          )}
        </div>
      </div>
    </motion.div>
  )
})

// ── PostDetail ────────────────────────────────────────────────────────────────
function PostDetail({ post:init, refreshKey=0, onBack, onAuthRequired, onAction, onUserClick, onTagClick, onPostModerated }) {
  const { user } = useAuth()
  const [post,setPost]=useState(init)
  const [prevInit, setPrevInit] = useState(init)
  if (init !== prevInit) {
    setPrevInit(init)
    setPost(init)
  }
  const isMod = post?.subreddit?.moderators?.some(m => m.id === user?.id) ?? false
  const invalidateCache = (nextBookmarks) => {
    const cached = sessionStorage.getItem('ds:posts')
    if (cached) {
      try {
        const posts = JSON.parse(cached)
        const idx = posts.findIndex(p => p.id === post.id)
        if (idx !== -1) posts[idx] = { ...posts[idx], bookmarks: nextBookmarks }
        sessionStorage.setItem('ds:posts', JSON.stringify(posts))
      } catch {
        // Ignored
      }
    }
  }
  const [comments,setComments]=useState([])
  const [commentSort, setCommentSort] = useState('best')
  const fetch2=useCallback(async()=>{try{const r=await fetch(`${API}/comments/post/${post.id}`);if(r.ok)setComments(await r.json())}catch{/* Ignored */}},[post.id])
  const sortedComments = useMemo(() => {
    const list = [...comments]
    if (commentSort === 'new') return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    if (commentSort === 'old') return list.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
    return list.sort((a, b) => getScore(b.votes || []) - getScore(a.votes || []))
  }, [comments, commentSort])
  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) fetch2()
    })
    return () => { active = false }
  }, [fetch2, refreshKey])
  const handleVote=async(type)=>{
    const prev=post.votes; setPost(p=>({...p,votes:applyVote(p.votes,type,user?.id)}))
    try{const res=await fetch(`${API}/posts/${post.id}/vote`,{method:'POST',headers:{'Content-Type':'application/json',...bearer()},body:JSON.stringify({type})}); if(!res.ok){const d=await res.json().catch(()=>({})); throw new Error(d.error || 'Vote failed')}}
    catch(err){setPost(p=>({...p,votes:prev}));toast.error(err?.message || 'Vote failed')}
  }
  const submitComment=async(content, attachments)=>{
    if (!user) { onAuthRequired?.(); return }
    const payload = { content, postId: post.id, attachments: attachments.length ? attachments : undefined }
    const r=await fetch(`${API}/comments`,{method:'POST',headers:{'Content-Type':'application/json',...bearer()},body:JSON.stringify(payload)})
    if(r.ok){toast.success('Commented!');fetch2();setPost(p=>({...p,_count:{...p._count,comments:(p._count?.comments??0)+1}}))}
    else{
      const d=await r.json().catch(()=>({}))
      toast.error(d.error || 'Comment failed')
      if (r.status === 404) onBack?.()
    }
  }

  // Moderator review: a pending post must be read in full here before approving
  const isPendingPost = post.status === 'PENDING'
  const canReviewPendingPost = isPendingPost && Boolean(
    user?.role === 'ADMIN' ||
    post.subreddit?.creator?.id === user?.id ||
    post.subreddit?.moderators?.some(m => m.id === user?.id)
  )
  const [busyModeration, setBusyModeration] = useState('')
  const handleModeratePost = async (action) => {
    setBusyModeration(action)
    const tid = toast.loading(action === 'APPROVE' ? 'Approving post...' : 'Rejecting post...')
    try {
      const res = await fetch(`${API}/subreddits/${post.subreddit?.name}/posts/${post.id}/moderate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...bearer() },
        body: JSON.stringify({ action })
      })
      const d = await res.json().catch(() => ({}))
      if (res.status === 404 || res.status === 409) {
        toast(d.error || 'Post was already handled or deleted', { id: tid })
        onPostModerated?.()
        onBack?.()
        return
      }
      if (!res.ok) throw new Error(d.error || 'Action failed')
      setPost(p => ({ ...p, status: action === 'APPROVE' ? 'APPROVED' : 'REJECTED' }))
      toast.success(action === 'APPROVE' ? 'Post approved & published!' : 'Post rejected', { id: tid })
      onPostModerated?.()
    } catch (e) {
      toast.error(e.message || 'Failed to moderate post', { id: tid })
    } finally {
      setBusyModeration('')
    }
  }

  return (
    <motion.div initial={{opacity:0,x:16}} animate={{opacity:1,x:0}} exit={{opacity:0,x:-16}} className="post-detail-view">
      <button className="back-btn" onClick={() => onBack(post)}><ArrowLeft size={15}/> Back</button>
      {isPendingPost && (
        <div className={`mod-review-bar${canReviewPendingPost ? '' : ' readonly'}`}>
          <div className="mod-review-info">
            <Clock size={15} />
            {canReviewPendingPost
              ? <span><strong>Pending post.</strong> Read the full content below, then approve or reject.</span>
              : <span><strong>Awaiting moderator approval.</strong> Only community moderators can review this post.</span>}
          </div>
          {canReviewPendingPost && (
            <div className="mod-review-actions">
              <button
                type="button"
                className="admin-btn danger"
                disabled={Boolean(busyModeration)}
                onClick={() => handleModeratePost('REJECT')}
              >
                <X size={13} /> {busyModeration === 'REJECT' ? 'Rejecting...' : 'Reject'}
              </button>
              <button
                type="button"
                className="admin-btn success"
                disabled={Boolean(busyModeration)}
                onClick={() => handleModeratePost('APPROVE')}
              >
                <Check size={13} /> {busyModeration === 'APPROVE' ? 'Approving...' : 'Approve & Publish'}
              </button>
            </div>
          )}
        </div>
      )}
      <div className="post-card detail-card">
        <VoteButtons votes={post.votes} onVote={handleVote} onAuthRequired={onAuthRequired}/>
        <div className="post-body">
          <div className="post-meta"><span className="sub-badge">d/{post.subreddit?.name}</span><span className="meta-dot">·</span><span className="meta-user" style={{display:'inline-flex',alignItems:'center',gap:4}} onClick={e=>{e.stopPropagation(); onUserClick?.(post.author?.username)}}><UserAvatar user={post.author} size={16} />u/{post.author?.username}</span><span className="meta-dot">·</span><span className="meta-text">{timeAgo(post.createdAt)}</span></div>
          <h1 className="post-title" style={{fontSize:24,margin:'0 0 12px 0',color:'var(--text)',lineHeight:1.3}}>{post.title}</h1>
          {Array.isArray(post.tags) && post.tags.length > 0 && (
            <div className="post-tags-strip" style={{ marginBottom: 14 }}>
              {post.tags.map(t => (
                <button key={t} type="button" className="post-tag-pill clickable" onClick={() => onTagClick?.(t)}>
                  #{t}
                </button>
              ))}
            </div>
          )}
          {post.content && <div style={{marginBottom:16}}><MarkdownRenderer content={post.content} /></div>}
          
          <MediaRenderer post={post} />
          
          {post.communityNote && (
            <div className="community-note">
              <strong>Community Note:</strong> {post.communityNote}
            </div>
          )}
          <div className="post-actions">
          <button className="action-btn" onClick={e=>{e.stopPropagation();navigator.clipboard.writeText(`${window.location.origin}#/post/${post.id}`);toast.success('Link copied!')}}><Share2 size={13}/> Share</button>
            <button className={`action-btn ${post.bookmarks?.some(b=>b.userId===user?.id)?'saved':''}`} onClick={async(e)=>{e.stopPropagation();if(!user){onAuthRequired?.();return}const prev=post.bookmarks;const isSaved=post.bookmarks?.some(b=>b.userId===user.id);const nextBookmarks=isSaved?post.bookmarks.filter(b=>b.userId!==user.id):[...(post.bookmarks||[]),{userId:user.id}];setPost(p=>({...p,bookmarks:nextBookmarks}));try{const res=await fetch(`${API}/posts/${post.id}/save`,{method:'POST',headers:{'Content-Type':'application/json',...bearer()}});if(!res.ok)throw new Error();const data=await res.json();invalidateCache(nextBookmarks);if(data.saved)toast.success('Saved!');else toast('Removed')}catch{setPost(p=>({...p,bookmarks:prev}));toast.error('Failed to save')}}}><Bookmark size={13} fill={post.bookmarks?.some(b=>b.userId===user?.id)?'currentColor':'none'}/> {post.bookmarks?.some(b=>b.userId===user?.id)?'Saved':'Save'}</button>
            <button className="action-btn" onClick={e=>{e.stopPropagation(); if(!user){onAuthRequired?.();return} onAction('REPORT', post)}} style={{color:'var(--red)'}}>Report</button>
            {(user?.role === 'ADMIN' || user?.username === post.author?.username) && (
              <>
                {user?.username === post.author?.username && (
                  <button className="action-btn" onClick={e=>{e.stopPropagation(); onAction('EDIT_POST', post)}} style={{color:'var(--text-2)'}}>Edit</button>
                )}
                <button className="action-btn" onClick={e=>{e.stopPropagation(); onAction('DELETE', post)}} style={{color:'var(--red)'}}>Delete</button>
              </>
            )}
            {user?.role === 'ADMIN' && (
              <button className="action-btn" onClick={e=>{e.stopPropagation(); onAction('NOTE', post)}} style={{color:'var(--primary)'}}>Add Note</button>
            )}
          </div>
        </div>
      </div>
      <div className="comments-panel">
        <div className="comments-header-row">
          <h4 className="comments-heading">{post._count?.comments??0} Comments</h4>
          <div className="comment-sort-pills">
            {[['best', 'Best'], ['new', 'Newest'], ['old', 'Oldest']].map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={`comment-sort-pill ${commentSort === k ? 'active' : ''}`}
                onClick={() => setCommentSort(k)}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
        {!user
          ? <div className="auth-prompt" onClick={onAuthRequired}><LogIn size={16}/> Log in to comment and vote</div>
          : <CommentComposer onSubmit={submitComment} />
        }
        {sortedComments.length===0
          ?<div className="empty-comments"><MessageSquare size={34}/><p>No comments yet.</p></div>
          :<div className="comment-list">{sortedComments.map(c=><CommentItem key={c.id} comment={{...c,postId:post.id}} onReply={fetch2} onAuthRequired={onAuthRequired} onAction={onAction} onUserClick={onUserClick} isMod={isMod} isPostAuthor={user?.username === post.author?.username}/>)}</div>
        }
      </div>
    </motion.div>
  )
}

// ── App ───────────────────────────────────────────────────────────────────────
function InfiniteScrollSentinel({ onLoadMore, remaining }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) onLoadMore()
      },
      { rootMargin: '420px 0px' }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [onLoadMore])
  return (
    <div ref={ref} style={{ display: 'flex', justifyContent: 'center', padding: '18px 0', color: 'var(--text-2)', fontSize: 13 }}>
      Loading more posts… ({remaining} remaining)
    </div>
  )
}

export default function App() {
  const { user, logout, updateUser, refreshUser } = useAuth()
  const [posts,setPosts]=useState([])
  const [subreddits,setSubreddits]=useState(() => {
    try {
      const cached = sessionStorage.getItem('ds:subs')
      return cached ? JSON.parse(cached) : []
    } catch {
      return []
    }
  })
  const [loading,setLoading]=useState(true)
  const [isDark, setIsDark] = useState(() => {
    const saved = localStorage.getItem('ds:theme')
    if (saved) return saved === 'dark'
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true
  })

  useEffect(() => {
    const theme = isDark ? 'dark' : 'light'
    document.documentElement.setAttribute('data-theme', theme)
    document.body.setAttribute('data-theme', theme)
    localStorage.setItem('ds:theme', theme)
  }, [isDark])
  const [selectedSub,setSelectedSub]=useState(null)
  const [selectedPost,setSelectedPost]=useState(null)
  const [profileUser,setProfileUser]=useState(null)
  const [joinedSubs,setJoinedSubs]=useState(new Set())
  const [pendingJoinSubs,setPendingJoinSubs]=useState(new Set())
  const [joinModalSub, setJoinModalSub] = useState(null)
  const [joinSubmitting, setJoinSubmitting] = useState(false)
  const [favoriteSubs,setFavoriteSubs]=useState(new Set())
  const [collapsedGroups, setCollapsedGroups] = useState({ owned: false, favorites: false, joined: false, discover: false })
  const [prevUser, setPrevUser] = useState(user)
  const [prevSubs, setPrevSubs] = useState(subreddits)
  if (user !== prevUser || subreddits !== prevSubs) {
    if (user?.subscriptions) {
      setJoinedSubs(new Set(user.subscriptions.map(s => subreddits.find(sub => sub.id === s.subredditId)?.name).filter(Boolean)))
    } else {
      setJoinedSubs(new Set())
    }
    setPrevUser(user)
    setPrevSubs(subreddits)
  }
  const [showAuth,setShowAuth]=useState(false)
  const [showUserMenu,setShowUserMenu]=useState(false)
  const [showCreatePost,setShowCreatePost]=useState(false)
  const [editPost, setEditPost] = useState(null)
  const [showCreateSub,setShowCreateSub]=useState(false)
  const [selectedTag, setSelectedTag] = useState(null)
  const [isTagsView, setIsTagsView] = useState(false)
  const [isExploreView, setIsExploreView] = useState(false)
  const [isAdminView, setIsAdminView] = useState(false)
  const [isAboutView, setIsAboutView] = useState(false)
  const [feedLoading, setFeedLoading] = useState(false)
  const [sortBy,setSortBy]=useState(() => user?.defaultFeedSort || 'new')
  const [sortDesc,setSortDesc]=useState(true)
  const [searchQuery,setSearchQuery]=useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const postsReqIdRef = useRef(0)

  useEffect(() => {
    const trimmed = searchQuery.trim()
    let active = true
    if (!trimmed) {
      // Defer to a microtask so the reset does not cascade inside the effect
      Promise.resolve().then(() => { if (active) setDebouncedSearch('') })
      return () => { active = false }
    }
    const timer = setTimeout(() => setDebouncedSearch(trimmed), 350)
    return () => { active = false; clearTimeout(timer) }
  }, [searchQuery])
  const [leftCollapsed,setLeftCollapsed]=useState(false)
  const [mobileMenuOpen, setMobileMenuOpen]=useState(false)
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const [confirmDialog, setConfirmDialog] = useState(null) // { title, message, confirmLabel, tone, onConfirm }
  const [actionModal,setActionModal]=useState(null) // { type: 'REPORT'|'DELETE'|'NOTE'|..., post }
  const [commentsRefreshKey, setCommentsRefreshKey] = useState(0)
  const [notifications, setNotifications] = useState([])
  const [showNotifs, setShowNotifs] = useState(false)
  const [showSubSettings, setShowSubSettings] = useState(false)
  const [aiRequest, setAiRequest] = useState(null) // community "highlights" button -> AI chatbot
  const [showAccountSettings, setShowAccountSettings] = useState(false)
  const [settingsTab, setSettingsTab] = useState('info')
  const [pendingSubCount, setPendingSubCount] = useState(0)
  const [pendingAppsCount, setPendingAppsCount] = useState(0)
  const [selectedSubDetail, setSelectedSubDetail] = useState(null)
  const [highlights, setHighlights] = useState({ hot: [], latest: [] })

  const deferredSearch = useDeferredValue(searchQuery)

  const seenNotifIdsRef = useRef(null)
  const fetchNotifs = useCallback(async () => {
    if (!user) { setNotifications([]); seenNotifIdsRef.current = null; return; }
    try {
      const res = await fetch(`${API}/notifications`, { headers: { ...bearer() } })
      if (!res.ok) return
      const list = await res.json()
      setNotifications(list)
      if (seenNotifIdsRef.current === null) {
        // First poll only seeds the baseline; no resync on initial load
        seenNotifIdsRef.current = new Set(list.map(n => n.id))
        return
      }
      const fresh = list.filter(n => !seenNotifIdsRef.current.has(n.id))
      // A join-request decision changes membership server-side; resync so the
      // Joined/Pending state updates without a manual page refresh
      if (fresh.some(n => n.type === 'JOIN_REQUEST_APPROVED' || n.type === 'JOIN_REQUEST_REJECTED')) {
        refreshUser?.()
      }
      for (const n of list) seenNotifIdsRef.current.add(n.id)
    } catch {
      // Ignored
    }
  }, [user, refreshUser])
  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) fetchNotifs()
    })
    if (!user) return () => { active = false }
    const timer = setInterval(() => { if (active) fetchNotifs() }, 20000)
    const onFocus = () => { if (active) fetchNotifs() }
    window.addEventListener('focus', onFocus)
    return () => {
      active = false
      clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [fetchNotifs, user])

  const fetchPosts = useCallback(async (showLoader = false) => {
    const reqId = ++postsReqIdRef.current

    if (showLoader) setFeedLoading(true)
    try {
      const order = sortDesc ? 'desc' : 'asc'
      const params = new URLSearchParams()
      params.set('sort', sortBy)
      params.set('order', order)
      if (debouncedSearch) params.set('q', debouncedSearch)
      if (selectedSub) params.set('subreddit', selectedSub)
      if (selectedTag) params.set('tag', selectedTag)

      const res = await fetch(`${API}/posts?${params.toString()}`, {
        headers: { ...bearer() }
      })
      if (reqId !== postsReqIdRef.current) return
      if (res.ok) {
        const data = await res.json()
        if (reqId !== postsReqIdRef.current) return
        setPosts(data)
        if (!selectedSub && !selectedTag && !debouncedSearch && sortBy === 'new' && sortDesc) {
          sessionStorage.setItem('ds:posts', JSON.stringify(data))
        }
      }
    } catch {
      // Ignored
    } finally {
      if (reqId === postsReqIdRef.current) {
        setFeedLoading(false)
        setLoading(false)
      }
    }
  }, [selectedSub, selectedTag, sortBy, sortDesc, debouncedSearch])

  const fetchAll = useCallback(async (showLoader = true) => {
    if (showLoader) setLoading(true)
    try {
      const favPromise = user
        ? fetch(`${API}/subreddits/favorites`, { headers: { ...bearer() } })
        : Promise.resolve(null)
      const reqPromise = user
        ? fetch(`${API}/subreddits/my-join-requests`, { headers: { ...bearer() } })
        : Promise.resolve(null)
      const [sr, favRes, reqRes, hiRes] = await Promise.all([
        fetch(`${API}/subreddits`, { headers: { ...bearer() } }),
        favPromise,
        reqPromise,
        fetch(`${API}/posts/highlights`, { headers: { ...bearer() } }),
        fetchPosts(false)
      ])
      if (hiRes?.ok) {
        setHighlights(await hiRes.json())
      }
      if (sr.ok) {
        const sd = await sr.json()
        setSubreddits(sd)
        sessionStorage.setItem('ds:subs', JSON.stringify(sd))
      }
      if (favRes?.ok) {
        const favRows = await favRes.json()
        setFavoriteSubs(new Set((favRows || []).map(f => f.name).filter(Boolean)))
      } else if (!user) {
        setFavoriteSubs(new Set())
      }
      if (reqRes?.ok) {
        const reqRows = await reqRes.json()
        setPendingJoinSubs(
          new Set((reqRows || []).filter(r => r.status === 'PENDING' && r.name).map(r => r.name))
        )
      } else if (!user) {
        setPendingJoinSubs(new Set())
      }
    } catch {
      // Ignored
    } finally {
      setLoading(false)
    }
  }, [fetchPosts, user])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) fetchAll()
    })
    return () => { active = false }
  }, [fetchAll])

  // Refresh posts when sort, direction, or search changes
  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) fetchPosts(true)
    })
    return () => { active = false }
  }, [fetchPosts])

  const navigateTo = useCallback((url, stateUpdateFn) => {
    window.history.pushState(null, '', url)
    setMobileMenuOpen(false)
    setMobileSearchOpen(false)
    stateUpdateFn?.()
  }, [])

  const navHome = useCallback(() => {
    navigateTo('/', () => {
      setSelectedSub(null)
      setSelectedTag(null)
      setSelectedPost(null)
      setProfileUser(null)
      setIsTagsView(false)
      setIsExploreView(false)
      setIsAdminView(false)
      setIsAboutView(false)
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [navigateTo])

  const navAbout = useCallback(() => {
    navigateTo('/about', () => {
      setSelectedSub(null)
      setSelectedTag(null)
      setSelectedPost(null)
      setProfileUser(null)
      setIsTagsView(false)
      setIsExploreView(false)
      setIsAdminView(false)
      setIsAboutView(true)
    })
  }, [navigateTo])

  const navExplore = useCallback(() => {
    navigateTo('/explore', () => {
      setSelectedSub(null)
      setSelectedTag(null)
      setSelectedPost(null)
      setProfileUser(null)
      setIsTagsView(false)
      setIsExploreView(true)
      setIsAdminView(false)
      setIsAboutView(false)
    })
  }, [navigateTo])

  const navTags = useCallback(() => {
    navigateTo('/tags', () => {
      setSelectedSub(null)
      setSelectedTag(null)
      setSelectedPost(null)
      setProfileUser(null)
      setIsTagsView(true)
      setIsExploreView(false)
      setIsAdminView(false)
      setIsAboutView(false)
    })
  }, [navigateTo])

  const navTag = useCallback((tag) => {
    navigateTo(`/tag/${encodeURIComponent(tag)}`, () => {
      setSelectedTag(tag)
      setSelectedSub(null)
      setSelectedPost(null)
      setProfileUser(null)
      setIsTagsView(false)
      setIsExploreView(false)
      setIsAdminView(false)
      setIsAboutView(false)
    })
  }, [navigateTo])

  const navAdmin = useCallback(() => {
    navigateTo('/admin', () => {
      setSelectedSub(null)
      setSelectedTag(null)
      setSelectedPost(null)
      setProfileUser(null)
      setIsTagsView(false)
      setIsExploreView(false)
      setIsAdminView(true)
      setIsAboutView(false)
    })
  }, [navigateTo])

  const navSubreddit = useCallback((subName) => {
    navigateTo(`/d/${subName}`, () => {
      setSelectedSub(subName)
      setSelectedTag(null)
      setSelectedPost(null)
      setProfileUser(null)
      setIsTagsView(false)
      setIsExploreView(false)
      setIsAdminView(false)
      setIsAboutView(false)
    })
  }, [navigateTo])

  const openSubApprovals = useCallback((subName) => {
    navSubreddit(subName)
    setSettingsTab('approvals')
    setShowSubSettings(true)
  }, [navSubreddit])

  const navPost = useCallback((post) => {
    navigateTo(`/p/${post.id}`, () => {
      setSelectedPost(post)
      setProfileUser(null)
      setIsTagsView(false)
      setIsExploreView(false)
      setIsAdminView(false)
      setIsAboutView(false)
    })
  }, [navigateTo])

  const navOpenPostById = useCallback(async (postId) => {
    try {
      const r = await fetch(`${API}/posts/${postId}`, { headers: { ...bearer() } })
      const d = await r.json().catch(() => ({}))
      if (r.ok && d && !d.error) {
        navPost(d)
        return
      }
      if (r.status === 404) {
        setPosts(prev => prev.filter(p => p.id !== postId))
        setHighlights(prev => ({
          hot: (prev.hot || []).filter(p => p.id !== postId),
          latest: (prev.latest || []).filter(p => p.id !== postId),
        }))
        toast.error('This post was deleted or no longer exists')
        return
      }
      toast.error(d?.error || 'Post not found or unavailable')
    } catch {
      toast.error('Failed to load post')
    }
  }, [navPost])

  const navProfile = useCallback((username) => {
    navigateTo(`/u/${username}`, () => {
      setProfileUser(username)
      setSelectedSub(null)
      setSelectedTag(null)
      setSelectedPost(null)
      setIsTagsView(false)
      setIsExploreView(false)
      setIsAdminView(false)
      setIsAboutView(false)
    })
  }, [navigateTo])

  // Bi-directional SPA URL route synchronization
  const syncRouteFromUrl = useCallback(() => {
    const path = window.location.pathname
    const hash = window.location.hash

    if (path === '/about' || hash === '#/about') {
      setIsAboutView(true); setIsAdminView(false); setIsExploreView(false); setIsTagsView(false)
      setSelectedSub(null); setSelectedTag(null); setSelectedPost(null); setProfileUser(null)
      return
    }
    if (path === '/admin' || hash === '#/admin') {
      setIsAdminView(true); setIsAboutView(false); setIsExploreView(false); setIsTagsView(false)
      setSelectedSub(null); setSelectedTag(null); setSelectedPost(null); setProfileUser(null)
      return
    }
    if (path === '/explore' || hash === '#/explore') {
      setIsExploreView(true); setIsAdminView(false); setIsTagsView(false)
      setSelectedSub(null); setSelectedTag(null); setSelectedPost(null); setProfileUser(null)
      return
    }
    if (path === '/tags' || hash === '#/tags') {
      setIsTagsView(true); setIsExploreView(false); setIsAdminView(false)
      setSelectedSub(null); setSelectedTag(null); setSelectedPost(null); setProfileUser(null)
      return
    }
    const tagMatch = path.match(/^\/tag\/([^/]+)/) || hash.match(/^#\/tag\/([^/]+)/)
    if (tagMatch) {
      setSelectedTag(decodeURIComponent(tagMatch[1]))
      setSelectedSub(null); setSelectedPost(null); setProfileUser(null)
      setIsTagsView(false); setIsExploreView(false); setIsAdminView(false)
      return
    }
    const dMatch = path.match(/^\/d\/([^/]+)/) || hash.match(/^#\/d\/([^/]+)/)
    if (dMatch) {
      setSelectedSub(dMatch[1]); setSelectedTag(null); setSelectedPost(null); setProfileUser(null)
      setIsTagsView(false); setIsExploreView(false); setIsAdminView(false)
      return
    }

    const pMatch = path.match(/^\/(?:p|post)\/([^/]+)/) || hash.match(/^#\/(?:p|post)\/([^/]+)/)
    if (pMatch) {
      const postId = pMatch[1]
      fetch(`${API}/posts/${postId}`, { headers: { ...bearer() } }).then(r => r.json()).then(d => {
        if (d && !d.error) {
          setSelectedPost(d)
          setSelectedSub(null)
          setSelectedTag(null)
          setProfileUser(null)
          setIsTagsView(false)
          setIsExploreView(false)
          setIsAdminView(false)
        }
      }).catch(() => {})
      return
    }

    const uMatch = path.match(/^\/u\/([^/]+)/) || hash.match(/^#\/u\/([^/]+)/)
    if (uMatch) {
      setProfileUser(uMatch[1])
      setSelectedSub(null)
      setSelectedTag(null)
      setSelectedPost(null)
      setIsTagsView(false)
      setIsExploreView(false)
      setIsAdminView(false)
      return
    }

    if (path === '/' || !path) {
      setSelectedSub(null)
      setSelectedTag(null)
      setSelectedPost(null)
      setProfileUser(null)
      setIsTagsView(false)
      setIsExploreView(false)
      setIsAdminView(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    // Initial sync deferred to a microtask so state updates do not cascade in the effect
    Promise.resolve().then(() => {
      if (active) syncRouteFromUrl()
    })
    window.addEventListener('popstate', syncRouteFromUrl)
    window.addEventListener('hashchange', syncRouteFromUrl)
    return () => {
      active = false
      window.removeEventListener('popstate', syncRouteFromUrl)
      window.removeEventListener('hashchange', syncRouteFromUrl)
    }
  }, [syncRouteFromUrl])

  const leaveCommunity = async (n, sub) => {
    const prev = new Set(joinedSubs);
    const nx = new Set(prev);
    nx.delete(n);
    setJoinedSubs(nx);
    const oldSubs = user?.subscriptions || [];
    updateUser({ subscriptions: oldSubs.filter(s => s.subredditId !== sub.id) });
    try {
      const res = await fetch(`${API}/subreddits/${n}/join`, { method: 'POST', headers: { ...bearerJson() }, body: JSON.stringify({ leave: true }) });
      if (!res.ok) throw new Error();
      toast(`Left d/${n}`);
      fetchAll();
    } catch {
      setJoinedSubs(prev);
      updateUser({ subscriptions: oldSubs });
      toast.error('Failed to leave community');
    }
  }

  const withdrawJoinRequest = async (n) => {
    const prevPend = new Set(pendingJoinSubs);
    const nxPend = new Set(prevPend);
    nxPend.delete(n);
    setPendingJoinSubs(nxPend);
    try {
      const res = await fetch(`${API}/subreddits/${n}/join`, {
        method: 'POST',
        headers: { ...bearerJson() },
        body: JSON.stringify({ cancelRequest: true })
      });
      if (!res.ok) throw new Error();
      toast(`Withdrew join application for d/${n}`);
      fetchAll(false);
    } catch {
      setPendingJoinSubs(prevPend);
      toast.error('Failed to withdraw application');
    }
  }

  const toggleJoin = async (n, joinPayload = null) => {
    if (!user) { setShowAuth(true); return; }
    const sub = subreddits.find(s => s.name === n) || (selectedSubDetail?.name === n ? selectedSubDetail : null);
    if (!sub) return;

    if (joinedSubs.has(n)) {
      setConfirmDialog({
        title: `Leave d/${n}?`,
        message: `Are you sure you want to leave d/${n}? You will need to join again before posting in this community.`,
        confirmLabel: 'Leave Community',
        tone: 'danger',
        onConfirm: () => leaveCommunity(n, sub),
      });
      return;
    }

    if (pendingJoinSubs.has(n)) {
      setConfirmDialog({
        title: `Withdraw application to d/${n}?`,
        message: `Are you sure you want to cancel your pending join request for d/${n}?`,
        confirmLabel: 'Withdraw Request',
        tone: 'warning',
        onConfirm: () => withdrawJoinRequest(n),
      });
      return;
    }

    const needsGate = !joinPayload && (
      sub.joinPolicy === 'APPROVAL_REQUIRED' ||
      (Array.isArray(sub.rules) && sub.rules.length > 0) ||
      (Array.isArray(sub.joinQuestions) && sub.joinQuestions.length > 0)
    );
    if (needsGate) {
      setJoinModalSub(sub);
      return;
    }

    setJoinSubmitting(true);
    try {
      const res = await fetch(`${API}/subreddits/${n}/join`, {
        method: 'POST',
        headers: { ...bearerJson() },
        body: JSON.stringify(joinPayload || {})
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Failed to join community');
        return;
      }
      setJoinModalSub(null);
      if (data.action === 'requested') {
        setPendingJoinSubs(prev => new Set([...prev, n]));
        toast.success(`Application submitted to d/${n}! Moderators will review it.`);
      } else if (data.action === 'left') {
        // Server says we are no longer a member (stale local state) — sync down
        setJoinedSubs(prev => { const nx = new Set(prev); nx.delete(n); return nx; });
        updateUser({ subscriptions: (user.subscriptions || []).filter(s => s.subredditId !== sub.id) });
        toast(`Left d/${n}`);
      } else {
        setJoinedSubs(prev => new Set([...prev, n]));
        updateUser({ subscriptions: [...(user.subscriptions || []).filter(s => s.subredditId !== sub.id), { subredditId: sub.id }] });
        toast.success(`Joined d/${n}!`);
      }
      fetchAll();
    } catch {
      toast.error('Failed to update membership');
    } finally {
      setJoinSubmitting(false);
    }
  }

  const executeToggleFavorite = async (n) => {
    const prev = new Set(favoriteSubs);
    const nx = new Set(prev);
    if (nx.has(n)) nx.delete(n); else nx.add(n);
    setFavoriteSubs(nx);

    try {
      const res = await fetch(`${API}/subreddits/${n}/favorite`, { method: 'POST', headers: { ...bearer() } });
      if (!res.ok) throw new Error();
      toast.success(nx.has(n) ? `Favorited d/${n}` : `Removed d/${n} from favorites`);
    } catch {
      setFavoriteSubs(prev);
      toast.error('Failed to update favorite');
    }
  }

  const toggleFavorite = async (n) => {
    if (!user) { setShowAuth(true); return; }
    if (favoriteSubs.has(n)) {
      setConfirmDialog({
        title: `Remove d/${n} from Favorites?`,
        message: `Are you sure you want to remove d/${n} from your favorites list?`,
        confirmLabel: 'Remove Favorite',
        tone: 'warning',
        onConfirm: () => executeToggleFavorite(n),
      });
      return;
    }
    await executeToggleFavorite(n);
  }

  const ownedSubs = useMemo(
    () => new Set(user ? subreddits.filter(s => s.creatorId === user.id || s.creator?.id === user.id).map(s => s.name) : []),
    [subreddits, user]
  )

  const sidebarGroups = useMemo(() => {
    if (!user) return null
    const owned = subreddits.filter(s => ownedSubs.has(s.name))
    const favorites = subreddits.filter(s => favoriteSubs.has(s.name))
    const joined = subreddits.filter(
      s => joinedSubs.has(s.name) && !ownedSubs.has(s.name) && !favoriteSubs.has(s.name)
    )
    const discover = subreddits.filter(
      s => !ownedSubs.has(s.name) && !favoriteSubs.has(s.name) && !joinedSubs.has(s.name)
    )
    return [
      { id: 'owned', label: 'Owned', icon: <Crown size={11} color="#F59E0B" />, items: owned, emptyText: 'No owned communities' },
      { id: 'favorites', label: 'Favorites', icon: <Star size={11} color="#F59E0B" fill="#F59E0B" />, items: favorites, emptyText: 'Star a community to pin here' },
      { id: 'joined', label: 'Joined', icon: <Users size={11} />, items: joined, emptyText: 'Join communities in Explore' },
      ...(discover.length > 0 ? [{ id: 'discover', label: 'Other', icon: <Compass size={11} />, items: discover, emptyText: '' }] : []),
    ]
  }, [subreddits, user, ownedSubs, favoriteSubs, joinedSubs])

  const renderSidebarSubRow = (sub, keyPrefix = 'all') => {
    const isFav = favoriteSubs.has(sub.name)
    const isOwned = ownedSubs.has(sub.name)
    return (
      <div key={`${keyPrefix}-${sub.id}`} className={`side-sub-row ${selectedSub === sub.name ? 'active' : ''}`}>
        <button className={`side-link community-link ${selectedSub === sub.name ? 'active' : ''}`} onClick={() => navSubreddit(sub.name)}>
          <div className="sub-icon">{sub.name[0].toUpperCase()}</div>
          <div className="sub-link-info">
            <span className="sub-name-line">
              d/{sub.name}
              {isOwned && <Crown size={11} className="side-owned-icon" title="Owned by you" />}
            </span>
            <small>{sub._count?.posts ?? 0} posts</small>
          </div>
        </button>
        <button
          type="button"
          className={`sub-fav-btn ${isFav ? 'active' : ''}`}
          title={isFav ? `Remove d/${sub.name} from favorites` : `Favorite d/${sub.name}`}
          onClick={(e) => { e.stopPropagation(); toggleFavorite(sub.name) }}
        >
          <Star size={13} fill={isFav ? 'currentColor' : 'none'} />
        </button>
      </div>
    )
  }

  const [visibleCount, setVisibleCount] = useState(20)

  // Reset pagination when the feed source changes, via render-time comparison
  const feedResetKey = `${selectedSub}|${sortBy}|${sortDesc}|${deferredSearch}`
  const [prevFeedKey, setPrevFeedKey] = useState(feedResetKey)
  if (feedResetKey !== prevFeedKey) {
    setPrevFeedKey(feedResetKey)
    setVisibleCount(20)
  }

  const displayPosts = posts

  const selectedSubObj = useMemo(() => {
    if (!selectedSub) return null
    return subreddits.find(s => s.name === selectedSub) || (selectedSubDetail?.name === selectedSub ? selectedSubDetail : null)
  }, [subreddits, selectedSub, selectedSubDetail])

  useEffect(() => {
    if (!selectedSub) {
      let active = true
      Promise.resolve().then(() => { if (active) setSelectedSubDetail(null) })
      return () => { active = false }
    }
    let active = true
    fetch(`${API}/subreddits/${selectedSub}`, { headers: { ...bearer() } })
      .then(async (res) => {
        if (res.status === 404) {
          if (active) {
            toast.error('This community no longer exists')
            navHome()
            fetchAll(false)
          }
          return null
        }
        if (!res.ok) return null
        return res.json()
      })
      .then((data) => {
        if (active && data) setSelectedSubDetail(data)
      })
      .catch(() => {})
    return () => { active = false }
  }, [selectedSub, user, navHome, fetchAll])

  const isSelectedSubOwnerOrAdmin = Boolean(
    user &&
      selectedSubObj &&
      (user.role === 'ADMIN' ||
        selectedSubObj.creator?.id === user.id ||
        selectedSubObj.creatorId === user.id)
  )

  const isSelectedSubModerator = Boolean(
    isSelectedSubOwnerOrAdmin ||
      (user && selectedSubObj?.moderators?.some(m => m.id === user.id))
  )

  const refreshPendingSubCount = useCallback(async () => {
    if (!user || !selectedSub || !isSelectedSubModerator) {
      setPendingSubCount(0)
      setPendingAppsCount(0)
      return
    }
    try {
      const [postRes, appRes] = await Promise.all([
        fetch(`${API}/subreddits/${selectedSub}/pending-posts`, { headers: { ...bearer() } }),
        fetch(`${API}/subreddits/${selectedSub}/join-requests`, { headers: { ...bearer() } })
      ])
      if (postRes.ok) {
        const list = await postRes.json()
        setPendingSubCount(Array.isArray(list) ? list.length : 0)
      }
      if (appRes.ok) {
        const apps = await appRes.json()
        setPendingAppsCount(Array.isArray(apps) ? apps.length : 0)
      }
    } catch {
      // Ignored
    }
  }, [user, selectedSub, isSelectedSubModerator])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) refreshPendingSubCount()
    })
    return () => { active = false }
  }, [refreshPendingSubCount])

  const handleOpenCreatePost = () => {
    if (!user) {
      setShowAuth(true)
      return
    }
    if (selectedSub) {
      if (!joinedSubs.has(selectedSub)) {
        toast('Join this community before creating a post.')
        toggleJoin(selectedSub)
        return
      }
      setShowCreatePost(true)
      return
    }
    if (joinedSubs.size === 0) {
      toast('You must join a community before you can post! Exploring communities...', { icon: '🚀' })
      navExplore()
      return
    }
    setShowCreatePost(true)
  }

  const removeDeletedPostFromState = useCallback((deletedId) => {
    if (!deletedId) return
    setPosts(prev => prev.filter(p => p.id !== deletedId))
    setHighlights(prev => ({
      hot: (prev.hot || []).filter(p => p.id !== deletedId),
      latest: (prev.latest || []).filter(p => p.id !== deletedId),
    }))
    try {
      const cached = sessionStorage.getItem('ds:posts')
      if (cached) {
        const list = JSON.parse(cached).filter(p => p.id !== deletedId)
        sessionStorage.setItem('ds:posts', JSON.stringify(list))
      }
    } catch { /* Ignored */ }
  }, [])

  const handlePostUpdated = (updated) => {
    if (!updated) return
    if (updated._deleted) {
      removeDeletedPostFromState(updated.id)
      if (selectedPost?.id === updated.id) navHome()
      return
    }
    setPosts(prev => prev.map(p => p.id === updated.id ? updated : p))
    if (selectedPost?.id === updated.id) setSelectedPost(updated)
    const cached = sessionStorage.getItem('ds:posts')
    if (cached) {
      try {
        const list = JSON.parse(cached)
        const idx = list.findIndex(p => p.id === updated.id)
        if (idx !== -1) {
          list[idx] = updated
          sessionStorage.setItem('ds:posts', JSON.stringify(list))
        }
      } catch {
        // Ignored
      }
    }
  }

  const handleAction = (type, post) => {
    if (type === 'EDIT_POST') {
      setEditPost(post)
      setActionModal(null)
      return
    }
    setActionModal({ type, post })
  }

  const handleActionSuccess = ({ type, originalType, post: targetItem, note }) => {
    if (type === 'STALE_REMOVED') {
      if (originalType === 'EDIT_COMMENT' || originalType === 'REPORT_COMMENT') {
        setCommentsRefreshKey(k => k + 1)
      } else if (originalType === 'REPORT_SUB') {
        navHome()
        fetchAll(false)
      } else {
        const staleId = targetItem?.id || actionModal?.post?.id
        removeDeletedPostFromState(staleId)
        if (selectedPost?.id === staleId) navHome()
      }
      return
    }
    if (type === 'DELETE') {
      const deletedId = targetItem?.id || actionModal?.post?.id
      removeDeletedPostFromState(deletedId)
      if (selectedPost) navHome()
      fetchAll(false)
    } else if (type === 'DELETE_COMMENT' || type === 'EDIT_COMMENT') {
      setCommentsRefreshKey(k => k + 1)
      if (type === 'DELETE_COMMENT' && selectedPost) {
        setSelectedPost(p => p ? { ...p, _count: { ...p._count, comments: Math.max(0, (p._count?.comments ?? 1) - 1) } } : p)
      }
    } else if (type === 'DELETE_SUB') {
      navHome()
      fetchAll(false)
    } else if (type === 'NOTE') {
      if (selectedPost) setSelectedPost({ ...selectedPost, communityNote: note })
      fetchAll(false)
    }
  }

  return (
    <div className="app">
      <Toaster position="bottom-right" toastOptions={{style:{background:'var(--surface)',color:'var(--text)',border:'1px solid var(--border)',borderRadius:'12px',fontSize:'13px'}}}/>

      <nav className="navbar">
        <div className="nav-brand-group">
          <button className="mobile-menu-btn" onClick={()=>setMobileMenuOpen(s=>!s)}>
            <Layers size={18} />
          </button>
          <button className="brand" onClick={navHome}><div className="logo-mark"><Layers size={15} strokeWidth={2.5}/></div><span className="logo-word">DevShare</span></button>
        </div>
        <div className="search-wrap">
          <Search size={14} className="s-icon"/>
          <input value={searchQuery} onChange={e=>setSearchQuery(e.target.value)} placeholder="Search posts or #tags…"/>
          {searchQuery&&<button type="button" className="s-clear" onClick={()=>setSearchQuery('')} aria-label="Clear search"><X size={12}/></button>}
        </div>
        <div className="nav-actions">
          <button
            type="button"
            className={`icon-btn mobile-search-btn ${mobileSearchOpen ? 'active' : ''}`}
            onClick={()=>setMobileSearchOpen(s=>!s)}
            aria-label="Toggle search"
            aria-expanded={mobileSearchOpen}
          >
            {mobileSearchOpen ? <X size={18} /> : <Search size={18} />}
          </button>
          <button type="button" className="icon-btn" onClick={()=>setIsDark(d=>!d)} aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}>{isDark?<Sun size={18}/>:<Moon size={18}/>}</button>
          <div className="notif-wrap" style={{position:'relative'}}>
            <button type="button" className="icon-btn" aria-label="Notifications" onClick={()=>{if(!user)setShowAuth(true); else setShowNotifs(s=>!s)}}>
              <Bell size={18}/>
              {notifications.filter(n=>!n.isRead).length > 0 && <span className="notif-badge">{notifications.filter(n=>!n.isRead).length}</span>}
            </button>
            <AnimatePresence>
              {showNotifs && (
                <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-8}} transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }} className="notif-dropdown">
                  <div className="notif-head">
                    <h4>Notifications</h4>
                    {notifications.some(n=>!n.isRead) && <button className="mark-read-btn" onClick={async()=>{
                      await fetch(`${API}/notifications/readAll`, {method:'POST', headers:{...bearer()}});
                      fetchNotifs();
                    }}>Mark all read</button>}
                  </div>
                  <div className="notif-body">
                    {notifications.length === 0 ? <p className="notif-empty">No new notifications</p> : 
                      notifications.map(n => {
                        const actorName = n.actor?.username ? `u/${n.actor.username}` : 'System'
                        const label = n.type === 'POST_IN_SUBREDDIT'
                          ? `${actorName} posted in ${n.subredditName ? `d/${n.subredditName}` : 'a community you follow'}`
                          : n.type === 'POST_PENDING_APPROVAL'
                            ? `${actorName} submitted "${n.message || 'a post'}" for approval in ${n.subredditName ? `d/${n.subredditName}` : 'your community'}`
                            : n.type === 'POST_APPROVED'
                              ? `Your post "${n.message || 'article'}" in ${n.subredditName ? `d/${n.subredditName}` : 'community'} was approved`
                              : n.type === 'POST_REJECTED'
                                ? `Your post "${n.message || 'article'}" in ${n.subredditName ? `d/${n.subredditName}` : 'community'} was declined`
                                : n.type === 'JOIN_REQUEST_RECEIVED'
                                  ? `${actorName} applied to join ${n.subredditName ? `d/${n.subredditName}` : 'your community'}`
                                  : n.type === 'JOIN_REQUEST_APPROVED'
                                    ? `Your request to join ${n.subredditName ? `d/${n.subredditName}` : 'community'} was approved!`
                                    : n.type === 'JOIN_REQUEST_REJECTED'
                                      ? `Your request to join ${n.subredditName ? `d/${n.subredditName}` : 'community'} was declined`
                                      : n.type === 'COMMENT_ON_POST'
                                  ? `${actorName} commented on your post`
                                  : n.type === 'REPLY_TO_COMMENT'
                                    ? (n.message === 'MENTION'
                                      ? `${actorName} tagged you in a comment`
                                      : `${actorName} replied to your comment`)
                                    : n.type === 'POST_UPVOTED'
                                      ? `${actorName} upvoted "${n.message || 'your post'}"`
                                      : n.type === 'NEW_REPORT'
                                        ? (n.message || `${actorName} submitted a new report`)
                                        : (n.message || 'Moderation update on your content')
                        const isClickable = Boolean(n.postId || n.subredditName || n.type === 'NEW_REPORT')
                        return (
                          <div key={n.id} className={`notif-item ${!n.isRead?'unread':''}`}
                            onClick={() => {
                              if (!n.isRead) {
                                fetch(`${API}/notifications/${n.id}/read`, { method: 'POST', headers: { ...bearer() } })
                                  .then(() => setNotifications(prev => prev.map(x => x.id === n.id ? { ...x, isRead: true } : x)))
                                  .catch(() => {})
                              }
                              if (n.type === 'NEW_REPORT' && user?.role === 'ADMIN') {
                                navAdmin()
                                setShowNotifs(false)
                              } else if (n.type === 'POST_PENDING_APPROVAL' && n.subredditName) {
                                openSubApprovals(n.subredditName)
                                setShowNotifs(false)
                              } else if (n.type === 'JOIN_REQUEST_RECEIVED' && n.subredditName) {
                                navSubreddit(n.subredditName)
                                setSettingsTab('applications')
                                setShowSubSettings(true)
                                setShowNotifs(false)
                              } else if (n.type === 'JOIN_REQUEST_APPROVED' && n.subredditName) {
                                fetchAll(false)
                                navSubreddit(n.subredditName)
                                setShowNotifs(false)
                              } else if (n.type === 'POST_REJECTED' && n.subredditName) {
                                navSubreddit(n.subredditName)
                                setShowNotifs(false)
                              } else if (n.postId) {
                                navOpenPostById(n.postId)
                                setShowNotifs(false)
                              } else if (n.subredditName) {
                                navSubreddit(n.subredditName)
                                setShowNotifs(false)
                              } else if (n.subredditId) {
                                toast.error('This community no longer exists')
                                setShowNotifs(false)
                              }
                            }}
                            style={{ cursor: isClickable ? 'pointer' : 'default' }}>
                            <div className="notif-actor-avatar" style={{
                              width: 24, height: 24, borderRadius: '50%', flexShrink: 0, overflow: 'hidden',
                              background: n.actor?.avatarUrl ? 'transparent' : (n.actor?.avatarColor ?? 'var(--primary)'),
                              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                              fontSize: 10, color: 'white', fontWeight: 700
                            }}>
                              {n.actor?.avatarUrl
                                ? <img src={n.actor.avatarUrl} alt="" style={{width:'100%',height:'100%',objectFit:'cover'}}/>
                                : (n.actor?.username?.[0]?.toUpperCase() || '!')}
                            </div>
                            <div className="notif-text">{label}</div>
                            <span className="notif-time">{timeAgo(n.createdAt)}</span>
                          </div>
                        )
                      })
                    }
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          {user ? (
            <div className="user-menu-wrap">
              <button className="user-chip" onClick={()=>setShowUserMenu(s=>!s)}>
                <div className="user-avatar" style={{
                  background: user.avatarUrl ? 'transparent' : (user.avatarColor ?? 'var(--primary)'),
                  color: 'white', fontSize: 13, fontWeight: 700, overflow: 'hidden', padding: 0
                }}>
                  {user.avatarUrl
                    ? <img src={user.avatarUrl} alt="" style={{width:'100%',height:'100%',objectFit:'cover',display:'block'}}/>
                    : user.username[0].toUpperCase()
                  }
                </div>
                <span>{user.username}</span>
                {user.role === 'ADMIN' && <span className="nav-role-badge">ADMIN</span>}
                <ChevronDown size={13}/>
              </button>
              <AnimatePresence>
                {showUserMenu&&<motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-8}} transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }} className="user-dropdown" onMouseLeave={()=>setShowUserMenu(false)}>
                  <div className="user-dropdown-head">
                    <strong>u/{user.username}</strong>
                    <small>{user.email}</small>
                  </div>
                  <button onClick={()=>{navProfile(user.username);setShowUserMenu(false)}}>My Profile</button>
                  <button onClick={()=>{setShowAccountSettings(true);setShowUserMenu(false)}}>Account Settings</button>
                  {user.role === 'ADMIN' && (
                    <button onClick={()=>{navAdmin();setShowUserMenu(false)}} style={{color:'var(--primary)',fontWeight:700}}>Admin Dashboard</button>
                  )}
                  <div className="user-dropdown-divider" />
                  <button className="danger-item" onClick={()=>{logout();setShowUserMenu(false);toast('Logged out')}}>Log Out</button>
                </motion.div>}
              </AnimatePresence>
            </div>
          ):(
            <button className="login-btn" onClick={()=>setShowAuth(true)}><LogIn size={16}/> Log in</button>
          )}
          <button className="create-btn" onClick={handleOpenCreatePost}><Plus size={16}/> Create</button>
        </div>
      </nav>

      {mobileSearchOpen && (
        <div className="mobile-search-bar">
          <div className="mobile-search-inner">
            <Search size={15} className="s-icon" />
            <input
              type="search"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search posts or #tags…"
              autoFocus
            />
            {searchQuery && (
              <button type="button" className="s-clear" onClick={() => setSearchQuery('')} aria-label="Clear search">
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      )}

      <div className={`body-grid ${leftCollapsed?'left-collapsed':''}`}>
        {mobileMenuOpen && <div className="modal-backdrop mobile-drawer-backdrop" style={{zIndex:240}} onClick={()=>setMobileMenuOpen(false)}/>}
        <aside className={`sidebar-left ${leftCollapsed?'collapsed':''} ${mobileMenuOpen?'open':''}`}>
          <button className="collapse-btn" onClick={()=>setLeftCollapsed(c=>!c)} title={leftCollapsed?'Expand sidebar':'Collapse sidebar'}>
            {leftCollapsed?<PanelLeftOpen size={17}/>:<PanelLeftClose size={17}/>}
          </button>
          {(!leftCollapsed || mobileMenuOpen) && (
            <nav className="side-nav">
              <p className="side-label">FEEDS</p>
              <button className={`side-link ${!selectedSub && !selectedTag && !profileUser && !isExploreView && !isTagsView && !isAdminView && !isAboutView ? 'active' : ''}`} onClick={navHome}><Home size={16}/> Home</button>
              <button className={`side-link ${isExploreView ? 'active' : ''}`} onClick={navExplore}><Compass size={16}/> Explore</button>
              <button className={`side-link ${isTagsView || selectedTag ? 'active' : ''}`} onClick={navTags}><Hash size={16}/> Tags</button>
              <button className={`side-link ${isAboutView ? 'active' : ''}`} onClick={navAbout}><Info size={16}/> About &amp; Policies</button>
              {user?.role === 'ADMIN' && (
                <button className={`side-link ${isAdminView ? 'active' : ''}`} onClick={navAdmin}><Shield size={16}/> Admin Panel</button>
              )}
              <div className="side-divider"/>
              <div className="side-label-row">
                <p className="side-label">COMMUNITIES</p>
                <button className="create-sub-btn" onClick={()=>setShowCreateSub(true)} title="Create community"><Plus size={12}/></button>
              </div>
              {sidebarGroups ? (
                <div className="side-sub-groups">
                  {sidebarGroups.map((group) => {
                    const isCollapsed = Boolean(collapsedGroups[group.id])
                    return (
                      <div key={group.id} className="side-sub-group">
                        <button
                          type="button"
                          className="side-sub-group-head"
                          onClick={() => setCollapsedGroups(prev => ({ ...prev, [group.id]: !prev[group.id] }))}
                        >
                          <span className="side-sub-group-left">
                            {isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                            {group.icon}
                            <span>{group.label}</span>
                          </span>
                          <span className="side-sub-group-count">{group.items.length}</span>
                        </button>
                        {!isCollapsed && (
                          group.items.length === 0 ? (
                            group.emptyText && <p className="side-sub-empty">{group.emptyText}</p>
                          ) : (
                            group.items.map(sub => renderSidebarSubRow(sub, group.id))
                          )
                        )}
                      </div>
                    )
                  })}
                </div>
              ) : (
                subreddits.map(sub => renderSidebarSubRow(sub, 'guest'))
              )}
            </nav>
          )}
        </aside>

        {(() => {
          const showRightNews = !profileUser && !isExploreView && !isTagsView && !isAdminView && !isAboutView
          return (
            <main className={`feed-area ${showRightNews ? 'with-right-sidebar' : ''}`}>
              <div className="feed-main-col">
                <AnimatePresence mode="wait">
            {profileUser ? (
              <ProfilePage
                key={profileUser}
                username={profileUser}
                onBack={navHome}
                onPostClick={p=>{navOpenPostById(p.id)}}
                onUsernameChange={setProfileUser}
                onProfileSaved={fetchAll}
              />
            ) : isExploreView ? (
              <ExploreCommunities
                key="explore"
                subreddits={subreddits}
                joinedSubs={joinedSubs}
                pendingJoinSubs={pendingJoinSubs}
                favoriteSubs={favoriteSubs}
                currentUserId={user?.id}
                onJoinToggle={toggleJoin}
                onFavoriteToggle={toggleFavorite}
                onSelectSubreddit={navSubreddit}
                onCreateSubClick={() => setShowCreateSub(true)}
                onReportCommunity={(sub) => {
                  if (!user) { setShowAuth(true); return }
                  setActionModal({ type: 'REPORT_SUB', post: sub })
                }}
              />
            ) : isTagsView ? (
              <TagsDirectoryPage
                key="tags-dir"
                onSelectTag={navTag}
              />
            ) : isAboutView ? (
              <AboutPoliciesPage
                key="about"
                onBack={navHome}
                onExplore={navExplore}
              />
            ) : isAdminView ? (
              <AdminDashboard
                key="admin"
                user={user}
                onBack={navHome}
                onOpenPostById={navOpenPostById}
                onOpenProfile={navProfile}
                onOpenSubreddit={navSubreddit}
                onDataChanged={fetchAll}
              />
            ) : selectedPost ? (
              <PostDetail key={selectedPost.id} post={selectedPost} refreshKey={commentsRefreshKey} onBack={(updatedPost)=>{navHome(); if(updatedPost) setPosts(prev=>prev.map(p=>p.id===updatedPost.id?updatedPost:p))}} onAuthRequired={()=>setShowAuth(true)} onAction={handleAction} onUserClick={navProfile} onTagClick={navTag} onPostModerated={()=>{ fetchAll(); refreshPendingSubCount() }}/>
            ) : (
              <motion.div key="feed" initial={{opacity:0}} animate={{opacity:1}}>
                <div className="feed-header">
                  <div className="feed-header-title-wrap">
                    <h2>{selectedSub ? `d/${selectedSub}` : selectedTag ? `#${selectedTag}` : 'Home'}</h2>
                    {selectedSubObj && (
                      <>
                        <span className="community-category-chip">{getCategoryLabel(selectedSubObj.category)}</span>
                        {selectedSubObj.isPrivate && (
                          <span className="community-category-chip" title="Hidden private community">
                            <Lock size={11} /> Private
                          </span>
                        )}
                        {selectedSubObj.joinPolicy === 'APPROVAL_REQUIRED' && (
                          <span className="community-category-chip" title="Selective recruitment">
                            Selective
                          </span>
                        )}
                      </>
                    )}
                    {selectedTag && (
                      <button type="button" className="tag-clear-filter-btn" onClick={navHome}>
                        Clear filter <X size={12} />
                      </button>
                    )}
                  </div>
                  {selectedSubObj && (
                    <div className="feed-header-sub-actions">
                      {!isSelectedSubOwnerOrAdmin && (
                        <button
                          className="action-btn"
                          style={{
                            color: joinedSubs.has(selectedSub) ? 'var(--primary)' : pendingJoinSubs.has(selectedSub) ? '#F59E0B' : 'var(--text)',
                            fontWeight: 700
                          }}
                          onClick={() => toggleJoin(selectedSub)}
                        >
                          {joinedSubs.has(selectedSub)
                            ? <><Check size={13} /> Joined</>
                            : pendingJoinSubs.has(selectedSub)
                              ? <><Clock size={13} /> Pending</>
                              : selectedSubObj.joinPolicy === 'APPROVAL_REQUIRED'
                                ? <><UserPlus size={13} /> Apply</>
                                : <><Plus size={13} /> Join</>}
                        </button>
                      )}
                      <button
                        className="action-btn"
                        title="AI summary of this community's highlights"
                        onClick={() => setAiRequest({ nonce: Date.now(), intent: 'digest', subreddit: selectedSub })}
                      >
                        <Flame size={13} /> Highlights
                      </button>
                      <button
                        className="action-btn"
                        style={{ color: favoriteSubs.has(selectedSub) ? '#F59E0B' : 'var(--text-2)' }}
                        onClick={() => toggleFavorite(selectedSub)}
                      >
                        <Star size={13} fill={favoriteSubs.has(selectedSub) ? '#F59E0B' : 'none'} />
                        {favoriteSubs.has(selectedSub) ? 'Favorited' : 'Favorite'}
                      </button>
                      {isSelectedSubModerator && (
                        <>
                          <button
                            className={`action-btn review-queue-btn ${pendingAppsCount > 0 ? 'has-pending' : ''}`}
                            onClick={() => {
                              setSettingsTab('applications')
                              setShowSubSettings(true)
                            }}
                            title="Review membership applications"
                          >
                            <UserPlus size={14} /> Applications
                            {pendingAppsCount > 0 && <span className="review-queue-badge">{pendingAppsCount}</span>}
                          </button>
                          <button
                            className={`action-btn review-queue-btn ${pendingSubCount > 0 ? 'has-pending' : ''}`}
                            onClick={() => {
                              setSettingsTab('approvals')
                              setShowSubSettings(true)
                            }}
                            title="Review pending posts in this community"
                          >
                            <ClipboardCheck size={14} /> Review Posts
                            {pendingSubCount > 0 && <span className="review-queue-badge">{pendingSubCount}</span>}
                          </button>
                        </>
                      )}
                      {isSelectedSubOwnerOrAdmin && (
                        <>
                          <button
                            className="action-btn"
                            onClick={() => {
                              setSettingsTab('info')
                              setShowSubSettings(true)
                            }}
                            style={{color:'var(--text-2)'}}
                          >
                            <SettingsIcon size={14}/> Settings
                          </button>
                          <button className="action-btn" onClick={() => setActionModal({ type: 'DELETE_SUB', post: { subreddit: { name: selectedSub } } })} style={{color:'var(--red)'}}><X size={14}/> Delete</button>
                        </>
                      )}
                      <button
                        className="action-btn"
                        style={{ color: 'var(--red)' }}
                        onClick={() => {
                          if (!user) { setShowAuth(true); return }
                          setActionModal({ type: 'REPORT_SUB', post: selectedSubObj })
                        }}
                      >
                        <Flag size={13} /> Report
                      </button>
                    </div>
                  )}
                  <div className="sort-tabs">
                    {feedLoading && <span className="feed-spinner" title="Loading posts..." />}
                    {[{id:'hot',icon:<Flame size={13}/>,label:'Hot'},{id:'new',icon:<Clock size={13}/>,label:'New'},{id:'top',icon:<Award size={13}/>,label:'Top'}].map(s=>(
                      <button key={s.id} className={`sort-tab ${sortBy===s.id?'active':''}`} onClick={()=>setSortBy(s.id)}>{s.icon}{s.label}</button>
                    ))}
                    <button className={`sort-tab ${!sortDesc?'active':''}`} onClick={()=>setSortDesc(d=>!d)} title={sortDesc?'Descending':'Ascending'}><ArrowUpDown size={13}/></button>
                  </div>
                </div>
                {selectedSubObj && Array.isArray(selectedSubObj.tags) && selectedSubObj.tags.length > 0 && !selectedSubDetail?.accessDenied && (
                  <div className="community-header-tags">
                    {selectedSubObj.tags.map(t => (
                      <button key={t} type="button" className="post-tag-pill clickable" onClick={() => navTag(t)}>
                        #{t}
                      </button>
                    ))}
                  </div>
                )}
                {selectedSubObj && Array.isArray(selectedSubObj.rules) && selectedSubObj.rules.length > 0 && !selectedSubDetail?.accessDenied && (
                  <div className="community-rules-card">
                    <div className="community-rules-card-head">
                      <BookOpen size={14} />
                      <span>Community Rules ({selectedSubObj.rules.length})</span>
                    </div>
                    <ol className="community-rules-inline-list">
                      {selectedSubObj.rules.map((r, i) => (
                        <li key={r.id || i}>
                          <strong>{r.title}</strong>
                          {r.description && <span> — {r.description}</span>}
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
                {selectedSub && selectedSubDetail?.accessDenied ? (
                  <div className="private-community-gate">
                    <div className="private-gate-icon"><Lock size={28} /></div>
                    <h3>d/{selectedSub} is a Private Community</h3>
                    <p>{selectedSubDetail.description || 'Posts, members, and tags are hidden until you join.'}</p>
                    {Array.isArray(selectedSubDetail.rules) && selectedSubDetail.rules.length > 0 && (
                      <div className="community-rules-card" style={{ width: '100%', textAlign: 'left', marginTop: 12 }}>
                        <div className="community-rules-card-head">
                          <BookOpen size={14} />
                          <span>Rules to follow ({selectedSubDetail.rules.length})</span>
                        </div>
                        <ol className="community-rules-inline-list">
                          {selectedSubDetail.rules.map((r, i) => (
                            <li key={r.id || i}>
                              <strong>{r.title}</strong>
                              {r.description && <span> — {r.description}</span>}
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}
                    <button
                      type="button"
                      className="btn-post"
                      style={{ marginTop: 14 }}
                      onClick={() => toggleJoin(selectedSub)}
                    >
                      {pendingJoinSubs.has(selectedSub)
                        ? 'Withdraw Pending Application'
                        : selectedSubDetail.joinPolicy === 'APPROVAL_REQUIRED'
                          ? 'Apply to Join'
                          : 'Join Community'}
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="create-stub" onClick={handleOpenCreatePost}>
                      <div className="stub-avatar" style={{background: user?.avatarUrl ? 'transparent' : (user?.avatarColor ?? 'var(--primary)'), overflow: 'hidden'}}>{user?.avatarUrl ? <img src={user.avatarUrl} style={{width:'100%',height:'100%',objectFit:'cover'}} alt=""/> : (user?user.username[0].toUpperCase():'?')}</div>
                      <div className="stub-input">{user ? (selectedSub ? `Post in d/${selectedSub}...` : "What's on your mind?") : 'Log in to post...'}</div>
                      <button className="stub-btn"><Plus size={15}/></button>
                    </div>
                    {loading
                      ?<div className="skeleton-list">{[1,2,3].map(n=><div key={n} className="skeleton"/>)}</div>
                      :displayPosts.length===0
                        ?<div className="empty-feed"><LayoutGrid size={40}/><p>No posts found</p><button className="btn-post" onClick={handleOpenCreatePost}>Create first post</button></div>
                        :(
                          <>
                            {displayPosts.slice(0, visibleCount).map(post=><PostCard key={post.id} post={post} onClick={()=>navPost(post)} onAuthRequired={()=>setShowAuth(true)} onAction={handleAction} onUserClick={navProfile} onTagClick={navTag}/> )}
                            {displayPosts.length > visibleCount && (
                              <InfiniteScrollSentinel
                                remaining={displayPosts.length - visibleCount}
                                onLoadMore={() => setVisibleCount(c => c + 15)}
                              />
                            )}
                          </>
                        )
                    }
                  </>
                )}
              </motion.div>
            )}
                </AnimatePresence>
              </div>
              {showRightNews && (
                <RightNewsSidebar
                  highlights={highlights}
                  loading={loading && !highlights.latest?.length}
                  activePostId={selectedPost?.id}
                  onOpenPostById={navOpenPostById}
                  onSelectSubreddit={navSubreddit}
                />
              )}
            </main>
          )
        })()}
      </div>

      <RightAiChatbot
        context={{
          subreddit: selectedSub || '',
          postId: selectedPost?.id || '',
          postTitle: selectedPost?.title || '',
        }}
        onOpenPostById={navOpenPostById}
        externalRequest={aiRequest}
      />

      <AnimatePresence>
        {showAuth&&<AuthPage key="auth" onClose={()=>setShowAuth(false)}/>}
        {showCreatePost && (
          <CreatePostModal
            subreddits={subreddits}
            joinedSubs={joinedSubs}
            lockedSubreddit={selectedSubObj}
            user={user}
            onClose={() => setShowCreatePost(false)}
            onSuccess={(created) => {
              if (created?.status !== 'PENDING') fetchAll()
              else refreshPendingSubCount()
            }}
            onExploreRedirect={navExplore}
          />
        )}
        {editPost && (
          <CreatePostModal
            subreddits={subreddits}
            joinedSubs={joinedSubs}
            user={user}
            initialPost={editPost}
            onClose={() => setEditPost(null)}
            onSuccess={(updated) => { handlePostUpdated(updated); setEditPost(null) }}
          />
        )}
        {showCreateSub && (
          <CreateCommunityModal
            key="create-sub-modal"
            onClose={() => setShowCreateSub(false)}
            onSuccess={(data, name) => {
              joinedSubs.add(name)
              setJoinedSubs(new Set(joinedSubs))
              updateUser({ subscriptions: [...(user?.subscriptions || []).filter(s => s.subredditId !== data.id), { subredditId: data.id }] })
              fetchAll()
              navSubreddit(name)
            }}
          />
        )}
        {showSubSettings && selectedSub && (
          <SubSettingsModal
            key={`sub-settings-${selectedSub}`}
            subredditName={selectedSub}
            user={user}
            subreddits={subreddits}
            initialTab={settingsTab}
            onClose={() => setShowSubSettings(false)}
            onViewPost={(post) => {
              setShowSubSettings(false)
              navOpenPostById(post.id)
            }}
            onSaved={() => {
              fetchAll()
              refreshPendingSubCount()
            }}
          />
        )}
        {showAccountSettings && user && (
          <AccountSettingsModal
            key={`account-settings-${user.id}`}
            isDark={isDark}
            onToggleTheme={() => setIsDark(d => !d)}
            onClose={() => setShowAccountSettings(false)}
            onSaved={(updated) => {
              if (updated?.defaultFeedSort) setSortBy(updated.defaultFeedSort)
              fetchAll(false)
            }}
          />
        )}
        {joinModalSub && (
          <JoinCommunityModal
            key={`join-modal-${joinModalSub.name}`}
            sub={joinModalSub}
            submitting={joinSubmitting}
            onClose={() => setJoinModalSub(null)}
            onSubmit={(payload) => toggleJoin(joinModalSub.name, payload)}
          />
        )}
        {actionModal && (
          <ActionModal
            key="action-modal"
            action={actionModal}
            onClose={() => setActionModal(null)}
            onSuccess={handleActionSuccess}
          />
        )}
        <ConfirmModal
          key="confirm-modal"
          dialog={confirmDialog}
          onClose={() => setConfirmDialog(null)}
        />
      </AnimatePresence>
    </div>
  )
}

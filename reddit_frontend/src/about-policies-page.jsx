import React, { useState } from 'react'
import { motion } from 'framer-motion'
import {
  Info, ShieldCheck, Scale, Lock, Code2, Users, Sparkles,
  AlertTriangle, CheckCircle2, ArrowLeft, Compass, ExternalLink, FileText
} from 'lucide-react'

const TABS = [
  { id: 'about', label: 'About & FIRaci', icon: Info },
  { id: 'rules', label: 'Community Rules', icon: Scale },
  { id: 'policies', label: 'User Policies & Terms', icon: FileText },
  { id: 'privacy', label: 'Privacy & Security', icon: Lock },
]

const CORE_RULES = [
  {
    num: '01',
    title: 'Respectful & Constructive Technical Discourse',
    desc: 'Critique ideas, architectures, and code—never attack people. Harassment, hate speech, personal insults, discrimination, or toxic gatekeeping result in immediate moderation action.'
  },
  {
    num: '02',
    title: 'Post in the Right Community & Follow Local Rules',
    desc: 'Every community (d/...) may define its own topic scope, posting approval flow, and local rules. Read a community’s rules before submitting posts or applying to selective/private hubs.'
  },
  {
    num: '03',
    title: 'Zero Spam, Brigading, or Vote Manipulation',
    desc: 'Do not flood feeds with repetitive promotional links, referral spam, low-effort auto-generated filler, or use multiple accounts to artificially inflate karma or suppress discussions.'
  },
  {
    num: '04',
    title: 'Safe Code, No Malware, No Leaked Secrets',
    desc: 'Never publish malware, phishing kits, credential stealers, live exploit payloads targeting real systems, or unredacted API keys, tokens, and private personal data (doxxing).'
  },
  {
    num: '05',
    title: 'Proper Attribution & Intellectual Property',
    desc: 'Credit original authors, papers, repositories, and benchmarks when sharing third-party work. Do not plagiarize articles or claim someone else’s open-source project as your own.'
  },
  {
    num: '06',
    title: 'Respect Private & Selective Communities',
    desc: 'Private communities are hidden from public feeds and non-members. Answer screening questions honestly when applying, and do not leak private community discussions externally.'
  },
  {
    num: '07',
    title: 'Accurate Tags, Titles & Honest Benchmarks',
    desc: 'Use descriptive titles and relevant #tags. Clearly disclose sponsored content, AI-assisted benchmarks, or affiliations so readers can evaluate claims fairly.'
  },
]

const ENFORCEMENT_STEPS = [
  { level: 'Level 1 · Community Note / Edit', detail: 'Moderators or Admins attach a clarifying Community Note or request edits for minor guideline issues.' },
  { level: 'Level 2 · Content Removal / Rejection', detail: 'Off-topic, unattributed, or rule-breaking posts/comments are removed with a notification explaining the reason.' },
  { level: 'Level 3 · Community Ban / Revoked Access', detail: 'Repeated violations inside a specific hub result in removal from that community.' },
  { level: 'Level 4 · Account Suspension', detail: 'Severe abuse (harassment, malware, vote manipulation, ban evasion) results in permanent platform-wide suspension.' },
]

export default function AboutPoliciesPage({ onBack, onExplore }) {
  const [activeTab, setActiveTab] = useState('about')

  return (
    <motion.div
      className="about-page"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
    >
      <div className="about-topbar">
        <button type="button" className="back-btn" onClick={onBack}>
          <ArrowLeft size={15} /> Back to Home
        </button>
        <span className="about-route-badge">DevShare Charter · v2.0</span>
      </div>

      {/* Hero Banner */}
      <div className="about-hero-card">
        <div className="about-hero-badge">
          <Sparkles size={13} /> Powered by FIRaci
        </div>
        <h1 className="about-hero-title">
          About DevShare, FIRaci &amp; Platform Governance
        </h1>
        <p className="about-hero-sub">
          DevShare is an engineering-first community platform built by <strong>FIRaci</strong> for sharing deep technical notes,
          reproducible benchmarks, code snippets, and verified tech news — backed by clear rules, privacy guarantees, and transparent moderation.
        </p>
        <div className="about-hero-actions">
          <button type="button" className="btn-post" onClick={onExplore}>
            <Compass size={15} /> Explore Communities
          </button>
          <a
            href="https://github.com/FIRaci/devshare"
            target="_blank"
            rel="noreferrer"
            className="btn-outline about-github-btn"
          >
            <Code2 size={15} /> FIRaci / devshare <ExternalLink size={13} />
          </a>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="about-tabs-bar" role="tablist">
        {TABS.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`about-tab-btn ${active ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon size={15} /> {tab.label}
            </button>
          )
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'about' && (
        <div className="about-section-grid">
          <div className="about-card">
            <div className="about-card-head">
              <Code2 size={18} color="var(--primary)" />
              <h2>About DevShare</h2>
            </div>
            <p>
              DevShare combines the speed of developer discussion boards with rich long-form engineering notebooks.
              Members can write multi-cell technical articles with 33+ highlighted programming languages, inline media &amp; Discord-style link embeds,
              participate in specialized hubs (<code>d/webdev</code>, <code>d/ai-ml</code>, <code>d/backend-api</code>, <code>d/devops-cloud</code>, and more),
              and follow real-time hardware, AI, and systems news.
            </p>
            <ul className="about-feature-list">
              <li><CheckCircle2 size={15} /> Multi-cell Notebook editor with live Markdown &amp; code preview</li>
              <li><CheckCircle2 size={15} /> Public, Private (hidden), and Selective approval-gated communities</li>
              <li><CheckCircle2 size={15} /> Community Rules, Join Screening Questions &amp; transparent Moderation Notes</li>
              <li><CheckCircle2 size={15} /> Automated tech-news curation across AI, chips, cloud, and security</li>
            </ul>
          </div>

          <div className="about-card firaci-card">
            <div className="about-card-head">
              <Users size={18} color="var(--primary)" />
              <h2>About FIRaci</h2>
            </div>
            <p>
              <strong>FIRaci</strong> is the creator and engineering team behind DevShare. Our goal is to build fast, distraction-free
              developer tools and community spaces where signal beats noise—without dark patterns, algorithmic outrage, or invasive tracking.
            </p>
            <div className="firaci-pillars">
              <div className="firaci-pillar">
                <strong>Engineering Rigor</strong>
                <span>Clean Node.js + TypeScript + PostgreSQL + React architecture designed for reliability and speed.</span>
              </div>
              <div className="firaci-pillar">
                <strong>Community Ownership</strong>
                <span>Moderators and community founders get full control over privacy, screening, rules, and post approvals.</span>
              </div>
              <div className="firaci-pillar">
                <strong>Open Feedback</strong>
                <span>Report bugs, suggest features, or contribute directly via our repository at <code>github.com/FIRaci/devshare</code>.</span>
              </div>
            </div>

            <div className="firaci-team-section">
              <h3>Team &amp; Contributors</h3>
              <div className="firaci-team-grid">
                <div className="firaci-member-card">
                  <div className="firaci-member-avatar" style={{ background: '#5C7CFA' }}>S</div>
                  <div>
                    <strong>Shirin</strong>
                    <span>AI &amp; Search (BM25 + BGE-M3)</span>
                  </div>
                </div>
                <div className="firaci-member-card">
                  <div className="firaci-member-avatar" style={{ background: '#10B981' }}>C</div>
                  <div>
                    <strong>Cuo</strong>
                    <span>Tester</span>
                  </div>
                </div>
                <div className="firaci-member-card">
                  <div className="firaci-member-avatar" style={{ background: '#F59E0B' }}>Y</div>
                  <div>
                    <strong>Yuisana</strong>
                    <span>QA &amp; Kiểm thử</span>
                  </div>
                </div>
                <div className="firaci-member-card">
                  <div className="firaci-member-avatar" style={{ background: '#8B5CF6' }}>L</div>
                  <div>
                    <strong>liemthanh</strong>
                    <span>Fix Bug &amp; Tối ưu</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'rules' && (
        <div className="about-stack">
          <div className="about-card">
            <div className="about-card-head">
              <Scale size={18} color="var(--primary)" />
              <h2>DevShare Community Rules (Luật cộng đồng)</h2>
            </div>
            <p className="about-lead">
              Participation on DevShare requires following these 7 core platform rules in addition to any community-specific guidelines set by local moderators.
            </p>
            <div className="about-rules-list">
              {CORE_RULES.map((rule) => (
                <div key={rule.num} className="about-rule-item">
                  <span className="about-rule-num">{rule.num}</span>
                  <div>
                    <h3>{rule.title}</h3>
                    <p>{rule.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="about-card">
            <div className="about-card-head">
              <AlertTriangle size={18} color="#F59E0B" />
              <h2>Moderation &amp; Enforcement Ladder</h2>
            </div>
            <div className="about-enforcement-grid">
              {ENFORCEMENT_STEPS.map((step) => (
                <div key={step.level} className="about-enforcement-card">
                  <strong>{step.level}</strong>
                  <p>{step.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'policies' && (
        <div className="about-stack">
          <div className="about-card">
            <div className="about-card-head">
              <FileText size={18} color="var(--primary)" />
              <h2>User Policies &amp; Terms of Service (Chính sách người dùng)</h2>
            </div>
            <div className="about-policy-blocks">
              <section className="about-policy-block">
                <h3>1. Account Registration &amp; Responsibility</h3>
                <p>
                  You must provide a valid email address and choose a unique username (3–20 characters) without impersonating other individuals,
                  organizations, or FIRaci staff. You are responsible for safeguarding your login credentials and any activity performed under your account.
                </p>
              </section>
              <section className="about-policy-block">
                <h3>2. User Content &amp; Licensing</h3>
                <p>
                  You retain ownership of the posts, code snippets, notebooks, images, and comments you publish on DevShare. By posting publicly,
                  you grant DevShare a non-exclusive, worldwide, royalty-free license to host, display, format, and distribute your content within the platform.
                  For private communities, visibility is restricted strictly to approved members, moderators, and platform administrators handling abuse reports.
                </p>
              </section>
              <section className="about-policy-block">
                <h3>3. Acceptable Use &amp; Platform Integrity</h3>
                <p>
                  You agree not to probe, bypass, or disrupt authentication, rate limits, private community access controls, or upload endpoints.
                  Automated scraping, denial-of-service attempts, credential stuffing, or abusive API automation outside sanctioned features is strictly prohibited.
                </p>
              </section>
              <section className="about-policy-block">
                <h3>4. Reporting &amp; Moderation Appeals</h3>
                <p>
                  Any signed-in user may report posts, comments, or communities that violate platform rules or applicable law. Administrators review reports
                  and may remove content, add Community Notes, or suspend accounts. Policy updates take effect upon publication on this page.
                </p>
              </section>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'privacy' && (
        <div className="about-stack">
          <div className="about-card">
            <div className="about-card-head">
              <ShieldCheck size={18} color="var(--primary)" />
              <h2>Privacy &amp; Data Protection Policy (Bảo mật &amp; Quyền riêng tư)</h2>
            </div>
            <div className="about-policy-blocks">
              <section className="about-policy-block">
                <h3>1. Data We Collect</h3>
                <p>
                  We collect only the information required to operate DevShare: your username, email address, hashed password, optional profile bio/avatar/banner,
                  published posts, comments, votes, saved bookmarks, community memberships, and uploaded media attachments.
                </p>
              </section>
              <section className="about-policy-block">
                <h3>2. Security &amp; Encryption</h3>
                <p>
                  Passwords are never stored in plaintext—every password is salted and hashed using <strong>Argon2</strong>. Authenticated sessions use signed
                  JWT bearer tokens, and all uploaded/input payloads are validated server-side with strict schema and URL safety checks.
                </p>
              </section>
              <section className="about-policy-block">
                <h3>3. Private Community Isolation</h3>
                <p>
                  Posts and metadata inside hidden (<code>isPrivate</code>) communities are filtered out at the API and database query layer for non-members
                  and unauthenticated visitors, ensuring private discussions stay private.
                </p>
              </section>
              <section className="about-policy-block">
                <h3>4. Your Controls &amp; Rights</h3>
                <p>
                  You can update your bio, avatar, banner, username, or password anytime from <strong>Account Settings</strong> or <strong>Edit Profile</strong>,
                  and you can edit or delete your own posts and comments directly. For account deletion or privacy inquiries, contact the FIRaci team via our
                  official repository or platform administrator.
                </p>
              </section>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  )
}

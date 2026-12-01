import React, { useState } from 'react';
import { ArrowLeft, Copy, Check, Edit2, Trash2, FileCode, Eye, Code } from 'lucide-react';
import toast from 'react-hot-toast';
import HighlightedLine from './code-syntax-highlighter';
import MarkdownRenderer from './MarkdownRenderer';

function detectLang(filePath = '') {
  const ext = filePath.split('.').pop()?.toLowerCase() || '';
  const map = {
    js: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript',
    ts: 'typescript', tsx: 'typescript', py: 'python', sql: 'sql',
    sh: 'bash', bash: 'bash', json: 'json', html: 'html', svg: 'html',
    css: 'css', scss: 'css', go: 'go', rs: 'rust', java: 'java',
    c: 'cpp', cpp: 'cpp', h: 'cpp', hpp: 'cpp', md: 'markdown'
  };
  return map[ext] || 'javascript';
}

export default function RepoCodeViewer({ file, onBack, onEdit, onDelete, isOwner = false }) {
  const [copied, setCopied] = useState(false);
  const [mdPreview, setMdPreview] = useState(false);

  if (!file) return null;

  const content = file.content || '';
  const lines = content.split('\n');
  const lang = detectLang(file.path);
  const isMarkdown = lang === 'markdown';

  const handleCopy = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    toast.success('Copied file content!');
    setTimeout(() => setCopied(false), 2000);
  };

  const formatSize = (bytes = 0) => (bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`);

  return (
    <div className="repo-code-viewer">
      <div className="repo-code-header">
        <div className="repo-code-meta-left">
          <button type="button" className="repo-back-btn" onClick={onBack} title="Back to file tree">
            <ArrowLeft size={14} />
            <span>Files</span>
          </button>
          <div className="repo-code-path">
            <FileCode size={15} color="var(--primary)" />
            <span>{file.path}</span>
          </div>
          <span className="repo-code-stats">
            {lines.length} lines • {formatSize(file.size || content.length)}
          </span>
        </div>

        <div className="repo-code-actions">
          {isMarkdown && (
            <button type="button" className="repo-tool-btn" onClick={() => setMdPreview(p => !p)}>
              {mdPreview ? <Code size={14} /> : <Eye size={14} />}
              <span>{mdPreview ? 'Code' : 'Preview'}</span>
            </button>
          )}
          <button type="button" className="repo-tool-btn" onClick={handleCopy} title="Copy raw file content">
            {copied ? <Check size={14} color="#10B981" /> : <Copy size={14} />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          {isOwner && (
            <>
              <button type="button" className="repo-tool-btn edit" onClick={onEdit} title="Edit this file directly">
                <Edit2 size={14} />
                <span>Edit</span>
              </button>
              <button type="button" className="repo-tool-btn delete" onClick={onDelete} title="Delete this file">
                <Trash2 size={14} />
                <span>Delete</span>
              </button>
            </>
          )}
        </div>
      </div>

      {isMarkdown && mdPreview ? (
        <div className="repo-readme-body">
          <MarkdownRenderer content={content} />
        </div>
      ) : (
        <div className="repo-code-content-box">
          <div className="repo-code-line-numbers">
            {lines.map((_, idx) => (
              <span key={idx} className="repo-line-num">{idx + 1}</span>
            ))}
          </div>
          <pre className="repo-code-text">
            <code>
              {lines.map((line, idx) => (
                <div key={idx} className="repo-code-line">
                  <HighlightedLine line={line} lang={lang} />
                </div>
              ))}
            </code>
          </pre>
        </div>
      )}
    </div>
  );
}

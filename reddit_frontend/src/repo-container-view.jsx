import React, { useState } from 'react';
import toast from 'react-hot-toast';
import RepoHeader from './repo-header';
import RepoFileTree from './repo-file-tree';
import RepoCodeViewer from './repo-code-viewer';
import RepoCommitHistory from './repo-commit-history';
import RepoCommitDiffViewer from './repo-commit-diff-viewer';
import RepoFileEditorModal from './repo-file-editor-modal';
import { useRepoContainer } from './use-repo-container';

export default function RepoContainerView({
  owner,
  repoName,
  currentUser,
  onBackToRepos,
  onShareRepo,
  onAuthRequired
}) {
  const [activeTab, setActiveTab] = useState('code');
  const [selectedCommit, setSelectedCommit] = useState(null);
  const [editorState, setEditorState] = useState({ open: false, isEdit: false, path: '', content: '' });

  const {
    repo, treeItems, currentPath, setCurrentPath, selectedFile, setSelectedFile,
    readmeContent, commits, loading, fetchRepo, fetchTree, fetchReadme, fetchCommits,
    selectFile, toggleStar, deleteRepo, deleteFile
  } = useRepoContainer({ owner, repoName, currentUser, onBackToRepos, onAuthRequired });

  const isOwner = currentUser?.username?.toLowerCase() === owner?.toLowerCase();

  const handleUploadFile = async (file) => {
    if (file.size > 512 * 1024) return toast.error('File exceeds 512KB text limit');
    try {
      const text = await file.text();
      const targetPath = currentPath ? `${currentPath}/${file.name}` : file.name;
      setEditorState({ open: true, isEdit: false, path: targetPath, content: text });
    } catch {
      toast.error('Could not read file text');
    }
  };

  return (
    <div className="repo-container-page">
      <div style={{ marginBottom: 12 }}>
        <button type="button" className="repo-back-to-list-btn" onClick={onBackToRepos}>← Back to Repositories</button>
      </div>

      <RepoHeader
        repo={repo}
        activeTab={activeTab}
        onTabChange={(tab) => { setActiveTab(tab); setSelectedFile(null); setSelectedCommit(null); }}
        onNewFile={() => setEditorState({ open: true, isEdit: false, path: currentPath ? `${currentPath}/` : '', content: '' })}
        onUploadFile={handleUploadFile}
        onSharePost={(r) => onShareRepo?.(r)}
        onDeleteRepo={deleteRepo}
        onStar={toggleStar}
        isStarred={Boolean(repo?.isStarred)}
        isOwner={isOwner}
      />

      {activeTab === 'code' ? (
        selectedFile ? (
          <RepoCodeViewer
            file={selectedFile}
            onBack={() => setSelectedFile(null)}
            onEdit={() => setEditorState({ open: true, isEdit: true, path: selectedFile.path, content: selectedFile.content })}
            onDelete={() => deleteFile(selectedFile.path)}
            isOwner={isOwner}
          />
        ) : (
          <RepoFileTree
            items={treeItems}
            currentPath={currentPath}
            onNavigateDir={(path) => { setCurrentPath(path); fetchTree(path); }}
            onSelectFile={selectFile}
            readmeContent={readmeContent}
            loading={loading}
          />
        )
      ) : selectedCommit ? (
        <RepoCommitDiffViewer commit={selectedCommit} onBack={() => setSelectedCommit(null)} />
      ) : (
        <RepoCommitHistory commits={commits} onSelectCommit={setSelectedCommit} />
      )}

      {editorState.open && (
        <RepoFileEditorModal
          key={`${editorState.path}-${editorState.isEdit}`}
          isOpen={editorState.open}
          onClose={() => setEditorState(s => ({ ...s, open: false }))}
          repoOwner={owner}
          repoName={repoName}
          initialPath={editorState.path}
          initialContent={editorState.content}
          isEdit={editorState.isEdit}
          onSuccess={(savedPath) => {
            fetchRepo();
            fetchTree(currentPath);
            fetchCommits();
            fetchReadme();
            if (editorState.isEdit) selectFile(savedPath);
          }}
        />
      )}
    </div>
  );
}

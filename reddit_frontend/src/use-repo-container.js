import { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { getToken } from './api';

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001';
const authHeaders = () => (getToken() ? { Authorization: `Bearer ${getToken()}` } : {});

export function useRepoContainer({ owner, repoName, currentUser, onBackToRepos, onAuthRequired }) {
  const [repo, setRepo] = useState(null);
  const [treeItems, setTreeItems] = useState([]);
  const [currentPath, setCurrentPath] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [readmeContent, setReadmeContent] = useState(null);
  const [commits, setCommits] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchRepo = useCallback(async () => {
    try {
      const res = await fetch(`${API}/repos/${owner}/${repoName}`, { headers: authHeaders() });
      if (!res.ok) throw new Error('Repository not found');
      setRepo(await res.json());
    } catch {
      toast.error('Failed to load repository');
    }
  }, [owner, repoName]);

  const fetchTree = useCallback(async (path = '') => {
    setLoading(true);
    try {
      const res = await fetch(`${API}/repos/${owner}/${repoName}/tree?path=${encodeURIComponent(path)}`, { headers: authHeaders() });
      const data = await res.json();
      setTreeItems(Array.isArray(data) ? data : []);
    } catch {
      toast.error('Failed to load directory');
    } finally {
      setLoading(false);
    }
  }, [owner, repoName]);

  const fetchReadme = useCallback(async () => {
    try {
      const res = await fetch(`${API}/repos/${owner}/${repoName}/file?path=README.md`, { headers: authHeaders() });
      if (res.ok) setReadmeContent((await res.json()).content);
      else setReadmeContent(null);
    } catch { /* ignored */ }
  }, [owner, repoName]);

  const fetchCommits = useCallback(async () => {
    try {
      const res = await fetch(`${API}/repos/${owner}/${repoName}/commits`, { headers: authHeaders() });
      const data = await res.json();
      setCommits(Array.isArray(data) ? data : []);
    } catch { /* ignored */ }
  }, [owner, repoName]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      fetchRepo();
      fetchTree('');
      fetchReadme();
      fetchCommits();
    });
    return () => { active = false; };
  }, [fetchRepo, fetchTree, fetchReadme, fetchCommits]);

  const selectFile = async (filePath) => {
    try {
      const res = await fetch(`${API}/repos/${owner}/${repoName}/file?path=${encodeURIComponent(filePath)}`, { headers: authHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to open file');
      setSelectedFile(data);
    } catch (err) {
      toast.error(err.message || 'File read error');
    }
  };

  const toggleStar = async () => {
    if (!currentUser) { onAuthRequired?.(); return; }
    try {
      const res = await fetch(`${API}/repos/${owner}/${repoName}/star`, { method: 'POST', headers: authHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Star failed');
      setRepo(prev => prev ? { ...prev, stars: data.stars, isStarred: data.starred } : prev);
      toast.success(data.starred ? 'Starred repository!' : 'Unstarred repository');
    } catch (err) {
      toast.error(err.message || 'Star failed');
    }
  };

  const deleteRepo = async () => {
    if (!window.confirm(`Permanently delete ${owner}/${repoName}?`)) return;
    try {
      const res = await fetch(`${API}/repos/${owner}/${repoName}`, { method: 'DELETE', headers: authHeaders() });
      if (!res.ok) throw new Error('Delete failed');
      toast.success(`Deleted ${repoName}`);
      onBackToRepos?.();
    } catch (err) {
      toast.error(err.message || 'Error deleting repository');
    }
  };

  const deleteFile = async (filePath) => {
    if (!window.confirm(`Delete ${filePath}? This will create a commit.`)) return;
    try {
      const res = await fetch(`${API}/repos/${owner}/${repoName}/commit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ action: 'DELETE', path: filePath, message: `Delete ${filePath}` })
      });
      if (!res.ok) throw new Error('Delete failed');
      toast.success(`Deleted ${filePath}`);
      setSelectedFile(null);
      fetchTree(currentPath);
      fetchCommits();
      fetchRepo();
    } catch (err) {
      toast.error(err.message || 'Error deleting file');
    }
  };

  return {
    repo, treeItems, currentPath, setCurrentPath, selectedFile, setSelectedFile,
    readmeContent, commits, loading, fetchRepo, fetchTree, fetchReadme, fetchCommits,
    selectFile, toggleStar, deleteRepo, deleteFile
  };
}

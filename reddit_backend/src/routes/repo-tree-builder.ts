export interface TreeItem {
  name: string;
  path: string;
  type: 'dir' | 'file';
  size?: number;
  lastCommit?: {
    hash: string;
    message: string;
    authorName: string;
    createdAt: Date | string;
  } | null;
}

export function buildFileTree(files: Array<{
  path: string;
  size: number;
  lastCommit?: any;
}>, currentDir: string = ''): TreeItem[] {
  const normalizedPrefix = currentDir ? (currentDir.endsWith('/') ? currentDir : currentDir + '/') : '';
  const dirMap = new Map<string, TreeItem>();
  const fileList: TreeItem[] = [];

  for (const f of files) {
    if (normalizedPrefix && !f.path.startsWith(normalizedPrefix)) {
      continue;
    }

    const subPath = normalizedPrefix ? f.path.slice(normalizedPrefix.length) : f.path;
    const parts = subPath.split('/');

    if (parts.length > 1) {
      // Subdirectory
      const dirName = parts[0];
      const dirFullPath = normalizedPrefix ? `${normalizedPrefix}${dirName}` : dirName;
      if (!dirMap.has(dirName)) {
        dirMap.set(dirName, {
          name: dirName,
          path: dirFullPath,
          type: 'dir',
          lastCommit: f.lastCommit
        });
      }
    } else {
      // Direct file in current directory
      fileList.push({
        name: parts[0],
        path: f.path,
        type: 'file',
        size: f.size,
        lastCommit: f.lastCommit
      });
    }
  }

  const dirs = Array.from(dirMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  const directFiles = fileList.sort((a, b) => a.name.localeCompare(b.name));

  return [...dirs, ...directFiles];
}

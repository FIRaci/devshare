export interface DiffLine {
  type: 'add' | 'delete' | 'normal';
  oldLineNumber?: number;
  newLineNumber?: number;
  content: string;
}

export interface DiffResult {
  additions: number;
  deletions: number;
  lines: DiffLine[];
}

export function calculateDiff(oldContent: string, newContent: string): DiffResult {
  const oldLines = oldContent ? oldContent.split('\n') : [];
  const newLines = newContent ? newContent.split('\n') : [];

  const lines: DiffLine[] = [];
  let additions = 0;
  let deletions = 0;

  // Simple line-by-line LCS-based or sequence diff algorithm
  let oldIdx = 0;
  let newIdx = 0;

  while (oldIdx < oldLines.length && newIdx < newLines.length) {
    if (oldLines[oldIdx] === newLines[newIdx]) {
      lines.push({
        type: 'normal',
        oldLineNumber: oldIdx + 1,
        newLineNumber: newIdx + 1,
        content: oldLines[oldIdx]
      });
      oldIdx++;
      newIdx++;
    } else {
      // Check if line was deleted or added
      const nextMatchInNew = newLines.indexOf(oldLines[oldIdx], newIdx);
      const nextMatchInOld = oldLines.indexOf(newLines[newIdx], oldIdx);

      if (nextMatchInNew !== -1 && (nextMatchInOld === -1 || nextMatchInNew - newIdx <= nextMatchInOld - oldIdx)) {
        // Line added in new
        lines.push({
          type: 'add',
          newLineNumber: newIdx + 1,
          content: newLines[newIdx]
        });
        additions++;
        newIdx++;
      } else {
        // Line deleted in old
        lines.push({
          type: 'delete',
          oldLineNumber: oldIdx + 1,
          content: oldLines[oldIdx]
        });
        deletions++;
        oldIdx++;
      }
    }
  }

  while (oldIdx < oldLines.length) {
    lines.push({
      type: 'delete',
      oldLineNumber: oldIdx + 1,
      content: oldLines[oldIdx]
    });
    deletions++;
    oldIdx++;
  }

  while (newIdx < newLines.length) {
    lines.push({
      type: 'add',
      newLineNumber: newIdx + 1,
      content: newLines[newIdx]
    });
    additions++;
    newIdx++;
  }

  return { additions, deletions, lines };
}

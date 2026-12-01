import { calculateDiff } from '../routes/repo-diff-calculator';
import { buildFileTree } from '../routes/repo-tree-builder';
import { sanitizeRepoFilePath } from '../routes/repo-query-helper';

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}

console.log('--- Running Repo Utilities Unit Tests ---');

// Test 1: Diff calculation with additions
const oldCode = `const x = 1;\nconsole.log(x);`;
const newCode = `const x = 1;\nconst y = 2;\nconsole.log(x + y);`;
const diff = calculateDiff(oldCode, newCode);

assert(diff.additions === 2, `Expected 2 additions, got ${diff.additions}`);
assert(diff.deletions === 1, `Expected 1 deletion, got ${diff.deletions}`);
assert(diff.lines.length >= 3, `Expected at least 3 diff lines`);
console.log('✓ Test 1: calculateDiff correctly identifies additions and deletions');

// Test 2: Tree builder
const files = [
  { path: 'README.md', size: 100, lastCommit: { hash: 'abc1234', message: 'init' } },
  { path: 'src/index.ts', size: 500, lastCommit: { hash: 'def5678', message: 'add entry' } },
  { path: 'src/utils/math.ts', size: 300, lastCommit: { hash: 'ghi9012', message: 'add math' } },
  { path: 'package.json', size: 200, lastCommit: { hash: 'abc1234', message: 'init' } }
];

const rootTree = buildFileTree(files, '');
assert(rootTree.length === 3, `Expected 3 root items (src dir, package.json, README.md), got ${rootTree.length}`);
assert(rootTree[0].type === 'dir' && rootTree[0].name === 'src', 'Expected src to be first dir');
assert(rootTree[1].type === 'file' && rootTree[1].name === 'package.json', 'Expected package.json');
assert(rootTree[2].type === 'file' && rootTree[2].name === 'README.md', 'Expected README.md');
console.log('✓ Test 2: buildFileTree correctly groups root directories and files');

const srcTree = buildFileTree(files, 'src');
assert(srcTree.length === 2, `Expected 2 items in src (utils dir and index.ts), got ${srcTree.length}`);
assert(srcTree[0].type === 'dir' && srcTree[0].name === 'utils', 'Expected utils dir');
assert(srcTree[1].type === 'file' && srcTree[1].name === 'index.ts', 'Expected index.ts');
console.log('✓ Test 3: buildFileTree correctly navigates subdirectories');

// Test 4: File path sanitization
assert(sanitizeRepoFilePath('/src/main.ts') === 'src/main.ts', 'Leading slash stripped');
assert(sanitizeRepoFilePath('  docs\\guide.md  ') === 'docs/guide.md', 'Backslashes normalized');
assert(sanitizeRepoFilePath('../etc/passwd') === null, 'Path traversal blocked');
assert(sanitizeRepoFilePath('.git/config') === null, 'Internal .git path blocked');
assert(sanitizeRepoFilePath('   ') === null, 'Empty path blocked');
console.log('✓ Test 4: sanitizeRepoFilePath normalizes valid paths and rejects traversal');

console.log('>>> ALL REPO UTILITY UNIT TESTS PASSED SUCCESSFULLY! <<<');

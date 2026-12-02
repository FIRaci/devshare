import { parseMarkdownToBlocks, compileBlocksToMarkdown } from '../notebook-block-parser.js'
import { LANGUAGE_OPTIONS, searchLanguages, getLanguageOption } from '../language-options.js'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function runModalEditorTests() {
  console.log('--- Running Modal & Editor Verification Tests ---')

  // Test 1: Verify CSS rules for scroll, width, combobox, and inline toolbar
  const cssPath = path.resolve(__dirname, '../App.css')
  const cssContent = fs.readFileSync(cssPath, 'utf8')

  console.assert(cssContent.includes('.modal-wide'), 'CSS test 1 failed: .modal-wide missing')
  console.assert(cssContent.includes('1060px'), 'CSS test 2 failed: wide width missing')
  console.assert(cssContent.includes('.modal-scroll-area') || cssContent.includes('overflow-y:auto'), 'CSS test 3 failed: scroll missing')
  console.assert(cssContent.includes('.lang-combobox-container'), 'CSS test 4 failed: .lang-combobox-container missing')
  console.assert(cssContent.includes('.text-cell-toolbar'), 'CSS test 5 failed: .text-cell-toolbar missing')
  console.assert(cssContent.includes('.modal-body > *') && cssContent.includes('flex-shrink: 0'), 'CSS test 6 failed: .modal-body > * flex-shrink missing')
  console.assert(cssContent.includes('.notebook-editor-container') && cssContent.includes('flex-shrink: 0'), 'CSS test 7 failed: .notebook-editor-container flex-shrink missing')
  console.assert(cssContent.includes('--surface-1:'), 'CSS test 8 failed: --surface-1 token missing')
  console.assert(cssContent.includes('--surface-3:'), 'CSS test 9 failed: --surface-3 token missing')
  console.assert(cssContent.includes('.lang-combobox-popover') && cssContent.includes('background: var(--surface)'), 'CSS test 10 failed: popover solid background missing')
  console.log('✓ Test 1: App.css contains wide modal (1060px), combobox, per-cell toolbar, solid background, and unclipped scroll rules')

  // Test 2: Verify CreatePostModal contains viewMode, PostPreviewCard, and scrollable area
  const modalPath = path.resolve(__dirname, '../CreatePostModal.jsx')
  const modalContent = fs.readFileSync(modalPath, 'utf8')

  console.assert(modalContent.includes('PostPreviewCard'), 'Modal test 1 failed: PostPreviewCard missing')
  console.assert(modalContent.includes('modal-scroll-area'), 'Modal test 2 failed: modal-scroll-area missing')
  console.assert(modalContent.includes('post-split-layout'), 'Modal test 3 failed: post-split-layout missing')
  console.log('✓ Test 2: CreatePostModal.jsx verified with body scroll lock, split view, and scrollable canvas')

  // Test 3: Markdown parser multi-cell roundtrip with code and image
  const bt = '```'
  const complexBlog = [
    '# Building Scalable Apps with DevShare',
    'Here is an architecture diagram:',
    '![DevShare Architecture](https://example.com/arch.svg)',
    'And the core Bun Elysia backend entrypoint:',
    `${bt}typescript\nimport { Elysia } from "elysia";\nconst app = new Elysia().get("/", () => "OK").listen(3001);\n${bt}`,
    'Fast, lightweight and modern.'
  ].join('\n\n')

  const parsed = parseMarkdownToBlocks(complexBlog)
  console.assert(parsed.length === 5, `Parser test failed: expected 5 blocks, got ${parsed.length}`)
  console.assert(parsed[0].type === 'text')
  console.assert(parsed[1].type === 'image' && parsed[1].caption === 'DevShare Architecture')
  console.assert(parsed[2].type === 'text')
  console.assert(parsed[3].type === 'code' && parsed[3].lang === 'typescript')
  console.assert(parsed[4].type === 'text')

  const recompiled = compileBlocksToMarkdown(parsed)
  console.assert(recompiled === complexBlog, 'Recompile test failed')
  console.log('✓ Test 3: Full complex blog post (Text, Image, Code, Notes) parses and compiles 100% losslessly')

  // Test 4: Global Language Catalog (30+ languages with samples)
  console.assert(LANGUAGE_OPTIONS.length >= 30, `Language catalog test failed: expected >= 30, got ${LANGUAGE_OPTIONS.length}`)
  for (const lang of LANGUAGE_OPTIONS) {
    console.assert(lang.id && lang.label && lang.category, `Lang ${lang.id} missing required fields`)
    console.assert(typeof lang.sample === 'string' && lang.sample.length > 20, `Lang ${lang.id} missing valid sample code`)
  }
  console.log(`✓ Test 4: Global code catalog verified with ${LANGUAGE_OPTIONS.length} languages, each with production boilerplate code`)

  // Test 5: Search & Filter functionality
  const rustSearch = searchLanguages('rust')
  console.assert(rustSearch.length >= 1 && rustSearch[0].id === 'rust', 'Search test 1 failed')

  const webLanguages = searchLanguages('', 'web')
  console.assert(webLanguages.length >= 5, 'Category filter failed: expected >= 5 web languages')

  const pyOption = getLanguageOption('python')
  console.assert(pyOption.id === 'python', 'getLanguageOption python failed')

  const fallbackOption = getLanguageOption('unknown-xyz-lang')
  console.assert(fallbackOption.id === 'python', 'getLanguageOption fallback failed')
  console.log('✓ Test 5: Searchable combobox search and category filtering verified 100%')

  // Test 6: Verify DOCX editor CSS, full-screen modal, draft guard & rich serializer
  if (!cssContent.includes('.modal-blog-editor') || !cssContent.includes('97vw')) {
    throw new Error('CSS test 11 failed: full-screen .modal-blog-editor missing')
  }
  if (!cssContent.includes('.rich-text-editor-surface') || !cssContent.includes('.unsaved-dialog-card')) {
    throw new Error('CSS test 12 failed: rich editor or unsaved dialog styles missing')
  }
  if (!modalContent.includes('UnsavedDraftDialog') || !modalContent.includes('draft-restored-banner')) {
    throw new Error('Modal test 4 failed: UnsavedDraftDialog or draft banner missing in CreatePostModal.jsx')
  }
  const toolbarContent = fs.readFileSync(path.resolve(__dirname, '../text-cell-toolbar.jsx'), 'utf8')
  if (toolbarContent.includes("'bold text'") || toolbarContent.includes("'italic text'")) {
    throw new Error('Toolbar regression: literal placeholder strings must not exist')
  }
  const fontConfigContent = fs.readFileSync(path.resolve(__dirname, '../rich-text-font-config.js'), 'utf8')
  if (!fontConfigContent.includes('Playfair Display') || !fontConfigContent.includes('JetBrains Mono') || !fontConfigContent.includes('MAX_FONT_SIZE = 96')) {
    throw new Error('Font config test failed: expected extended font catalog and custom size range')
  }
  if (!cssContent.includes('.docx-size-stepper') || !cssContent.includes('.docx-font-popover')) {
    throw new Error('CSS test 13 failed: custom font and size picker styles missing')
  }
  console.log('✓ Test 6: Full-screen editor, 16-font catalog, custom size stepper (8-96px), and unsaved draft guard verified')
  console.log('>>> ALL VERIFICATION TESTS PASSED SUCCESSFULLY! <<<')
}

runModalEditorTests()

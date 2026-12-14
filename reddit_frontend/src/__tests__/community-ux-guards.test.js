import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const readSrc = (rel) => fs.readFileSync(path.resolve(__dirname, '..', rel), 'utf8')

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function runCommunityUxGuardTests() {
  console.log('--- Running Community UX, Tags & Comment Guard Tests ---')

  // Test 1: ConfirmModal accessibility and safe focus
  const confirmModal = readSrc('confirm-modal.jsx')
  assert(confirmModal.includes('role="dialog"') && confirmModal.includes('aria-modal="true"'), 'ConfirmModal missing dialog ARIA roles')
  assert(confirmModal.includes('aria-labelledby="confirm-modal-title"') && confirmModal.includes('aria-describedby="confirm-modal-desc"'), 'ConfirmModal missing label/description ARIA links')
  assert(confirmModal.includes('cancelBtnRef.current?.focus()'), 'ConfirmModal must auto-focus safe cancel button')
  assert(confirmModal.includes("e.key === 'Escape'"), 'ConfirmModal missing Escape key handler')
  console.log('✓ Test 1: ConfirmModal ARIA attributes, safe focus, and Escape handling verified')

  // Test 2: Leave community & unfavorite confirmation in App.jsx
  const appSrc = readSrc('App.jsx')
  assert(appSrc.includes('Leave d/${n}?'), 'App.jsx missing leave community confirmation dialog')
  assert(appSrc.includes('Withdraw application to d/${n}?'), 'App.jsx missing withdraw join request confirmation dialog')
  assert(appSrc.includes('Remove d/${n} from Favorites?'), 'App.jsx missing remove favorite confirmation dialog')
  assert(appSrc.includes('<ConfirmModal'), 'App.jsx must render ConfirmModal')
  assert(appSrc.includes('confirmDiscard'), 'App.jsx reply CommentComposer must enable confirmDiscard')
  console.log('✓ Test 2: Leave community, withdraw application, unfavorite, and reply discard guards verified')

  // Test 3: Explore Tags wider search + Hot/Newest sort pills + CSS
  const tagsPage = readSrc('tags-directory-page.jsx')
  const appCss = readSrc('App.css')
  assert(tagsPage.includes("useState('hot')"), 'TagsDirectoryPage missing sortBy state')
  assert(tagsPage.includes("sortBy === 'new'") && tagsPage.includes('latestAt'), 'TagsDirectoryPage missing Newest sort by latestAt')
  assert(tagsPage.includes('aria-pressed={sortBy === \'hot\'}') && tagsPage.includes('aria-pressed={sortBy === \'new\'}'), 'TagsDirectoryPage missing aria-pressed on sort pills')
  assert(tagsPage.includes('tags-dir-clear'), 'TagsDirectoryPage missing clear search button')
  assert(appCss.includes('.tags-dir-controls') && appCss.includes('max-width: 480px'), 'App.css missing wider tag search bar styles')
  assert(appCss.includes('.tags-dir-sort-pills') && appCss.includes('.tags-sort-pill.active'), 'App.css missing tag sort pill styles')
  assert(appCss.includes('.tags-dir-search:focus-within'), 'App.css missing focus-within highlight on tag search')
  console.log('✓ Test 3: Explore Tags wider search, Hot/Newest sorting, and focus styles verified')

  // Test 4: Comment edit & reply discard confirmation guard
  const composer = readSrc('CommentComposer.jsx')
  const actionModal = readSrc('action-modal.jsx')
  assert(composer.includes('onDirtyChange') && composer.includes('isDirty'), 'CommentComposer missing dirty tracking')
  assert(composer.includes('Discard reply?') && composer.includes('Discard comment?'), 'CommentComposer missing reply/comment discard confirmation')
  assert(actionModal.includes('requestClose') && actionModal.includes('Unsaved comment edits') && actionModal.includes('Save & Exit'), 'ActionModal missing EDIT_COMMENT discard/save guard')
  assert(actionModal.includes('onDirtyChange={setEditDirty}'), 'ActionModal must wire onDirtyChange to CommentComposer')
  console.log('✓ Test 4: CommentComposer and ActionModal unsaved discard guards verified')

  // Test 5: ExploreCommunities ARIA pressed state
  const explore = readSrc('ExploreCommunities.jsx')
  assert(explore.includes('aria-pressed={isJoined}'), 'ExploreCommunities missing aria-pressed on join button')
  assert(explore.includes('aria-pressed={isFavorited}'), 'ExploreCommunities missing aria-pressed on favorite button')
  console.log('✓ Test 5: ExploreCommunities join & favorite ARIA pressed states verified')

  console.log('>>> ALL 5 COMMUNITY UX GUARD TESTS PASSED SUCCESSFULLY! <<<')
}

runCommunityUxGuardTests()

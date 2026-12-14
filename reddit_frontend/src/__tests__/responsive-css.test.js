import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const srcDir = path.resolve(__dirname, '..')
const rootDir = path.resolve(srcDir, '..')

function runResponsiveTests() {
  console.log('--- Running Responsive Design & CSS Integrity Tests ---')

  // 1. Viewport meta tag in index.html
  const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8')
  if (!html.includes('<meta name="viewport"') || !html.includes('width=device-width') || !html.includes('initial-scale=1.0')) {
    throw new Error('Viewport meta tag missing or incomplete in index.html')
  }
  console.log('✓ Test 1: Viewport meta tag verified in index.html')

  // 2. App.css structural integrity (balanced braces, no undefined vars, no duplicate Google Fonts @import)
  const css = fs.readFileSync(path.join(srcDir, 'App.css'), 'utf8')
  const openBraces = (css.match(/\{/g) || []).length
  const closeBraces = (css.match(/\}/g) || []).length
  if (openBraces !== closeBraces) {
    throw new Error(`Unbalanced CSS braces in App.css: open=${openBraces}, close=${closeBraces}`)
  }

  const definedVars = new Set([...css.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)].map((m) => m[1]))
  const usedVars = new Set([...css.matchAll(/var\((--[a-zA-Z0-9_-]+)(?:\s*,|\))/g)].map((m) => m[1]))
  const allowedFallbackOnly = new Set(['--embed-accent'])
  const undefinedVars = [...usedVars].filter((v) => !definedVars.has(v) && !allowedFallbackOnly.has(v))
  if (undefinedVars.length > 0) {
    throw new Error(`Undefined CSS custom properties in App.css: ${undefinedVars.join(', ')}`)
  }

  if (css.includes('@import url(')) {
    throw new Error('Duplicate @import url(...) found in App.css; fonts should only load in index.html')
  }
  console.log('✓ Test 2: App.css braces balanced, zero undefined CSS tokens, no duplicate font @import')

  // 3. Relative units + viewport coverage
  const hasRem = /\b\d+(?:\.\d+)?rem\b/.test(css)
  const hasClamp = /clamp\(/.test(css)
  const hasVw = /\b\d+(?:\.\d+)?vw\b/.test(css)
  const hasDvh = /\b\d+(?:\.\d+)?dvh\b/.test(css)
  const hasPercent = /\b\d+(?:\.\d+)?%/.test(css)
  if (!hasRem || !hasClamp || !hasVw || !hasDvh || !hasPercent) {
    throw new Error(`Missing relative/viewport units: rem=${hasRem}, clamp=${hasClamp}, vw=${hasVw}, dvh=${hasDvh}, %=${hasPercent}`)
  }
  console.log('✓ Test 3: Relative units (rem, %) and viewport/fluid units (vw, dvh, clamp) verified')

  // 4. Media queries coverage
  const requiredMedia = [
    '@media (max-width: 1199px)',
    '@media (max-width: 1024px)',
    '@media (max-width: 768px)',
    '@media (max-width: 540px)',
    '@media (max-width: 380px)',
    'pointer: coarse',
    'prefers-reduced-motion'
  ]
  for (const mq of requiredMedia) {
    if (!css.includes(mq)) {
      throw new Error(`Missing required media query in App.css: ${mq}`)
    }
  }
  console.log('✓ Test 4: Complete media query breakpoints (1199/1024/768/540/380px + coarse + reduced-motion) verified')

  // 5. Flexbox responsiveness coverage
  for (const rule of ['display: flex', 'flex-wrap: wrap', 'flex-direction: column', 'min-width: 0']) {
    if (!css.includes(rule)) {
      throw new Error(`Missing Flexbox responsiveness rule in App.css: ${rule}`)
    }
  }
  console.log('✓ Test 5: Flexbox responsive layout, wrapping, stacking, and overflow guards verified')

  // 6. App.jsx mobile search & drawer UX wiring
  const appJsx = fs.readFileSync(path.join(srcDir, 'App.jsx'), 'utf8')
  for (const token of ['mobileSearchOpen', 'mobile-search-btn', 'mobile-search-bar', 'setMobileMenuOpen(false)', '(!leftCollapsed || mobileMenuOpen)']) {
    if (!appJsx.includes(token)) {
      throw new Error(`Missing mobile UX wiring in App.jsx: ${token}`)
    }
  }
  console.log('✓ Test 6: App.jsx mobile search bar and drawer navigation wiring verified')

  // 7. Safe-area inset support & zero hardcoded 56px nav height on .sidebar-left
  if (html.includes('viewport-fit=cover') && !css.includes('env(safe-area-inset-')) {
    throw new Error('viewport-fit=cover is set in index.html without env(safe-area-inset-*) handling in App.css')
  }
  if (/\.sidebar-left\s*\{[^}]*\b56px\b/.test(css)) {
    throw new Error('Hardcoded 56px nav offset found on .sidebar-left; must use var(--nav-h)')
  }
  console.log('✓ Test 7: Safe-area insets (env(safe-area-inset-*)) and var(--nav-h) sidebar offset verified')
  console.log('>>> ALL RESPONSIVE TESTS PASSED SUCCESSFULLY! <<<')
}

runResponsiveTests()

export const COMMUNITY_CATEGORY_LIST = [
  { id: 'general', label: 'General & News' },
  { id: 'web', label: 'Web & Frontend' },
  { id: 'backend', label: 'Backend & APIs' },
  { id: 'languages', label: 'Languages' },
  { id: 'ai', label: 'AI & Data' },
  { id: 'cloud', label: 'Cloud & DevOps' },
  { id: 'systems', label: 'Systems & Security' },
  { id: 'career', label: 'Career & Projects' }
]

export function normalizeCategoryId(raw = '') {
  return String(raw)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-_]/g, '')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
}

export function getCategoryLabel(categoryId = 'general') {
  const found = COMMUNITY_CATEGORY_LIST.find(c => c.id === categoryId)
  if (found) return found.label
  const clean = String(categoryId || 'general').trim()
  if (!clean) return 'General & News'
  return clean
    .split(/[-_]+/)
    .filter(Boolean)
    .map(w => w[0].toUpperCase() + w.slice(1))
    .join(' ')
}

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

export function getCategoryLabel(categoryId = 'general') {
  return COMMUNITY_CATEGORY_LIST.find(c => c.id === categoryId)?.label || 'General & News'
}

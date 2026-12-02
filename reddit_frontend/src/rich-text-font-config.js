export const MIN_FONT_SIZE = 8
export const MAX_FONT_SIZE = 96

export const PRESET_FONT_SIZES = [
  '10', '12', '13', '14', '15', '16', '18', '20', '22', '24', '28', '32', '36', '48', '64', '72'
]

export const FONT_OPTIONS = [
  { id: 'sans', label: 'Sans Default', category: 'Sans', css: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif", match: ['jakarta', 'system-ui'] },
  { id: 'inter', label: 'Inter', category: 'Sans', css: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif", match: ['inter'] },
  { id: 'roboto', label: 'Roboto', category: 'Sans', css: "'Roboto', 'Segoe UI', sans-serif", match: ['roboto', 'segoe ui'] },
  { id: 'poppins', label: 'Poppins', category: 'Sans', css: "'Poppins', 'Plus Jakarta Sans', sans-serif", match: ['poppins'] },
  { id: 'arial', label: 'Arial', category: 'Sans', css: "Arial, 'Helvetica Neue', Helvetica, sans-serif", match: ['arial', 'helvetica'] },
  { id: 'verdana', label: 'Verdana', category: 'Sans', css: 'Verdana, Geneva, sans-serif', match: ['verdana', 'geneva'] },
  { id: 'trebuchet', label: 'Trebuchet MS', category: 'Sans', css: "'Trebuchet MS', 'Lucida Sans Unicode', sans-serif", match: ['trebuchet', 'lucida sans'] },
  { id: 'serif', label: 'Georgia', category: 'Serif', css: "Georgia, 'Times New Roman', serif", match: ['georgia'] },
  { id: 'lora', label: 'Lora', category: 'Serif', css: "'Lora', Georgia, serif", match: ['lora'] },
  { id: 'merriweather', label: 'Merriweather', category: 'Serif', css: "'Merriweather', Georgia, serif", match: ['merriweather'] },
  { id: 'playfair', label: 'Playfair Display', category: 'Display', css: "'Playfair Display', Georgia, serif", match: ['playfair'] },
  { id: 'garamond', label: 'EB Garamond', category: 'Serif', css: "'EB Garamond', Garamond, Georgia, serif", match: ['garamond'] },
  { id: 'times', label: 'Times New Roman', category: 'Serif', css: "'Times New Roman', Times, serif", match: ['times new roman', 'times'] },
  { id: 'mono', label: 'Fira Code', category: 'Mono', css: "'Fira Code', 'Consolas', monospace", match: ['fira'] },
  { id: 'jetbrains', label: 'JetBrains Mono', category: 'Mono', css: "'JetBrains Mono', 'Consolas', monospace", match: ['jetbrains'] },
  { id: 'courier', label: 'Courier New', category: 'Mono', css: "'Courier New', Courier, monospace", match: ['courier'] }
]

export function clampFontSizeNum(value) {
  const num = Math.round(parseFloat(String(value || '').replace(/[^0-9.]/g, '')))
  if (!num || Number.isNaN(num)) return null
  return Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, num))
}

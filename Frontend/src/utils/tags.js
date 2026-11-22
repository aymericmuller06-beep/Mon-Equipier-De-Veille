// Palette des tags : mêmes clés que TAG_COLORS côté serveur (database.py). Couleur franche :
// le badge en tire son fond pastel et son texte, la pastille de l'icône la prend telle quelle.
export const TAG_PALETTE = {
  orange: { label: 'Orange', color: '#c26a12' },
  indigo: { label: 'Indigo', color: '#3b46c4' },
  violet: { label: 'Violet', color: '#7c3aed' },
  green: { label: 'Vert', color: '#15803d' },
  salmon: { label: 'Saumon', color: '#b4532a' },
  teal: { label: 'Sarcelle', color: '#0f766e' },
  lime: { label: 'Olive', color: '#5f6f0c' },
  cyan: { label: 'Cyan', color: '#0e7490' },
  blue: { label: 'Bleu', color: '#1d5fa8' },
  rose: { label: 'Rose', color: '#be123c' },
  slate: { label: 'Ardoise', color: '#475569' },
}

export const TAG_COLOR_KEYS = Object.keys(TAG_PALETTE)

export const tagColor = (tag) => (TAG_PALETTE[tag.color] || TAG_PALETTE.slate).color

// Tags de base d'abord, puis ordre alphabétique (comme le serveur)
export const compareTags = (a, b) => Number(b.is_base) - Number(a.is_base) || a.name.localeCompare(b.name, 'fr')

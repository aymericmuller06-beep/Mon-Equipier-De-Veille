import { Check, Circle, Clock, Flag, Hash, Search, Share2, Star, X } from 'lucide-react'
import { tagColor } from '../utils/tags'

// Icône d'un tag de base (champ `icon` du serveur) ; les tags perso ont un #
function TagIcon({ icon }) {
  const props = { strokeWidth: 3 }
  switch (icon) {
    case 'star': return <Star {...props} />
    case 'search': return <Search {...props} />
    case 'circle': return <Circle {...props} />
    case 'check': return <Check {...props} />
    case 'alert': return <Flag {...props} />
    case 'share': return <Share2 {...props} />
    case 'clock': return <Clock {...props} />
    default: return <Hash {...props} />
  }
}

// Tag en badge : fond pastel et texte de sa couleur, icône blanche dans une pastille pleine.
// `size` : 'large' (page des tags) ou 'small' (articles). `onRemove` : ajoute un bouton pour retirer le tag.
// `as` / autres props : pour en faire un bouton (choix rapide d'un tag).
export default function TagBadge({ tag, size = 'large', onRemove, removeDisabled = false, as: Tag = 'span', className = '', ...props }) {
  return (
    <Tag className={`tag-badge tag-badge--${size} ${className}`} style={{ '--tag-color': tagColor(tag) }} {...props}>
      <span className="tag-badge-icon" aria-hidden="true">
        <TagIcon icon={tag.icon} />
      </span>
      <span className="tag-badge-name">{tag.name}</span>
      {onRemove && (
        <button type="button" className="tag-badge-remove" onClick={onRemove} disabled={removeDisabled} aria-label={`Retirer le tag ${tag.name}`}>
          <X aria-hidden="true" />
        </button>
      )}
    </Tag>
  )
}

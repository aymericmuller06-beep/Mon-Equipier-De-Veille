import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import ConfirmModal from './ConfirmModal'
import TagBadge from './TagBadge'
import { useWatch } from '../Context/useWatch'
import { createTag, deleteTag, getTags, mergeTag, updateTag } from '../api/tags'
import { TAG_COLOR_KEYS, TAG_PALETTE, compareTags } from '../utils/tags'

// Où retrouver les articles d'un tag, selon leur statut
const STATUS_LINKS = [
  { status: 'new', path: '/veille/nouveaux-articles', label: (n) => `${n} à traiter` },
  { status: 'validated', path: '/veille/articles-valides', label: (n) => `${n} validé${n > 1 ? 's' : ''}` },
  { status: 'trash', path: '/veille/corbeille', label: (n) => `${n} en corbeille` },
]

const inWatch = (tag) => tag.new + tag.validated + tag.trash
const sameName = (a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' }) === 0
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`

// Gestion des tags (communs à toutes les veilles), en deux sections :
// - tags de base : proposés à tous, fixes ;
// - mes tags : créer, renommer, changer la couleur, fusionner (renommer avec un nom existant), supprimer.
// Utilisée par la page « Tags » et par la fenêtre ouverte depuis une liste d'articles.
// `onChanged` : appelé après une modification. `onNavigate` : appelé quand on suit un lien vers des articles.
export default function TagManager({ onChanged, onNavigate }) {
  const { currentWatch } = useWatch()
  const [tags, setTags] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [editingId, setEditingId] = useState(null)
  // Action à confirmer : { type: 'merge', tag, target, color } ou { type: 'delete', tag }
  const [confirm, setConfirm] = useState(null)

  useEffect(() => {
    if (!currentWatch) return
    let cancelled = false
    getTags(currentWatch.id)
      .then((data) => {
        if (cancelled) return
        setTags(data)
        setError('')
      })
      .catch((err) => { if (!cancelled) setError(err.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [currentWatch, reloadKey])

  const afterChange = () => {
    setReloadKey((key) => key + 1)
    onChanged?.()
  }

  const handleCreate = async (name, color) => {
    if (tags.some((tag) => sameName(tag.name, name))) throw new Error(`Le tag « ${name} » existe déjà.`)
    await createTag(name, color)
    afterChange()
  }

  // Renvoie true quand la modification est faite (false : une fusion attend confirmation)
  const handleSave = async (tag, name, color) => {
    const target = tags.find((other) => other.id !== tag.id && sameName(other.name, name))
    if (target) {
      setConfirm({ type: 'merge', tag, target })
      return false
    }
    const changes = {}
    if (name !== tag.name) changes.name = name
    if (color !== tag.color) changes.color = color
    if (Object.keys(changes).length) {
      await updateTag(tag.id, changes)
      afterChange()
    }
    setEditingId(null)
    return true
  }

  const handleConfirm = async () => {
    if (confirm.type === 'merge') {
      await mergeTag(confirm.tag.id, confirm.target.id)
      setEditingId(null)
    } else {
      await deleteTag(confirm.tag.id)
    }
    setConfirm(null)
    afterChange()
  }

  const confirmMessage = () => {
    if (!confirm) return ''
    const { tag, target } = confirm
    if (confirm.type === 'merge') {
      return `Le tag « ${target.name} » existe déjà. Fusionner « ${tag.name} » dans « ${target.name} » ? `
        + (tag.total === 1 ? `Son article recevra « ${target.name} », ` : tag.total > 1 ? `Ses ${tag.total} articles recevront « ${target.name} », ` : '')
        + `puis « ${tag.name} » sera supprimé.`
    }
    const others = tag.total - inWatch(tag)
    const where = others > 0 ? `, dont ${others} dans d’autres veilles` : ''
    return tag.total
      ? `Supprimer le tag « ${tag.name} » ? Il sera retiré de ${plural(tag.total, 'article')}${where}. Les articles eux-mêmes sont conservés.`
      : `Supprimer le tag « ${tag.name} » ? Il n’est utilisé par aucun article.`
  }

  if (loading) return <p className="dashboard-status">Chargement des tags…</p>
  if (error && tags.length === 0) {
    return <p className="dashboard-status dashboard-status--error">Impossible de charger les tags : {error}</p>
  }

  const baseTags = tags.filter((tag) => tag.is_base).sort(compareTags)
  // Mes tags : les plus utilisés dans cette veille d'abord
  const personalTags = tags
    .filter((tag) => !tag.is_base)
    .sort((a, b) => inWatch(b) - inWatch(a) || a.name.localeCompare(b.name, 'fr'))

  return (
    <div className="tag-manager">
      {error && <p className="watch-selection-error">{error}</p>}

      <section className="tag-section" aria-labelledby="tags-base-title">
        <header className="tag-section-head">
          <h2 id="tags-base-title">Tags par défaut</h2>
          <p>Proposés d’office pour trier vos lectures. Ils ne se renomment pas et ne se suppriment pas.</p>
        </header>
        <ul className="tag-tiles">
          {baseTags.map((tag) => (
            <TagTile key={tag.id} tag={tag} onNavigate={onNavigate} />
          ))}
        </ul>
      </section>

      <section className="tag-section" aria-labelledby="tags-perso-title">
        <header className="tag-section-head">
          <h2 id="tags-perso-title">Mes tags</h2>
          <p>Vos propres tags, avec la couleur de votre choix. Renommez-en un avec le nom d’un tag existant pour fusionner les deux.</p>
        </header>

        <NewTagForm onCreate={handleCreate} />

        {personalTags.length > 0 ? (
          <ul className="tag-tiles">
            {personalTags.map((tag) => (editingId === tag.id ? (
              <TagEditTile key={tag.id} tag={tag} onSave={handleSave} onCancel={() => setEditingId(null)} />
            ) : (
              <TagTile
                key={tag.id}
                tag={tag}
                onNavigate={onNavigate}
                onEdit={() => setEditingId(tag.id)}
                onDelete={() => setConfirm({ type: 'delete', tag })}
              />
            )))}
          </ul>
        ) : (
          <p className="tag-section-empty">Aucun tag perso pour le moment : créez-en un ci-dessus, ou depuis un article avec « + Tag ».</p>
        )}
      </section>

      <ConfirmModal
        isOpen={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={handleConfirm}
        title={confirm?.type === 'merge' ? 'Fusionner les tags' : 'Supprimer le tag'}
        message={confirmMessage()}
        confirmLabel={confirm?.type === 'merge' ? 'Fusionner' : 'Supprimer'}
        variant={confirm?.type === 'merge' ? 'default' : 'danger'}
      />
    </div>
  )
}

// Un tag : son badge, où le retrouver dans cette veille et, pour un tag perso, modifier / supprimer
function TagTile({ tag, onNavigate, onEdit, onDelete }) {
  const count = inWatch(tag)
  return (
    <li className="tag-tile">
      <div className="tag-tile-head">
        <TagBadge tag={tag} />
        {onEdit && (
          <div className="tag-tile-actions">
            <button type="button" className="board-icon-button" onClick={onEdit} title="Modifier" aria-label={`Modifier le tag ${tag.name}`}>
              <Pencil aria-hidden="true" />
            </button>
            <button type="button" className="board-icon-button tag-tile-delete" onClick={onDelete} title="Supprimer" aria-label={`Supprimer le tag ${tag.name}`}>
              <Trash2 aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      <span className="tag-manager-usage">
        {count === 0 ? (
          'Aucun article dans cette veille'
        ) : (
          STATUS_LINKS.filter(({ status }) => tag[status] > 0).map(({ status, path, label }) => (
            <Link key={status} to={path} state={{ tagId: tag.id }} onClick={() => onNavigate?.()}>
              {label(tag[status])}
            </Link>
          ))
        )}
      </span>
      {tag.other_themes.length > 0 && (
        <span className="tag-manager-others">Aussi utilisé dans : {tag.other_themes.join(', ')}</span>
      )}
    </li>
  )
}

// Choix de la couleur d'un tag perso : une pastille par couleur de la palette
function ColorPicker({ value, onChange, label }) {
  return (
    <div className="tag-color-picker" role="radiogroup" aria-label={label}>
      {TAG_COLOR_KEYS.map((key) => (
        <button
          key={key}
          type="button"
          role="radio"
          aria-checked={value === key}
          aria-label={TAG_PALETTE[key].label}
          title={TAG_PALETTE[key].label}
          className="tag-color-swatch"
          style={{ '--tag-color': TAG_PALETTE[key].color }}
          onClick={() => onChange(key)}
        />
      ))}
    </div>
  )
}

// Modification d'un tag perso : nom et couleur, avec aperçu du badge
function TagEditTile({ tag, onSave, onCancel }) {
  const [name, setName] = useState(tag.name)
  const [color, setColor] = useState(tag.color || TAG_COLOR_KEYS[0])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    setBusy(true)
    setError('')
    try {
      await onSave(tag, trimmed, color)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="tag-tile tag-tile--editing">
      <form className="tag-edit-form" onSubmit={submit}>
        <TagBadge tag={{ ...tag, name: name.trim() || tag.name, color }} />
        <input
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return
            event.stopPropagation() // n'annule que la modification, sans fermer la fenêtre
            onCancel()
          }}
          maxLength={50}
          aria-label={`Nouveau nom du tag ${tag.name}`}
        />
        <ColorPicker value={color} onChange={setColor} label={`Couleur du tag ${tag.name}`} />
        {error && <p className="ticket-error">{error}</p>}
        <div className="tag-edit-actions">
          <button type="button" className="ticket-button" onClick={onCancel}>Annuler</button>
          <button type="submit" className="ticket-button ticket-button--primary" disabled={busy}>Enregistrer</button>
        </div>
      </form>
    </li>
  )
}

// Création d'un tag perso, avec aperçu du badge
function NewTagForm({ onCreate }) {
  const [name, setName] = useState('')
  const [color, setColor] = useState(TAG_COLOR_KEYS[0])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    setBusy(true)
    setError('')
    try {
      await onCreate(trimmed, color)
      setName('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="tag-new-form" onSubmit={submit}>
      <input
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="Nom du nouveau tag"
        maxLength={50}
        aria-label="Nom du nouveau tag"
      />
      <ColorPicker value={color} onChange={setColor} label="Couleur du nouveau tag" />
      {name.trim() && <TagBadge tag={{ name: name.trim(), color }} />}
      <button type="submit" className="ticket-button ticket-button--primary" disabled={busy || !name.trim()}>
        <Plus aria-hidden="true" /> Créer
      </button>
      {error && <p className="ticket-error">{error}</p>}
    </form>
  )
}

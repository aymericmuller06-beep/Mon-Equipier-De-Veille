import { useState } from 'react'
import { MessageSquareText } from 'lucide-react'
import TagBadge from './TagBadge'
import ToolIcon from './ToolIcon'
import { STATUS_LABELS, formatDate, formatPurge, formatRelative } from '../utils/format'
import { TOOLS } from '../utils/tools'

const DECISION_LABELS = { validated: 'Validé', trash: 'Refusé' }

// Couleurs du logo de chaque outil (liseré, logo et taches des cartes et des lignes) ; les articles ajoutés à la main gardent la couleur du site
const TOOL_COLORS = Object.fromEntries(TOOLS.map((tool) => [tool.type, tool.colors]))

// Emplacements des taches de couleur, choisis d'après l'id : chaque carte a toujours les mêmes, mais elles varient d'une carte à l'autre
const HALO_SPOTS = [
  ['85% 85%', '10% 100%'],
  ['15% 90%', '95% 40%'],
  ['90% 30%', '20% 95%'],
  ['60% 100%', '0% 30%'],
]

function cardStyle(article) {
  const [first, second] = HALO_SPOTS[article.id % HALO_SPOTS.length]
  const colors = TOOL_COLORS[article.tool_type]
  return {
    '--halo-at': first,
    '--halo-at-2': second,
    ...(colors && { '--tool-color': colors[0], '--tool-color-2': colors[1] || colors[0] }),
  }
}

// Article à décider.
// `layout` : 'row' (une ligne, statut et actions à droite) ou 'card' (carte de la grille des nouveaux articles).
// `onDecide(article, status)` : valider / refuser (ouvre la fenêtre de note) ou remettre à traiter.
// `onEditNote(article)` : modifier la note sans changer le statut.
export default function ArticleTicket({ layout = 'row', ...props }) {
  return layout === 'card' ? <TicketCard {...props} /> : <TicketRow {...props} />
}

// Action en cours sur un article : bloque les doubles clics et garde l'erreur à afficher
function useTicketAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const run = async (action) => {
    if (busy) return false
    setBusy(true)
    setError('')
    try {
      await action()
      return true
    } catch (err) {
      setError(err.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  return { busy, error, run }
}

function TicketRow({ article, allTags, onDecide, onEditNote, onAddTag, onRemoveTag }) {
  const { busy, error, run } = useTicketAction()

  return (
    <article className={`ticket ticket--${article.status}`} style={cardStyle(article)} aria-busy={busy}>
      <div className="ticket-inner">
        <span className="ticket-logo" aria-hidden="true">
          <ToolIcon type={article.tool_type} size={18} />
        </span>
        <div className="ticket-main">
          <p className="ticket-meta">
            <span className="ticket-source" title={article.source_name}>{article.source_name}</span>
            <span>Publié le {formatDate(article.published_at || article.created_at)}</span>
            {article.created_at && <span>Collecté {formatRelative(article.created_at)}</span>}
            {article.status !== 'new' && article.status_changed_at && (
              <span>{DECISION_LABELS[article.status]} {formatRelative(article.status_changed_at)}</span>
            )}
            {article.purge_at && (
              <span title={`Suppression automatique le ${formatDate(article.purge_at)}`}>
                {formatPurge(article.purge_at)}
              </span>
            )}
          </p>

          <a className="ticket-title" href={article.url} target="_blank" rel="noreferrer" title={article.title}>
            {article.title}
          </a>

          <TicketExtra article={article} allTags={allTags} busy={busy} run={run} onEditNote={onEditNote} onAddTag={onAddTag} onRemoveTag={onRemoveTag} />

          {error && <p className="ticket-error">{error}</p>}
        </div>

        <div className="ticket-side">
          <span className={`ticket-status ticket-status--${article.status}`}>{STATUS_LABELS[article.status]}</span>
          <TicketActions article={article} busy={busy} run={run} onDecide={onDecide} />
        </div>
      </div>
    </article>
  )
}

// Carte de la grille : hauteur selon le contenu (titre complet, tags, note)
function TicketCard({ article, allTags, onDecide, onEditNote, onAddTag, onRemoveTag }) {
  const { busy, error, run } = useTicketAction()

  return (
    <article className="ticket-card" style={cardStyle(article)} aria-busy={busy}>
      <div className="ticket-card-inner">
        <header className="ticket-card-head">
          <div className="ticket-card-source">
            <strong title={article.source_name}>{article.source_name}</strong>
            <span>
              Publié le {formatDate(article.published_at || article.created_at)}
              {article.created_at && ` · collecté ${formatRelative(article.created_at)}`}
            </span>
          </div>
          <span className="ticket-card-icon" aria-hidden="true">
            <ToolIcon type={article.tool_type} size={20} />
          </span>
        </header>

        <a className="ticket-card-title" href={article.url} target="_blank" rel="noreferrer">
          {article.title}
        </a>

        <TicketExtra article={article} allTags={allTags} busy={busy} run={run} onEditNote={onEditNote} onAddTag={onAddTag} onRemoveTag={onRemoveTag} />

        {error && <p className="ticket-error">{error}</p>}

        <footer className="ticket-card-actions">
          <TicketActions article={article} busy={busy} run={run} onDecide={onDecide} />
        </footer>
      </div>
    </article>
  )
}

function TicketActions({ article, busy, run, onDecide }) {
  return (
    <div className="ticket-actions">
      {article.status !== 'new' && (
        <button type="button" className="ticket-button" onClick={() => run(() => onDecide(article, 'new'))} disabled={busy}>
          {article.status === 'trash' ? 'Restaurer' : 'Remettre à traiter'}
        </button>
      )}
      {article.status !== 'trash' && (
        <button type="button" className="ticket-button ticket-button--danger" onClick={() => onDecide(article, 'trash')} disabled={busy}>
          Refuser
        </button>
      )}
      {article.status !== 'validated' && (
        <button type="button" className="ticket-button ticket-button--primary" onClick={() => onDecide(article, 'validated')} disabled={busy}>
          Valider
        </button>
      )}
    </div>
  )
}

// Tags (ajout / retrait) et note de l'article
function TicketExtra({ article, allTags, busy, run, onEditNote, onAddTag, onRemoveTag }) {
  const [addingTag, setAddingTag] = useState(false)
  const [tagName, setTagName] = useState('')

  const submitTag = async () => {
    const name = tagName.trim()
    if (!name) return
    const ok = await run(() => onAddTag(article, name))
    if (ok) {
      setTagName('')
      setAddingTag(false)
    }
  }

  const pickTag = async (tag) => {
    const ok = await run(() => onAddTag(article, tag.name))
    if (ok) setAddingTag(false)
  }

  const suggestions = allTags.filter((tag) => !article.tags.some((t) => t.id === tag.id))
  // Tags de base pas encore posés : proposés en un clic pendant l'ajout
  const quickTags = suggestions.filter((tag) => tag.is_base)
  const datalistId = `ticket-tags-${article.id}`

  return (
    <div className="ticket-extra">
      {article.tags.map((tag) => (
        <TagBadge key={tag.id} tag={tag} size="small" onRemove={() => run(() => onRemoveTag(article, tag))} removeDisabled={busy} />
      ))}
      {addingTag && quickTags.length > 0 && (
        <div className="ticket-quick-tags" aria-label="Tags de base">
          {quickTags.map((tag) => (
            <TagBadge
              key={tag.id}
              as="button"
              type="button"
              tag={tag}
              size="small"
              className="tag-badge--pick"
              // mousedown : choisi avant que le champ ne perde le focus (et ne referme l'ajout)
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pickTag(tag)}
              disabled={busy}
              title={`Ajouter « ${tag.name} »`}
            />
          ))}
        </div>
      )}
      {addingTag ? (
        <form className="ticket-tag-form" onSubmit={(event) => { event.preventDefault(); submitTag() }}>
          <input
            autoFocus
            list={datalistId}
            value={tagName}
            onChange={(event) => setTagName(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Escape') setAddingTag(false) }}
            onBlur={() => { if (!tagName.trim()) setAddingTag(false) }}
            placeholder="Autre tag…"
            maxLength={50}
            aria-label="Nom du tag"
          />
          <datalist id={datalistId}>
            {suggestions.map((tag) => <option key={tag.id} value={tag.name} />)}
          </datalist>
        </form>
      ) : (
        <button type="button" className="ticket-tag-add" onClick={() => setAddingTag(true)}>+ Tag</button>
      )}

      {article.status_reason ? (
        <button type="button" className="ticket-note" onClick={() => onEditNote(article)} title={`${article.status_reason}\n\nCliquer pour modifier`}>
          <MessageSquareText aria-hidden="true" />
          <span>{article.status_reason}</span>
        </button>
      ) : (
        <button type="button" className="ticket-tag-add" onClick={() => onEditNote(article)}>+ Note</button>
      )}
    </div>
  )
}

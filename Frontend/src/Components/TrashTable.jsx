import { useState } from 'react'
import { MessageSquareText } from 'lucide-react'
import ToolIcon from './ToolIcon'
import { formatDate, formatPurgeShort, formatRelative } from '../utils/format'

// Corbeille en liste serrée, une ligne par article (comme une boîte de réception) :
// source, titre et note, date du refus, suppression automatique, puis « Restaurer ».
export default function TrashTable({ articles, onRestore, onEditNote }) {
  return (
    <table className="trash-table">
      <thead>
        <tr>
          <th scope="col">Source</th>
          <th scope="col">Article</th>
          <th scope="col">Refusé</th>
          <th scope="col">Suppression</th>
          <th scope="col"><span className="visually-hidden">Actions</span></th>
        </tr>
      </thead>
      <tbody>
        {articles.map((article) => (
          <TrashRow key={article.id} article={article} onRestore={onRestore} onEditNote={onEditNote} />
        ))}
      </tbody>
    </table>
  )
}

function TrashRow({ article, onRestore, onEditNote }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const restore = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await onRestore(article)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <tr aria-busy={busy}>
      <td className="trash-source">
        <span title={article.source_name}>
          <ToolIcon type={article.tool_type} size={13} />
          {article.source_name}
        </span>
      </td>
      <td className="trash-article">
        <a href={article.url} target="_blank" rel="noreferrer" title={article.title}>{article.title}</a>
        <button
          type="button"
          className="trash-note"
          onClick={() => onEditNote(article)}
          title={article.status_reason ? `${article.status_reason}\n\nCliquer pour modifier` : 'Ajouter une note'}
        >
          <MessageSquareText aria-hidden="true" />
          <span>{article.status_reason || 'Ajouter une note'}</span>
        </button>
        {error && <span className="ticket-error">{error}</span>}
      </td>
      <td className="trash-date" title={formatDate(article.status_changed_at)}>
        {formatRelative(article.status_changed_at)}
      </td>
      <td className="trash-date" title={article.purge_at ? `Suppression automatique le ${formatDate(article.purge_at)}` : undefined}>
        {formatPurgeShort(article.purge_at)}
      </td>
      <td className="trash-actions">
        <button type="button" className="ticket-button ticket-button--small" onClick={restore} disabled={busy}>
          Restaurer
        </button>
      </td>
    </tr>
  )
}

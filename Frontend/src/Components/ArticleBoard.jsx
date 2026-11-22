import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Plus, Tags, X } from 'lucide-react'
import ArticleTicket from './ArticleTicket'
import ConfirmModal from './ConfirmModal'
import DecisionModal from './DecisionModal'
import ManualArticleModal from './ManualArticleModal'
import TagManagerModal from './TagManagerModal'
import TicketSkeletons from './TicketSkeletons'
import TicketGrid from './TicketGrid'
import TrashTable from './TrashTable'
import { useWatch } from '../Context/useWatch'
import {
  addManualArticle, addTagToArticle, emptyTrash, getArticleFacets, getArticlePage, removeTagFromArticle, updateArticle,
} from '../api/articles'
import { createTag, getTags } from '../api/tags'
import { compareTags } from '../utils/tags'

const PER_PAGE = 30
const SEARCH_DELAY = 300

const TAB_LABELS = { new: 'À traiter', validated: 'Validés', trash: 'Corbeille', all: 'Tous' }

const EMPTY_MESSAGES = {
  new: ['Rien à traiter.', 'Les nouveaux articles collectés par vos outils apparaîtront ici.'],
  validated: ['Aucun article validé.', 'Validez des articles pour les retrouver ici.'],
  trash: ['La corbeille est vide.', 'Les articles refusés apparaîtront ici, et pourront être restaurés.'],
  all: ['Aucun article.', 'Les articles collectés par vos outils apparaîtront ici.'],
}

// Nouveaux articles en grille de cartes, corbeille en liste serrée, le reste en tickets sur une ligne
const LAYOUTS = { new: 'cards', trash: 'table' }

const TOAST_LABELS = { new: 'remis à traiter', validated: 'validé', trash: 'envoyé à la corbeille' }

// Période, d'après la date de publication (ou de collecte si le flux n'en donne pas), comme sur les tickets
const PERIODS = [
  { value: '', label: 'Toutes les dates' },
  { value: 'today', label: 'Aujourd’hui' },
  { value: '7d', label: '7 derniers jours', days: 7 },
  { value: '30d', label: '30 derniers jours', days: 30 },
]

function periodStart(period) {
  if (!period) return undefined
  if (period === 'today') {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    return start.toISOString()
  }
  return new Date(Date.now() - PERIODS.find((item) => item.value === period).days * 86400000).toISOString()
}

// Filtres gardés pendant la session (onglet ouvert), séparément pour chaque page et chaque veille
const DEFAULT_FILTERS = { status: null, search: '', tag: '', source: '', period: '', sort: 'recent', page: 1 }

function readFilters(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key)) || {}
  } catch {
    return {}
  }
}

function saveFilters(key, filters) {
  try {
    sessionStorage.setItem(key, JSON.stringify(filters))
  } catch {
    // Stockage indisponible (navigation privée…) : les filtres ne seront simplement pas gardés
  }
}

// Numéros de page affichés : la première, la dernière et celles autour de la page courante
function pageNumbers(page, pageCount) {
  const numbers = []
  for (let number = 1; number <= pageCount; number += 1) {
    if (number === 1 || number === pageCount || Math.abs(number - page) <= 1) {
      if (numbers.length && number - numbers[numbers.length - 1] > 1) numbers.push('…')
      numbers.push(number)
    }
  }
  return numbers
}

// Liste d'articles, page par page (30 par page), avec filtres et annulation de la dernière action.
// Filtres, tri et pagination sont faits par le serveur : seule la page affichée est chargée.
// `statuses` : onglets affichés (un seul = page à statut fixe). `toolType` : limite à un outil.
// `canAddManual` : affiche le bouton d'ajout manuel (l'article est ajouté avec le premier statut des onglets).
// Arriver avec `state.tagId` (lien depuis la gestion des tags) affiche directement les articles de ce tag.
export default function ArticleBoard(props) {
  const location = useLocation()
  const tagId = location.state?.tagId
  // Recréée à chaque lien vers un tag, pour appliquer ce filtre même si la page était déjà ouverte
  return <Board key={tagId ? location.key : 'board'} {...props} linkedTagId={tagId} storageKey={location.pathname} />
}

function Board({ statuses, toolType, refreshKey = 0, canAddManual = false, linkedTagId, storageKey }) {
  const { currentWatch, watchId } = useWatch()
  const filtersKey = `filtres:${watchId}:${storageKey}`
  const [initialFilters] = useState(() => {
    if (linkedTagId) return { ...DEFAULT_FILTERS, tag: String(linkedTagId) }
    const saved = { ...DEFAULT_FILTERS, ...readFilters(filtersKey) }
    return statuses.includes(saved.status) ? saved : { ...saved, status: statuses[0], page: 1 }
  })
  const boardRef = useRef(null)
  // Page affichée : { items, total } ; null tant que la première page n'est pas arrivée
  const [pageData, setPageData] = useState(null)
  const [facets, setFacets] = useState(null)
  const [tags, setTags] = useState([])
  // Requête de la dernière page reçue : différente de la requête courante pendant un rechargement
  const [loadedRequest, setLoadedRequest] = useState(null)
  const [error, setError] = useState(null)
  // Incrémenté après chaque modification : recharge la page et les compteurs sans écran de chargement
  const [dataKey, setDataKey] = useState(0)
  const [activeStatus, setActiveStatus] = useState(initialFilters.status || statuses[0])
  const [search, setSearch] = useState(initialFilters.search)
  const [debouncedSearch, setDebouncedSearch] = useState(initialFilters.search)
  const [tagFilter, setTagFilter] = useState(initialFilters.tag)
  const [sourceFilter, setSourceFilter] = useState(initialFilters.source)
  const [period, setPeriod] = useState(initialFilters.period)
  const [sort, setSort] = useState(initialFilters.sort)
  const [page, setPage] = useState(initialFilters.page || 1)
  const [toast, setToast] = useState(null)
  const [isEmptyTrashOpen, setEmptyTrashOpen] = useState(false)
  const [isManualOpen, setManualOpen] = useState(false)
  const [isTagManagerOpen, setTagManagerOpen] = useState(false)
  // Article en cours de décision : { article, decision: 'validated' | 'trash' | 'note' }
  const [pending, setPending] = useState(null)

  const refresh = () => setDataKey((key) => key + 1)

  // Un filtre gardé en mémoire qui ne correspond plus à rien (tag supprimé, source retirée) est ignoré
  const activeTag = facets && !facets.tags.some((tag) => String(tag.id) === tagFilter) ? '' : tagFilter
  const activeSource = facets && !facets.sources.some((source) => String(source.id) === sourceFilter) ? '' : sourceFilter

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), SEARCH_DELAY)
    return () => clearTimeout(timer)
  }, [search])

  // Compteurs des onglets, sources et tags proposés dans les filtres
  useEffect(() => {
    if (!currentWatch) return
    let cancelled = false
    Promise.all([getArticleFacets({ themeId: currentWatch.id, toolType }), getTags()])
      .then(([facetsData, tagsData]) => {
        if (cancelled) return
        setFacets(facetsData)
        setTags(tagsData)
      })
      .catch((err) => { if (!cancelled) setError(err.message) })
    return () => { cancelled = true }
  }, [currentWatch, toolType, refreshKey, dataKey])

  const request = JSON.stringify([currentWatch?.id, toolType, activeStatus, activeTag, activeSource, period, debouncedSearch, sort, page, refreshKey, dataKey])
  const fetching = loadedRequest !== request

  // Page d'articles correspondant aux filtres
  useEffect(() => {
    if (!currentWatch) return
    let cancelled = false
    getArticlePage({
      themeId: currentWatch.id,
      toolType,
      status: activeStatus,
      tagId: activeTag,
      sourceId: activeSource,
      since: periodStart(period),
      q: debouncedSearch,
      order: sort === 'oldest' ? 'oldest' : undefined,
      page,
      perPage: PER_PAGE,
    })
      .then((data) => {
        if (cancelled) return
        const pageCount = Math.ceil(data.total / PER_PAGE)
        // Page vidée (derniers articles triés, corbeille vidée…) : on revient à la dernière page existante
        if (data.items.length === 0 && page > 1 && pageCount > 0) {
          setPage(pageCount)
          return
        }
        setPageData({ items: data.items, total: data.total })
        setError(null)
        setLoadedRequest(request)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err.message)
        setLoadedRequest(request)
      })
    return () => { cancelled = true }
    // `request` résume déjà toutes les valeurs ci-dessous
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request])

  useEffect(() => {
    saveFilters(filtersKey, { status: activeStatus, search, tag: tagFilter, source: sourceFilter, period, sort, page })
  }, [filtersKey, activeStatus, search, tagFilter, sourceFilter, period, sort, page])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 6000)
    return () => clearTimeout(timer)
  }, [toast])

  // Changer un filtre ramène à la première page
  const withFirstPage = (setter) => (value) => {
    setter(value)
    setPage(1)
  }

  const goToPage = (number) => {
    setPage(number)
    boardRef.current?.scrollIntoView({ block: 'start' })
  }

  const replaceArticle = (updated) => {
    setPageData((current) => current && {
      ...current,
      items: current.items.map((item) => (item.id === updated.id ? updated : item)),
    })
  }

  const handleUpdate = async (article, changes) => {
    // Annuler ne revient que sur le statut : une note écrite entre-temps est conservée
    const previous = { status: article.status }
    const updated = await updateArticle(article.id, changes)
    replaceArticle(updated)
    if (changes.status && changes.status !== previous.status) {
      refresh()
      setToast({
        message: `« ${article.title} » ${TOAST_LABELS[changes.status]}.`,
        undo: async () => {
          replaceArticle(await updateArticle(article.id, previous))
          refresh()
        },
      })
    }
  }

  // Valider / refuser passe par la fenêtre de note ; remettre à traiter est immédiat
  const handleDecide = async (article, status) => {
    if (status === 'new') return handleUpdate(article, { status })
    setPending({ article, decision: status })
  }

  const handleConfirmDecision = async (note) => {
    const { article, decision } = pending
    const changes = decision === 'note' ? { status_reason: note } : { status: decision, status_reason: note }
    await handleUpdate(article, changes)
    setPending(null)
  }

  const handleUndo = async () => {
    const { undo } = toast
    setToast(null)
    try {
      await undo()
    } catch (err) {
      setError(err.message)
    }
  }

  const handleAddTag = async (article, name) => {
    let tag = tags.find((item) => item.name.toLowerCase() === name.toLowerCase())
    if (!tag) {
      tag = await createTag(name)
      setTags((current) => [...current, tag])
    }
    if (article.tags.some((item) => item.id === tag.id)) return
    await addTagToArticle(article.id, tag.id)
    const nextTags = [...article.tags, tag].sort(compareTags)
    replaceArticle({ ...article, tags: nextTags })
    refresh()
  }

  const handleRemoveTag = async (article, tag) => {
    await removeTagFromArticle(article.id, tag.id)
    replaceArticle({ ...article, tags: article.tags.filter((item) => item.id !== tag.id) })
    refresh()
  }

  const handleManualCreate = async (article) => {
    const created = await addManualArticle(currentWatch.id, article)
    setManualOpen(false)
    setToast({ message: `« ${created.title} » ajouté.` })
    refresh()
  }

  const handleEmptyTrash = async () => {
    await emptyTrash(currentWatch.id)
    setEmptyTrashOpen(false)
    refresh()
  }

  const layout = LAYOUTS[activeStatus] || 'rows'

  if (!pageData) {
    if (error) return <p className="dashboard-status dashboard-status--error">Impossible de contacter le serveur : {error}</p>
    return <TicketSkeletons layout={layout} />
  }

  const counts = facets?.counts || {}
  const sources = facets?.sources || []
  const usedTags = facets?.tags || []
  // Un article trié sur cette page disparaît tout de suite, sans attendre le rechargement
  const visible = pageData.items.filter((article) => activeStatus === 'all' || article.status === activeStatus)
  const pageCount = Math.ceil(pageData.total / PER_PAGE)
  const hasFilters = Boolean(search || activeTag || activeSource || period)

  const clearFilters = () => {
    setSearch('')
    setDebouncedSearch('')
    setTagFilter('')
    setSourceFilter('')
    setPeriod('')
    setPage(1)
  }

  const renderTicket = (article, ticketLayout) => (
    <ArticleTicket
      key={article.id}
      layout={ticketLayout}
      article={article}
      allTags={tags}
      onDecide={handleDecide}
      onEditNote={(item) => setPending({ article: item, decision: 'note' })}
      onAddTag={handleAddTag}
      onRemoveTag={handleRemoveTag}
    />
  )

  return (
    <div className="board" ref={boardRef}>
      {statuses.length > 1 && (
        <div className="board-tabs" role="tablist" aria-label="Statut des articles">
          {statuses.map((status) => (
            <button
              key={status}
              type="button"
              role="tab"
              aria-selected={activeStatus === status}
              className={activeStatus === status ? 'is-active' : ''}
              onClick={() => withFirstPage(setActiveStatus)(status)}
            >
              {TAB_LABELS[status]}
              <span className="board-tab-count">{counts[status] ?? 0}</span>
            </button>
          ))}
        </div>
      )}

      <div className="board-toolbar">
        <label className="board-search">
          <input
            type="search"
            value={search}
            onChange={(event) => withFirstPage(setSearch)(event.target.value)}
            placeholder="Rechercher (titre, note, tag, source…)"
            aria-label="Rechercher dans les articles"
          />
        </label>
        <div className="board-tag-filter">
          <select value={activeTag} onChange={(event) => withFirstPage(setTagFilter)(event.target.value)} aria-label="Filtrer par tag">
            <option value="">Tous les tags</option>
            {usedTags.map((tag) => <option key={tag.id} value={String(tag.id)}>{tag.is_base ? tag.name : `#${tag.name}`}</option>)}
          </select>
          <button type="button" className="board-icon-button" onClick={() => setTagManagerOpen(true)} title="Gérer les tags" aria-label="Gérer les tags">
            <Tags aria-hidden="true" />
          </button>
        </div>
        {sources.length > 1 && (
          <select value={activeSource} onChange={(event) => withFirstPage(setSourceFilter)(event.target.value)} aria-label="Filtrer par source">
            <option value="">Toutes les sources</option>
            {sources.map((source) => <option key={source.id} value={String(source.id)}>{source.name}</option>)}
          </select>
        )}
        <select value={period} onChange={(event) => withFirstPage(setPeriod)(event.target.value)} aria-label="Filtrer par date de publication">
          {PERIODS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
        <select value={sort} onChange={(event) => withFirstPage(setSort)(event.target.value)} aria-label="Trier">
          <option value="recent">Plus récents</option>
          <option value="oldest">Plus anciens</option>
        </select>
        <span className="board-count">{pageData.total} article(s)</span>
        {hasFilters && (
          <button type="button" className="ticket-button" onClick={clearFilters}>
            <X aria-hidden="true" /> Effacer les filtres
          </button>
        )}
        {canAddManual && (
          <button type="button" className="ticket-button ticket-button--primary board-add-button" onClick={() => setManualOpen(true)}>
            <Plus aria-hidden="true" /> Ajouter un article
          </button>
        )}
        {activeStatus === 'trash' && !toolType && counts.trash > 0 && (
          <button type="button" className="ticket-button ticket-button--danger" onClick={() => setEmptyTrashOpen(true)}>
            Vider la corbeille
          </button>
        )}
      </div>

      {error && <p className="watch-selection-error">{error}</p>}

      <div className={`board-results${fetching ? ' is-fetching' : ''}`} aria-busy={fetching}>
        {visible.length > 0 && layout === 'table' && (
          <TrashTable
            articles={visible}
            onRestore={(article) => handleDecide(article, 'new')}
            onEditNote={(item) => setPending({ article: item, decision: 'note' })}
          />
        )}
        {visible.length > 0 && layout === 'cards' && (
          <TicketGrid articles={visible} renderCard={(article) => renderTicket(article, 'card')} />
        )}
        {visible.length > 0 && layout === 'rows' && (
          <div className="ticket-list">
            {visible.map((article) => renderTicket(article, 'row'))}
          </div>
        )}
        {visible.length === 0 && !fetching && (
          <div className="empty-state">
            <p>{hasFilters ? 'Aucun article ne correspond à ces filtres.' : EMPTY_MESSAGES[activeStatus][0]}</p>
            <span>{hasFilters ? 'Modifiez la recherche ou les filtres.' : EMPTY_MESSAGES[activeStatus][1]}</span>
          </div>
        )}
      </div>

      {pageCount > 1 && (
        <nav className="board-pagination" aria-label="Pages d'articles">
          <button type="button" className="ticket-button" onClick={() => goToPage(page - 1)} disabled={page <= 1}>
            <ChevronLeft aria-hidden="true" /> Précédente
          </button>
          <div className="board-pagination-pages">
            {pageNumbers(page, pageCount).map((number, index) => (number === '…' ? (
              <span key={`gap-${index}`} className="board-pagination-gap">…</span>
            ) : (
              <button
                key={number}
                type="button"
                className={number === page ? 'is-active' : ''}
                aria-current={number === page ? 'page' : undefined}
                onClick={() => goToPage(number)}
              >
                {number}
              </button>
            )))}
          </div>
          <button type="button" className="ticket-button" onClick={() => goToPage(page + 1)} disabled={page >= pageCount}>
            Suivante <ChevronRight aria-hidden="true" />
          </button>
        </nav>
      )}

      {toast && (
        <div className="board-toast" role="status">
          <span>{toast.message}</span>
          {toast.undo && <button type="button" onClick={handleUndo}>Annuler</button>}
        </div>
      )}

      <DecisionModal
        article={pending?.article}
        decision={pending?.decision}
        onClose={() => setPending(null)}
        onConfirm={handleConfirmDecision}
      />

      <ManualArticleModal
        isOpen={isManualOpen}
        onClose={() => setManualOpen(false)}
        onCreate={handleManualCreate}
        defaultStatus={statuses[0] === 'validated' ? 'validated' : 'new'}
      />

      <TagManagerModal
        isOpen={isTagManagerOpen}
        onClose={() => setTagManagerOpen(false)}
        onChanged={refresh}
      />

      <ConfirmModal
        isOpen={isEmptyTrashOpen}
        onClose={() => setEmptyTrashOpen(false)}
        onConfirm={handleEmptyTrash}
        title="Vider la corbeille"
        message={`Supprimer définitivement les ${counts.trash} article(s) de la corbeille ? Ils ne pourront plus être restaurés.`}
        confirmLabel="Vider la corbeille"
        variant="danger"
      />
    </div>
  )
}

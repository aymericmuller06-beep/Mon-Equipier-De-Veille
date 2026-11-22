import { apiFetch } from './client'

// q : recherche dans le titre et la note (sans majuscules ni accents)
export function getArticles({ themeId, status, sourceId, toolType, limit, sort, q } = {}) {
  const params = new URLSearchParams()
  if (q) params.set('q', q)
  if (sourceId) params.set('source_id', sourceId)
  if (themeId) params.set('theme_id', themeId)
  if (status) params.set('status', status)
  if (toolType) params.set('tool_type', toolType)
  if (limit) params.set('limit', limit)
  if (sort) params.set('sort', sort)
  const query = params.toString() ? `?${params.toString()}` : ''
  return apiFetch(`/articles${query}`)
}

// Une page d'articles pour la liste : renvoie { items, total, page, per_page }.
// tagId, sourceId, since (ISO, date de publication) et order ('oldest') filtrent / trient côté serveur.
export function getArticlePage({ themeId, toolType, status, tagId, sourceId, since, q, order, page = 1, perPage = 30 }) {
  const params = new URLSearchParams({ theme_id: themeId, page, per_page: perPage })
  if (toolType) params.set('tool_type', toolType)
  if (status && status !== 'all') params.set('status', status)
  if (tagId) params.set('tag_id', tagId)
  if (sourceId) params.set('source_id', sourceId)
  if (since) params.set('since', since)
  if (q) params.set('q', q)
  if (order) params.set('order', order)
  return apiFetch(`/articles?${params.toString()}`)
}

// Pour la barre de filtres : { counts: { new, validated, trash, all }, sources: [{id, name}], tags: [{id, name}] }
export function getArticleFacets({ themeId, toolType }) {
  const params = new URLSearchParams({ theme_id: themeId })
  if (toolType) params.set('tool_type', toolType)
  return apiFetch(`/articles/facets?${params.toString()}`)
}

// changes : { status?, status_reason? } — renvoie l'article complet (tags inclus)
export function updateArticle(id, changes) {
  return apiFetch(`/articles/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(changes),
  })
}

export function emptyTrash(themeId) {
  return apiFetch(`/articles/trash?theme_id=${themeId}`, { method: 'DELETE' })
}

export function addTagToArticle(articleId, tagId) {
  return apiFetch(`/articles/${articleId}/tags`, {
    method: 'POST',
    body: JSON.stringify({ tag_id: tagId }),
  })
}

export function removeTagFromArticle(articleId, tagId) {
  return apiFetch(`/articles/${articleId}/tags/${tagId}`, { method: 'DELETE' })
}

// article : { url, title?, published_at?, status?, status_reason? } — le titre est récupéré sur la page s'il est vide
export function addManualArticle(themeId, article) {
  return apiFetch('/articles/manual', {
    method: 'POST',
    body: JSON.stringify({ theme_id: themeId, ...article }),
  })
}

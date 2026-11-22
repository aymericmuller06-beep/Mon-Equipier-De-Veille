import { apiFetch } from './client'

// Chaque tag : id, name, color, icon, is_base (tag de base, fixe). Avec themeId : chaque tag inclut aussi son utilisation (new, validated, trash dans cette veille, total, other_themes)
export function getTags(themeId) {
  return apiFetch(themeId ? `/tags?theme_id=${themeId}` : '/tags')
}

// Tag perso ; sans couleur, le serveur en choisit une dans la palette
export function createTag(name, color) {
  return apiFetch('/tags', {
    method: 'POST',
    body: JSON.stringify(color ? { name, color } : { name }),
  })
}

// changes : { name?, color? } (tags perso seulement : les tags de base sont fixes)
export function updateTag(tagId, changes) {
  return apiFetch(`/tags/${tagId}`, {
    method: 'PUT',
    body: JSON.stringify(changes),
  })
}

export function deleteTag(tagId) {
  return apiFetch(`/tags/${tagId}`, { method: 'DELETE' })
}

// Les articles du tag reçoivent le tag `intoId`, puis le tag est supprimé
export function mergeTag(tagId, intoId) {
  return apiFetch(`/tags/${tagId}/merge`, {
    method: 'POST',
    body: JSON.stringify({ into: intoId }),
  })
}

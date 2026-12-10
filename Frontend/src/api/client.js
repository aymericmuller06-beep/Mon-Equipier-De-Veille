// Par défaut, l'API est appelée sur la même adresse que l'interface, sous /api :
// nginx (Docker) ou le serveur de dev Vite la relaient vers le backend.
// VITE_API_URL permet de viser un backend ailleurs (ex. http://localhost:8000).
const API_BASE_URL = import.meta.env.VITE_API_URL || '/api'

export async function apiFetch(path, options = {}) {
  let response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...options.headers },
    })
  } catch {
    throw new Error('Impossible de joindre le serveur. Vérifiez que le backend est démarré.')
  }

  const body = await response.json().catch(() => null)

  if (!response.ok) {
    throw new Error(body?.error || `Erreur ${response.status}`)
  }

  return body
}

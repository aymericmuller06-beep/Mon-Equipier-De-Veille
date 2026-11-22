import { useLayoutEffect, useMemo, useRef, useState } from 'react'

const CARD_MIN_WIDTH = 352 // 22rem
const COLUMN_GAP = 24

// Hauteur approximative d'une carte (en lignes de texte), d'après son contenu : sert seulement
// à répartir les cartes entre les colonnes, sans rien mesurer dans la page.
function estimateHeight(article) {
  const titleLines = Math.min(6, Math.ceil(article.title.length / 40))
  const noteLines = article.status_reason ? Math.min(4, Math.ceil(article.status_reason.length / 40)) : 0
  return 6 + titleLines * 1.3 + noteLines + Math.ceil(article.tags.length / 3)
}

// Grille décalée des nouveaux articles : chaque carte va dans la colonne la moins remplie.
// Les cartes restent dans l'ordre du tri, en lisant de gauche à droite puis vers le bas.
// Un seul observateur (largeur de la grille) : le nombre de colonnes ne change qu'au redimensionnement.
export default function TicketGrid({ articles, renderCard }) {
  const ref = useRef(null)
  const [columnCount, setColumnCount] = useState(1)

  useLayoutEffect(() => {
    const grid = ref.current
    if (!grid) return undefined
    const update = () => {
      const width = grid.clientWidth
      setColumnCount(Math.max(1, Math.floor((width + COLUMN_GAP) / (CARD_MIN_WIDTH + COLUMN_GAP))))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(grid)
    return () => observer.disconnect()
  }, [])

  const columns = useMemo(() => {
    const result = Array.from({ length: columnCount }, () => ({ height: 0, items: [] }))
    for (const article of articles) {
      const shortest = result.reduce((best, column) => (column.height < best.height ? column : best))
      shortest.items.push(article)
      shortest.height += estimateHeight(article)
    }
    return result
  }, [articles, columnCount])

  return (
    <div ref={ref} className="ticket-grid">
      {columns.map((column, index) => (
        <div key={index} className="ticket-grid-column">
          {column.items.map(renderCard)}
        </div>
      ))}
    </div>
  )
}

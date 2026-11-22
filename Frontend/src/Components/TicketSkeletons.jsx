// Hauteurs variées des cartes grisées, pour annoncer la grille des nouveaux articles
const CARD_HEIGHTS = [11, 14, 9, 13, 10, 15, 12, 9]

// Articles grisés affichés pendant le chargement : la page garde sa forme au lieu d'un simple texte.
// `layout` : 'rows' (tickets en ligne), 'cards' (grille des nouveaux articles) ou 'table' (corbeille).
export default function TicketSkeletons({ count = 4, layout = 'rows', label = 'Chargement des articles…' }) {
  if (layout === 'cards') {
    return (
      <div className="ticket-grid ticket-grid--skeleton" role="status">
        <span className="visually-hidden">{label}</span>
        {CARD_HEIGHTS.map((height, index) => (
          <div key={index} className="ticket-card ticket-card--skeleton" style={{ height: `${height}rem` }} aria-hidden="true">
            <span className="skeleton-line skeleton-line--meta" />
            <span className="skeleton-line skeleton-line--title" />
            <span className="skeleton-line skeleton-line--tags" />
          </div>
        ))}
      </div>
    )
  }

  if (layout === 'table') {
    return (
      <div className="trash-table trash-table--skeleton" role="status">
        <span className="visually-hidden">{label}</span>
        {Array.from({ length: count * 2 }, (_, index) => (
          <span key={index} className="skeleton-line" aria-hidden="true" />
        ))}
      </div>
    )
  }

  return (
    <div className="ticket-list" role="status">
      <span className="visually-hidden">{label}</span>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="ticket ticket--skeleton" aria-hidden="true">
          <div className="ticket-main">
            <span className="skeleton-line skeleton-line--meta" />
            <span className="skeleton-line skeleton-line--title" />
            <span className="skeleton-line skeleton-line--tags" />
          </div>
          <div className="ticket-side">
            <span className="skeleton-line skeleton-line--button" />
          </div>
        </div>
      ))}
    </div>
  )
}

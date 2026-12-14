import type { Card } from '../../server/game/types'

const labels: Record<string, string> = {
  skip: 'Skip', reverse: 'Rev', draw2: '+2', wild: 'Wild', wild4: '+4',
}

export function PlayingCard({ card, disabled, selected, onClick }: {
  card: Card
  disabled?: boolean
  selected?: boolean
  onClick?: () => void
}) {
  const label = labels[card.face] ?? card.face
  const color = card.color ?? 'wild'
  return (
    <button
      className={`playing-card card-${color}${selected ? ' selected' : ''}`}
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={`${card.color ?? 'Wild'} ${label}`}
    >
      <span className="card-corner">{label}</span>
      <span className={`card-mark${card.face === 'skip' || card.face === 'reverse' ? ' card-mark-action' : ''}`}>{label}</span>
      <span className="card-corner card-corner-bottom">{label}</span>
    </button>
  )
}

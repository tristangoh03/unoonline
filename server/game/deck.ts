import { COLORS, type Card, type Face } from './types.js'

export function makeDeck(): Card[] {
  const cards: Card[] = []
  let id = 1
  for (const color of COLORS) {
    cards.push({ id: id++, color, face: '0' })
    for (const face of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse', 'draw2'] as Face[]) {
      cards.push({ id: id++, color, face }, { id: id++, color, face })
    }
  }
  for (let n = 0; n < 4; n++) {
    cards.push({ id: id++, color: null, face: 'wild' }, { id: id++, color: null, face: 'wild4' })
  }
  return cards
}

export function shuffle<T>(items: T[]): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

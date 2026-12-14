import { COLORS, type Card, type Color } from './types.js'

export function isPlayable(card: Card, color: Color, topFace: Card['face'], pendingDraw: number): boolean {
  if (pendingDraw > 0) return card.face === 'draw2' || card.face === 'wild4'
  return card.face === 'wild' || card.face === 'wild4' || card.color === color || card.face === topFace
}

export function chooseColor(value: unknown): Color | null {
  return typeof value === 'string' && COLORS.includes(value as Color) ? value as Color : null
}

export function isWild(card: Card): boolean {
  return card.face === 'wild' || card.face === 'wild4'
}


import type { Card } from '../game/types.js'
import { db } from './connection.js'

const insertCard = db.prepare('INSERT INTO cards (id, room_id, color, face, holder_id) VALUES (?, ?, ?, ?, NULL)')
const getHand = db.prepare('SELECT id, color, face FROM cards WHERE room_id = ? AND holder_id = ? ORDER BY id')
const takeRandom = db.prepare('SELECT id, color, face FROM cards WHERE room_id = ? AND holder_id IS NULL ORDER BY RANDOM() LIMIT 1')
const setHolder = db.prepare('UPDATE cards SET holder_id = ? WHERE room_id = ? AND id = ?')
const releaseCard = db.prepare('UPDATE cards SET holder_id = NULL WHERE room_id = ? AND id = ?')
const releaseHand = db.prepare('UPDATE cards SET holder_id = NULL WHERE room_id = ? AND holder_id = ?')
const deleteRoom = db.prepare('DELETE FROM cards WHERE room_id = ?')

export const cards = {
  seed(roomId: string, deck: Card[]) {
    const addAll = db.transaction(() => deck.forEach((card) => insertCard.run(card.id, roomId, card.color, card.face)))
    addAll()
  },
  hand(roomId: string, playerId: string): Card[] {
    return getHand.all(roomId, playerId) as Card[]
  },
  draw(roomId: string, playerId: string): Card | null {
    const row = takeRandom.get(roomId) as Card | undefined
    if (!row) return null
    setHolder.run(playerId, roomId, row.id)
    return row
  },
  drawLoose(roomId: string): Card | null {
    return (takeRandom.get(roomId) as Card | undefined) ?? null
  },
  play(roomId: string, cardId: number, playerId: string): Card | null {
    const row = db.prepare('SELECT id, color, face FROM cards WHERE room_id = ? AND id = ? AND holder_id = ?').get(roomId, cardId, playerId) as Card | undefined
    if (!row) return null
    releaseCard.run(roomId, cardId)
    return row
  },
  returnHand(roomId: string, playerId: string) { releaseHand.run(roomId, playerId) },
  count(roomId: string, playerId: string): number {
    return (db.prepare('SELECT COUNT(*) AS count FROM cards WHERE room_id = ? AND holder_id = ?').get(roomId, playerId) as { count: number }).count
  },
  removeRoom(roomId: string) { deleteRoom.run(roomId) },
}

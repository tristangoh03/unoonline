import type { Color, Face, Room, RoomStatus } from '../game/types.js'
import { db } from './connection.js'

type RoomRow = {
  id: string
  created_at: number
  lobby_ends_at: number
  status: RoomStatus
  current_player_id: string | null
  direction: number
  top_card_color: Color
  top_card_face: Face
  active_color: Color
  turn_ends_at: number | null
  winner_id: string | null
  finished_at: number | null
  pending_draw: number
}
type PlayerRow = {
  id: string
  name: string
  is_host: number
  connected: number
  last_seen_at: number
  reconnect_until: number | null
  missed_turns: number
}
type ChatRow = { id: string; player_name: string; text: string; sent_at: number }

const getRoom = db.prepare('SELECT * FROM rooms WHERE id = ?')
const getPlayers = db.prepare('SELECT * FROM players WHERE room_id = ? ORDER BY seat')
const getMessages = db.prepare('SELECT * FROM chat_messages WHERE room_id = ? ORDER BY position')
const getRoomIds = db.prepare('SELECT id FROM rooms')
const deleteRoom = db.prepare('DELETE FROM rooms WHERE id = ?')
const saveRoomRow = db.prepare(`INSERT INTO rooms (
  id, created_at, lobby_ends_at, status, current_player_id, direction,
  top_card_color, top_card_face, active_color, turn_ends_at, winner_id, finished_at, pending_draw
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  created_at = excluded.created_at,
  lobby_ends_at = excluded.lobby_ends_at,
  status = excluded.status,
  current_player_id = excluded.current_player_id,
  direction = excluded.direction,
  top_card_color = excluded.top_card_color,
  top_card_face = excluded.top_card_face,
  active_color = excluded.active_color,
  turn_ends_at = excluded.turn_ends_at,
  winner_id = excluded.winner_id,
  finished_at = excluded.finished_at,
  pending_draw = excluded.pending_draw`)
const deletePlayers = db.prepare('DELETE FROM players WHERE room_id = ?')
const insertPlayer = db.prepare(`INSERT INTO players (
  room_id, id, seat, name, is_host, connected, last_seen_at, reconnect_until, missed_turns
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
const deleteMessages = db.prepare('DELETE FROM chat_messages WHERE room_id = ?')
const insertMessage = db.prepare(`INSERT INTO chat_messages (
  room_id, id, position, player_name, text, sent_at
) VALUES (?, ?, ?, ?, ?, ?)`)

const writeRoom = db.transaction((room: Room) => {
  saveRoomRow.run(
    room.id, room.createdAt, room.lobbyEndsAt, room.status, room.currentPlayerId,
    room.direction, room.topCard.color, room.topCard.face, room.activeColor,
    room.turnEndsAt, room.winnerId, room.finishedAt, room.pendingDraw,
  )

  deletePlayers.run(room.id)
  room.players.forEach((player, seat) => insertPlayer.run(
    room.id, player.id, seat, player.name, Number(player.isHost), Number(player.connected),
    player.lastSeenAt, player.reconnectUntil, player.missedTurns,
  ))

  deleteMessages.run(room.id)
  room.chat.forEach((message, position) => insertMessage.run(
    room.id, message.id, position, message.playerName, message.text, message.sentAt,
  ))
})

function readRoom(roomId: string): Room | undefined {
  const row = getRoom.get(roomId) as RoomRow | undefined
  if (!row) return undefined

  const players = (getPlayers.all(roomId) as PlayerRow[]).map((player) => ({
    id: player.id,
    name: player.name,
    isHost: Boolean(player.is_host),
    connected: Boolean(player.connected),
    lastSeenAt: player.last_seen_at,
    reconnectUntil: player.reconnect_until,
    missedTurns: player.missed_turns,
  }))
  const chat = (getMessages.all(roomId) as ChatRow[]).map((message) => ({
    id: message.id,
    playerName: message.player_name,
    text: message.text,
    sentAt: message.sent_at,
  }))

  return {
    id: row.id,
    createdAt: row.created_at,
    lobbyEndsAt: row.lobby_ends_at,
    players,
    status: row.status,
    currentPlayerId: row.current_player_id,
    direction: row.direction === -1 ? -1 : 1,
    topCard: { color: row.top_card_color, face: row.top_card_face },
    activeColor: row.active_color,
    turnEndsAt: row.turn_ends_at,
    winnerId: row.winner_id,
    finishedAt: row.finished_at,
    chat,
    pendingDraw: row.pending_draw,
  }
}

export const roomStates = {
  save(room: Room) { writeRoom(room) },
  get(roomId: string) { return readRoom(roomId) },
  ids(): string[] { return (getRoomIds.all() as { id: string }[]).map((row) => row.id) },
  delete(roomId: string) { deleteRoom.run(roomId) },
}

// Convert records written by the earlier JSON-column schema into normal rows.
const hasOldRoomStateTable = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'room_state'").get()
if (hasOldRoomStateTable) {
  const oldRows = db.prepare('SELECT state FROM room_state').all() as { state: string }[]
  const migrate = db.transaction(() => {
    for (const row of oldRows) roomStates.save(JSON.parse(row.state) as Room)
    db.exec('DROP TABLE room_state')
  })
  migrate()
}

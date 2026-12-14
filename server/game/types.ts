export const COLORS = ['red', 'yellow', 'green', 'blue'] as const
export type Color = typeof COLORS[number]
export type Face = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'skip' | 'reverse' | 'draw2' | 'wild' | 'wild4'

export type Card = { id: number; color: Color | null; face: Face }
export type Player = {
  id: string
  name: string
  isHost: boolean
  connected: boolean
  lastSeenAt: number
  reconnectUntil: number | null
  missedTurns: number
}
export type ChatMessage = { id: string; playerName: string; text: string; sentAt: number }
export type RoomStatus = 'lobby' | 'playing' | 'finished' | 'closed'
export type Room = {
  id: string
  createdAt: number
  lobbyEndsAt: number
  players: Player[]
  status: RoomStatus
  currentPlayerId: string | null
  direction: 1 | -1
  topCard: { color: Color; face: Face }
  activeColor: Color
  turnEndsAt: number | null
  winnerId: string | null
  finishedAt: number | null
  chat: ChatMessage[]
  pendingDraw: number
}

export type PublicPlayer = Pick<Player, 'id' | 'name' | 'isHost' | 'connected'> & { cardCount: number }
export type GameView = {
  roomId: string
  serverNow: number
  status: RoomStatus
  players: PublicPlayer[]
  me: { id: string; name: string; isHost: boolean; cards: Card[]; missedTurns: number }
  currentPlayerId: string | null
  direction: 1 | -1
  topCard: { color: Color; face: Face }
  activeColor: Color
  turnEndsAt: number | null
  winner: string | null
  resultsEndsAt: number | null
  lobbyEndsAt: number
  chat: ChatMessage[]
  pendingDraw: number
}

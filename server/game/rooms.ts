import { randomBytes, randomUUID } from 'node:crypto'
import { cards } from '../db/cards.js'
import { roomStates } from '../db/rooms.js'
import { makeDeck, shuffle } from './deck.js'
import { chooseColor, isPlayable, isWild } from './rules.js'
import { type Card, type ChatMessage, type GameView, type Player, type Room } from './types.js'

const TURN_MS = 30_000
const LOBBY_MS = 10 * 60_000
const RESULTS_MS = 60_000
const DISCONNECT_MS = 10_000
const RECONNECT_MS = 30_000
const MAX_HAND = 30

export class GameError extends Error {
  constructor(message: string, public status = 400) { super(message) }
}

function roomOrThrow(roomId: string): Room {
  const room = roomStates.get(roomId)
  if (!room || room.status === 'closed') throw new GameError('This room is no longer available.', 400)
  return room
}

function playerOrThrow(room: Room, playerId: string): Player {
  const player = room.players.find((item) => item.id === playerId)
  if (!player) throw new GameError('You are not in this room.', 403)
  return player
}

function cleanPlayerName(name: unknown): string {
  if (typeof name !== 'string') throw new GameError('Enter a valid name.')
  const cleanName = name.trim()
  if (!cleanName) throw new GameError('Enter a name first.')
  if (cleanName.length > 20) throw new GameError('Names must be 20 characters or fewer.')
  return cleanName
}

function authenticate(roomId: string, playerId: string): { room: Room; player: Player } {
  const room = roomOrThrow(roomId)
  const player = playerOrThrow(room, playerId)
  if (player.reconnectUntil !== null && player.reconnectUntil <= Date.now()) {
    throw new GameError('Your reconnection window has ended.', 401)
  }
  
  player.lastSeenAt = Date.now()
  player.connected = true
  player.reconnectUntil = null
  roomStates.save(room)
  return { room, player }
}

function endRoom(room: Room) {
  room.status = 'closed'
  cards.removeRoom(room.id)
  roomStates.delete(room.id)
}

function activePlayers(room: Room) {
  return room.players.filter((player) => player.connected || (player.reconnectUntil !== null && player.reconnectUntil > Date.now()))
}

function setWinner(room: Room, player: Player) {
  room.status = 'finished'
  room.winnerId = player.id
  room.finishedAt = Date.now()
  room.turnEndsAt = null
}

function checkSolePlayer(room: Room) {
  const remaining = activePlayers(room)
  if (remaining.length === 1 && room.status === 'playing') setWinner(room, remaining[0])
}

function nextPlayer(room: Room, steps = 1) {
  const eligible = room.players.filter((player) => player.connected || (player.reconnectUntil !== null && player.reconnectUntil > Date.now()))
  if (!eligible.length) return null
  const index = eligible.findIndex((player) => player.id === room.currentPlayerId)
  const next = eligible[(index + room.direction * steps + eligible.length * 4) % eligible.length]
  room.currentPlayerId = next.id
  return next
}

function scheduleTurn(room: Room) {
  if (room.status !== 'playing' || !room.currentPlayerId) return 
  room.turnEndsAt = Date.now() + TURN_MS
}

function startNextTurn(room: Room, skip = 0) {
  if (room.status !== 'playing') return
  nextPlayer(room, 1 + skip)
  if (!room.currentPlayerId) return
  scheduleTurn(room)
}

function removePlayer(room: Room, player: Player) {
  const wasCurrent = room.currentPlayerId === player.id
  if (wasCurrent) {
    const index = room.players.indexOf(player)
    const previousIndex = (index - room.direction + room.players.length) % room.players.length
    room.currentPlayerId = room.players[previousIndex]?.id ?? null
  }
  cards.returnHand(room.id, player.id)
  room.players = room.players.filter((item) => item.id !== player.id)
  if (!room.players.some((item) => item.id === room.currentPlayerId)) room.currentPlayerId = room.players[0]?.id ?? null
  return wasCurrent
}

function eliminate(room: Room, player: Player) {
  removePlayer(room, player)
  checkSolePlayer(room)
}

function resolveTimeout(roomId: string) {
  const room = roomStates.get(roomId)
  if (!room || room.status !== 'playing' || !room.currentPlayerId) return
  const player = room.players.find((item) => item.id === room.currentPlayerId)
  if (!player) return
  player.missedTurns += 1
  if (player.missedTurns >= 2) {
    eliminate(room, player)
  } else {
    const card = cards.draw(room.id, player.id)
    if (card && cards.count(room.id, player.id) > MAX_HAND) eliminate(room, player)
  }
  if (room.status !== 'playing') {
    roomStates.save(room)
    return
  }
  startNextTurn(room)
  roomStates.save(room)
}

function maybeBust(room: Room, player: Player) {
  if (cards.count(room.id, player.id) > MAX_HAND) eliminate(room, player)
}

function deal(room: Room) {
  const deck = shuffle(makeDeck())
  cards.seed(room.id, deck)
  for (let round = 0; round < 7; round++) {
    for (const player of room.players) cards.draw(room.id, player.id)
  }
  let starter: Card | null = null
  while (starter === null || starter.color === null || !/^\d$/.test(starter.face)) starter = cards.drawLoose(room.id)
  room.topCard = { color: starter.color, face: starter.face }
  room.activeColor = starter.color
}

export function createRoom(name: string) {
  const cleanName = cleanPlayerName(name)
  const roomId = randomBytes(4).toString('hex').toUpperCase()
  const playerId = randomBytes(9).toString('hex')
  const room: Room = {
    id: roomId, createdAt: Date.now(), lobbyEndsAt: Date.now() + LOBBY_MS,
    players: [{ id: playerId, name: cleanName, isHost: true, connected: true, lastSeenAt: Date.now(), reconnectUntil: null, missedTurns: 0 }],
    status: 'lobby', currentPlayerId: null, direction: 1,
    topCard: { color: 'red', face: '0' }, activeColor: 'red', turnEndsAt: null,
    winnerId: null, finishedAt: null, chat: [], pendingDraw: 0,
  }
  roomStates.save(room)
  return { roomId, playerId }
}

export function joinRoom(roomIdValue: string, name: string) {
  const room = roomOrThrow(roomIdValue.trim().toUpperCase())
  if (room.status !== 'lobby') 
    throw new GameError('This game has already started.')
  if (room.players.length > 4)
    throw new GameError('This room is full.')
  const cleanName = cleanPlayerName(name)
  if (room.players.some((player) => player.name.toLowerCase() === cleanName.toLowerCase())) throw new GameError('That name is already in the room.')
  const playerId = randomBytes(9).toString('hex')
  room.players.push({ id: playerId, name: cleanName, isHost: false, connected: true, lastSeenAt: Date.now(), reconnectUntil: null, missedTurns: 0 })
  roomStates.save(room)
  return { roomId: room.id, playerId }
}

export function reconnect(roomId: string, playerId: string) {
  const { room, player } = authenticate(roomId, playerId)
  if (player.reconnectUntil !== null && player.reconnectUntil < Date.now()) throw new GameError('Your reconnection window has ended.', 401)
  return view(room, player)
}

function view(room: Room, me: Player): GameView {
  
  return {
    roomId: room.id, serverNow: Date.now(), status: room.status,
    players: room.players.map((player) => ({ id: player.id, name: player.name, isHost: player.isHost, connected: player.connected, cardCount: room.status === 'playing' || room.status === 'finished' ? cards.count(room.id, player.id) : 0 })),
    me: { id: me.id, name: me.name, isHost: me.isHost, cards: room.status === 'playing' ? cards.hand(room.id, me.id) : [], missedTurns: me.missedTurns },
    currentPlayerId: room.currentPlayerId, direction: room.direction,
    topCard: room.topCard, activeColor: room.activeColor, turnEndsAt: room.turnEndsAt,
    winner: room.players.find((player) => player.id === room.winnerId)?.name ?? null,
    resultsEndsAt: room.finishedAt === null ? null : room.finishedAt + RESULTS_MS,
    lobbyEndsAt: room.lobbyEndsAt, chat: room.chat.slice(-50), pendingDraw: room.pendingDraw,
  }
}

export function getState(roomId: string, playerId: string) {
  let { room, player } = authenticate(roomId, playerId)
  if (room.status === 'lobby' && Date.now() >= room.lobbyEndsAt) 
    endRoom(room)
  if (room.status === 'playing' && room.turnEndsAt !== null && Date.now() >= room.turnEndsAt) {
    resolveTimeout(room.id)
    room = roomOrThrow(roomId)
    player = playerOrThrow(room, playerId)
  }
  return view(room, player)
}

export function startGame(roomId: string, playerId: string) {
  const { room, player } = authenticate(roomId, playerId)
  if (!player.isHost) throw new GameError('Only the host can start the game.', 403)
  if (room.status !== 'lobby') throw new GameError('This room cannot be started.')
  if (room.players.length < 2) throw new GameError('Invite at least one more player before starting.')
  room.status = 'playing'
  room.currentPlayerId = room.players[0].id
  deal(room)
  scheduleTurn(room)
  roomStates.save(room)
  return view(room, player)
}

function assertTurn(room: Room, player: Player) {
  if (room.status !== 'playing') throw new GameError('The game is not in progress.')
  if (room.currentPlayerId !== player.id) throw new GameError('It is not your turn.')
  if (room.turnEndsAt === null || Date.now() >= room.turnEndsAt) {
    resolveTimeout(room.id)
    throw new GameError('Your turn has ended.')
  }
}

export function playCard(roomId: string, playerId: string, cardId: number, colorValue?: string) {
  const { room, player } = authenticate(roomId, playerId)
  assertTurn(room, player)
  const hand = cards.hand(room.id, player.id)
  const card = hand.find((item) => item.id === cardId)
  if (!card) throw new GameError('That card is not in your hand.')
  const chosenColor = isWild(card) ? chooseColor(colorValue) : card.color
  if (isWild(card) && !chosenColor) throw new GameError('Choose a color for your Wild card.')
  if (!isPlayable(card, room.activeColor, room.topCard.face, room.pendingDraw)) throw new GameError('That card cannot be played now.')
  if (!cards.play(room.id, cardId, player.id)) throw new GameError('That card has already moved.')
  room.topCard = { color: card.color ?? chosenColor!, face: card.face }
  room.activeColor = chosenColor!
  player.missedTurns = 0
  room.pendingDraw = card.face === 'draw2' ? room.pendingDraw + 2 : card.face === 'wild4' ? room.pendingDraw + 4 : 0

  if (cards.count(room.id, player.id) === 0) {
    setWinner(room, player)
    roomStates.save(room)
    return view(room, player)
  }

  if (card.face === 'reverse') room.direction = room.direction === 1 ? -1 : 1
  const skip = card.face === 'skip' || (card.face === 'reverse' && room.players.length === 2)
  if (room.pendingDraw > 0 && !skip) {
    // A penalty card passes the pending draw to the next player, who may stack another penalty.
    startNextTurn(room)
  } else {
    room.pendingDraw = 0
    startNextTurn(room, skip ? 1 : 0)
  }
  maybeBust(room, player)
  checkSolePlayer(room)
  roomStates.save(room)
  return view(room, player)
}

export function drawCard(roomId: string, playerId: string) {
  const { room, player } = authenticate(roomId, playerId)
  assertTurn(room, player)
  const amount = room.pendingDraw || 1
  for (let i = 0; i < amount; i++) {
    if (!cards.draw(room.id, player.id)) break
  }
  room.pendingDraw = 0
  player.missedTurns = 0
  maybeBust(room, player)
  if (room.status === 'playing') startNextTurn(room)
  checkSolePlayer(room)
  roomStates.save(room)
  return view(room, player)
}

export function sendChat(roomId: string, playerId: string, textValue: string) {
  const { room, player } = authenticate(roomId, playerId)
  const text = textValue.trim()
  if (!text || text.length > 240) throw new GameError('Messages must be between 1 and 240 characters.')
  if (/[<>]/.test(text)) throw new GameError('HTML is not allowed in chat.')
  const recent = room.chat.filter((message) => message.id.startsWith(player.id) && Date.now() - message.sentAt < 4_000)
  if (recent.length >= 4) throw new GameError('Slow down before sending another message.')
  const message: ChatMessage = { id: `${player.id}${randomUUID()}`, playerName: player.name, text, sentAt: Date.now() }
  room.chat.push(message)
  if (room.chat.length > 100) room.chat.splice(0, room.chat.length - 100)
  roomStates.save(room)
  return message
}

export function leaveRoom(roomId: string, playerId: string) {
  const { room, player } = authenticate(roomId, playerId)
  if (player.isHost) {
    endRoom(room)
    return { closed: true }
  }
  if (room.status === 'playing') cards.returnHand(room.id, player.id)
  room.players = room.players.filter((item) => item.id !== player.id)
  if (room.currentPlayerId === player.id && room.status === 'playing') {
    room.currentPlayerId = room.players[0]?.id ?? null
    checkSolePlayer(room)
    if (room.status === 'playing') scheduleTurn(room)
  }
  roomStates.save(room)
  return { closed: false }
}

export function markDisconnected(roomId: string, playerId: string) {
  const { room, player } = authenticate(roomId, playerId)
  player.connected = false
  player.lastSeenAt = Date.now() - DISCONNECT_MS
  player.reconnectUntil = Date.now() + RECONNECT_MS
  roomStates.save(room)
  return view(room, player)
}

export function cleanupExpired() {
  const now = Date.now()
  for (const roomId of roomStates.ids()) {
    const room = roomStates.get(roomId)
    if (!room) continue
    if (room.status === 'lobby' && now >= room.lobbyEndsAt) endRoom(room)
    else if (room.status === 'finished' && room.finishedAt !== null && now - room.finishedAt >= RESULTS_MS) endRoom(room)
    else if (room.status === 'playing') {
      for (const player of room.players) {
        if (player.connected && now - player.lastSeenAt > DISCONNECT_MS) {
          player.connected = false
          player.reconnectUntil = now + RECONNECT_MS
        } else if (!player.connected && player.reconnectUntil !== null && now >= player.reconnectUntil) {
          if (player.isHost) endRoom(room)
          else {
            const wasCurrent = removePlayer(room, player)
            checkSolePlayer(room)
            if (wasCurrent && room.status === 'playing') startNextTurn(room)
          }
        }
      }
      if (roomStates.get(room.id)) roomStates.save(room)
      if (room.status === 'playing' && room.turnEndsAt !== null && now >= room.turnEndsAt) resolveTimeout(room.id)
    }
  }
}

setInterval(cleanupExpired, 1_000).unref()

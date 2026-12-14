import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import { GameError, createRoom, drawCard, getState, joinRoom, leaveRoom, playCard, reconnect, sendChat, startGame } from './game/rooms.js'

type PlayerRequest = { playerId: string }
const app = new Hono()

app.onError((error, context) => {
  if (error instanceof GameError) return context.json({ error: error.message }, error.status as ContentfulStatusCode)
  console.error(error)
  return context.json({ error: 'Something went wrong on the server.' }, 500)
})

async function body<T>(request: Request): Promise<T> {
  try { return await request.json() as T } catch { throw new GameError('Send a valid JSON request.') }
}

function playerFrom(value: PlayerRequest) {
  if (!value?.playerId) throw new GameError('Your player ID is missing.', 401)
  return value
}

app.get('/api/health', (context) => context.json({ ok: true }))

app.post('/api/rooms', async (context) => {
  const input = await body<{ name: string }>(context.req.raw)
  return context.json(createRoom(input.name), 201)
})

app.post('/api/rooms/:roomId/join', async (context) => {
  const input = await body<{ name: string }>(context.req.raw)
  return context.json(joinRoom(context.req.param('roomId'), input.name), 201)
})

app.get('/api/rooms/:roomId', (context) => {
  const roomId = context.req.param('roomId')
  const playerId = context.req.query('playerId') ?? ''
  return context.json(getState(roomId, playerId))
})

app.post('/api/rooms/:roomId/reconnect', async (context) => {
  const auth = playerFrom(await body<PlayerRequest>(context.req.raw))
  return context.json(reconnect(context.req.param('roomId'), auth.playerId))
})

app.post('/api/rooms/:roomId/start', async (context) => {
  const auth = playerFrom(await body<PlayerRequest>(context.req.raw))
  return context.json(startGame(context.req.param('roomId'), auth.playerId))
})

app.post('/api/rooms/:roomId/play', async (context) => {
  const input = await body<PlayerRequest & { cardId: number; color?: string }>(context.req.raw)
  const auth = playerFrom(input)
  if (!Number.isInteger(input.cardId)) throw new GameError('Choose a card from your hand.')
  return context.json(playCard(context.req.param('roomId'), auth.playerId, input.cardId, input.color))
})

app.post('/api/rooms/:roomId/draw', async (context) => {
  const auth = playerFrom(await body<PlayerRequest>(context.req.raw))
  return context.json(drawCard(context.req.param('roomId'), auth.playerId))
})

app.post('/api/rooms/:roomId/chat', async (context) => {
  const input = await body<PlayerRequest & { text: string }>(context.req.raw)
  const auth = playerFrom(input)
  return context.json(sendChat(context.req.param('roomId'), auth.playerId, input.text), 201)
})

app.post('/api/rooms/:roomId/leave', async (context) => {
  const auth = playerFrom(await body<PlayerRequest>(context.req.raw))
  return context.json(leaveRoom(context.req.param('roomId'), auth.playerId))
})

const port = Number(process.env.PORT ?? 3001)
serve({ fetch: app.fetch, port }, (info) => console.log(`UNO server listening on http://localhost:${info.port}`))

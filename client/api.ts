import type { GameView } from '../server/game/types'

export type Session = { roomId: string; playerId: string }

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...options,
    headers: { 'content-type': 'application/json', ...options?.headers },
  })
  const result: unknown = await response.json()
  if (!response.ok) {
    const failure = result as { error?: string }
    throw new Error(failure.error ?? 'Request failed.')
  }
  return result as T
}

const json = (value: object): RequestInit => ({ method: 'POST', body: JSON.stringify(value) })

export const api = {
  create: (name: string) => request<Session>('/api/rooms', json({ name })),
  join: (roomId: string, name: string) => request<Session>(`/api/rooms/${roomId}/join`, json({ name })),
  state: (session: Session) => request<GameView>(`/api/rooms/${session.roomId}?playerId=${encodeURIComponent(session.playerId)}`),
  start: (session: Session) => request<GameView>(`/api/rooms/${session.roomId}/start`, json(session)),
  draw: (session: Session) => request<GameView>(`/api/rooms/${session.roomId}/draw`, json(session)),
  play: (session: Session, cardId: number, color?: string) => request<GameView>(`/api/rooms/${session.roomId}/play`, json({ ...session, cardId, color })),
  chat: (session: Session, text: string) => request(`/api/rooms/${session.roomId}/chat`, json({ ...session, text })),
  leave: (session: Session) => request<{ closed: boolean }>(`/api/rooms/${session.roomId}/leave`, json(session)),
}

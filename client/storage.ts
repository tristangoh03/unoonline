import type { Session } from './api'

const KEY = 'uno-online-session'

export function saveSession(session: Session) {
  localStorage.setItem(KEY, JSON.stringify(session))
}

export function readSession(): Session | null {
  try {
    const value = localStorage.getItem(KEY)
    if (!value) return null
    const saved = JSON.parse(value) as Partial<Session>
    if (typeof saved.roomId !== 'string' || typeof saved.playerId !== 'string') return null
    const session = { roomId: saved.roomId, playerId: saved.playerId }
    saveSession(session)
    return session
  } catch {
    return null
  }
}

export function clearSession() {
  localStorage.removeItem(KEY)
}

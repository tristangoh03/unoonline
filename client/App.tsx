import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, type Session } from './api'
import { PlayingCard } from './components/PlayingCard'
import { clearSession, readSession, saveSession } from './storage'
import type { Color, GameView } from '../server/game/types'

const colors: Color[] = ['red', 'yellow', 'green', 'blue']
const colorNames: Record<Color, string> = { red: 'Red', yellow: 'Yellow', green: 'Green', blue: 'Blue' }

function roomFromPath() {
  const match = window.location.pathname.match(/^\/room\/([a-z0-9]+)$/i)
  return match?.[1].toUpperCase() ?? null
}

function formatTime(milliseconds: number) {
  return `${Math.ceil(Math.max(0, milliseconds) / 1000)}`
}

export function App() {
  const [session, setSession] = useState<Session | null>(readSession)
  const [game, setGame] = useState<GameView | null>(null)
  const [name, setName] = useState('')
  const [roomCode, setRoomCode] = useState(roomFromPath() ?? '')
  const [chatText, setChatText] = useState('')
  const [selectedCard, setSelectedCard] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [clock, setClock] = useState(Date.now())
  const [serverOffset, setServerOffset] = useState(0)
  const invitePath = roomFromPath()

  const finishEntry = (next: Session) => {
    setSession(next)
    saveSession(next)
    window.history.replaceState(null, '', `/room/${next.roomId}`)
    setMessage('')
  }

  const applyGame = (next: GameView) => {
    setServerOffset(next.serverNow - Date.now())
    setGame(next)
  }

  const run = async (action: () => Promise<GameView>) => {
    if (busy) return
    setBusy(true)
    setMessage('')
    try { applyGame(await action()) }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Could not complete that action.') }
    finally { setBusy(false) }
  }

  const refresh = useCallback(async (current: Session) => {
    try {
      applyGame(await api.state(current))
      setMessage((old) => old.startsWith('Unable to reconnect') ? '' : old)
    } catch (error) {
      if (error instanceof Error && /room|reconnect|credentials/i.test(error.message)) {
        setMessage(error.message)
      }
    }
  }, [])

  useEffect(() => {
    if (!session) return
    void refresh(session)
    const poll = window.setInterval(() => void refresh(session), 1_000)
    const tick = window.setInterval(() => setClock(Date.now()), 200)
    return () => { clearInterval(poll); clearInterval(tick) }
  }, [session, refresh])

  const myTurn = game?.status === 'playing' && game.currentPlayerId === game.me.id
  const selected = game?.me.cards.find((card) => card.id === selectedCard)
  const serverClock = clock + serverOffset
  const left = game?.turnEndsAt ? game.turnEndsAt - serverClock : 0
  const winner = game?.winner
  const resultsLeft = game?.resultsEndsAt ? game.resultsEndsAt - serverClock : 0
  const lobbyLeft = game ? Math.max(0, game.lobbyEndsAt - serverClock) : 0
  const currentPlayer = useMemo(() => game?.players.find((player) => player.id === game.currentPlayerId), [game])

  async function createRoom() {
    setBusy(true); setMessage('')
    try { finishEntry(await api.create(name)) }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Could not create a room.') }
    finally { setBusy(false) }
  }

  async function joinRoom() {
    setBusy(true); setMessage('')
    try { finishEntry(await api.join(roomCode, name)) }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Could not join that room.') }
    finally { setBusy(false) }
  }

  async function playSelected(color?: Color) {
    if (!session || selectedCard === null) return
    await run(() => api.play(session, selectedCard, color))
    setSelectedCard(null)
  }

  async function sendChat(event: React.FormEvent) {
    event.preventDefault()
    if (!session || !chatText.trim()) return
    try { await api.chat(session, chatText); setChatText(''); await refresh(session) }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Message could not be sent.') }
  }

  async function leave() {
    if (!session) return
    try { await api.leave(session) } catch { /* A closed room is already left. */ }
    clearSession(); setSession(null); setGame(null)
    window.history.replaceState(null, '', '/')
    setRoomCode('')
  }

  if (session && game) {
    return (
      <main className="app-shell game-shell">
        <header className="topbar">
          <a className="brand" href="/" onClick={(event) => { event.preventDefault(); void leave() }}><span className="brand-dot" />UNO, together</a>
          <div className="room-meta"><span>ROOM {game.roomId}</span><button className="text-button" onClick={() => navigator.clipboard.writeText(`${location.origin}/room/${game.roomId}`)}>Copy invite link</button></div>
          <button className="quiet-button" onClick={() => void leave()}>{game.me.isHost ? 'End session' : 'Leave room'}</button>
        </header>

        {message && <div className="notice" role="status">{message}</div>}

        {game.status === 'lobby' && <section className="lobby-layout">
          <div className="lobby-card">
            <p className="eyebrow">THE TABLE IS OPEN</p>
            <h1>Bring your people.</h1>
            <p className="muted">Share the room link. The game begins when the host is ready.</p>
            <div className="invite-box"><span>{game.roomId}</span><button onClick={() => navigator.clipboard.writeText(`${location.origin}/room/${game.roomId}`)}>Copy link</button></div>
            <div className="lobby-footer"><span>Room closes in {Math.ceil(lobbyLeft / 60_000)} min</span>
              {game.me.isHost && <button className="primary-button" disabled={busy || game.players.length < 2} onClick={() => void run(() => api.start(session))}>Start game <span>↗</span></button>}
            </div>
            {game.players.length < 2 && <p className="hint">Invite at least one other player to start.</p>}
          </div>
          <PlayerList game={game} />
        </section>}

        {game.status === 'playing' && <section className="table-layout">
          <div className="table-main">
            <div className="game-heading"><div><p className="eyebrow">ROUND IN PROGRESS</p><h1>{myTurn ? 'Your move.' : `${currentPlayer?.name ?? 'Someone'} is up.`}</h1></div><div className={`timer ${left < 8_000 ? 'timer-low' : ''}`}><strong>{formatTime(left)}</strong><span>seconds</span></div></div>
            <div className="opponents-row">{game.players.filter((player) => player.id !== game.me.id).map((player) => <div className={`opponent ${game.currentPlayerId === player.id ? 'opponent-active' : ''}`} key={player.id}><div className="avatar">{player.name.slice(0, 1).toUpperCase()}</div><div><strong>{player.name}{player.isHost && <span className="host-tag">HOST</span>}</strong><small>{player.connected ? `${player.cardCount} cards` : 'Reconnecting…'}</small></div><span className="mini-stack">{player.cardCount}</span></div>)}</div>
            <div className="table-center"><div className="table-note"><span className={`color-pip pip-${game.activeColor}`} />{colorNames[game.activeColor]} is in play</div><div className="discard-stack"><PlayingCard card={{ id: 0, ...game.topCard }} disabled /><span className="stack-shadow" /></div>{game.pendingDraw > 0 && <p className="pending-note">Draw {game.pendingDraw} or stack a penalty card</p>}</div>
            <div className="hand-area"><div className="hand-label"><span>Your hand <b>{game.me.cards.length}</b></span><span>{myTurn ? 'Choose a card to play' : 'Waiting for your turn'}</span></div><div className="hand-cards">{game.me.cards.map((card) => <PlayingCard key={card.id} card={card} disabled={!myTurn || busy} selected={selectedCard === card.id} onClick={() => setSelectedCard(selectedCard === card.id ? null : card.id)} />)}</div>
              <div className="action-row"><button className="secondary-button" disabled={!myTurn || busy} onClick={() => void run(() => api.draw(session))}>{game.pendingDraw > 0 ? `Draw ${game.pendingDraw}` : 'Draw a card'}</button>{selected && (selected.face === 'wild' || selected.face === 'wild4') ? <div className="color-picker">{colors.map((color) => <button key={color} aria-label={`Choose ${color}`} className={`color-choice pip-${color}`} onClick={() => void playSelected(color)} />)}</div> : <button className="primary-button" disabled={!myTurn || selectedCard === null || busy} onClick={() => void playSelected()}>Play card <span>↗</span></button>}</div>
            </div>
          </div>
          <ChatPanel game={game} value={chatText} onChange={setChatText} onSubmit={sendChat} />
        </section>}

        {game.status === 'finished' && <section className="result-card"><p className="eyebrow">THAT’S THE GAME</p><div className="winner-mark">✦</div><h1>{winner} takes it.</h1><p className="muted">A new room is ready whenever you are.</p><button className="primary-button" onClick={() => void leave()}>Back to home <span>↗</span></button><small>This room closes in about {Math.max(0, Math.ceil(resultsLeft / 1000))} seconds.</small></section>}

        {game.status === 'closed' && <section className="result-card"><p className="eyebrow">ROOM CLOSED</p><h1>This table has wrapped up.</h1><button className="primary-button" onClick={() => void leave()}>Create a new room <span>↗</span></button></section>}
        <footer className="page-footer">A little friendly competition never hurt.</footer>
      </main>
    )
  }

  return <main className="home-shell">
    <header className="topbar home-topbar"><a className="brand" href="/"><span className="brand-dot" />UNO, together</a><span className="top-note">A small room for a big rivalry</span></header>
    <section className="home-content">
      <div className="intro"><p className="eyebrow">A CLASSIC, A LITTLE CLOSER</p><h1>Good friends.<br/><em>Bad hands.</em></h1><p>Make a room, pass the link, and let the colors do the talking.</p>
        <div className="card-still-life"><PlayingCard card={{ id: 1, color: 'red', face: '7' }} disabled /><PlayingCard card={{ id: 2, color: 'blue', face: 'reverse' }} disabled /><PlayingCard card={{ id: 3, color: null, face: 'wild4' }} disabled /></div>
      </div>
      <div className="entry-card"><p className="eyebrow">PULL UP A CHAIR</p><h2>Let’s play.</h2><label>Your name<input value={name} maxLength={20} onChange={(event) => setName(event.target.value)} placeholder="What should we call you?" /></label>
        {invitePath ? <><label>Room code<input value={roomCode} onChange={(event) => setRoomCode(event.target.value.toUpperCase())} /></label><button className="primary-button full-button" disabled={busy || !name.trim()} onClick={() => void joinRoom()}>Join the room <span>↗</span></button><button className="text-button home-link" onClick={() => { window.history.replaceState(null, '', '/'); setRoomCode('') }}>Start your own room instead</button></> : <><button className="primary-button full-button" disabled={busy || !name.trim()} onClick={() => void createRoom()}>Create a room <span>↗</span></button><div className="or-divider"><span>OR</span></div><label>Have a room code?<div className="join-row"><input value={roomCode} maxLength={8} onChange={(event) => setRoomCode(event.target.value.toUpperCase())} placeholder="e.g. 4A9F2C"/><button className="secondary-button" disabled={busy || !name.trim() || !roomCode.trim()} onClick={() => void joinRoom()}>Join</button></div></label></>}
        {message && <p className="form-error" role="alert">{message}</p>}
        <p className="entry-note">2–4 players · No accounts · Just one more round</p>
      </div>
    </section>
    <footer className="home-footer"><span>Made for the group chat</span><span>✳</span><span>Play nicely. Or don’t.</span></footer>
  </main>
}

function PlayerList({ game }: { game: GameView }) {
  return <aside className="players-card"><p className="eyebrow">AT THIS TABLE</p><div className="player-list">{game.players.map((player, index) => <div className="player-line" key={player.id}><div className={`avatar avatar-${index}`}>{player.name.slice(0, 1).toUpperCase()}</div><div><strong>{player.name}{player.id === game.me.id && <span className="you-tag">YOU</span>}</strong><small>{player.isHost ? 'Host' : 'Player'}</small></div><span className="presence" /></div>)}</div><div className="players-footer">{4 - game.players.length} open {4 - game.players.length === 1 ? 'seat' : 'seats'}</div></aside>
}

function ChatPanel({ game, value, onChange, onSubmit }: { game: GameView; value: string; onChange: (value: string) => void; onSubmit: (event: React.FormEvent) => void }) {
  return <aside className="chat-panel"><div className="chat-head"><div><p className="eyebrow">THE SIDE CHAT</p><strong>Table talk</strong></div><span>LIVE</span></div><div className="messages">{game.chat.map((message) => <div className="chat-message" key={message.id}><strong>{message.playerName}</strong><p>{message.text}</p></div>)}{game.chat.length === 0 && <p className="chat-empty">A little table talk never hurt.</p>}</div><form className="chat-form" onSubmit={onSubmit}><input value={value} maxLength={240} onChange={(event) => onChange(event.target.value)} placeholder="Say something…"/><button aria-label="Send message">↗</button></form></aside>
}

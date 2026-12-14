import Database from 'better-sqlite3'

export const db = new Database(process.env.DB_PATH ?? 'uno.sqlite')
db.pragma('foreign_keys = ON')
db.exec(`CREATE TABLE IF NOT EXISTS cards (
  id INTEGER NOT NULL,
  room_id TEXT NOT NULL,
  color TEXT,
  face TEXT NOT NULL,
  holder_id TEXT,
  PRIMARY KEY (room_id, id)
)`)
db.exec(`CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  lobby_ends_at INTEGER NOT NULL,
  status TEXT NOT NULL,
  current_player_id TEXT,
  direction INTEGER NOT NULL,
  top_card_color TEXT NOT NULL,
  top_card_face TEXT NOT NULL,
  active_color TEXT NOT NULL,
  turn_ends_at INTEGER,
  winner_id TEXT,
  finished_at INTEGER,
  pending_draw INTEGER NOT NULL
)`)
db.exec(`CREATE TABLE IF NOT EXISTS players (
  room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  seat INTEGER NOT NULL,
  name TEXT NOT NULL,
  is_host INTEGER NOT NULL,
  connected INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  reconnect_until INTEGER,
  missed_turns INTEGER NOT NULL,
  PRIMARY KEY (room_id, id)
)`)
db.exec(`CREATE TABLE IF NOT EXISTS chat_messages (
  room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  position INTEGER NOT NULL,
  player_name TEXT NOT NULL,
  text TEXT NOT NULL,
  sent_at INTEGER NOT NULL,
  PRIMARY KEY (room_id, id)
)`)

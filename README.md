# UNO, together

A small private UNO room for two to four people. The frontend and Hono API run locally as separate processes during development.

## Run it locally

Install Node.js 20 or later, then from this folder:

```sh
npm install
npm run dev
```

Open the Vite address shown in the terminal (usually `http://localhost:5173`). The API listens on port 3001 and Vite forwards `/api` requests to it. Use a second browser window to join the room you create.

## Run in Docker

Install Docker and Make, then from this folder run:

```sh
make up
```

Open `http://localhost:9991`. The container runs the Vite frontend and Hono API together; only the web port is exposed to the host. Stop it with `make down`; the SQLite database remains in the `uno-data` Docker volume. To delete the database too, run `docker volume rm uno-data`.

## Project layout

- `client/` contains the React screens, API calls, session storage, and styles.
- `server/game/` contains the room state, deck creation, and rule checks.
- `server/db/` owns the SQLite database file (`uno.sqlite` by default). Separate `cards`, `rooms`, `players`, and `chat_messages` tables store game data in columns.
- `server/index.ts` defines the HTTP API.

## Timer behavior

The server sets one `turnEndsAt` timestamp when a turn begins. That same timestamp is returned to every player. Browsers render the remaining time from that deadline, and the server decides when the turn expires. Polling can make a player receive an update slightly later, so their display can begin at 29 seconds; their turn still ends at the shared deadline.

## Rule choices used for this first version

The spec leaves several choices open. This build uses a 108-card deck, seven cards per player, no immediate play after drawing, +2/+4 stacking, and allows Wild +4 at any time. A number card starts the table. UNO calls and challenges are not part of the game.

Room and card data are saved in `uno.sqlite`, so active rooms survive a server restart. The server checks saved deadlines once per second to handle turns and room expiry. Set `DB_PATH` to choose a different database file. The browser keeps only the room ID and player ID needed to resume its session.

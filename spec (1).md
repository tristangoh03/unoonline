# Multiplayer Online UNO — Game Specification
## 1. What is this project?

I want to build an online UNO game that friends can play together using their browsers. One person creates a room and shares a link with the others. The room can have 2 to 4 players, and there will be any computer bots.

Everyone should be able to see what is happening in the game without refreshing the page. They can see whose turn it is, the current card, the time left, and how many cards each opponent has. Players can only see the actual cards in their own hand.

The game will also have a simple group chat. Everything is temporary, meaning  after a match ends, players see the winner for one minute, then the session and chat are deleted. Anyone wanting to play again must create a new room.

## 2. How someone plays the game

1. A player opens the website and chooses 'Create Room'. That player becomes the host.
2. The host shares the room link with friends. The room accepts up to four players in total, including the host.
3. The host waits for at least one other player and clicks 'Start Game'. Only the host can do this.
4. The game shuffles the deck and gives each player their starting cards.
5. Players take turns playing a matching card or drawing a card. Everyone sees the board update automatically.
6. When someone plays their last card, they win. A player can also win if everyone else has been eliminated.
7. The winner is shown for 60 seconds. The room is then deleted, and the old link can no longer be used.

Note: If the host does not start within 10 minutes of creating the room, the room closes automatically.

## 3. Rules for this version of UNO

These are the rules I specifically want in the project.

- Players: Minimum 2, maximum 4. No bots.
- Deck: Shuffle the cards before the game starts.
- Used cards: Put each played card back into a random position in the draw deck. Keep its value and color displayed on the board until the next card is played.
- Bust: If someone has more than 30 cards (31 or more), they are out of the game. Their cards go back into the shuffled deck.
- UNO button: Not needed, even if a player has one card left.
- Turn time: Each player has 30 seconds to make a move.
- Missed turns: A player who misses two of their own turns in a row is removed. A player who misses one turn will pick up a card automatically.
- Winning: Play the final card, or be the only player left.
- Playing again: Create a new room. There is no replay inside the previous room.

### What happens when a player runs out of time?

If someone does nothing for 30 seconds, the server automatically draws one card for them (if a card is available) and moves to the next player. That counts as one missed turn. If the same player misses their next turn as well, they are eliminated and their hand goes back into the draw deck.

If they make a proper move between those missed turns, their missed-turn count goes back to zero.

### How the unusual card recycling rule works

Normally, UNO keeps played cards in a discard pile. My version is different.

For example, if I play a Red 5, the board still shows Red 5, but the Red 5 card itself is immediately mixed into the draw deck. Another player could draw that exact card later. We need to keep track of the last played card's appearance separately, so the game does not accidentally create duplicate cards.

### Other card rules to confirm

I have not chosen every detail of normal UNO yet. For the first version, I suggest:

- Start with a standard 108-card deck and 7 cards per player. Use a number coloured card as the first card shown on the table.
- Match the current color or number/symbol, or play a Wild card.
- Skip misses the next player's turn. Reverse changes the direction (with 2 players, it acts like Skip).
- +2 makes the next player draw 2 and skip. +4 makes them draw 4 and skip.
- Allow stacking +2 and +4 cards.
- A Wild card requires the player to choose a color.
- A player draws one card and ends their turn, even if it can be played. This is a suggested house rule, not confirmed.
- Wild +4 can be played at any time. No challenge feature in the first version.
- If a player wins by playing a special card, the win ends the game immediately.

These are suggestions, not requirements I already decided. Confirm them before implementing the rules.

## 4. Rooms, hosts, and leaving

- Only the host can start the game. Starting with just one player is not allowed.
- Once the game starts, new players cannot join, even if a slot becomes free.
- If a fifth person tries to join a full room, they see a message saying the room is full.
- The host has 10 minutes from room creation to start. The room closes if that deadline passes.
- If the host clicks Leave or End Session, everyone is kicked out and the room closes straight away. There is no winner in that case.
- If a normal player leaves, their cards return to the deck. The other players carry on as long as at least two remain.
- If only one player is left after someone leaves or is eliminated, that player wins.
- A finished, expired, or deleted room cannot be joined again.

## 5. Internet problems and reconnecting

A player should not lose their place just because their internet briefly drops.

- Give disconnected players a 30 second chance to reconnect after the server notices they are gone.
- If they return in time, they keep their existing hand and player identity.
- If they do not return, remove them and return their cards to the deck.
- If the disconnected player is the host and does not return, close the room for everyone.
- The 30 second turn timer keeps running during an internet problem. Disconnecting does not pause a match.

Because we are planning to use short polling, the server may take a few seconds to notice that someone has stopped responding. As a starting point, it will treat about 10 seconds without contact as a disconnection, then begin the 30-second reconnect period. This detection rule is a proposed technical choice.

## 6. What players will see

Home page: Create a room or join using a link.

Waiting room: Show the room link, the list of joined players, who the host is, how much time is left to start, and the Start button for the host.

Game page: Show the card on the table, current color, whose turn it is, 30-second countdown, the player's own cards, opponents' card counts, and a group chat.

Results page: Show the winner and a one-minute countdown before the room closes.

Closed-room page: Explain that the room has ended or expired and provide a button to create a new one.

The game should work on a laptop or phone, and card colors should also have readable text labels.

## 7. Chat

Every room has its own live text chat. Players should see new messages automatically without refreshing the page.

For the first version, chat will be text only. Messages should be reasonably short, and the server should reject spam or unsafe content such as HTML scripts. Other rooms must not be able to read the chat. Chat messages disappear when their session is deleted.

## 8. How we plan to build it

| Part | Choice | What it does |
|---|---|---|
| Frontend | React + TypeScript | Shows the website, cards, players, chat, and timers. |
| Backend | Hono + Node.js | Checks every move, decides turns, and runs the game. |
| Updates | Short polling | Each browser regularly asks the server for the latest game and chat updates. |
| Database | SQLite file with `cards`, `rooms`, `players`, and `chat_messages` tables | Stores game data in separate tables and columns. |

### Why the server is in charge

Players' browsers will ask to play a card, draw a card, or send a message. The server checks if the request is allowed, updates the game, and gives everyone the latest information.

The server also decides when the 30-second turn is over. The browser only shows the countdown; it cannot choose or change the time.

This stops problems such as two people playing on the same turn or somebody changing their cards in the browser.

### How short polling works

While a player is inside a room, their browser will:

- Ask for the latest game information about once per second.
- Ask for new chat messages about once every two seconds.
- Send a normal request straight away when they play, draw, join, leave, or send a message.

This is simpler to build than WebSockets. The trade-off is that updates can be slightly delayed. We can change to WebSockets later if needed, without changing the game's rules.

### How the data is stored

SQLite will have a `cards` table with one row for each physical card in each room's deck. Each row will include:

- A unique card ID, so two cards with the same color and value are still distinct physical cards.
- The room ID, to keep cards from different rooms separate.
- The card's color and value.
- Whether the card is taken, and the player ID holding it when it is.

A card that is not taken is in the draw deck. When a player draws a card, its row is marked as taken and assigned to that player's ID. When a player plays or returns a card, it is marked as not taken and its holder is cleared. The displayed top card is stored in the room's state record, since the physical card returns to the draw deck under this game's recycling rule.

The `rooms` table stores each room's status, turn, top card, and deadlines. The `players` and `chat_messages` tables store their respective records, and `cards` keeps one row per physical card. The database file is `uno.sqlite` by default and can be changed with `DB_PATH`. The API must only send each player their own cards and the other players' card counts. The server checks saved deadlines once per second, including after a restart. Rooms and related records are deleted after the host closes them or the post-game result period ends.

## 9. Problems we need to test

- Two people try to join the fourth slot at once: only one gets in, and the room never has five players.
- Someone clicks Play twice: only one card is played.
- Someone tries to play during another person's turn: the server rejects the move.
- A player reaches exactly 30 cards: they stay in the game.
- A player gets their 31st card: they are eliminated, and their cards return to the deck.
- Someone misses two consecutive turns: they are eliminated.
- Someone refreshes the browser: they reconnect to their existing player, not a new slot.
- A normal player disconnects and returns in time: their cards and place are kept.
- The host leaves the game: everyone's session ends.
- The host never starts within 10 minutes: the room expires.
- Someone finishes their cards: the winner screen shows for one minute before deletion.
- Players try an old room link: the page says the session no longer exists.
- A played card is recycled and drawn again: no duplicate physical cards are created.
- Someone in another room tries to read the chat: access is refused.

## 10. What is not included

No bots, public matchmaking, accounts, ranking system, saved match history, voice chat, UNO button, or restarting a finished room. The priority is to make a small private multiplayer game work reliably.

## 11. Things to decide before coding the rules

The main requirements above are decided. These points still need a final choice:

1. Is the standard 108-card deck with 7 starting cards correct?
2. When drawing a playable card, may a player play it immediately, or must their turn end?
3. Do we allow +2/+4 stacking, or keep stacking disabled?
4. Should Wild +4 follow the normal color restriction, or be allowed at any time?



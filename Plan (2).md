# Multiplayer Online UNO
## 1. What are we trying to build?

We are making a simple UNO website for friends. A player creates a room and shares a link. Between two and four people join, the host starts the game, and everyone plays in their browser.

The game has a 30-second turn timer, a chat, and a few special rules such as recycling played cards into the deck and eliminating someone who goes over 30 cards. A player who misses two turns in a row is also removed. If someone disconnects briefly, they can reconnect within 30 seconds after the server detects it.

The match is temporary. The winner is shown for one minute and then the session is deleted. If people want another match, they make a new room.

## 2. Overall approach

I would build the game rules first, before worrying about making the website look good. If the deck, turns, and winning rules are correct on their own, it will be easier to connect them to multiple browsers later.

After that, I would add the room system and the backend API, then make the React pages. SQLite stores physical cards, rooms, players, and chat in separate tables. Once two people can complete a game, I would add automatic timers, AFK removal, reconnection, chat, and session cleanup. Testing and deployment come last.

The main idea is that the server controls everything important. React shows the game and sends player actions, but Hono decides whether the actions are valid.


Player's browser (React)
    |
    | Play a card / draw / join / chat
    v
Backend (Hono)
    |
    | Check the rules and update the game
    v
SQLite database file (`cards`, `rooms`, `players`, and `chat_messages` tables)
    |
    | Physical cards and their current holders
    v
React asks for updates regularly (short polling)


React will ask for game updates about once a second and chat updates about every two seconds. This is called short polling. It is simpler to set up than WebSockets and should be enough to test a four-player game, even though updates will not be completely instant.

## 3. Build it in smaller steps

The task files contain the detailed coding instructions. I will work through them in this order:

**1. Set up the project (Tasks 01-04)**

Task 1 — Set up React, Hono, TypeScript, and the project folders. Ready when both frontend and backend start locally.

Task 2 — Set up a persistent SQLite database with unique card IDs and holder tracking, plus a room-state record. Ready when cards can be assigned and returned without duplicates, and rooms survive a server restart.

Task 3 — Make the deck, shuffle cards, and recycle used cards. Ready when cards are not lost or duplicated.

Task 4 - Implement turns, valid moves, special cards, busting, and winning. Ready when the game works in tests without a website.


**2. Create a working two-player game (Tasks 05-08)**

Task 05 — Create rooms, invite links, host permissions, and lobby limits. Ready when two to four people can join and only the host can start.

Task 06 — Connect game actions to Hono and add short polling. Ready when two clients receive the latest game state without refreshing.

Task 07 — Build the React home page and waiting room. Ready when players can create or join a room and see the lobby.

Task 08 — Build the UNO board, hand, opponents, and turn display. Ready when two people can play in separate browser windows.

**3. Add timers and connection handling (Tasks 09-10)**
Task 09 — Add the server-controlled turn timer and AFK rules. Ready when a timeout advances the turn and two missed turns eliminate a player.
Task 10 — Handle disconnections, reconnections, and players leaving. **Ready when:** players reconnect with their cards or are removed after the grace period.


**4. Finish temporary session features (Tasks 11-12)**

Task 11 — Add temporary room chat. **Ready when:** players receive room messages and other rooms cannot read them.

Task 12 — Handle winners, host exits, and session deletion. Ready when the winner remains visible for 60 seconds, then all room data is deleted.


**5. Test and deploy (Tasks 13-15)**
Task 13 — Test the backend and difficult edge cases. Ready when invalid and repeated requests do not break the game rules.

Task 14 — Test complete matches in several browsers. Ready when two-, three-, and four-player matches work correctly.

Task 15 — Put the game online and write setup instructions. Ready when friends can join through the link on separate devices.

I will complete these tasks in order to avoid mixing game-rule changes with UI work. Getting a working two-player game first is the main priority.



## 4. Main milestones

### Milestone 1 — The game logic works (Tasks 01–04)
Make the deck and rules work by themselves. Test drawing cards, valid and invalid moves, Skip/Reverse/+2/+4/Wild, and the rule that 31 cards means busting. Check that recycled cards do not create duplicates.

Goal: The game behaves correctly, even before it has a proper screen.

### Milestone 2 — Two people can play online locally (Tasks 05–08)
Add room creation, a shareable link, host-only start, and a React game screen. Open two browser windows, join the same room, and play cards. Check that each player sees the other player's card count but not their hand.

Goal: A basic full match can be played with two people using the same backend.

### Milestone 3 — Add timers and player removal (Tasks 09–10)
Add the 30-second timer controlled by the server, removal after two missed personal turns, and 30-second reconnection. If someone leaves, return their cards to the deck. If the host leaves or cannot reconnect, close the room.

Goal: A player going AFK or losing internet will not freeze the game.

### Milestone 4 — Finish the session features (Tasks 11–12)
Add chat, the 10-minute lobby expiry, the one-minute winner screen, and deletion of room data. Make sure a finished session cannot be reused.

Goal: Players can create a room, finish a game, and leave without old rooms or messages staying around.

### Milestone 5 — Test and deploy (Tasks 13–15)

Test the whole flow with two, three, and four browsers. Try awkward situations such as simultaneous joins, double clicks, disconnected players, and expired links. Fix the problems and then deploy the frontend and one running Hono backend.

Goal: Friends can open the link on different devices and play a complete match.

## 5. How I will work through each task
For each task, I will:

1. Read the task file and see which part of the spec it covers.
2. Work on one small feature at a time, rather than building the whole task in one go.
3. Run the code and test the normal case first.
4. Test what happens when someone does something wrong, such as playing out of turn.
5. Fix any problems before moving to the next task.
6. Only mark a task finished when I can show that it works.

The task files contain the more detailed coding steps, expected behavior, and tests. This plan is only meant to show the overall order and approach.


## 6. Things to be careful about

**Two players acting at the same time.** The server must check whose turn it is. It should not accept two moves just because requests arrive close together.

**Card recycling.** The card shown on the table is only a record of the last card played. The actual card goes back into the draw deck. We need to avoid duplicates.

**Timers.** The server decides when a turn ends. A timer shown in React is only for the player to see.

**Disconnecting.** With short polling, the server does not know instantly that someone has disconnected. We will first detect missed contact, then give the player 30 seconds to come back.

**Keeping hands private.** The backend tracks card holders in the cards table, but each browser should receive only its own hand and the other players' card counts.

**Ending a room.** Host exit ends the session for everybody immediately. A normal win keeps the winner visible for one minute before deleting all room data.

**Persistent state.** SQLite stores cards, room state, and timer deadlines in a database file. The server checks saved deadlines once per second. We will use one backend instance rather than several independent copies.

## 7. What I need to decide before starting

The specification lists the few game rules that still need confirmation, especially whether drawn cards can be played immediately, whether +2/+4 can stack, and how Wild +4 works.

Once I make those choices, I will update the affected task files so they all follow the same rules. Then I can start with Task 1, followed by the deck and game logic.

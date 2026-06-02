# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Kód Vesmíru** (Code Universe) is a real-time multiplayer educational web game for teaching Czech keyboard special character input (`€ @ $ # \ | ° § ~`). Students repair a spaceship by typing correct characters while a teacher monitors progress via a host dashboard.

## Commands

- **Start server:** `npm start` (runs `node server.js` on port 3001, configurable via `PORT` env var)
- No build step, test suite, or linter is configured.

## Architecture

Two-file monolithic app: `server.js` (Express + Socket.io backend) and `public/index.html` (full SPA frontend with embedded CSS/JS).

### Backend (`server.js`)

Express serves static files from `public/`. Socket.io manages all game state in-memory with a simple state machine:

```
[lobby] ──start──> [countdown] ──(3s)──> [playing] ──reset──> [lobby]
```

Server state holds `status`, `players` map, `leaderboard`, and `finishRank`. Scoring: `adjusted = time + hints * 20`, with four rating tiers.

### Frontend (`public/index.html`)

Single HTML file with 6 screen divs toggled by visibility. Role determined by `?host=true` URL parameter (teacher) vs no param (student). Features Canvas starfield animation, SVG spaceship with 9 damage indicators, and Socket.io for real-time sync.

### Socket.io Event Flow

- **Client → Server:** `join(name)`, `start()`, `progress({systemsDone})`, `submit_score({name, time, hints})`, `reset()`
- **Server → Clients:** `state`, `players`, `countdown_start/tick`, `game_start`, `player_progress`, `player_finished_event`, `leaderboard`, `game_reset`

### Key Frontend State

`CHALLENGES` array defines 9 special characters with hints (Czech keyboard shortcuts) and narrative text. `SYS_POS` maps challenges to SVG coordinates on the ship diagram.

## Conventions

- All UI text is in Czech.
- No external CSS/JS libraries beyond Express and Socket.io.
- Anti-cheat: copy/paste and Ctrl shortcuts are blocked for students.
- Server binds to `0.0.0.0` and prints local network IPs on startup for classroom access.

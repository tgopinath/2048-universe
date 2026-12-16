# 2048 UNIVERSE — Merge. Compete. Conquer.

A neon cyberpunk number-merge platform. One codebase ships as a **website / installable PWA**, a native **Android** app and a native **iOS** app (Capacitor). Single-player runs fully offline; online features use Supabase.

## Run it

```bash
npm install
npm run dev          # http://localhost:3048
npm test             # engine tests (vitest)
npm run build        # static export → out/
```

### Android
```bash
npm run android      # builds web, syncs, assembles android/app/build/outputs/apk/debug/app-debug.apk
```
Uses Android Studio's bundled JDK and `maven-mirror.gradle` (Maven Central is blocked on the office network).

### iOS
```bash
npm run ios          # builds web, syncs (CocoaPods), builds for the simulator
open ios/App/App.xcworkspace   # to run on a device / archive for TestFlight (set your signing team)
```
iOS uses **CocoaPods**, not Swift Package Manager: SPM needs Capacitor's prebuilt binaries from GitHub releases, which this network blocks. CocoaPods builds Capacitor from the sources in `node_modules`. CocoaPods is installed per-user at `~/.gem/ruby/2.6.0/bin`.

## Architecture

```
src/engine/        Pure TypeScript game engine — no DOM. Shared by UI, AI and server.
  engine.ts        moves, merges, special tiles, gravity, reverse, spawning, game over, replay()
  rng.ts           seeded mulberry32 — every game reproducible from (seed, rules, moves)
  ai.ts            expectimax AI: hints, 4 AI rivals, coached game
  modes.ts         Classic, Time Attack, Survival, Daily, 100-level campaign generator
  record.ts        move encoding, challenge links, custom board links
src/lib/           store (local saves), progression (XP, achievements, missions, season),
                   sound (WebAudio synth), platform (haptics/share), backend (Supabase)
src/components/    Board, GameScreen, OnlineMatch, Tutorial, Shell, Charts, UI kit
src/app/           routes: / play campaign game battle challenge friends rankings tournaments
                   achievements stats profile settings replay editor academy admin u
supabase/          migrations (schema + RLS + RPCs) and the submit-game edge function
```

### What works offline (no backend)
Classic · Board sizes 3×3 to 8×8 (`/play/sizes/`, unranked) · Time Attack (30s/1m/2m/5m) · Survival · Daily Challenge (same board worldwide, 3 attempts) · 100-level campaign in 10 worlds with 9 mechanics and boss boards · interactive tutorials · AI rivals (Rookie → Legend) · Ghost runs · Replays · Hints/Undo · Friend Challenge links (WhatsApp) · Custom board editor · Training Academy · XP, levels, 37 achievements, cosmetics, daily missions, login rewards, monthly season pass · Analytics, 2048 Wrapped, share cards, public stats links · sound, music, haptics.

### What needs the backend
Accounts, global/country/friends/clan/mode leaderboards, quick match (1v1, 2v2), private rooms, spectating, friends & clans, tournaments, admin console. Without Supabase configured these screens say so plainly — there are no fake players or rankings.

## Connecting Supabase
1. Create a project, then run `supabase/migrations/0001_init.sql`.
2. `npm run sync-engine` (copies the engine into the edge function), then `supabase functions deploy submit-game`.
3. Enable Email OTP and Anonymous sign-in in Auth settings.
4. Put `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local` (see `.env.example`), rebuild.
5. Make yourself admin: `update users set role = 'admin' where id = '<your auth uid>';`

### Anti-cheat
The client sends only `(mode, seed, moves, duration)`. `submit-game` rebuilds the rules server-side, replays every move with the same engine, rejects moves that don't replay, impossible speeds (>12 moves/s), over-limit runs, duplicate submissions (unique moves hash) and extra daily attempts, and logs each to `reports` for the admin console. Clients cannot write sessions, scores, XP or ratings (RLS + a profile trigger).

### Multiplayer
Matchmaking pairs by rating (window widens with wait time, `SKIP LOCKED` makes it race-free). All players get the same seed and a server-set start time; live boards stream over Realtime broadcast, presence tracks disconnects, moves are kept locally for reconnects, and `close_match` settles DNFs and Elo after the deadline.

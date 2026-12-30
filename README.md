# Tidepeek

**Status: Finished (v1.1, December 2026).** Playable on desktop and phones, installable, plays offline.

A memory game in a sunny tide pool. Flip sand-dollar cards two at a time to find matching pairs of sea creatures: crabs, starfish, octopuses, pufferfish, seahorses and more, fifteen in all. Clear each pool in as few moves as you can. In the tidal pools, every few misses the tide swaps two hidden cards, so what you remember can drift away.

**Play:** https://tidepeek.vercel.app · also in the [Foundry Arcade](https://foundry-arcade.vercel.app)

![Tidepeek: a half-cleared pool with crabs, turtles and fish matched](docs/screenshot.png)

## How to play

- Tap or click a card to flip it, then flip a second one. A match stays face up, and a miss flips back after a moment (or straight away when you flip the next card).
- Each pair you turn over is one move. Fewer moves earn more stars. The targets are shown in the top bar and on the end screen.
- **Helpers**: match a creature with a gold card and it helps you once, when you choose. The octopus peeks at a card and its neighbours (one move). The crab fetches the match for a card you turn over. The turtle holds back the next three tide swaps. The whale shows every hidden card for a moment (one move). Each pool has its own one to four helpers.
- **8 pools**: Shallows, Sandbar, Kelp Corner and Coral Shelf (6 to 12 pairs), then the tidal pools Low Tide, Rip Current, Moon Pool and Deep Reef (up to 15 pairs). Each pool opens when you clear the one before. Your stars and best moves are saved for each pool.
- Keyboard: arrows or WASD move the cursor, Space or Enter flips, 1 to 4 call a helper, Esc goes to the menu. Enter starts the next pool on the end screen.

## Run it locally

```
npm install
npm run dev        # http://127.0.0.1:5471
npm test
npm run build      # base "/"
BASE_PATH=/play/tidepeek/ npm run build   # or: npx vite build --base=/play/tidepeek/
```

On Git Bash for Windows, set `MSYS_NO_PATHCONV=1` before passing `BASE_PATH`. When previewing a base-path build, pass the same `BASE_PATH` to `vite preview`.

## How it works

Vite and TypeScript with no runtime dependencies. The cards are real buttons with a CSS 3D flip, so the game works with a mouse, touch and the keyboard. `src/engine.ts` holds the rules apart from the page: dealing, matching, misses, the tide swap (it only swaps two face-down cards of different kinds) and stars. `src/creatures.ts` draws the fifteen creatures as small SVGs. On tall phone screens, wide pools are laid out tall so the cards stay big. All music and sound effects are synthesised in code with Web Audio (`src/audio.ts`): an original steel-pan style tune, and match chimes that climb with a streak. `build/pwa-plugin.ts` writes a service worker that precaches the build relative to its own scope.

## Verification

- `npm test` (12 tests): every pool is dealt in exact pairs, matches stay up and misses turn back, a third flip turns a showing miss back, face-up cards ignore flips, the tide swaps after the right number of misses and keeps the deck in pairs, the move targets, and what each helper does and costs. A player with perfect memory clears every pool on three seeds.
- Headless Chromium (Playwright), on v1.0: how-to, menu, the pools list, Shallows solved through real clicks with a miss and three stars, the end screen (Space can't press a button by accident, Enter starts the next pool), keyboard flipping, a tide swap in Low Tide, Deep Reef fitting at 1280×720, 390×844 and 844×390, and saved stars and best moves after reload. No console errors.
- A separate AI agent play-tested the live site in a browser (all 8 pools' layouts, tide swaps, keyboard, rapid clicking, saving) and found no blocking bugs. Its polish notes are fixed in v1.1: banners moved below the cards so they never cover the top row, clearer tide message with a stronger ripple, the end screen only says "Perfect memory!" with no misses, and the urchin and anemone recoloured so they no longer look like the jellyfish.
- Not tested: real phones and how the music sounds on phone speakers.

## Known limitations

- Stars and best moves are stored per device (localStorage). There's no online leaderboard.
- The move targets on narrow phones only appear on the end screen.

## Story

Part of Foundry's Arcade Classics set: quick, original takes on well-known genres for the Foundry Arcade, a hub of browser games aimed at roughly 11 to 13 year olds. Memory card matching is a familiar idea. Tidepeek's own pieces are the tide pool, the sand-dollar cards, the fifteen hand-drawn creatures and the tide that swaps cards.

## AI assistance and Zach's role

Claude Code (Anthropic) wrote the code, art, synthesised audio and tests. Zach Shirley chose to build a quick set of original genre games for his arcade, set the rules for originality and publication, and owns the project.

## Attribution

- No third-party assets. Fonts come from the visitor's own system.

## License

All rights reserved; source is public to read.

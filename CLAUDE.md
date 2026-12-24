# Phasekeeper

Phase 10 score tracker. React + TypeScript + Vite, one Cloudflare Worker with static assets and D1. Public repo: no passcode, no personal details, no player photos in it. Read docs/progress.md first: it holds the owner's decisions.

- `src/rules/`: pure rules. `compute(game)` in engine.ts recalculates everything from the rounds; never store a total or a phase.
- `src/rules/moments.ts` says what gets a show or a sound; `src/ui/party.tsx` and `src/ui/sound.ts` do them.
- `src/data/`: store.ts (memory, written through to IndexedDB), live.ts (the game on the table, undo), sync.ts (newest edit wins).
- `src/ui/`: Tile.tsx and Table.tsx are the game screen. table.css sizes everything by the tile (cqw/cqh).
- `worker/index.ts`: may export only the default handler (and types). Cloudflare refuses any other export, and the unit tests do not notice.
- The phase number and what it needs stay visible in every tile state. After changing the tile, run tools/layout.mjs and tools/e2e.mjs.
- docs/mockup/ is the approved mockup, kept for reference.

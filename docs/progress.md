# Phasekeeper progress

Status (2026-12-23): plan and mockup approved by the owner; building.

## Owner decisions
- The repo starts empty; the first commit is ours.
- Heavy Lotus inspiration: tiles fill the screen on black, one small center button.
- The center button is the game menu (new game, undo, settings). It does not end the round.
- Swipe a player's tile to show its actions. (An earlier idea, a center "End round" button, was withdrawn.)
- "Phase" button = laying down a complete phase, once per round. Nobody scores; it is noted, and the player gets the next phase when the next round starts.
- "Go out" button = playing or discarding the last card. The first player to tap it ends the round at once and all other players score their hands.
- Scoring: each player swipes through a hand showing all the Phase 10 cards and taps the ones still held; the app adds them up.
- One device per game; phones do not join a game on the tablet.
- The game scales to a phone or a tablet of any size.
- Random phases are customizable to the household's liking (which kinds to include, edit or reroll single phases, save favorites).
- The phase number and the cards it needs are the highlight of the tile; points are small. A player must know at a glance what to do this round.
- Skips: after "Play a skip", the whole square of each other player is the target. The skipped tile gets a giant circle with a slash, tapped to clear on that player's turn.
- History like Lotus: points per round per player, skips, and a list of all games.
- The number of phases played is a new-game setting.

## Confirmed 2026-12-23 ("go, both skip rules are right")
- A player who already has an uncleared skip cannot be skipped again until it is cleared.
- An uncleared skip stays on the tile into the next round.
- Tapping "Go out" also marks that player as phased (you cannot go out without laying down). "Phased" can still be corrected while scoring.

## Next
- Owner: Cloudflare setup steps in README.md, then try it on the real tablet.
- Not tried on a real device: swiping a hand of cards on the sideways tiles (phones held upright, 3 to 6 players) in iOS Safari, keeping the screen awake, installing.

## Decided while building
- A tie replay involves only the tied players, on the last phase; their totals keep adding up.
- "Points for going out", "miss your phase and move on", "lowest score wins" and two skip limits are settings. Free-text rules cover the rest.
- Hand fixes are stored as differences, so they survive edits to earlier rounds. They can move a player up to the last phase but cannot finish it; "Finish game now" in the menu can.
- "End round, nobody out" in the menu covers a deck that runs out.
- Random phases are picked from a table of simulated deals (tools/difficulty.ts): average draws to complete each of 495 phases. Easy, normal and hard are ranges of that number.
- Sync keeps the newest edit of each profile, game or preset. A game is meant to be played on one device at a time.

## Log
- Mockup built and driven with simulated touch in Chromium at seven sizes (scripts were scratch-only). Fresh-eyes review: 2 findings; 1 fixed (no way back from phone scoring), 1 not reproduced (arrow over "Phase out"). Not tried on a real iPad or Android device.
- Phase and Go out split into two buttons; compact layout for short tiles. Size sweep: 16 window sizes (320x568 to 1366x1024, both ways up), 2 to 6 players, play/actions/waiting/scoring. Changes after the first review were checked by these runs, not by a second review. Smallest phones (320 px) remain tight in a few states.
- Phase-first tile, whole-tile skip targets, slashed circle, history and all-games screens, phase count 1 to 10 and a winner message added to the mockup. 280 layout checks (14 window sizes, 2 to 6 players, all 10 official phases, before and after laying down): 0 problems. Earlier size-sweep figures are for the older layout.
- Second fresh-eyes review (script only): 1 finding, fixed (Undo while choosing a skip now only cancels the choice). Own testing found 1 more, fixed (a tied leader's full-screen panel opened behind the other tiles on phones). These fixes were tested, not re-reviewed.
- App built. 59 unit tests; 19 deliberate breaks of rules, sync and server code, each caught by its named test. tools/e2e.mjs: 44 checks passed. tools/layout.mjs: official phases have no problems at any size; long random phases are tight on 320 px phones.

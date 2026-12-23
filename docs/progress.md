# Phasekeeper progress

Status (2026-12-23): live on Cloudflare and in use by the owner.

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
- Owner: works on their phone and tablet, players sync between them (owner's report, 2026-12-23). To confirm on the tablet: the smoother swiping and card scrolling, and the turning round card.
- Not tried on a real device: swiping a hand of cards on the sideways tiles (phones held upright, 3 to 6 players) in iOS Safari, keeping the screen awake, installing.

## Decided while building
- A tie replay involves only the tied players, on the last phase; their totals keep adding up.
- "Points for going out", "miss your phase and move on", "lowest score wins" and two skip limits are settings. Free-text rules cover the rest.
- Hand fixes are stored as differences, so they survive edits to earlier rounds. They can move a player up to the last phase but cannot finish it; "Finish game now" in the menu can.
- "End round, nobody out" in the menu covers a deck that runs out.
- Random phases are picked from a table of simulated deals (tools/difficulty.ts): average draws to complete each of 495 phases. Easy, normal and hard are ranges of that number.
- Sync keeps the newest edit of each profile, game or preset, going by the devices' own clocks. One exception: if a game was changed on two devices since they last synced, the copy with more finished rounds wins. Two devices sending the same game within the same moment can still overwrite each other; a game is meant to be played on one device at a time.
- With "lowest score wins", players tied for lowest replay the last phase even if they had not reached it.
- "Miss your phase and move on" is off during a tie replay, or everyone would finish at once.
- Undo steps back through table actions, not card taps ("Take back" does those). Undoing "Go out" returns to play and drops the hands counted since.
- Several players can have their actions open at once. Choosing a skip closes them all, so every whole square is a target.

## Log
- Mockup built and driven with simulated touch in Chromium at seven sizes (scripts were scratch-only). Fresh-eyes review: 2 findings; 1 fixed (no way back from phone scoring), 1 not reproduced (arrow over "Phase out"). Not tried on a real iPad or Android device.
- Phase and Go out split into two buttons; compact layout for short tiles. Size sweep: 16 window sizes (320x568 to 1366x1024, both ways up), 2 to 6 players, play/actions/waiting/scoring. Changes after the first review were checked by these runs, not by a second review. Smallest phones (320 px) remain tight in a few states.
- Phase-first tile, whole-tile skip targets, slashed circle, history and all-games screens, phase count 1 to 10 and a winner message added to the mockup. 280 layout checks (14 window sizes, 2 to 6 players, all 10 official phases, before and after laying down): 0 problems. Earlier size-sweep figures are for the older layout.
- Second fresh-eyes review (script only): 1 finding, fixed (Undo while choosing a skip now only cancels the choice). Own testing found 1 more, fixed (a tied leader's full-screen panel opened behind the other tiles on phones). These fixes were tested, not re-reviewed.
- App built. 59 unit tests; 19 deliberate breaks of rules, sync and server code, each caught by its named test. tools/e2e.mjs: 44 checks passed. tools/layout.mjs: official phases have no problems at any size; long random phases are tight on 320 px phones.
- Review 1 (rules, sync, server): 8 findings. Fixed: a stale device could overwrite newer rounds; old games lacked newer rule settings. The rest are decisions listed above, accepted limits, or for the owner to check at setup (wrangler writing database_id).
- Review 2 (screens): 18 findings. Fixed 11: undo wiping cards others were counting, Edit round leaving "Phased" on, finishing mid-scoring without a warning, one player's swipe closing another's, Random tapped twice dropping locks, saved names replaced without asking or refused silently, typed numbers without a backspace, the round button's label after a win, the winner screen after an undo, "-1 phases". One was a wrong comment. Left as they are: 6 (typing replaces tapped cards; the unsaved-list tab does nothing; a seventh player is saved but not seated; closing a dialog drops its edits; a synced change under an open dialog; the Official tab resets the count to 10).
- Review 3 (the fixes): 6 findings, one comment corrected. The rest are the same-moment limit above, intended behavior, or data from before the first release.
- Final run: 63 unit tests; 26 deliberate breaks, each caught by its named test; tools/e2e.mjs 53 passed; tools/layout.mjs 22 of 1920 layouts tight, all with long random phases.
- After the first real use (owner, 2026-12-23): the card count was black on black on yellow cards (the badge had no text color of its own); swiping and scrolling felt slow; the round card was off center. Now: the leader glow fades by opacity (since made still, see below) instead of animating its shadow, which had redrawn the tile on every frame (redraws in a CPU-slowed Chromium: idle 244 to 0, swiping 570 to 40, scrolling the hand 572 to 2); swipes start without a jump and a flick counts (from 0.25 px/ms and 20 px; at 0.35 an ordinary flick only just counted); the round card hangs on the seam between the sides and turns once a minute.
- Found on the way: closing or reloading the app right after a tap could lose that tap (78 of 80 quick reloads in Chromium, 0 of 80 once each save commits at once). An earlier 25-reload test with scripted clicks had missed it and it was put down to the test's timing.
- Review 4 (these changes): no app defects; added a centering check on an upright phone and corrected stale notes here. Final run: 63 unit tests, tools/e2e.mjs 61 passed, tools/layout.mjs 22 of 1920 tight (long random phases, as before). The redraw and reload measurements came from scratch scripts that are not in the repo.
- Second round on smoothness (owner: still slow and jittery, mainly on a Galaxy S24 Ultra in Firefox; fine in Firefox on a PC). The earlier work had only been measured in Chromium. Timed in desktop Firefox at 412x883 with software drawing (scratch script, two frames per step): swipe 39 to about 15 ms, hand 58 to about 16 ms. The pulsing leader glow was the main cost, so it now stands still; tiles behind a full-screen hand are not drawn; the blurred text shadow is only used while a tile is covered (a skip sign, or choosing whom to skip). The round card's turning had no measurable cost. Not confirmed on the phone yet.
- Review 5 (the Firefox changes and the flick rule): no app defects; one comment and two notes here reworded. tools/e2e.mjs 64 passed.
- White screen after an update (owner's phone, Firefox, 2026-12-23). Cause: a missing file was answered with the home page and "200 OK" (single-page fallback), so a phone that updated while the deploy was still rolling out saved the home page as the app's code. Replayed in Chromium and Firefox (tools/rollout.mjs). Now missing files are 404, the service worker checks each file against its hash before an update counts, and public/sw-heal.js makes a phone already stuck repair itself on the next open. Players and games were not touched: they are stored apart from the app's files.
- Review 6 (the white screen fix, after it went live): 3 findings. Fixed: the repair could in theory reload a healthy app after a refused update (tools/rollout.mjs did not show it); it now looks only at files saved under the old cache name. The four builds that tools/rollout.mjs replays were scratch-only. The third, that a change to sw-heal.js alone never reaches phones, was not checked.
- Owner (2026-12-23): the app is back; swiping is smoother but should be better; seats must be clear before a game starts. Now "Next: check the seats" opens the table at full size with every name facing its player, tap two to swap, then Start (src/ui/SeatCheck.tsx; it shares src/ui/seating.ts with the game, and tools/e2e.mjs compares the two). For swiping: tiles are clipped without rounded corners, the actions behind a closed tile are not drawn, and the round card pauses behind a full-screen hand. Desktop Firefox at phone size: swipe about 15 to 11 ms, hand about 21 ms to under 1 (two frames per step; scratch script). Tile swipes stay in our own code: native scrolling would likely be smoother still, but probably serves only one finger at a time, and several players swipe at once (not tried).
- Review 7 (seat check, lighter tiles): 6 findings. Fixed: the device's back button reopened the seat check after its Back; an outdated line in tools/rollout.mjs. Left: focus can reach covered actions on tiny phones if two tiles are opened at once; the seat check and the game measure the screen separately, which could differ on a nearly square window (not reproduced). Overflow after the clipping change is covered by tools/layout.mjs (22 of 1920, as before). The seat check itself: 0 of 90 layouts with problems (nine sizes, 2 to 6 players, scratch script); the picture is hidden on tiles under 190 px. tools/e2e.mjs 69 passed.
- Owner (2026-12-23): tiles are good, the cards still stutter. The hand no longer scrolls natively: src/ui/Fan.tsx shifts one ready-drawn strip, with the same swipe code as the tiles (src/ui/drag.ts), so several players can swipe their hands at once and a flick glides on. The cards lost their tilt and soft shadows, which cost the most. Desktop Firefox at phone size, two frames per step with a steady reference animation: 4 players 13 to 9 ms (slowest 5%: 26 to 17), 2 players 8 to 4-5 ms (14 to 6-9). The earlier "hand under 1 ms" figure above was wrong: without a reference animation the script did not measure drawing.
- Review 8 (the hand of cards): 9 findings. Fixed: a gap at the end after turning the phone; a key press right after a swipe was ignored. Left as rare or harmless: a mouse wheel during a glide jumps, and turns the same way for players on both sides; a second finger can pick a card while the first one swipes; one player's cancelled touch no longer ends another's swipe (intended); a tap within 0.2 s of keyboard focus moving the hand is ignored; two empty handlers; two comments about phones rest on the owner's reports, not a measurement. tools/e2e.mjs 76 passed.

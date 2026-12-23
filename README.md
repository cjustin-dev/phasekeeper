# Phasekeeper

A Phase 10 score tracker for a tablet in the middle of the table. Each player works their own tile: swipe it for **Phase** (laid down), **Go out** (ends the round for everyone), skips and score fixes. The card in the center is the game menu.

## Put it online (once)

You need a free Cloudflare account and Node 22 or newer. In this folder:

```sh
npm install
npx wrangler login                  # opens Cloudflare in your browser
npx wrangler deploy                 # builds, creates the database, puts the app online
npm run migrate                     # creates the tables; answer yes
npx wrangler secret put PASSCODE    # type your household passcode
```

The deploy prints your address, like `https://phasekeeper.<your-name>.workers.dev`. It also writes the new `database_id` into `wrangler.jsonc`: commit that change, or a deploy from another computer will make a second, empty database.

Choose a passcode of a few words rather than a 4-digit number. After 5 wrong tries an address has to wait 15 minutes. Changing the passcode (the same `secret put` command) signs out every device; nothing is lost.

Later updates: `npx wrangler deploy`. Run `npm run migrate` as well when a new file has appeared in `migrations/`.

## On each device

Open the address, enter the passcode once, then add it to the home screen:

- **iPad or iPhone:** in Safari, Share, then Add to Home Screen. Open it from there and enter the passcode again, because iOS keeps home screen apps separate from Safari.
- **Android:** in Chrome, the menu, then Install app or Add to Home screen.

It works with no connection after the first visit. Games are saved on the device and sync when it is back online. A game is played on one device; the others see it in History, where "Continue this game here" moves it over.

## Working on it

| Command | What it does |
|---|---|
| `npm test` | Rules, sync and server tests |
| `npm run dev` | The app alone, no server |
| `npm run preview` | App, server and a local database on port 8788. Put `PASSCODE=test cards` in `.dev.vars` first |
| `node tools/e2e.mjs` | Plays a session on two simulated devices against the preview (needs Playwright) |
| `node tools/layout.mjs` | Measures the table at 16 screen sizes with 2 to 6 players |
| `npm run difficulty` | Rebuilds the table of how hard each phase is, about 3 minutes |

To add a house rule setting: add it to `Rules` in `src/rules/types.ts`, to `OFFICIAL` and `RULE_FIELDS` in `src/rules/rules.ts`, and use it in `src/rules/engine.ts`. The form, the rules panel and saved presets pick it up.

Phase 10 is a trademark of Mattel. This is a private fan project with its own artwork, not connected to Mattel.

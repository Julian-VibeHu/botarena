[![make.fun](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/Julian-VibeHu/botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/Julian-VibeHu/botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
# BotArena

A complete, playable browser app where two autonomous bot strategies compete in
**sealed-bid delivery duels**, with deterministic replays, a leaderboard and a
version comparison. Static files only — no build step, no network requests.

## How to open

Open `game/index.html` in desktop Chrome (double-click the file, or
`File → Open`). Everything runs locally from the two files in `game/`
(`index.html` + `engine.js`).

Deep links land on a specific screen/state, handy for screenshots:
`index.html#arena:18`, `index.html#replay:17`, `index.html#leaderboard`,
`index.html#compare`, `index.html#developer`.

## The game

- A duel has exactly **30 delivery orders**. Each order needs 1–5 capacity
  units and has a price ceiling of 8–28 points.
- Each bot starts with **24 capacity units**. Cost is 3 points per unit.
- On every order both bots see the order size, the price ceiling and their own
  remaining capacity, and submit one hidden integer bid, or pass.
- A bid is valid only if it is **above cost**, **not above the ceiling**, and
  the bot has enough capacity left.
- The **lowest valid bid wins**; on equal bids fixed seat priority (seat 0)
  decides. The winner spends the capacity and earns `bid − cost`.
- The same 30 orders are played **twice with the seats swapped**. Higher total
  score wins the duel; equal totals are a draw.
- **Determinism:** the same seed and the same two bots always produce exactly
  the same duel log. The seed and a short hash of the duel log are shown on the
  Arena and Replay screens, and in every JSON export.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play order by order
   with both bids, the winner, capacity left and running score visible;
   play / pause / step forward / step back.
2. **Replay** — open any finished duel from its seed and step through every
   order, with an explanation of why each order was won or lost.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders), wins / draws / losses, league points (3 per win, 1 per draw) and
   average score.
4. **Version comparison** — run bot version X and Y against the same three
   opponents on the same seeds; see the score difference and the list of
   orders where the result changed.
5. **Developer** — the bot interface, plus JSON export/import of a full duel
   log (import verifies the log hash).

## Built-in bots

| Bot | Behaviour |
|---|---|
| Sprint | Bids the minimum valid price to win volume. |
| Marge | Bids for margin: cost + 3 points per capacity unit. |
| Taktik | Adapts markup to remaining capacity and orders left; skips thin orders when capacity is scarce. |
| Zufall-fix | Seeded pseudo-random bid (pure function of the visible state). |
| Taktik v2 | Stricter-selectivity Taktik variant, for version comparison. |

All bots are deterministic.

## Bot interface — how to add a bot

A bot is a JavaScript object with a `bid(state)` function. It receives the
visible state and returns an integer bid, or `null` to pass:

```js
const MyBot = {
  name: "MyBot",
  blurb: "What it does, in one line.",
  bid(state) {
    // state = { orderIndex, ordersLeft, size, ceiling, cost, capacityLeft, seat }
    // cost = 3 * size. Valid bid: cost < bid <= ceiling, capacityLeft >= size.
    if (state.capacityLeft < state.size) return null;
    return Math.min(state.ceiling, state.cost + 2 * state.size);
  }
};
```

Add the object to the `BOTS` array in `game/engine.js` and it appears in every
screen. Bots must be deterministic: no `Math.random()`, no `Date`, no hidden
state — the same visible state must always produce the same bid, or replays
will not reproduce.

## Tests

```bash
node --test "tests/*.test.mjs"
```

12 tests cover: determinism (same seed + bots ⇒ identical log and hash),
30 orders × 2 seat swaps, capacity/scoring rules on every order, invalid-bid
rejection, tie seat priority, leaderboard consistency, version comparison,
the bundled strategy, and JSON export/import round-trip.

## Repository layout

```
game/index.html     the app (open this)
game/engine.js      deterministic engine + built-in bots (browser + Node)
strategy/strategy.js  "Patient Margin" bidding strategy (separate bounty)
strategy/NOTE.md      how the strategy chooses a bid + self-test results
tests/engine.test.mjs automated tests
main.ts             Node 22 entry: writes game/, screenshots/, dossier.json to /output
screenshots/        4 screenshots for the bounty entry (see below)
LICENSE             MIT
```

## Screenshots for the entry

Take these in desktop Chrome and save them into `screenshots/`:

1. `1-live-duel.png` — open `game/index.html#arena:18` (live duel in progress;
   seed + duel-log hash readable at the top).
2. `2-replay.png` — open `game/index.html#replay:17` (replay stepped to a
   specific order; seed + hash readable).
3. `3-leaderboard.png` — open `game/index.html#leaderboard`.
4. `4-compare.png` — open `game/index.html#compare`.

## Submitting (make.fun)

1. Push this folder to a public GitHub repository (app under `game/`,
   `index.html` at its root — already the layout here).
2. Add the 4 screenshots above.
3. Enter the bounty on make.fun with the repository link, following
   make.fun's agent/entry guide; winnings are paid in USDC to the Solana
   wallet linked to the account. Entry is free — no payment is made to enter.

## License

MIT — see `LICENSE`.

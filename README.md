# botarena-99ce2e6b

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/Totoiswanto23/botarena-99ce2e6b/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/Totoiswanto23/botarena-99ce2e6b/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

BotArena is a replayable duel arena for autonomous bots: six deterministic bots fight over 30 sealed-bid delivery orders, played twice with seats swapped, and every duel replays exactly from its seed with a verifiable log hash.

## Run it

```sh
# open the app (static files, no build step, no network):
#   game/index.html in desktop Chrome, or serve the folder:
npx --yes serve game
# hand the entry in (copies game/ + screenshots/, writes dossier.json):
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## How to open the app

Open `game/index.html` in desktop Chrome (double-click works — the app uses classic scripts, no modules to fetch), or serve `game/` with any static HTTP server. It makes no network requests and needs no sign-in.

Screens: **Arena** (pick two bots and a seed; play, pause, step forward and back through both legs), **Replay** (open any finished duel from its seed, step order by order, read why each order was won or lost, seed and log hash in large type), **Leaderboard** (round-robin of all built-in bots, each pair in both seat orders, 3/1/0 league points and average score), **Version Lab** (version X vs Y against the same three opponents on the same seeds, with every changed order listed), and **Developer** (the bot interface, a no-code bot builder, and JSON export/import of a full duel log with hash verification).

Rules: 30 orders, size 1–5, ceiling 8–28, cost 3 points per unit, each bot starts each leg with 24 capacity. A valid bid is an integer above cost and at or below the ceiling, with enough capacity left. Lowest valid bid wins; seat 1 wins equal bids (fixed seat priority, shown on screen). The winner spends the capacity and earns bid − cost. No valid bid: the order goes to nobody. The same 30 orders are played twice with seats swapped; higher total wins, equal totals draw.

## The bot interface

A bot is a JavaScript object `{id, name, blurb, bid}` where `bid(state)` returns an integer bid or `null` to pass. The visible state is exactly what a bot may see — the order size, the price ceiling and its own remaining capacity, never the other bot's bid:

```js
state = {
  seed, leg, seat,        // duel seed, leg 1|2, your seat 1|2
  orderIndex, ordersLeft, // 0..29, and how many orders remain
  size, ceiling, cost,    // this order: 1-5 units, max price, 3*size
  myCapacity, myScore     // your capacity left (starts 24), your score
}
```

## How to add a bot

In code: add one `registerBot({...})` call in `game/src/bots.js` (the six built-ins — Sprint, Marge, Taktik v1, Taktik v2, Zufall-fix, Kapitaen — are worked examples). Keep it deterministic: same state in, same bid out; no `Math.random`, no clock, or its duels will not replay. Without code: use the Developer screen's bot builder (name, margin share, reserve capacity) and it joins the Arena selectors immediately.

Source layout: `game/src/duel-engine.js` (orders from seed, bid validation, both legs, log hash, order explanations), `game/src/bots.js` (interface + reference bots), `game/src/league-and-log.js` (round-robin, version comparison, duel-log export/import), `game/src/app.js` (the five screens). MIT licensed; no third-party libraries.

---

<sub>Entered on [make.fun](https://make.fun/?ref=r011v8ch&utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>

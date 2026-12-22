// Import validation tests: a genuine log imports, and forged logs are
// refused even when their hash is recomputed over the forged contents.
// Run: node tests/import-log.test.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert";

for (const f of ["duel-engine.js", "bots.js", "league-and-log.js"]) {
  eval(readFileSync(new URL("../game/src/" + f, import.meta.url), "utf8"));
}
const { engine, bots, league } = globalThis.BotArena;
const all = bots.allBots();
const log = engine.runDuel(all[0], all[1], 42);

// Genuine log round-trips.
assert.equal(league.importDuelLog(league.exportDuelLog(log)).hash, log.hash);

function forged(mutate) {
  const copy = JSON.parse(JSON.stringify(log));
  mutate(copy);
  copy.hash = engine.hashDuelLog(copy); // attacker recomputes the hash
  return JSON.stringify(copy);
}

// Impossible contents with a recomputed hash must still be refused.
assert.throws(() => league.importDuelLog(forged((c) => { c.totalA += 100; })), /totals/);
assert.throws(() => league.importDuelLog(forged((c) => { c.winner = c.winner === "A" ? "B" : "A"; })), /winner/);
assert.throws(() => league.importDuelLog(forged((c) => { c.orders[0].size = 5; })), /orders/);
assert.throws(() => league.importDuelLog(forged((c) => { c.legs[0].rows[0].profit += 7; })), /winner\/profit/);
assert.throws(() => league.importDuelLog(forged((c) => { c.legs[1].rows[3].capacityAfter = [24, 24]; })), /capacity\/score/);
assert.throws(() => league.importDuelLog(forged((c) => {
  c.legs = [{ leg: 1, seatBots: [c.botA, c.botB], rows: Array(30).fill({}), score: [0, 0], capacityLeft: [24, 24] },
            { leg: 2, seatBots: [c.botB, c.botA], rows: Array(30).fill({}), score: [0, 0], capacityLeft: [24, 24] }];
  c.totalA = 0; c.totalB = 0; c.winner = "draw";
})), /dealt order/);

// Plain tampering without fixing the hash is refused too.
const tampered = JSON.parse(JSON.stringify(log));
tampered.legs[0].rows[0].bids[0] = 999;
assert.throws(() => league.importDuelLog(JSON.stringify(tampered)));

console.log("import-log tests: all pass");

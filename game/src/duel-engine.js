// BotArena duel engine: sealed-bid delivery orders, replayable from a seed.
// Rules, exactly: 30 orders, size 1-5, ceiling 8-28, cost 3 per unit,
// each bot starts each leg with 24 capacity, a valid bid is an integer
// above cost and at or below the ceiling with enough capacity left,
// the lowest valid bid wins, seat 1 wins ties (fixed seat priority),
// the winner spends the capacity and earns bid minus cost, and the same
// 30 orders are played twice with the seats swapped. No valid bid: nobody.
(function (global) {
  "use strict";
  var ORDERS_PER_DUEL = 30;
  var START_CAPACITY = 24;
  var COST_PER_UNIT = 3;

  // Deterministic PRNG (mulberry32) so a seed always deals the same orders.
  function seededRandom(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // A stable hash of any string, for seeded bots and the duel-log hash.
  function hashText(text) {
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < text.length; i++) {
      var ch = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
  }

  // The 30 delivery orders a seed deals: size 1-5, ceiling 8-28.
  function ordersFromSeed(seed) {
    var rnd = seededRandom(seed);
    var orders = [];
    for (var i = 0; i < ORDERS_PER_DUEL; i++) {
      var size = 1 + Math.floor(rnd() * 5);
      var headroom = 2 + Math.floor(rnd() * 12); // 2..13 points over cost
      var ceiling = Math.max(8, Math.min(28, COST_PER_UNIT * size + headroom));
      orders.push({ index: i, size: size, ceiling: ceiling, cost: COST_PER_UNIT * size });
    }
    return orders;
  }

  // Why a bid counts or not. Returns {valid, reason}.
  function validateBid(bid, order, capacityLeft) {
    if (bid === null || bid === undefined) return { valid: false, reason: "passed" };
    if (!Number.isInteger(bid)) return { valid: false, reason: "not an integer bid" };
    if (capacityLeft < order.size) return { valid: false, reason: "only " + capacityLeft + " capacity left, order needs " + order.size };
    if (bid <= order.cost) return { valid: false, reason: "bid " + bid + " is not above cost " + order.cost };
    if (bid > order.ceiling) return { valid: false, reason: "bid " + bid + " is above ceiling " + order.ceiling };
    return { valid: true, reason: "valid" };
  }

  // One playing of the 30 orders. seat1Bot / seat2Bot are bot objects
  // {id, name, bid(state)}. A bot sees only the order, the ceiling and
  // its own remaining capacity, as the brief requires.
  function runLeg(orders, seat1Bot, seat2Bot, seed, leg) {
    var bots = [seat1Bot, seat2Bot];
    var capacity = [START_CAPACITY, START_CAPACITY];
    var score = [0, 0];
    var rows = [];
    orders.forEach(function (order) {
      var bids = bots.map(function (bot, seat) {
        var state = {
          seed: seed, leg: leg, seat: seat + 1,
          orderIndex: order.index, ordersLeft: ORDERS_PER_DUEL - order.index,
          size: order.size, ceiling: order.ceiling, cost: order.cost,
          myCapacity: capacity[seat], myScore: score[seat],
        };
        var bid;
        try { bid = bot.bid(state); } catch (e) { bid = null; }
        return bid === undefined ? null : bid;
      });
      var checks = bids.map(function (bid, seat) { return validateBid(bid, order, capacity[seat]); });
      var winnerSeat = null;
      if (checks[0].valid && checks[1].valid) {
        winnerSeat = bids[0] <= bids[1] ? 0 : 1; // equal bids: seat 1 priority
      } else if (checks[0].valid) winnerSeat = 0;
      else if (checks[1].valid) winnerSeat = 1;
      var profit = 0;
      if (winnerSeat !== null) {
        profit = bids[winnerSeat] - order.cost;
        capacity[winnerSeat] -= order.size;
        score[winnerSeat] += profit;
      }
      rows.push({
        leg: leg, index: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
        bids: bids, valid: [checks[0].valid, checks[1].valid],
        reasons: [checks[0].reason, checks[1].reason],
        winnerSeat: winnerSeat, profit: profit,
        capacityAfter: capacity.slice(), scoreAfter: score.slice(),
      });
    });
    return { leg: leg, seatBots: [seat1Bot.id, seat2Bot.id], rows: rows, score: score, capacityLeft: capacity };
  }

  // A full duel: the same orders twice, seats swapped, capacity reset.
  // Totals are reported per bot (A = first named), not per seat.
  function runDuel(botA, botB, seed) {
    var orders = ordersFromSeed(seed);
    var leg1 = runLeg(orders, botA, botB, seed, 1);
    var leg2 = runLeg(orders, botB, botA, seed, 2);
    var totalA = leg1.score[0] + leg2.score[1];
    var totalB = leg1.score[1] + leg2.score[0];
    var log = {
      format: "botarena-duel/1", seed: seed,
      botA: botA.id, botB: botB.id, botAName: botA.name, botBName: botB.name,
      seatPriority: "seat 1 wins equal bids",
      orders: orders, legs: [leg1, leg2],
      totalA: totalA, totalB: totalB,
      winner: totalA > totalB ? "A" : totalB > totalA ? "B" : "draw",
    };
    log.hash = hashDuelLog(log);
    return log;
  }

  // Short hash of the canonical duel log (hash field itself excluded).
  function hashDuelLog(log) {
    var copy = {};
    Object.keys(log).forEach(function (k) { if (k !== "hash") copy[k] = log[k]; });
    return hashText(JSON.stringify(copy)).slice(0, 12);
  }

  // Plain-words verdict for one order row, for the replay screen.
  function explainOrder(row, seatNames) {
    var a = seatNames[0], b = seatNames[1];
    if (row.winnerSeat === null) {
      return "Nobody took it: " + a + " " + row.reasons[0] + ", " + b + " " + row.reasons[1] + ".";
    }
    var w = seatNames[row.winnerSeat], l = seatNames[1 - row.winnerSeat];
    var wb = row.bids[row.winnerSeat], lb = row.bids[1 - row.winnerSeat];
    if (!row.valid[1 - row.winnerSeat]) {
      return w + " won at " + wb + " (+" + row.profit + " over cost " + row.cost + "); " + l + " " + row.reasons[1 - row.winnerSeat] + ".";
    }
    if (wb === lb) {
      return "Equal bids at " + wb + ": fixed seat priority gives it to seat 1, " + w + " (+" + row.profit + ").";
    }
    return w + " underbid " + l + " " + wb + " to " + lb + " and banked +" + row.profit +
      " (bid " + wb + " minus cost " + row.cost + "), spending " + row.size + " capacity.";
  }

  global.BotArena = global.BotArena || {};
  global.BotArena.engine = {
    ORDERS_PER_DUEL: ORDERS_PER_DUEL, START_CAPACITY: START_CAPACITY, COST_PER_UNIT: COST_PER_UNIT,
    seededRandom: seededRandom, hashText: hashText, ordersFromSeed: ordersFromSeed,
    validateBid: validateBid, runLeg: runLeg, runDuel: runDuel,
    hashDuelLog: hashDuelLog, explainOrder: explainOrder,
  };
})(typeof window !== "undefined" ? window : globalThis);

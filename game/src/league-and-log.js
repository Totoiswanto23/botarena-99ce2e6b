// BotArena league table, version comparison and duel-log export/import.
// All three are driven by the real engine: no stored or invented results.
(function (global) {
  "use strict";
  var E = function () { return global.BotArena.engine; };

  // Round-robin of every built-in bot: each pair duels twice, once in
  // each seat order (different seed offsets), league points 3/1/0.
  function runRoundRobin(bots, baseSeed) {
    var table = {};
    bots.forEach(function (b) {
      table[b.id] = { id: b.id, name: b.name, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreFor: 0, scoreAgainst: 0 };
    });
    var duels = [];
    for (var i = 0; i < bots.length; i++) {
      for (var j = i + 1; j < bots.length; j++) {
        [0, 1].forEach(function (swap) {
          var a = swap ? bots[j] : bots[i];
          var b = swap ? bots[i] : bots[j];
          var seed = baseSeed + i * 1000 + j * 100 + swap * 17;
          var log = E().runDuel(a, b, seed);
          duels.push(log);
          var ta = table[a.id], tb = table[b.id];
          ta.played++; tb.played++;
          ta.scoreFor += log.totalA; ta.scoreAgainst += log.totalB;
          tb.scoreFor += log.totalB; tb.scoreAgainst += log.totalA;
          if (log.winner === "A") { ta.wins++; tb.losses++; ta.points += 3; }
          else if (log.winner === "B") { tb.wins++; ta.losses++; tb.points += 3; }
          else { ta.draws++; tb.draws++; ta.points += 1; tb.points += 1; }
        });
      }
    }
    var rows = Object.keys(table).map(function (id) {
      var r = table[id];
      r.averageScore = r.played ? Math.round((r.scoreFor / r.played) * 10) / 10 : 0;
      r.diff = r.scoreFor - r.scoreAgainst;
      return r;
    }).sort(function (x, y) {
      return y.points - x.points || y.diff - x.diff || y.averageScore - x.averageScore || x.name.localeCompare(y.name);
    });
    return { baseSeed: baseSeed, rows: rows, duels: duels };
  }

  // Version comparison: X and Y face the same three opponents on the
  // same seeds. Returns per-opponent totals and every order whose
  // outcome changed between the X duel and the Y duel.
  function compareBotVersions(botX, botY, opponents, seeds) {
    var matchups = [];
    var changed = [];
    var totalX = 0, totalY = 0, totalOppVsX = 0, totalOppVsY = 0;
    opponents.forEach(function (opp, oi) {
      var mx = { opponent: opp.name, xScore: 0, yScore: 0, oppVsX: 0, oppVsY: 0 };
      seeds.forEach(function (seed) {
        var logX = E().runDuel(botX, opp, seed + oi * 131);
        var logY = E().runDuel(botY, opp, seed + oi * 131);
        mx.xScore += logX.totalA; mx.yScore += logY.totalA;
        mx.oppVsX += logX.totalB; mx.oppVsY += logY.totalB;
        totalX += logX.totalA; totalY += logY.totalA;
        totalOppVsX += logX.totalB; totalOppVsY += logY.totalB;
        for (var leg = 0; leg < 2; leg++) {
          for (var k = 0; k < logX.legs[leg].rows.length; k++) {
            var rx = logX.legs[leg].rows[k], ry = logY.legs[leg].rows[k];
            // In leg 1 the version bot sits in seat 1, in leg 2 in seat 2.
            var seat = leg === 0 ? 0 : 1;
            var wonX = rx.winnerSeat === seat, wonY = ry.winnerSeat === seat;
            if (wonX !== wonY || rx.bids[seat] !== ry.bids[seat]) {
              changed.push({
                opponent: opp.name, seed: seed + oi * 131, leg: leg + 1, order: k + 1,
                size: rx.size, ceiling: rx.ceiling,
                xBid: rx.bids[seat], yBid: ry.bids[seat],
                xWon: wonX, yWon: wonY,
                xProfit: wonX ? rx.profit : 0, yProfit: wonY ? ry.profit : 0,
              });
            }
          }
        }
      });
      mx.diff = mx.yScore - mx.xScore;
      matchups.push(mx);
    });
    return {
      botX: botX.name, botY: botY.name, seeds: seeds, matchups: matchups,
      totalX: totalX, totalY: totalY, diff: totalY - totalX,
      totalOppVsX: totalOppVsX, totalOppVsY: totalOppVsY, changedOrders: changed,
    };
  }

  // Export a full duel log as JSON text (seed, orders, both legs, hash).
  function exportDuelLog(log) {
    return JSON.stringify(log, null, 2);
  }

  // Import a duel log: parse, then re-derive everything the engine
  // would have produced -- orders from the seed, bid validity, winners,
  // profit, capacity and score after every order, leg totals, match
  // totals and the winner -- and refuse the log if any of it disagrees.
  // The hash alone is not proof: anyone can recompute it over a forged
  // log, so impossible contents are rejected even with a matching hash.
  function importDuelLog(text) {
    var log = JSON.parse(text);
    function bad(msg) { throw new Error("Invalid duel log: " + msg); }
    if (!log || typeof log !== "object" || log.format !== "botarena-duel/1") bad("not a botarena-duel/1 log.");
    if (!Number.isInteger(log.seed)) bad("seed must be an integer.");
    ["botA", "botB", "botAName", "botBName"].forEach(function (k) {
      if (typeof log[k] !== "string" || !log[k]) bad(k + " must be a non-empty string.");
    });
    if (log.seatPriority !== "seat 1 wins equal bids") bad("seatPriority does not match the rules.");
    var orders = E().ordersFromSeed(log.seed);
    if (JSON.stringify(log.orders) !== JSON.stringify(orders)) {
      bad("orders do not match the orders seed " + log.seed + " deals.");
    }
    if (!Array.isArray(log.legs) || log.legs.length !== 2) bad("log must hold both legs.");
    var seatBots = [[log.botA, log.botB], [log.botB, log.botA]];
    log.legs.forEach(function (leg, li) {
      if (!leg || typeof leg !== "object") bad("leg " + (li + 1) + " is missing.");
      if (leg.leg !== li + 1) bad("leg " + (li + 1) + " is mislabelled.");
      if (JSON.stringify(leg.seatBots) !== JSON.stringify(seatBots[li])) {
        bad("leg " + (li + 1) + " seats are not the two bots" + (li ? " swapped" : "") + ".");
      }
      if (!Array.isArray(leg.rows) || leg.rows.length !== 30) bad("each leg must hold 30 order rows.");
      var capacity = [E().START_CAPACITY, E().START_CAPACITY];
      var score = [0, 0];
      leg.rows.forEach(function (row, k) {
        var order = orders[k];
        var where = "leg " + (li + 1) + " order " + (k + 1);
        if (!row || typeof row !== "object") bad(where + " row is missing.");
        if (row.leg !== li + 1 || row.index !== order.index || row.size !== order.size ||
            row.ceiling !== order.ceiling || row.cost !== order.cost) {
          bad(where + " does not match the dealt order.");
        }
        if (!Array.isArray(row.bids) || row.bids.length !== 2 ||
            row.bids.some(function (b) { return b !== null && !(typeof b === "number" && isFinite(b)); })) {
          bad(where + " bids must be null or finite numbers.");
        }
        var checks = row.bids.map(function (bid, seat) { return E().validateBid(bid, order, capacity[seat]); });
        if (JSON.stringify(row.valid) !== JSON.stringify(checks.map(function (c) { return c.valid; })) ||
            JSON.stringify(row.reasons) !== JSON.stringify(checks.map(function (c) { return c.reason; }))) {
          bad(where + " bid validity does not match the rules.");
        }
        var winnerSeat = null;
        if (checks[0].valid && checks[1].valid) winnerSeat = row.bids[0] <= row.bids[1] ? 0 : 1;
        else if (checks[0].valid) winnerSeat = 0;
        else if (checks[1].valid) winnerSeat = 1;
        var profit = winnerSeat === null ? 0 : row.bids[winnerSeat] - order.cost;
        if (row.winnerSeat !== winnerSeat || row.profit !== profit) {
          bad(where + " winner/profit does not match the bids.");
        }
        if (winnerSeat !== null) { capacity[winnerSeat] -= order.size; score[winnerSeat] += profit; }
        if (JSON.stringify(row.capacityAfter) !== JSON.stringify(capacity) ||
            JSON.stringify(row.scoreAfter) !== JSON.stringify(score)) {
          bad(where + " capacity/score after the order is impossible.");
        }
      });
      if (JSON.stringify(leg.score) !== JSON.stringify(score) ||
          JSON.stringify(leg.capacityLeft) !== JSON.stringify(capacity)) {
        bad("leg " + (li + 1) + " final score/capacity is impossible.");
      }
    });
    var totalA = log.legs[0].score[0] + log.legs[1].score[1];
    var totalB = log.legs[0].score[1] + log.legs[1].score[0];
    if (log.totalA !== totalA || log.totalB !== totalB) bad("match totals do not match the legs.");
    var winner = totalA > totalB ? "A" : totalB > totalA ? "B" : "draw";
    if (log.winner !== winner) bad("winner does not match the totals.");
    var expected = E().hashDuelLog(log);
    if (log.hash !== expected) {
      throw new Error("Hash mismatch: log says " + log.hash + ", contents hash to " + expected + ".");
    }
    return log;
  }

  global.BotArena = global.BotArena || {};
  global.BotArena.league = {
    runRoundRobin: runRoundRobin,
    compareBotVersions: compareBotVersions,
    exportDuelLog: exportDuelLog,
    importDuelLog: importDuelLog,
  };
})(typeof window !== "undefined" ? window : globalThis);

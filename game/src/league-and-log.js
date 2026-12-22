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

  // Import a duel log: parse, check the shape, and verify its hash so a
  // tampered or truncated log is refused instead of replayed.
  function importDuelLog(text) {
    var log = JSON.parse(text);
    if (!log || log.format !== "botarena-duel/1") throw new Error("Not a botarena-duel/1 log.");
    if (!Array.isArray(log.orders) || log.orders.length !== 30) throw new Error("Log must hold exactly 30 orders.");
    if (!Array.isArray(log.legs) || log.legs.length !== 2) throw new Error("Log must hold both legs.");
    log.legs.forEach(function (leg) {
      if (!Array.isArray(leg.rows) || leg.rows.length !== 30) throw new Error("Each leg must hold 30 order rows.");
    });
    var expected = E().hashDuelLog(log);
    if (log.hash !== expected) throw new Error("Hash mismatch: log says " + log.hash + ", contents hash to " + expected + ".");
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

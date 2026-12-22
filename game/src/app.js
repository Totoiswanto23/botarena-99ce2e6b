// BotArena app: Arena, Replay, Leaderboard, Version Lab, Developer.
// Every screen is driven by BotArena.engine runDuel on the chosen seed.
(function () {
  "use strict";
  var E = window.BotArena.engine, B = window.BotArena.bots, L = window.BotArena.league;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };

  function fillBotSelects() {
    var bots = B.allBots();
    ["arena-a", "arena-b", "replay-a", "replay-b", "ver-x", "ver-y"].forEach(function (id) {
      var sel = $(id), keep = sel.value;
      sel.innerHTML = bots.map(function (b) { return '<option value="' + b.id + '">' + esc(b.name) + "</option>"; }).join("");
      if (keep) sel.value = keep;
    });
  }

  // ---- shared rendering -------------------------------------------------
  function flatRows(log) {
    // 60 rows in play order, each tagged with which named bot sat where.
    var out = [];
    log.legs.forEach(function (leg, li) {
      leg.rows.forEach(function (row) {
        out.push({ row: row, leg: li + 1, seatNames: li === 0 ? [log.botAName, log.botBName] : [log.botBName, log.botAName] });
      });
    });
    return out;
  }
  function botCard(name, blurb, color, score, capacity, bid, bidClass, seatLabel) {
    var pct = Math.round((capacity / E.START_CAPACITY) * 100);
    return '<div class="card botcard" style="border-top-color:' + color + '">' +
      '<div class="name">' + esc(name) + '</div><div class="blurb">' + esc(blurb || "") + "</div>" +
      '<div class="score">' + score + '</div><div class="captext">points · ' + esc(seatLabel) + "</div>" +
      '<div class="capbar"><div class="capfill" style="width:' + pct + '%"></div></div>' +
      '<div class="captext">capacity ' + capacity + " / " + E.START_CAPACITY + "</div>" +
      '<div class="bidchip ' + bidClass + '">' + esc(bid) + "</div></div>";
  }
  function logTable(log, upto) {
    var rows = flatRows(log);
    var head = "<tr><th>Leg</th><th>#</th><th>Size</th><th>Ceiling</th><th>Cost</th><th>" + esc(log.botAName) +
      " bid</th><th>" + esc(log.botBName) + " bid</th><th>Winner</th><th>Profit</th><th>Score A–B</th></tr>";
    var body = rows.map(function (item, i) {
      var r = item.row;
      var bidA = item.leg === 1 ? r.bids[0] : r.bids[1];
      var bidB = item.leg === 1 ? r.bids[1] : r.bids[0];
      var win = r.winnerSeat === null ? "nobody" : item.seatNames[r.winnerSeat];
      var scoreA = item.leg === 1 ? r.scoreAfter[0] : r.scoreAfter[1];
      var scoreB = item.leg === 1 ? r.scoreAfter[1] : r.scoreAfter[0];
      var fmt = function (bid, seat) { return bid === null ? "pass" : bid + (r.valid[seat] ? "" : " ✗"); };
      return '<tr class="' + (i === upto ? "now" : "") + '"><td>' + item.leg + "</td><td>" + (r.index + 1) +
        "</td><td>" + r.size + "</td><td>" + r.ceiling + "</td><td>" + r.cost + "</td><td>" +
        fmt(bidA, item.leg === 1 ? 0 : 1) + "</td><td>" + fmt(bidB, item.leg === 1 ? 1 : 0) +
        "</td><td>" + esc(win) + "</td><td>" + (r.profit ? "+" + r.profit : "—") + "</td><td>" +
        scoreA + "–" + scoreB + "</td></tr>";
    }).join("");
    return head + body;
  }
  function setHead(log) {
    $("head-seed").textContent = log.seed;
    $("head-hash").textContent = "hash " + log.hash;
  }

  // ---- Arena -------------------------------------------------------------
  var arena = { log: null, step: 0, timer: null };
  function arenaNew() {
    var a = B.botById($("arena-a").value), b = B.botById($("arena-b").value);
    arena.log = E.runDuel(a, b, parseInt($("arena-seed").value, 10) || 0);
    arena.step = 0;
    arenaRender();
  }
  function arenaRender() {
    var log = arena.log, rows = flatRows(log);
    setHead(log);
    var shown = Math.min(arena.step, 60);
    // Running totals after `shown` orders, per named bot.
    var scoreA = 0, scoreB = 0, capA = 24, capB = 24;
    if (shown > 0) {
      var last = rows[shown - 1];
      scoreA = last.leg === 1 ? last.row.scoreAfter[0] : log.legs[0].score[0] + last.row.scoreAfter[1];
      scoreB = last.leg === 1 ? last.row.scoreAfter[1] : log.legs[0].score[1] + last.row.scoreAfter[0];
      capA = last.leg === 1 ? last.row.capacityAfter[0] : last.row.capacityAfter[1];
      capB = last.leg === 1 ? last.row.capacityAfter[1] : last.row.capacityAfter[0];
    }
    var botA = B.botById(log.botA), botB = B.botById(log.botB);
    var cur = shown > 0 ? rows[shown - 1] : null;
    var bidOf = function (isA) {
      if (!cur) return ["sealed bid…", ""];
      var seat = (cur.leg === 1) === isA ? 0 : 1;
      var bid = cur.row.bids[seat];
      var won = cur.row.winnerSeat === seat;
      return [bid === null ? "passed" : "bid " + bid + (cur.row.valid[seat] ? "" : " (invalid)"),
              "revealed " + (won ? "won" : "lost")];
    };
    var orderHtml = cur
      ? '<div class="card ordercard"><label>Leg ' + cur.leg + " · order " + (cur.row.index + 1) + " / 30</label>" +
        '<div class="big">' + cur.row.size + " units</div><div>ceiling <b>" + cur.row.ceiling +
        "</b> · cost <b>" + cur.row.cost + "</b></div><div class='rules'>seat 1: " + esc(cur.seatNames[0]) +
        " (wins ties)</div></div>"
      : '<div class="card ordercard"><label>Ready</label><div class="big">30 orders</div>' +
        '<div class="rules">Press Step or Play. Bids stay sealed until both are in.</div></div>';
    $("arena-cards").innerHTML =
      botCard(log.botAName, botA.blurb, botA.color || "#ffb020", scoreA, capA, bidOf(true)[0], bidOf(true)[1], "Bot A") +
      '<div class="vs">VS</div>' + orderHtml + '<div class="vs">·</div>' +
      botCard(log.botBName, botB.blurb, botB.color || "#2dd4bf", scoreB, capB, bidOf(false)[0], bidOf(false)[1], "Bot B");
    if (shown === 60) {
      var verdict = log.winner === "draw" ? "Draw " + log.totalA + "–" + log.totalB
        : (log.winner === "A" ? log.botAName : log.botBName) + " wins the duel " + log.totalA + "–" + log.totalB;
      $("arena-verdict").innerHTML = "🏁 <b>" + esc(verdict) + "</b> over both legs (seats swapped). Seed " +
        log.seed + " · log hash <code>" + log.hash + "</code> — open it in Replay to step through the loss.";
    } else if (cur) {
      $("arena-verdict").textContent = "Order " + (cur.row.index + 1) + " (leg " + cur.leg + "): " +
        E.explainOrder(cur.row, cur.seatNames) + "  ·  " + shown + " / 60 orders revealed.";
    } else {
      $("arena-verdict").textContent = log.botAName + " vs " + log.botBName + " on seed " + log.seed +
        ". Each leg: 24 capacity, seat 1 wins equal bids.";
    }
    $("arena-strip").innerHTML = rows.map(function (item, i) {
      var cls = "dot";
      if (i < shown) {
        cls += item.row.winnerSeat === null ? " none"
          : ((item.leg === 1) === (item.row.winnerSeat === 0) ? " a" : " b");
      }
      if (i === shown - 1) cls += " now";
      return '<div class="' + cls + '" data-jump="' + (i + 1) + '" title="Leg ' + item.leg + " order " + (item.row.index + 1) + '">' + (item.row.index + 1) + "</div>";
    }).join("");
    $("arena-table").innerHTML = logTable(log, shown - 1);
    $("arena-back").disabled = shown === 0;
    $("arena-step").disabled = shown === 60;
  }

  // ---- Replay ------------------------------------------------------------
  var replay = { log: null, at: 0 };
  function replayOpen(log) {
    replay.log = log || E.runDuel(B.botById($("replay-a").value), B.botById($("replay-b").value),
      parseInt($("replay-seed").value, 10) || 0);
    replay.at = 0;
    replayRender();
  }
  function replayRender() {
    var log = replay.log, rows = flatRows(log), item = rows[replay.at], r = item.row;
    setHead(log);
    $("replay-seed-big").textContent = log.seed;
    $("replay-hash-big").textContent = log.hash;
    $("replay-final").innerHTML = "Final: <b>" + esc(log.botAName) + " " + log.totalA + " — " + log.totalB + " " +
      esc(log.botBName) + "</b>" + (log.winner === "draw" ? " (draw)" : " · " + esc(log.winner === "A" ? log.botAName : log.botBName) + " won");
    $("replay-where").textContent = "Leg " + item.leg + " · order " + (r.index + 1) + " of 30 — " +
      r.size + " units, ceiling " + r.ceiling + ", cost " + r.cost + " (seat 1: " + item.seatNames[0] + ", wins ties)";
    $("replay-slider").value = replay.at;
    $("replay-why").textContent = "Why: " + E.explainOrder(r, item.seatNames);
    var card = function (seat) {
      var bot = B.botById(item.leg === 1 ? (seat === 0 ? log.botA : log.botB) : (seat === 0 ? log.botB : log.botA));
      var bid = r.bids[seat];
      return botCard(item.seatNames[seat], bot.blurb, bot.color || "#888", r.scoreAfter[seat], r.capacityAfter[seat],
        bid === null ? "passed" : "bid " + bid + (r.valid[seat] ? "" : " (invalid: " + r.reasons[seat] + ")"),
        "revealed " + (r.winnerSeat === seat ? "won" : "lost"), "seat " + (seat + 1) + " · leg score");
    };
    $("replay-cards").innerHTML = card(0) + '<div class="vs">VS</div>' + card(1);
    $("replay-table").innerHTML = logTable(log, replay.at);
  }

  // ---- Leaderboard -------------------------------------------------------
  function leagueRun() {
    var base = parseInt($("league-seed").value, 10) || 0;
    var league = L.runRoundRobin(B.allBots(), base);
    $("league-note").textContent = league.duels.length + " duels on base seed " + base + " — rerun any time, same table.";
    $("league-table").innerHTML =
      "<tr><th>#</th><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>League points</th><th>Avg score</th><th>Score for–against</th></tr>" +
      league.rows.map(function (r, i) {
        return "<tr><td>" + (i + 1) + "</td><td><b>" + esc(r.name) + "</b></td><td>" + r.played + "</td><td>" + r.wins +
          "</td><td>" + r.draws + "</td><td>" + r.losses + "</td><td><b>" + r.points + "</b></td><td>" + r.averageScore +
          "</td><td>" + r.scoreFor + "–" + r.scoreAgainst + "</td></tr>";
      }).join("");
  }

  // ---- Version Lab -------------------------------------------------------
  function versionsRun() {
    var x = B.botById($("ver-x").value), y = B.botById($("ver-y").value);
    var seeds = $("ver-seeds").value.split(/[,\s]+/).filter(Boolean).map(function (s) { return parseInt(s, 10) || 0; });
    if (!seeds.length) seeds = [101];
    var opponents = ["sprint", "marge", "zufall-fix"].map(function (id) { return B.botById(id); });
    var cmp = L.compareBotVersions(x, y, opponents, seeds);
    $("ver-summary").innerHTML = "<b>" + esc(cmp.botY) + " " + cmp.totalY + "</b> vs <b>" + esc(cmp.botX) + " " + cmp.totalX +
      "</b> against the same three opponents on seeds " + seeds.join(", ") + " — difference <b>" +
      (cmp.diff >= 0 ? "+" : "") + cmp.diff + "</b> for " + esc(cmp.botY) + ". " + cmp.changedOrders.length + " orders changed.";
    $("ver-table").innerHTML =
      "<tr><th>Opponent (same seeds)</th><th>" + esc(cmp.botX) + "</th><th>" + esc(cmp.botY) + "</th><th>Diff (Y−X)</th><th>Opponent vs X</th><th>Opponent vs Y</th></tr>" +
      cmp.matchups.map(function (m) {
        return "<tr><td><b>" + esc(m.opponent) + "</b></td><td>" + m.xScore + "</td><td>" + m.yScore + "</td><td>" +
          (m.diff >= 0 ? "+" : "") + m.diff + "</td><td>" + m.oppVsX + "</td><td>" + m.oppVsY + "</td></tr>";
      }).join("");
    $("ver-changed").innerHTML =
      "<tr><th>Opponent</th><th>Seed</th><th>Leg</th><th>Order</th><th>Size/Ceiling</th><th>" + esc(cmp.botX) + " bid</th><th>" +
      esc(cmp.botY) + " bid</th><th>Outcome change</th></tr>" +
      cmp.changedOrders.slice(0, 80).map(function (c) {
        var outcome = c.xWon === c.yWon ? "same winner, new bid"
          : c.yWon ? esc(cmp.botY) + " now wins (+" + c.yProfit + ")" : esc(cmp.botY) + " now loses it";
        return "<tr><td>" + esc(c.opponent) + "</td><td>" + c.seed + "</td><td>" + c.leg + "</td><td>" + c.order +
          "</td><td>" + c.size + " / " + c.ceiling + "</td><td>" + (c.xBid === null ? "pass" : c.xBid) + "</td><td>" +
          (c.yBid === null ? "pass" : c.yBid) + "</td><td>" + outcome + "</td></tr>";
      }).join("");
  }

  // ---- Developer ---------------------------------------------------------
  function customAdd() {
    var name = $("custom-name").value.trim() || "MyBot";
    var margin = Math.max(0, Math.min(100, parseInt($("custom-margin").value, 10) || 0)) / 100;
    var reserve = Math.max(0, Math.min(24, parseInt($("custom-reserve").value, 10) || 0));
    var id = "custom-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    B.registerBot({
      id: id, name: name, color: "#e879f9",
      blurb: "Your bot: bids cost + " + Math.round(margin * 100) + "% of headroom, keeps " + reserve + " capacity in reserve.",
      bid: function (state) {
        if (state.myCapacity < state.size || state.ceiling <= state.cost) return null;
        if (state.ordersLeft > 5 && state.myCapacity - state.size < reserve) return null;
        var bid = Math.round(state.cost + (state.ceiling - state.cost) * margin);
        if (bid <= state.cost) bid = state.cost + 1;
        return Math.min(bid, state.ceiling);
      },
    });
    fillBotSelects();
    $("arena-b").value = id;
    $("custom-msg").innerHTML = "<span class='ok'>Added " + esc(name) + "</span> — it is now Bot B in the Arena. " +
      "In code the same bot is one registerBot({id, name, bid}) call in game/src/bots.js.";
    arenaNew();
  }

  // ---- wiring ------------------------------------------------------------
  function show(screen) {
    document.querySelectorAll("#tabs button").forEach(function (b) { b.classList.toggle("on", b.dataset.screen === screen); });
    document.querySelectorAll(".screen").forEach(function (s) { s.classList.toggle("on", s.id === "screen-" + screen); });
  }
  document.querySelectorAll("#tabs button").forEach(function (b) {
    b.addEventListener("click", function () { show(b.dataset.screen); });
  });
  $("arena-new").addEventListener("click", arenaNew);
  $("arena-step").addEventListener("click", function () { arena.step = Math.min(60, arena.step + 1); arenaRender(); });
  $("arena-back").addEventListener("click", function () { arena.step = Math.max(0, arena.step - 1); arenaRender(); });
  $("arena-finish").addEventListener("click", function () { arena.step = 60; arenaRender(); });
  $("arena-play").addEventListener("click", function () {
    if (arena.timer) { clearInterval(arena.timer); arena.timer = null; $("arena-play").textContent = "▶ Play"; return; }
    if (arena.step >= 60) arena.step = 0;
    $("arena-play").textContent = "⏸ Pause";
    arena.timer = setInterval(function () {
      arena.step++;
      arenaRender();
      if (arena.step >= 60) { clearInterval(arena.timer); arena.timer = null; $("arena-play").textContent = "▶ Play"; }
    }, 650);
  });
  $("arena-strip").addEventListener("click", function (e) {
    var jump = e.target && e.target.dataset && e.target.dataset.jump;
    if (jump) { arena.step = parseInt(jump, 10); arenaRender(); }
  });
  $("replay-open").addEventListener("click", function () { replayOpen(null); });
  $("replay-step").addEventListener("click", function () { replay.at = Math.min(59, replay.at + 1); replayRender(); });
  $("replay-back").addEventListener("click", function () { replay.at = Math.max(0, replay.at - 1); replayRender(); });
  $("replay-slider").addEventListener("input", function () { replay.at = parseInt(this.value, 10); replayRender(); });
  $("league-run").addEventListener("click", leagueRun);
  $("ver-run").addEventListener("click", versionsRun);
  $("custom-add").addEventListener("click", customAdd);
  $("log-export").addEventListener("click", function () {
    $("log-text").value = L.exportDuelLog(arena.log);
    $("log-msg").innerHTML = "<span class='ok'>Exported</span> seed " + arena.log.seed + ", hash " + arena.log.hash + ".";
  });
  $("log-download").addEventListener("click", function () {
    var blob = new Blob([L.exportDuelLog(arena.log)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "botarena-duel-seed-" + arena.log.seed + ".json";
    a.click();
    URL.revokeObjectURL(a.href);
  });
  $("log-import").addEventListener("click", function () {
    try {
      var log = L.importDuelLog($("log-text").value);
      $("log-msg").innerHTML = "<span class='ok'>Imported and hash-verified.</span> Replaying seed " + log.seed + ".";
      show("replay");
      replayOpen(log);
    } catch (err) {
      $("log-msg").innerHTML = "<span class='err'>Import refused: " + esc(err.message) + "</span>";
    }
  });

  // ---- start (screenshot states via ?shot=arena|replay|league|versions) --
  fillBotSelects();
  $("arena-a").value = "kapitaen"; $("arena-b").value = "taktik-v2";
  $("replay-a").value = "kapitaen"; $("replay-b").value = "taktik-v2";
  $("ver-x").value = "taktik-v1"; $("ver-y").value = "taktik-v2";
  arenaNew();
  replayOpen(null);
  leagueRun();
  versionsRun();
  var shot = new URLSearchParams(location.search).get("shot");
  if (shot === "arena") { arena.step = 14; arenaRender(); show("arena"); }
  else if (shot === "replay") { replay.at = 13; replayRender(); show("replay"); }
  else if (shot === "league") show("league");
  else if (shot === "versions") show("versions");
  else if (shot === "dev") show("dev");
  else { arena.step = 12; arenaRender(); }

  // Exposed for smoke tests.
  window.botArenaApp = { arena: arena, replay: replay, arenaNew: arenaNew, replayOpen: replayOpen };
})();

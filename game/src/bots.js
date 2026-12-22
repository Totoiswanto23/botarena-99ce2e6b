// BotArena bot interface and the built-in reference bots.
// A bot is a plain object {id, name, blurb, bid(state)} where bid returns
// an integer bid or null to pass. The state a bot may see is exactly:
//   {seed, leg, seat, orderIndex, ordersLeft, size, ceiling, cost,
//    myCapacity, myScore}
// It never sees the other bot's bid, capacity or score: bids are sealed.
// To add a bot in code, call BotArena.bots.registerBot({...}) before the
// app starts, or add it to referenceBots below. Every bot must be
// deterministic: same state in, same bid out. No Math.random, no clock.
(function (global) {
  "use strict";
  var registry = [];

  function registerBot(bot) {
    if (!bot || typeof bot.bid !== "function" || !bot.id || !bot.name) {
      throw new Error("registerBot needs {id, name, bid(state)}");
    }
    registry = registry.filter(function (b) { return b.id !== bot.id; });
    registry.push(bot);
    return bot;
  }
  function allBots() { return registry.slice(); }
  function botById(id) {
    for (var i = 0; i < registry.length; i++) if (registry[i].id === id) return registry[i];
    return registry[0];
  }

  // Shared guard: never bid when the order cannot fit or cannot profit.
  function fits(state) {
    return state.myCapacity >= state.size && state.ceiling > state.cost;
  }
  function clampBid(state, bid) {
    if (!fits(state)) return null;
    bid = Math.round(bid);
    if (bid <= state.cost) bid = state.cost + 1;
    if (bid > state.ceiling) bid = state.ceiling;
    return bid > state.cost ? bid : null;
  }
  // How scarce capacity is: 0 = plenty for the orders left, 1 = starving.
  function scarcity(state) {
    var wanted = state.ordersLeft * 3; // average order is 3 units
    return Math.max(0, Math.min(1, 1 - state.myCapacity / Math.max(1, wanted)));
  }

  // Sprint: bids one point over cost to win volume, whatever the ceiling.
  registerBot({
    id: "sprint", name: "Sprint", color: "#ffb020",
    blurb: "Bids cost + 1 to win volume. Fills its 24 capacity early, then watches.",
    bid: function (state) { return clampBid(state, state.cost + 1); },
  });

  // Marge: bids for margin, halfway between cost and ceiling, and only
  // when the ceiling leaves at least 5 points of profit.
  registerBot({
    id: "marge", name: "Marge", color: "#2dd4bf",
    blurb: "Bids halfway to the ceiling and skips thin orders. Few wins, fat ones.",
    bid: function (state) {
      if (state.ceiling - state.cost < 5) return null;
      return clampBid(state, state.cost + (state.ceiling - state.cost) * 0.55);
    },
  });

  // Taktik v1: adapts to remaining capacity and orders left, coarsely.
  registerBot({
    id: "taktik-v1", name: "Taktik v1", color: "#7dd3fc",
    blurb: "First adaptive version: margin grows as capacity gets scarce.",
    bid: function (state) {
      var s = scarcity(state);
      var share = 0.15 + 0.5 * s;
      return clampBid(state, state.cost + (state.ceiling - state.cost) * share);
    },
  });

  // Taktik v2: v1 plus endgame logic. When capacity can cover every
  // remaining order it bids cost + 1; when starving it protects the last
  // units for high ceilings and passes on size-5 orders late.
  registerBot({
    id: "taktik-v2", name: "Taktik v2", color: "#38bdf8",
    blurb: "v1 plus an endgame: spends freely when capacity is ample, guards it when scarce.",
    bid: function (state) {
      if (!fits(state)) return null;
      var maxFuture = state.ordersLeft * 5;
      if (state.myCapacity >= maxFuture) return clampBid(state, state.cost + 1);
      var s = scarcity(state);
      if (s > 0.72 && state.size >= 5 && state.ceiling - state.cost < 9) return null;
      if (s > 0.85 && state.ceiling - state.cost < 6) return null;
      var share = 0.1 + 0.55 * s;
      // Small orders are cheap capacity: shave the bid to win them.
      if (state.size <= 2) share *= 0.7;
      return clampBid(state, state.cost + (state.ceiling - state.cost) * share);
    },
  });

  // Zufall-fix: seeded pseudo-random. The same seed, leg, seat and order
  // always produce the same bid, so its duels replay exactly.
  registerBot({
    id: "zufall-fix", name: "Zufall-fix", color: "#f472b6",
    blurb: "Seeded pseudo-random bids. Chaotic, but the same seed replays it exactly.",
    bid: function (state) {
      if (!fits(state)) return null;
      var key = state.seed + ":" + state.leg + ":" + state.seat + ":" + state.orderIndex;
      var h = parseInt(global.BotArena.engine.hashText(key).slice(0, 8), 16);
      var roll = (h % 1000) / 1000;
      if (roll < 0.12) return null; // sometimes just passes
      return clampBid(state, state.cost + 1 + roll * (state.ceiling - state.cost - 1));
    },
  });

  // Kapitaen: capacity accountant. Prices each unit: it only bids when
  // the profit per capacity unit clears a bar that rises as capacity falls.
  registerBot({
    id: "kapitaen", name: "Kapitaen", color: "#a3e635",
    blurb: "Prices profit per capacity unit and refuses orders that waste the hold.",
    bid: function (state) {
      if (!fits(state)) return null;
      var s = scarcity(state);
      var barPerUnit = 0.4 + 1.6 * s;
      var bestProfit = state.ceiling - state.cost;
      if (bestProfit / state.size < barPerUnit) return null;
      var target = state.cost + Math.max(1, Math.round(state.size * barPerUnit));
      return clampBid(state, Math.min(target, state.cost + bestProfit * 0.6));
    },
  });

  global.BotArena = global.BotArena || {};
  global.BotArena.bots = {
    registerBot: registerBot, allBots: allBots, botById: botById,
    botInterfaceDoc: "bid(state) -> integer bid | null (pass). state = {seed, leg, seat, orderIndex, ordersLeft, size, ceiling, cost, myCapacity, myScore}",
  };
})(typeof window !== "undefined" ? window : globalThis);

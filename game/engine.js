/*
 * BotArena engine — deterministic sealed-bid delivery duels.
 * Works in the browser (window.BotArena) and in Node (module.exports).
 * No network, no Math.random, no Date: same seed + same bots => same log.
 */
(function (global) {
  "use strict";

  var ORDERS_PER_DUEL = 30;
  var START_CAPACITY = 24;
  var COST_PER_UNIT = 3;

  /* ---------- deterministic PRNG (mulberry32 over a string hash) ---------- */
  function hashString(str) {
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < str.length; i++) {
      var ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0) * 4294967296 + (h1 >>> 0);
  }

  function mulberry32(seedInt) {
    var a = seedInt >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* Short stable hash of any JSON-serialisable value (FNV-1a, hex). */
  function logHash(value) {
    var s = JSON.stringify(value);
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return ("0000000" + (h >>> 0).toString(16)).slice(-8);
  }

  /* ---------- order sequence ---------- */
  function generateOrders(seed) {
    var rng = mulberry32(hashString("botarena:" + String(seed)) % 4294967296);
    var orders = [];
    for (var i = 0; i < ORDERS_PER_DUEL; i++) {
      var size = 1 + Math.floor(rng() * 5);            // 1..5 capacity units
      var cost = size * COST_PER_UNIT;
      // Ceiling 8..28, always leaving at least a small profitable margin
      // so that a valid bid exists for every order.
      var lo = Math.max(8, cost + 2);
      var ceiling = lo + Math.floor(rng() * (28 - lo + 1));
      orders.push({ index: i, size: size, ceiling: ceiling, cost: cost });
    }
    return orders;
  }

  /* ---------- bid validation ---------- */
  function validateBid(bid, order, capacityLeft) {
    if (bid === null || bid === undefined) return { valid: false, reason: "pass" };
    if (!Number.isInteger(bid)) return { valid: false, reason: "not an integer" };
    if (capacityLeft < order.size) return { valid: false, reason: "not enough capacity" };
    if (bid <= order.cost) return { valid: false, reason: "at or below cost (" + order.cost + ")" };
    if (bid > order.ceiling) return { valid: false, reason: "above price ceiling (" + order.ceiling + ")" };
    return { valid: true, reason: "valid" };
  }

  /*
   * One leg: botSeat0 has fixed seat priority (wins ties), botSeat1 does not.
   * A bot is a function(state) -> integer bid | null (pass).
   * state = { orderIndex, ordersLeft, size, ceiling, cost, capacityLeft, seat }
   * Bots only see what the brief allows: order size, price ceiling, own
   * remaining capacity (plus orders left / seat, which are public facts).
   */
  function playLeg(orders, botsBySeat, namesBySeat, legNumber) {
    var capacity = [START_CAPACITY, START_CAPACITY];
    var score = [0, 0];
    var entries = [];
    for (var i = 0; i < orders.length; i++) {
      var order = orders[i];
      var bids = [null, null];
      var checks = [null, null];
      for (var seat = 0; seat < 2; seat++) {
        var state = {
          orderIndex: i,
          ordersLeft: orders.length - i,
          size: order.size,
          ceiling: order.ceiling,
          cost: order.cost,
          capacityLeft: capacity[seat],
          seat: seat
        };
        var raw;
        try { raw = botsBySeat[seat](state); } catch (e) { raw = null; }
        bids[seat] = raw === undefined ? null : raw;
        checks[seat] = validateBid(bids[seat], order, capacity[seat]);
      }
      var winnerSeat = -1;
      var why;
      if (checks[0].valid && checks[1].valid) {
        if (bids[0] < bids[1]) { winnerSeat = 0; why = namesBySeat[0] + " bid lower (" + bids[0] + " < " + bids[1] + ")"; }
        else if (bids[1] < bids[0]) { winnerSeat = 1; why = namesBySeat[1] + " bid lower (" + bids[1] + " < " + bids[0] + ")"; }
        else { winnerSeat = 0; why = "equal bids (" + bids[0] + ") — fixed seat priority goes to seat 0 (" + namesBySeat[0] + ")"; }
      } else if (checks[0].valid) {
        winnerSeat = 0; why = namesBySeat[1] + " had no valid bid (" + checks[1].reason + ")";
      } else if (checks[1].valid) {
        winnerSeat = 1; why = namesBySeat[0] + " had no valid bid (" + checks[0].reason + ")";
      } else {
        why = "no valid bid (" + namesBySeat[0] + ": " + checks[0].reason + "; " + namesBySeat[1] + ": " + checks[1].reason + ")";
      }
      var profit = 0;
      if (winnerSeat >= 0) {
        capacity[winnerSeat] -= order.size;
        profit = bids[winnerSeat] - order.cost;
        score[winnerSeat] += profit;
      }
      entries.push({
        leg: legNumber,
        index: i,
        size: order.size,
        ceiling: order.ceiling,
        cost: order.cost,
        seat0: { name: namesBySeat[0], bid: bids[0], valid: checks[0].valid, reason: checks[0].reason, capacityAfter: capacity[0], scoreAfter: score[0] },
        seat1: { name: namesBySeat[1], bid: bids[1], valid: checks[1].valid, reason: checks[1].reason, capacityAfter: capacity[1], scoreAfter: score[1] },
        winner: winnerSeat >= 0 ? namesBySeat[winnerSeat] : null,
        winnerSeat: winnerSeat,
        profit: profit,
        why: why
      });
    }
    return { entries: entries, scoreBySeat: score, capacityBySeat: capacity };
  }

  /*
   * A duel: the same 30 orders played twice with seats swapped.
   * botA/botB are { name, bid(state) } objects.
   */
  function playDuel(botA, botB, seed) {
    var orders = generateOrders(seed);
    var leg1 = playLeg(orders, [botA.bid, botB.bid], [botA.name, botB.name], 1);
    var leg2 = playLeg(orders, [botB.bid, botA.bid], [botB.name, botA.name], 2);
    var totalA = leg1.scoreBySeat[0] + leg2.scoreBySeat[1];
    var totalB = leg1.scoreBySeat[1] + leg2.scoreBySeat[0];
    var log = {
      game: "BotArena",
      version: 1,
      seed: String(seed),
      botA: botA.name,
      botB: botB.name,
      orders: orders,
      legs: [leg1.entries, leg2.entries],
      totals: { A: totalA, B: totalB },
      winner: totalA > totalB ? botA.name : totalB > totalA ? botB.name : null
    };
    log.hash = logHash({ seed: log.seed, botA: log.botA, botB: log.botB, legs: log.legs, totals: log.totals });
    return log;
  }

  /* ---------- built-in reference bots (all deterministic) ---------- */
  function clampBid(bid, state) {
    if (state.capacityLeft < state.size) return null;
    if (bid <= state.cost) bid = state.cost + 1;
    if (bid > state.ceiling) bid = state.ceiling;
    if (bid <= state.cost) return null;
    return bid;
  }

  var BOTS = [
    {
      name: "Sprint",
      blurb: "Bids the minimum valid price to win volume.",
      bid: function (s) { return clampBid(s.cost + 1, s); }
    },
    {
      name: "Marge",
      blurb: "Bids for margin: cost + 3 points per capacity unit, capped at the ceiling.",
      bid: function (s) { return clampBid(s.cost + 3 * s.size, s); }
    },
    {
      name: "Taktik",
      blurb: "Adapts markup to remaining capacity and orders left; skips thin orders when capacity is scarce.",
      bid: function (s) {
        if (s.capacityLeft < s.size) return null;
        var scarcity = s.capacityLeft / Math.max(1, s.ordersLeft); // capacity per remaining order
        var marginPerUnit = (s.ceiling - s.cost) / s.size;
        if (scarcity < 0.55 && marginPerUnit < 1.6 && s.ordersLeft > 4) return null; // save capacity
        var markup = scarcity > 1.1 ? 1 : scarcity > 0.75 ? 2 : 3;
        return clampBid(s.cost + markup * s.size, s);
      }
    },
    {
      name: "Zufall-fix",
      blurb: "Seeded pseudo-random bid between cost+1 and the ceiling (pure function of the visible state).",
      bid: function (s) {
        if (s.capacityLeft < s.size) return null;
        var h = hashString(["zufall", s.orderIndex, s.size, s.ceiling, s.capacityLeft, s.seat].join(":"));
        var frac = (h % 1000) / 1000;
        var span = s.ceiling - (s.cost + 1);
        return clampBid(s.cost + 1 + Math.floor(frac * (span + 1)), s);
      }
    },
    {
      name: "Taktik v2",
      blurb: "Taktik variant for version comparison: stricter selectivity, endgame discount.",
      bid: function (s) {
        if (s.capacityLeft < s.size) return null;
        var scarcity = s.capacityLeft / Math.max(1, s.ordersLeft);
        var marginPerUnit = (s.ceiling - s.cost) / s.size;
        var endgame = s.ordersLeft <= 5;
        if (!endgame && scarcity < 0.7 && marginPerUnit < 2.0) return null;
        var markup = endgame ? 1 : scarcity > 1.0 ? 2 : 3;
        return clampBid(s.cost + markup * s.size, s);
      }
    }
  ];

  function botByName(name) {
    for (var i = 0; i < BOTS.length; i++) if (BOTS[i].name === name) return BOTS[i];
    return null;
  }

  /* ---------- leaderboard: round-robin, every pair, both seat orders ---------- */
  function leaderboard(bots, seeds) {
    var table = {};
    bots.forEach(function (b) {
      table[b.name] = { name: b.name, wins: 0, draws: 0, losses: 0, points: 0, scoreSum: 0, duels: 0 };
    });
    for (var i = 0; i < bots.length; i++) {
      for (var j = i + 1; j < bots.length; j++) {
        for (var k = 0; k < seeds.length; k++) {
          // Each duel already plays both seat orders (leg 1 + swapped leg 2).
          var log = playDuel(bots[i], bots[j], seeds[k]);
          var a = table[bots[i].name], b = table[bots[j].name];
          a.duels++; b.duels++;
          a.scoreSum += log.totals.A; b.scoreSum += log.totals.B;
          if (log.totals.A > log.totals.B) { a.wins++; b.losses++; a.points += 3; }
          else if (log.totals.B > log.totals.A) { b.wins++; a.losses++; b.points += 3; }
          else { a.draws++; b.draws++; a.points += 1; b.points += 1; }
        }
      }
    }
    return Object.keys(table).map(function (n) {
      var r = table[n];
      r.avgScore = r.duels ? Math.round((r.scoreSum / r.duels) * 10) / 10 : 0;
      return r;
    }).sort(function (x, y) { return y.points - x.points || y.avgScore - x.avgScore; });
  }

  /*
   * Version comparison: version X and Y each face the same three opponents
   * on the same seeds. Returns per-opponent totals plus the list of orders
   * (leg+index) where the outcome for the versioned bot changed.
   */
  function compareVersions(botX, botY, opponents, seeds) {
    var rows = [];
    var changed = [];
    var totalX = 0, totalY = 0;
    opponents.forEach(function (opp) {
      var sumX = 0, sumY = 0, winsX = 0, winsY = 0;
      seeds.forEach(function (seed) {
        var lx = playDuel(botX, opp, seed);
        var ly = playDuel(botY, opp, seed);
        sumX += lx.totals.A; sumY += ly.totals.A;
        if (lx.totals.A > lx.totals.B) winsX++;
        if (ly.totals.A > ly.totals.B) winsY++;
        for (var leg = 0; leg < 2; leg++) {
          for (var idx = 0; idx < ORDERS_PER_DUEL; idx++) {
            var ex = lx.legs[leg][idx], ey = ly.legs[leg][idx];
            var xWon = ex.winner === botX.name, yWon = ey.winner === botY.name;
            if (xWon !== yWon || (xWon && ex.profit !== ey.profit)) {
              changed.push({
                opponent: opp.name, seed: String(seed), leg: leg + 1, index: idx,
                size: ex.size, ceiling: ex.ceiling,
                x: xWon ? "won +" + ex.profit : "lost/passed",
                y: yWon ? "won +" + ey.profit : "lost/passed"
              });
            }
          }
        }
      });
      rows.push({ opponent: opp.name, seeds: seeds.length, scoreX: sumX, scoreY: sumY, diff: sumY - sumX, winsX: winsX, winsY: winsY });
      totalX += sumX; totalY += sumY;
    });
    return { botX: botX.name, botY: botY.name, rows: rows, totalX: totalX, totalY: totalY, diff: totalY - totalX, changedOrders: changed };
  }

  var api = {
    ORDERS_PER_DUEL: ORDERS_PER_DUEL,
    START_CAPACITY: START_CAPACITY,
    COST_PER_UNIT: COST_PER_UNIT,
    hashString: hashString,
    logHash: logHash,
    generateOrders: generateOrders,
    validateBid: validateBid,
    playLeg: playLeg,
    playDuel: playDuel,
    BOTS: BOTS,
    botByName: botByName,
    leaderboard: leaderboard,
    compareVersions: compareVersions
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.BotArena = api;
})(typeof window !== "undefined" ? window : globalThis);

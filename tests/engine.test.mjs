// BotArena automated tests — run: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const E = require("../game/engine.js");
const Strategy = require("../strategy/strategy.js");

const [Sprint, Marge, Taktik, Zufall] = E.BOTS;

test("determinism: same seed + same bots => identical log and hash", () => {
  const a = E.playDuel(Taktik, Marge, "arena-1");
  const b = E.playDuel(Taktik, Marge, "arena-1");
  assert.deepEqual(a, b);
  assert.equal(a.hash, b.hash);
  assert.match(a.hash, /^[0-9a-f]{8}$/);
});

test("different seed => different order sequence", () => {
  assert.notDeepEqual(E.generateOrders("s1"), E.generateOrders("s2"));
});

test("duel shape: 30 orders played twice with seats swapped", () => {
  const log = E.playDuel(Sprint, Zufall, "shape");
  assert.equal(log.orders.length, 30);
  assert.equal(log.legs.length, 2);
  assert.equal(log.legs[0].length, 30);
  assert.equal(log.legs[1].length, 30);
  // identical order sequence in both legs
  for (let i = 0; i < 30; i++) {
    assert.equal(log.legs[0][i].size, log.legs[1][i].size);
    assert.equal(log.legs[0][i].ceiling, log.legs[1][i].ceiling);
  }
  // seats swapped: leg1 seat0 is Sprint, leg2 seat0 is Zufall-fix
  assert.equal(log.legs[0][0].seat0.name, "Sprint");
  assert.equal(log.legs[1][0].seat0.name, "Zufall-fix");
  for (const o of log.orders) {
    assert.ok(o.size >= 1 && o.size <= 5);
    assert.ok(o.ceiling >= 8 && o.ceiling <= 28);
    assert.equal(o.cost, o.size * 3);
  }
});

test("capacity & scoring rules hold on every order", () => {
  for (const seed of ["a", "b", "c", "arena-1", "league-7"]) {
    for (const [x, y] of [[Sprint, Marge], [Taktik, Zufall], [Strategy, Taktik]]) {
      const log = E.playDuel(x, y, seed);
      let totalA = 0, totalB = 0;
      log.legs.forEach((entries, legIdx) => {
        const cap = [24, 24], score = [0, 0];
        for (const e of entries) {
          for (const [seat, s] of [[0, e.seat0], [1, e.seat1]]) {
            if (s.valid) {
              assert.ok(Number.isInteger(s.bid));
              assert.ok(s.bid > e.cost, "valid bid above cost");
              assert.ok(s.bid <= e.ceiling, "valid bid not above ceiling");
            }
          }
          if (e.winnerSeat >= 0) {
            const w = e.winnerSeat === 0 ? e.seat0 : e.seat1;
            const l = e.winnerSeat === 0 ? e.seat1 : e.seat0;
            assert.ok(w.valid);
            if (l.valid) assert.ok(w.bid <= l.bid, "lowest valid bid wins");
            if (l.valid && w.bid === l.bid) assert.equal(e.winnerSeat, 0, "tie -> seat 0");
            cap[e.winnerSeat] -= e.size;
            score[e.winnerSeat] += w.bid - e.cost;
            assert.equal(e.profit, w.bid - e.cost);
          } else {
            assert.equal(e.profit, 0);
            assert.ok(!e.seat0.valid && !e.seat1.valid);
          }
          assert.ok(cap[0] >= 0 && cap[1] >= 0, "capacity never negative");
          assert.equal(e.seat0.capacityAfter, cap[0]);
          assert.equal(e.seat1.capacityAfter, cap[1]);
          assert.equal(e.seat0.scoreAfter, score[0]);
          assert.equal(e.seat1.scoreAfter, score[1]);
        }
        if (legIdx === 0) { totalA += score[0]; totalB += score[1]; }
        else { totalA += score[1]; totalB += score[0]; }
      });
      assert.equal(log.totals.A, totalA);
      assert.equal(log.totals.B, totalB);
      assert.equal(log.winner, totalA > totalB ? x.name : totalB > totalA ? y.name : null);
    }
  }
});

test("invalid bids are rejected: below cost, above ceiling, no capacity, non-integer", () => {
  const order = { index: 0, size: 2, ceiling: 20, cost: 6 };
  assert.equal(E.validateBid(6, order, 24).valid, false);   // at cost
  assert.equal(E.validateBid(5, order, 24).valid, false);   // below cost
  assert.equal(E.validateBid(21, order, 24).valid, false);  // above ceiling
  assert.equal(E.validateBid(10, order, 1).valid, false);   // capacity 1 < size 2
  assert.equal(E.validateBid(10.5, order, 24).valid, false);
  assert.equal(E.validateBid(null, order, 24).valid, false); // pass
  assert.equal(E.validateBid(7, order, 24).valid, true);
  assert.equal(E.validateBid(20, order, 2).valid, true);
});

test("a bot that always bids invalidly scores 0 and never spends capacity", () => {
  const cheat = { name: "Cheat", bid: () => 1 };
  const log = E.playDuel(cheat, Sprint, "cheat");
  assert.equal(log.totals.A, 0);
  assert.equal(log.legs[0][29].seat0.capacityAfter, 24);
});

test("equal bids: fixed seat priority, and it swaps with the seats", () => {
  const twin1 = { name: "Twin1", bid: s => (s.capacityLeft >= s.size ? s.cost + 2 : null) };
  const twin2 = { name: "Twin2", bid: s => (s.capacityLeft >= s.size ? s.cost + 2 : null) };
  const log = E.playDuel(twin1, twin2, "twins");
  // Leg 1 seat 0 = Twin1 wins every tie; leg 2 seat 0 = Twin2 wins every tie.
  assert.equal(log.legs[0][0].winner, "Twin1");
  assert.equal(log.legs[1][0].winner, "Twin2");
  assert.equal(log.totals.A, log.totals.B); // symmetric => draw
  assert.equal(log.winner, null);
});

test("at least four built-in deterministic bots", () => {
  assert.ok(E.BOTS.length >= 4);
  for (const bot of E.BOTS) {
    const s = { orderIndex: 3, ordersLeft: 27, size: 3, ceiling: 20, cost: 9, capacityLeft: 18, seat: 0 };
    assert.equal(bot.bid(s), bot.bid({ ...s }), bot.name + " is a pure function of state");
  }
});

test("leaderboard: round-robin points and averages are consistent", () => {
  const seeds = Array.from({ length: 12 }, (_, i) => "league-" + (i + 1));
  const rows = E.leaderboard(E.BOTS, seeds);
  assert.equal(rows.length, E.BOTS.length);
  for (const r of rows) {
    assert.equal(r.wins + r.draws + r.losses, r.duels);
    assert.equal(r.points, r.wins * 3 + r.draws);
    assert.equal(r.duels, (E.BOTS.length - 1) * seeds.length);
    assert.ok(r.avgScore > 0);
  }
  // total wins == total losses across the league
  assert.equal(rows.reduce((n, r) => n + r.wins, 0), rows.reduce((n, r) => n + r.losses, 0));
  // sorted by points desc
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1].points >= rows[i].points);
  // deterministic
  assert.deepEqual(E.leaderboard(E.BOTS, seeds), rows);
});

test("version comparison: same opponents/seeds, diff and changed orders", () => {
  const opponents = ["Sprint", "Marge", "Zufall-fix"].map(n => E.botByName(n));
  const seeds = ["compare-1", "compare-2", "compare-3", "compare-4", "compare-5"];
  const r = E.compareVersions(E.botByName("Taktik"), E.botByName("Taktik v2"), opponents, seeds);
  assert.equal(r.rows.length, 3);
  assert.equal(r.diff, r.totalY - r.totalX);
  for (const row of r.rows) assert.equal(row.diff, row.scoreY - row.scoreX);
  assert.ok(Array.isArray(r.changedOrders));
  for (const c of r.changedOrders) {
    assert.ok(c.leg === 1 || c.leg === 2);
    assert.ok(c.index >= 0 && c.index < 30);
  }
  // comparing a bot with itself: zero diff, no changed orders
  const same = E.compareVersions(Taktik, Taktik, opponents, seeds);
  assert.equal(same.diff, 0);
  assert.equal(same.changedOrders.length, 0);
});

test("strategy: deterministic, always valid-or-pass, beats reference bots", () => {
  const s = { orderIndex: 5, ordersLeft: 25, size: 4, ceiling: 26, cost: 12, capacityLeft: 20, seat: 1 };
  assert.equal(Strategy.bid(s), Strategy.bid({ ...s }));
  // fuzz visible states: never returns an invalid bid
  for (let size = 1; size <= 5; size++)
    for (let ceiling = 8; ceiling <= 28; ceiling++)
      for (const capacityLeft of [0, 1, 3, 7, 15, 24])
        for (const ordersLeft of [1, 3, 10, 30]) {
          const state = { orderIndex: 30 - ordersLeft, ordersLeft, size, ceiling, cost: size * 3, capacityLeft, seat: 0 };
          const b = Strategy.bid(state);
          if (b !== null) assert.ok(E.validateBid(b, { size, ceiling, cost: size * 3 }, capacityLeft).valid,
            `invalid bid ${b} for ${JSON.stringify(state)}`);
        }
  // win rate vs the four reference bots, 60 seeds each
  let wins = 0, total = 0;
  for (const opp of [Sprint, Marge, Taktik, Zufall]) {
    for (let i = 1; i <= 60; i++) {
      const log = E.playDuel(Strategy, opp, "seed-" + i);
      total++; if (log.totals.A > log.totals.B) wins++;
    }
  }
  assert.ok(wins / total >= 0.9, `strategy win rate ${wins}/${total}`);
});

test("JSON export/import round-trip preserves log and hash", () => {
  const log = E.playDuel(Taktik, Zufall, "export-1");
  const revived = JSON.parse(JSON.stringify(log));
  assert.deepEqual(revived, log);
  const check = E.logHash({ seed: revived.seed, botA: revived.botA, botB: revived.botB, legs: revived.legs, totals: revived.totals });
  assert.equal(check, log.hash);
});

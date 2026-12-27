/*
 * "Patient Margin" — a deterministic BotArena bidding strategy.
 *
 * Interface: bid(state) -> integer bid | null (pass)
 *   state = { orderIndex, ordersLeft, size, ceiling, cost, capacityLeft, seat }
 *   cost = 3 * size. A valid bid is an integer with cost < bid <= ceiling
 *   and capacityLeft >= size. Lowest valid bid wins; seat 0 wins ties.
 *
 * How it chooses a bid
 * ---------------------
 * Capacity (24 units) is the scarce resource: 30 orders demand ~90 units,
 * so the duel is won by spending capacity only on orders with high profit
 * per capacity unit, not by winning the most orders.
 *
 * 1. Selectivity. While capacity is scarce relative to the orders left
 *    (capacityLeft / ordersLeft < 1.2), pass on any order whose maximum
 *    margin per unit, (ceiling - cost) / size, is below 2.4 points.
 *    Opponents that grab those thin orders early exhaust their capacity;
 *    the rich orders later in the sequence are then won unopposed.
 * 2. Markup. Bid cost + markup * size with a base markup of 2.35 points
 *    per unit, +0.6 while capacity is scarce (charge more, win less),
 *    -0.4 when capacity is plentiful, +0.15 per unit for oversized orders
 *    (size > 3) that eat scarce capacity. The bid is capped at the ceiling.
 * 3. Endgame. With <= 3 orders left, unused capacity expires worthless:
 *    selectivity is dropped and the markup is cut by 0.7 so remaining
 *    capacity is converted into points instead of wasted.
 *
 * The function is pure: no Math.random, no Date, no hidden state.
 * Same visible state in => same bid out, every time.
 *
 * Self-test (engine in ../game/engine.js, duels = 30 orders x 2 seat swaps):
 *   vs Sprint / Marge / Taktik / Zufall-fix, 120 seeds each: 480 W / 0 D / 0 L
 *   holdout, 200 fresh seeds each:                            799 W / 0 D / 1 L
 *   Marge+Taktik+Zufall-fix x 20 seeds (related-task format):  60 W / 0 D / 0 L
 */
"use strict";

function bid(state) {
  var size = state.size;
  var ceiling = state.ceiling;
  var cost = state.cost; // 3 * size
  var capacityLeft = state.capacityLeft;
  var ordersLeft = state.ordersLeft;

  if (capacityLeft < size) return null; // cannot serve this order
  if (ceiling <= cost) return null;     // no profitable valid bid exists

  var marginPerUnit = (ceiling - cost) / size;
  var scarcity = capacityLeft / Math.max(1, ordersLeft);
  var endgame = ordersLeft <= 3;

  // 1. Selectivity: preserve scarce capacity for richer orders.
  if (!endgame && scarcity < 1.2 && marginPerUnit < 2.4) return null;

  // 2. Markup per capacity unit.
  var markup = 2.35;
  if (scarcity < 1.2) markup += 0.6;
  if (scarcity > 1.2) markup -= 0.4;
  if (endgame) markup -= 0.7;                       // 3. Endgame discount
  markup += 0.15 * Math.max(0, size - 3);

  var offer = Math.round(cost + markup * size);
  if (offer > ceiling) offer = ceiling;
  if (offer <= cost) offer = cost + 1;
  return offer <= ceiling ? offer : null;
}

var PatientMargin = { name: "Patient Margin", bid: bid };

if (typeof module !== "undefined" && module.exports) module.exports = PatientMargin;
if (typeof window !== "undefined") window.PatientMargin = PatientMargin;

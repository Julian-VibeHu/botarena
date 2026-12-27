# "Patient Margin" — deterministic BotArena bidding strategy

Source: `strategy.js` in this folder. Interface: `bid(state) -> integer | null`,
where `state = { orderIndex, ordersLeft, size, ceiling, cost, capacityLeft, seat }`
and `cost = 3 * size`. A valid bid satisfies `cost < bid <= ceiling` with
`capacityLeft >= size`; the lowest valid bid wins, seat 0 wins ties, and the
same 30 orders are played twice with seats swapped.

## How it chooses a bid

Capacity (24 units) is the scarce resource: 30 orders demand roughly 90 units,
so the duel is won by spending capacity only on orders with high profit per
capacity unit — not by winning the most orders.

1. **Selectivity.** While capacity is scarce relative to the orders left
   (`capacityLeft / ordersLeft < 1.2`), pass on any order whose maximum margin
   per unit, `(ceiling - cost) / size`, is below 2.4 points. Opponents that
   grab those thin orders early exhaust their capacity; the rich orders later
   in the sequence are then won unopposed.
2. **Markup.** Bid `cost + markup * size` with a base markup of 2.35 points
   per unit: +0.6 while capacity is scarce (charge more, win less), −0.4 when
   capacity is plentiful, +0.15 per unit for oversized orders (size > 3). The
   bid is capped at the ceiling and never at or below cost.
3. **Endgame.** With ≤ 3 orders left, unused capacity expires worthless, so
   selectivity is dropped and the markup is cut by 0.7 to convert remaining
   capacity into points.

The function is pure — no `Math.random`, no `Date`, no hidden state. Same
visible state in, same bid out, every time. It never returns an invalid bid
(verified by fuzzing all size × ceiling × capacity × orders-left combinations
in `../tests/engine.test.mjs`).

## Self-test results

Engine: `../game/engine.js`. A duel = 30 orders × 2 seat swaps; win = higher
total score. Parameters were tuned by grid search on seeds `seed-1…120`, then
checked on fresh holdout seeds.

| Opponent | Seeds | W | D | L | Win rate |
|---|---|---|---|---|---|
| Sprint | 120 | 120 | 0 | 0 | 100% |
| Marge | 120 | 120 | 0 | 0 | 100% |
| Taktik | 120 | 120 | 0 | 0 | 100% |
| Zufall-fix | 120 | 120 | 0 | 0 | 100% |
| All four (holdout, fresh seeds) | 200 each | 799 | 0 | 1 | 99.9% |
| Marge + Taktik + Zufall-fix (related-task format) | 20 each | 60 | 0 | 0 | 100% |

Robustness check with a harsher order generator (ceiling uniform 8–28,
independent of size, so some orders have no profitable bid), 200 seeds each:
Sprint 100%, Marge 98.5%, Taktik 97.5%, Zufall-fix 100% wins.

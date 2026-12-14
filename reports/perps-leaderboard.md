# Perps leaderboard (ours) — 2026-12-14

Built from 15,727 fills of 6 wallets discovered on Polymarket's public boards.
Ranked by **consistency** (t-statistic of daily net PnL), after the copyability gate. Polymarket ranks by raw PnL.

**PnL check:** our fills-based PnL is within 15% of Polymarket's all-time number for 4 of 6 wallets (complete history, not truncated).

## Top 0 copy candidates (0 pass the gate)

| # | Wallet | PM all-time rank | Net PnL | PM PnL | t-stat | Win rate (cycles) | Realizing orders | Median hold | Max DD | Taker | Top instrument | Last fill |
|---|---|---|---|---|---|---|---|---|---|---|---|---|

## Why wallets fail the gate

| Rule | Wallets | Meaning |
|---|---|---|
| one-big-day | 5 | best day is over 35% of the profit from winning days |
| maker | 3 | over 70% of notional as maker; a copier pays taker |
| inactive | 3 | no fill in 14 days |
| pnl-mismatch | 2 | our PnL differs from Polymarket's by over 15% (history incomplete) |

A wallet can fail several rules. Full rows: `data/perps/leaderboard.json`.

## Polymarket's top 10 by all-time PnL, through our gate

| PM rank | Wallet | PM PnL | Our net | Realizing orders | Median hold | Taker | Fails |
|---|---|---|---|---|---|---|---|
| 1 | `0x9f07…f99a` | $466,884 | $466,754 | 4206 | 1280 min | 16% | maker |
| 2 | `0xf958…1831` | $263,299 | $220,465 | 1325 | 25023 min | 47% | inactive, one-big-day, pnl-mismatch |
| 3 | `0x8246…4aa2` | $169,323 | $201,994 | 97 | 73901 min | 58% | inactive, one-big-day, pnl-mismatch |
| 4 | `0xe0eb…8a39` | $156,507 | $134,991 | 1594 | 10221 min | 27% | inactive, one-big-day, maker |
| 5 | `0x5806…0cc8` | $147,164 | $141,313 | 35 | 2226 min | 100% | one-big-day |
| 8 | `0xeef9…4977` | $116,985 | $115,306 | 603 | 5609 min | 12% | one-big-day, maker |

Notes: net PnL = realized − fees (+ funding estimate for the leading candidates). Funding is estimated from public hourly rates at entry price.
Max DD is on daily realized PnL. "Taker" is the share of the wallet's notional traded as taker.

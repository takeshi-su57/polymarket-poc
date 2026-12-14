# Perps leaderboard (ours) — as of 2026-11-14 (fills before that date only)

Built from 71,324 fills of 94 wallets discovered on Polymarket's public boards.
Ranked by **consistency** (t-statistic of daily net PnL), after the copyability gate. Polymarket ranks by raw PnL.

**PnL check:** our fills-based PnL is within 15% of Polymarket's all-time number for 0 of 0 wallets (complete history, not truncated).

## Top 6 copy candidates (6 pass the gate)

| # | Wallet | PM all-time rank | Net PnL | PM PnL | t-stat | Win rate (cycles) | Realizing orders | Median hold | Max DD | Taker | Top instrument | Last fill |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `0xbc35…0550` | 109 | $9,922 |  | 1.3 | 76% (122) | 306 | 5.8 h | $5,601 | 95% | ETH-USD (75%) | 0 d ago |
| 2 | `0x0c4a…281e` | 17 | $11,062 |  | 1.1 | 76% (55) | 273 | 79 min | $5,986 | 78% | WTIOIL-USD (46%) | 1 d ago |
| 3 | `0x15e8…7500` | 122 | $1,826 |  | 1.0 | 46% (232) | 451 | 48.0 h | $902 | 78% | SOL-USD (7%) | 1 d ago |
| 4 | `0xf649…4e05` | 76 | $3,990 |  | 0.8 | 54% (65) | 878 | 105 min | $4,435 | 71% | BRENTOIL-USD (43%) | 1 d ago |
| 5 | `0x33dd…7f0c` | – | $503 |  | 0.4 | 66% (38) | 93 | 9.8 h | $1,729 | 75% | WTIOIL-USD (97%) | 1 d ago |
| 6 | `0x4cfc…fb7b` | 381 | $133 |  | 0.2 | 36% (42) | 50 | 44.7 h | $622 | 97% | BTC-USD (55%) | 1 d ago |

## Why wallets fail the gate

| Rule | Wallets | Meaning |
|---|---|---|
| one-big-day | 59 | best day is over 35% of the profit from winning days |
| orders<30 | 56 | fewer than 30 orders that realized PnL |
| unprofitable | 48 | not profitable in our window |
| span<14d | 34 | traded over fewer than 14 days |
| inactive | 17 | no fill in 14 days |
| maker | 17 | over 70% of notional as maker; a copier pays taker |
| scalper | 10 | median hold under 15 min; copy delay eats it |
| hft-truncated | 1 | more than 30k fills: market maker / bot, only newest fills kept |

A wallet can fail several rules. Full rows: `data/perps/leaderboard-asof-2026-11-14.json`.

## Polymarket's top 10 by all-time PnL, through our gate

| PM rank | Wallet | PM PnL | Our net | Realizing orders | Median hold | Taker | Fails |
|---|---|---|---|---|---|---|---|
| 1 | `0x9f07…f99a` |  | $1,332 | 94 | 444 min | 34% | span<14d, one-big-day |
| 2 | `0xf958…1831` |  | -$206,499 | 11 | 21335 min | 47% | unprofitable, orders<30 |
| 3 | `0x8246…4aa2` |  | -$2,920 | 0 |  | 61% | unprofitable, orders<30, span<14d, inactive |
| 4 | `0xe0eb…8a39` |  | $134,991 | 1594 | 10221 min | 27% | one-big-day, maker |
| 5 | `0x5806…0cc8` |  | $89,130 | 12 | 235 min | 100% | orders<30, one-big-day |
| 8 | `0xeef9…4977` |  | $23,338 | 124 | 5145 min | 13% | one-big-day, maker |

Notes: net PnL = realized − fees (+ funding estimate for the leading candidates). Funding is estimated from public hourly rates at entry price.
Max DD is on daily realized PnL. "Taker" is the share of the wallet's notional traded as taker.

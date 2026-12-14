# Perps leaderboard (ours) — 2026-12-14

Built from 593,724 fills of 202 wallets discovered on Polymarket's public boards.
Ranked by **consistency** (t-statistic of daily net PnL), after the copyability gate. Polymarket ranks by raw PnL.

**PnL check:** our fills-based PnL is within 15% of Polymarket's all-time number for 167 of 192 wallets (complete history, not truncated).

## Top 17 copy candidates (17 pass the gate)

| # | Wallet | PM all-time rank | Net PnL | PM PnL | t-stat | Win rate (cycles) | Realizing orders | Median hold | Max DD | Taker | Top instrument | Last fill |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `0x9bef…0e82` | 182 | $2,750 | $2,754 | 3.5 | 81% (97) | 1486 | 54 min | $14 | 100% | H100-USD (45%) | 0 d ago |
| 2 | `0x965f…98d2` | 260 | $1,574 | $1,578 | 2.6 | 93% (30) | 250 | 102 min | $15 | 78% | H100-USD (34%) | 0 d ago |
| 3 | `0x15e8…7500` | 122 | $4,721 | $4,717 | 2.3 | 52% (355) | 623 | 46.8 h | $902 | 80% | SOL-USD (10%) | 1 d ago |
| 4 | `0xa9a9…c961` | 206 | $2,392 | $2,392 | 2.2 | 63% (24) | 173 | 74 min | $237 | 53% | ANT-USD (65%) | 4 d ago |
| 5 | `0xc6ec…c9fb` | 233 | $2,009 | $2,022 | 2.0 | 45% (22) | 71 | 3.2 h | $319 | 83% | XMR-USD (30%) | 3 d ago |
| 6 | `0x1d61…fb01` | 308 | $1,194 | $1,198 | 1.9 | 50% (2) | 112 | 57 min | $401 | 45% | BABA-USD (96%) | 0 d ago |
| 7 | `0x0c4a…281e` | 17 | $40,624 | $45,245 | 1.9 | 86% (122) | 2093 | 68 min | $5,986 | 65% | BTC-USD (30%) | 7 d ago |
| 8 | `0x2d51…2e60` | 134 | $3,914 | $3,951 | 1.7 | 60% (35) | 112 | 54.3 h | $1,662 | 37% | PUMP-USD (15%) | 3 d ago |
| 9 | `0x0c3d…199a` | 153 | $3,536 | $3,534 | 1.6 | 68% (28) | 304 | 19.3 h | $611 | 56% | ANT-USD (43%) | 2 d ago |
| 10 | `0x5733…70db` | 38 | $19,763 | $19,762 | 1.2 | 51% (76) | 269 | 2.4 h | $11,361 | 98% | NAS100-USD (89%) | 0 d ago |
| 11 | `0x4cd1…9a2a` | 137 | $3,888 | $3,888 | 1.2 | 45% (55) | 161 | 3.8 h | $1,781 | 57% | ORCL-USD (24%) | 2 d ago |
| 12 | `0xb277…1fbd` | 62 | $10,094 | $10,103 | 1.1 | 55% (82) | 624 | 43 min | $6,034 | 88% | SOL-USD (84%) | 0 d ago |
| 13 | `0xf649…4e05` | 76 | $8,250 | $8,254 | 1.0 | 53% (75) | 972 | 101 min | $4,435 | 74% | BTC-USD (39%) | 3 d ago |
| 14 | `0x4cfc…fb7b` | 381 | $874 | $874 | 1.0 | 35% (68) | 94 | 29.4 h | $622 | 97% | ANT-USD (35%) | 5 d ago |
| 15 | `0x7f37…1876` | 286 | $1,330 | $1,331 | 0.7 | 43% (76) | 76 | 89 min | $1,287 | 95% | HYPE-USD (47%) | 0 d ago |
| 16 | `0xf429…6afe` | 69 | $9,194 | $9,192 | 0.7 | 79% (52) | 55 | 38 min | $11,244 | 63% | ANT-USD (77%) | 1 d ago |
| 17 | `0x9c13…3397` | 97 | $6,758 | $6,760 | 0.5 | 73% (11) | 591 | 10.1 h | $9,606 | 55% | ANT-USD (35%) | 0 d ago |

## Why wallets fail the gate

| Rule | Wallets | Meaning |
|---|---|---|
| one-big-day | 154 | best day is over 35% of the profit from winning days |
| orders<30 | 79 | fewer than 30 orders that realized PnL |
| span<14d | 64 | traded over fewer than 14 days |
| scalper | 37 | median hold under 15 min; copy delay eats it |
| unprofitable | 32 | not profitable in our window |
| pnl-mismatch | 31 | our PnL differs from Polymarket's by over 15% (history incomplete) |
| maker | 25 | over 70% of notional as maker; a copier pays taker |
| hft-truncated | 7 | more than 30k fills: market maker / bot, only newest fills kept |
| inactive | 3 | no fill in 14 days |

A wallet can fail several rules. Full rows: `data/perps/leaderboard.json`.

## Polymarket's top 10 by all-time PnL, through our gate

| PM rank | Wallet | PM PnL | Our net | Realizing orders | Median hold | Taker | Fails |
|---|---|---|---|---|---|---|---|
| 1 | `0x9f07…f99a` | $466,884 | $466,754 | 4206 | 1280 min | 16% | maker |
| 2 | `0xf958…1831` | $263,299 | $220,465 | 1325 | 25023 min | 47% | inactive, one-big-day, pnl-mismatch |
| 3 | `0x8246…4aa2` | $169,323 | $201,994 | 97 | 73901 min | 58% | inactive, one-big-day, pnl-mismatch |
| 4 | `0xe0eb…8a39` | $156,507 | $134,991 | 1594 | 10221 min | 27% | inactive, one-big-day, maker |
| 5 | `0x5806…0cc8` | $147,164 | $141,313 | 35 | 2226 min | 100% | one-big-day |
| 8 | `0xeef9…4977` | $116,985 | $115,306 | 603 | 6266 min | 12% | one-big-day, maker |
| 10 | `0xc914…d746` | $103,920 | $15,778 | 10813 | 12 min | 94% | hft-truncated, scalper, pnl-mismatch |

Notes: net PnL = realized − fees (+ funding estimate for the leading candidates). Funding is estimated from public hourly rates at entry price.
Max DD is on daily realized PnL. "Taker" is the share of the wallet's notional traded as taker.

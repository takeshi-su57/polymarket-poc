# Prediction-market leaderboard (ours) — 2026-12-14

45 wallets from Polymarket's PnL boards, 205,195 positions. Ranked by consistency (t-statistic of daily settled PnL) after the copyability gate.

**PnL check:** Σ position PnL is within 20% of Polymarket's own position PnL for 9 of 11 wallets.

## Top 6 copy candidates (6 pass the gate)

| # | Wallet | Name | PM all-time rank | PnL | PnL 30d | ROI | t-stat | Win rate | Settled | Median hold | Avg entry | Top position share |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `0x018d…ac8a` | GetsOnBase | 136 | $1,359,478 | $1,156,848 | 288% | 2.9 | 62% | 68 | 5 h | 0.50 | 10% |
| 2 | `0x0259…769e` | fantasy7788 | 81 | $1,947,220 | $1,271,421 | 15% | 1.2 | 43% | 548 | 111 min | 0.47 | 8% |
| 3 | `0xe40e…9770` | lllllllIlll | 167 | $1,159,299 | $1,340,802 | 11% | 1.0 | 55% | 916 | 6 h | 0.50 | 2% |
| 4 | `0x2c33…0563` | 0x2c335066FE58fe9237 | 8 | $10,045,679 | $2,822,529 | 31% | 0.4 | 53% | 21906 | 3 h | 0.48 | 1% |
| 5 | `0xe16d…5e30` | 0xE16D3F2A5807999b35 | 503 | $410,208 | $913,809 | 2% | 0.2 | 57% | 2640 | 4 h | 0.51 | 1% |
| 6 | `0x9f2f…2ca8` | surfandturf | 439 | $504,940 | $1,138,490 | 71% | 0.1 | 52% | 1265 | 5 h | 0.49 | 3% |

## Why wallets fail the gate

| Rule | Wallets | Meaning |
|---|---|---|
| pnl<=0 | 32 |  |
| fast-trader | 30 | over 50% of cost in positions held under 30 min (in-play / news); copy delay kills it |
| unverified | 30 | Polymarket returns no PnL stats for the wallet, so our numbers cannot be checked |
| settled<30 | 23 | fewer than 30 settled positions |
| one-big-win | 12 | best position is over 35% of gross profit |
| pnl-mismatch | 6 | Σ position PnL differs from Polymarket's position PnL by over 20% |
| truncated | 4 | over 20k positions in one status (bot) |

## Polymarket's top 10 all-time, through our gate

| PM rank | Wallet | Name | PnL | Settled | Top position share | Fails |
|---|---|---|---|---|---|---|
| 8 | `0x2c33…0563` | 0x2c335066FE58fe9237 | $10,045,679 | 21906 | 1% | **eligible** |

Avg entry = cost-weighted average entry price (near 0 = longshots, near 1 = favourites). Median hold = first entry to last event per position.

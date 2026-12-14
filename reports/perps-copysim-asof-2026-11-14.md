# Perps copy simulation — 2026-11-14 to 2026-12-14 (leaders from leaderboard-asof-2026-11-14.json: ranked before the window, out of sample)

Copier: $10,000 capital, sized so its peak exposure is 3× capital when the leader is at their peak.
Executes as a taker after the delay, at the minute-interpolated mid plus depth-band slippage, 5 bps taker fee, hourly funding.
"Leader terms" = same sizing, but at the leader's own prices and fees with no delay: the ceiling.

## Summary

| | Leader terms | 5s delay | 30s delay | 120s delay |
|---|---|---|---|---|
| Leaders with positive copy return | 6/6 | 6/6 | 6/6 | 6/6 |
| Median return | +23.8% | +24.4% | +25.0% | +28.3% |

## Per leader

| Our # | Wallet | Fills | Instruments | Leader terms | 5s | 30s | 120s | Avg slippage | Max DD (5s) | Skipped < $10 |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `0xbc35…0550` | 499 | ETH-USD, SOL-USD, SOXL-USD, ANT-USD… | +21.5% | +21.3% | +22.2% | +27.4% | 2.2 bps | 25.9% | 1 |
| 2 | `0x0c4a…281e` | 3696 | BTC-USD, SOL-USD, ANT-USD, ETH-USD… | +44.5% | +42.3% | +42.4% | +42.6% | 2.0 bps | 19.0% | 1307 |
| 3 | `0x15e8…7500` | 430 | 65, PONS-USD, FARTCOIN-USD, 83… | +44.9% | +43.6% | +43.6% | +43.0% | 4.6 bps | 33.6% | 1 |
| 4 | `0xf649…4e05` | 195 | WTIOIL-USD, BTC-USD, OPENAI-USD | +8.9% | +12.2% | +12.4% | +12.0% | 3.6 bps | 3.9% | 7 |
| 5 | `0x33dd…7f0c` | 54 | GOLD-USD, SP500-USD, NVDA-USD, NAS100-USD | +2.6% | +1.7% | +1.7% | +1.9% | 0.9 bps | 1.3% | 0 |
| 6 | `0x4cfc…fb7b` | 98 | BTC-USD, GOLD-USD, SP500-USD, ANT-USD… | +26.1% | +27.4% | +27.8% | +29.2% | 2.0 bps | 13.5% | 0 |

Returns are on copier capital over the window. Slippage is the notional-weighted taker cost (half spread + depth impact).
"Skipped < $10" counts leader changes too small for the copier to mirror at this capital (exchange minimum notional).

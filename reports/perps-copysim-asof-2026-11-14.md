# Perps copy simulation — 2026-11-14 to 2026-12-14 (leaders from leaderboard-asof-2026-11-14.json: ranked before the window, out of sample)

Copier: $10,000 capital, sized so its peak exposure is 3× capital when the leader is at their peak.
Executes as a taker after the delay, at the minute-interpolated mid plus depth-band slippage, 5 bps taker fee, hourly funding.
"Leader terms" = same sizing, but at the leader's own prices and fees with no delay: the ceiling.

## Summary

| | Leader terms | 5s delay | 30s delay | 120s delay |
|---|---|---|---|---|
| Leaders with positive copy return | 14/22 | 14/22 | 13/22 | 13/22 |
| Median return | +3.9% | +2.8% | +2.6% | +2.8% |

## Per leader

| Our # | Wallet | Fills | Instruments | Leader terms | 5s | 30s | 120s | Avg slippage | Max DD (5s) | Skipped < $10 |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `0x5129…fe42` | 900 | BTC-USD, HYPE-USD, WTIOIL-USD, SPCX-USD… | +9.3% | +9.7% | +10.0% | +10.8% | 8.1 bps | 14.4% | 0 |
| 2 | `0x2bde…74b5` | 710 | KPEPE-USD, PRL-USD, HYPE-USD, ANT-USD… | +27.9% | +13.4% | +14.1% | +13.6% | 37.1 bps | 17.0% | 13 |
| 3 | `0x44a3…6e49` | 359 | SKHYNIX-USD, BTC-USD, ANT-USD | +4.4% | +2.8% | +2.5% | +4.0% | 4.2 bps | 1.6% | 3 |
| 4 | `0x9c6c…712a` | 2466 | ARB-USD, ETH-USD, NEAR-USD, SOL-USD… | +12.5% | +12.4% | +12.3% | +12.1% | 2.3 bps | 6.6% | 17 |
| 6 | `0xe2fd…3179` | 130 | HYPE-USD, ANT-USD, WTIOIL-USD, GOLD-USD… | +13.8% | +9.2% | +9.8% | +8.9% | 5.9 bps | 4.8% | 4 |
| 7 | `0x7722…c9aa` | 39 | SKHYNIX-USD, BTC-USD, ANT-USD | +1.1% | +0.4% | -0.0% | +2.6% | 7.4 bps | 3.3% | 0 |
| 8 | `0x2eee…fc5d` | 4 | BTC-USD, NVDA-USD | +3.4% | +3.1% | +3.1% | +3.0% | 0.2 bps | 1.0% | 0 |
| 9 | `0xd14d…811e` | 24 | LIT-USD, META-USD, AVGO-USD | +0.0% | +0.0% | +0.0% | +0.0% | 0.0 bps | 0.0% | 0 |
| 11 | `0x9f80…778f` | 10 | NVDA-USD, BTC-USD | -0.7% | -0.7% | -0.6% | -0.5% | 0.8 bps | 0.7% | 0 |
| 12 | `0x1b45…8279` | 32 | NBIS-USD, SOXL-USD, AMD-USD, INTC-USD… | +10.9% | +9.9% | +9.5% | +8.3% | 2.5 bps | 2.5% | 0 |
| 13 | `0x34bb…41bc` | 94 | ANT-USD, NVDA-USD | +5.2% | +2.9% | +2.6% | -2.0% | 7.7 bps | 0.9% | 39 |
| 14 | `0xff03…a457` | 1 | XMR-USD | +0.0% | +0.0% | +0.0% | +0.0% | 0.0 bps | 0.0% | 0 |
| 15 | `0x982e…64b7` | 293 | 38, MSTR-USD, COIN-USD, CRCL-USD… | -5.4% | -8.0% | -7.8% | -6.7% | 18.0 bps | 23.7% | 8 |
| 17 | `0x71ad…7844` | 30 | NAS100-USD, GOLD-USD, SILVER-USD, SP500-USD… | +8.0% | +7.1% | +6.8% | +6.6% | 0.6 bps | 9.5% | 0 |
| 19 | `0x972a…ab62` | 115 | SP500-USD, NVDA-USD, ANT-USD, INTC-USD… | -9.0% | -8.1% | -7.3% | -6.3% | 3.8 bps | 8.5% | 0 |
| 20 | `0x44ea…b1d6` | 85 | BTC-USD, GOLD-USD | -4.6% | -5.4% | -6.5% | -5.6% | 0.7 bps | 19.8% | 0 |
| 22 | `0xbc35…0550` | 499 | ETH-USD, SOL-USD, SOXL-USD, ANT-USD… | +21.5% | +21.3% | +22.2% | +27.4% | 2.2 bps | 25.9% | 1 |
| 25 | `0xdb3c…ec83` | 23 | GOLD-USD, NVDA-USD, BTC-USD, WTIOIL-USD… | +1.1% | +1.3% | +1.5% | +2.1% | 8.3 bps | 13.1% | 0 |
| 26 | `0xd294…9273` | 119 | H100-USD, BTC-USD | -1.7% | -19.1% | -18.7% | -21.3% | 63.8 bps | 19.3% | 0 |
| 27 | `0x0c4a…281e` | 3696 | BTC-USD, SOL-USD, ANT-USD, ETH-USD… | +44.5% | +42.3% | +42.4% | +42.6% | 2.0 bps | 19.0% | 1307 |
| 29 | `0x15e8…7500` | 430 | 65, PONS-USD, FARTCOIN-USD, 83… | +44.9% | +43.6% | +43.6% | +43.0% | 4.6 bps | 33.6% | 1 |
| 30 | `0x242e…4e6a` | 803 | ANT-USD, GOLD-USD, H100-USD, B300-USD… | -9.5% | -11.8% | -12.1% | -11.9% | 17.2 bps | 20.9% | 4 |

Returns are on copier capital over the window. Slippage is the notional-weighted taker cost (half spread + depth impact).
"Skipped < $10" counts leader changes too small for the copier to mirror at this capital (exchange minimum notional).

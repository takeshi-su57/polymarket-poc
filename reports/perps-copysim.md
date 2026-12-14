# Perps copy simulation — 2026-11-14 to 2026-12-14 (leaders ranked on this same window: in sample)

Copier: $10,000 capital, sized so its peak exposure is 3× capital when the leader is at their peak.
Executes as a taker after the delay, at the minute-interpolated mid plus depth-band slippage, 5 bps taker fee, hourly funding.
"Leader terms" = same sizing, but at the leader's own prices and fees with no delay: the ceiling.

## Summary

| | Leader terms | 5s delay | 30s delay | 120s delay |
|---|---|---|---|---|
| Leaders with positive copy return | 25/30 | 23/30 | 23/30 | 23/30 |
| Median return | +11.3% | +9.7% | +8.7% | +8.3% |

## Per leader

| Our # | Wallet | Fills | Instruments | Leader terms | 5s | 30s | 120s | Avg slippage | Max DD (5s) | Skipped < $10 |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `0x205c…d160` | 708 | H100-USD | +64.5% | -154.4% | -157.1% | -156.2% | 46.6 bps | 156.1% | 0 |
| 2 | `0x9bef…0e82` | 5290 | H100-USD, B300-USD, B200-USD | +38.2% | -5.0% | -6.4% | -7.2% | 24.3 bps | 10.8% | 4 |
| 3 | `0x2bde…74b5` | 719 | KPEPE-USD, PRL-USD, HYPE-USD, ANT-USD… | +25.8% | +10.9% | +11.6% | +11.0% | 36.5 bps | 17.0% | 13 |
| 4 | `0xaa31…c595` | 126 | GOOG-USD, CRCL-USD, SPCX-USD, ZEC-USD… | -5.5% | -7.1% | -6.4% | -5.4% | 3.4 bps | 14.2% | 0 |
| 5 | `0x965f…98d2` | 677 | H100-USD, B200-USD, B300-USD, XMR-USD | +38.0% | +9.7% | +8.0% | +10.5% | 69.9 bps | 6.3% | 20 |
| 6 | `0x15e8…7500` | 430 | 66, DOGE-USD, KPEPE-USD, 83… | +39.2% | +37.9% | +38.0% | +37.6% | 4.6 bps | 33.6% | 1 |
| 7 | `0xfb3f…33f6` | 114 | NVDA-USD, ANT-USD, BTC-USD, MORPHO-USD… | +20.4% | +14.0% | +14.7% | +14.2% | 3.6 bps | 13.7% | 1 |
| 8 | `0xe2fd…3179` | 128 | HYPE-USD, ANT-USD, WTIOIL-USD, GOLD-USD… | +13.1% | +8.5% | +9.1% | +8.2% | 5.9 bps | 4.8% | 4 |
| 9 | `0xa9a9…c961` | 374 | ANT-USD, MSTR-USD, AMZN-USD, NVDA-USD | +30.0% | +28.9% | +29.8% | +31.2% | 3.2 bps | 5.3% | 0 |
| 10 | `0x1b45…8279` | 32 | NBIS-USD, SOXL-USD, AMD-USD, INTC-USD… | +10.9% | +9.9% | +9.5% | +8.3% | 2.5 bps | 2.5% | 0 |
| 11 | `0xc6ec…c9fb` | 216 | XMR-USD, BTC-USD, NVDA-USD, GOOG-USD… | +85.6% | +86.3% | +87.0% | +89.8% | 3.7 bps | 34.4% | 1 |
| 12 | `0x1d61…fb01` | 226 | NVDA-USD, BABA-USD, NAS100-USD | +5.7% | +5.6% | +6.4% | +7.6% | 5.0 bps | 9.5% | 17 |
| 13 | `0x0c4a…281e` | 3696 | BTC-USD, SOL-USD, ANT-USD, ETH-USD… | +44.5% | +42.3% | +42.4% | +42.6% | 2.0 bps | 19.0% | 1307 |
| 14 | `0x5eb4…1d38` | 1558 | ZEC-USD, 80, 62, VVV-USD… | -2.2% | -3.7% | -3.5% | -4.0% | 5.0 bps | 4.8% | 607 |
| 15 | `0x9f80…778f` | 10 | NVDA-USD, BTC-USD | -0.7% | -0.7% | -0.6% | -0.5% | 0.8 bps | 0.7% | 0 |
| 16 | `0x71ad…7844` | 30 | NAS100-USD, GOLD-USD, SILVER-USD, SP500-USD… | +8.0% | +7.1% | +6.8% | +6.6% | 0.6 bps | 9.5% | 0 |
| 17 | `0xb781…c894` | 120 | BTC-USD, DOGE-USD, ETH-USD, HYPE-USD… | +11.3% | +9.7% | +9.4% | +10.0% | 0.8 bps | 8.2% | 0 |
| 18 | `0x2d51…2e60` | 62 | NVDA-USD, SPCX-USD, TSLA-USD, AMZN-USD… | +17.8% | +16.1% | +15.8% | +15.9% | 4.9 bps | 15.5% | 0 |
| 19 | `0xdb3c…ec83` | 23 | GOLD-USD, NVDA-USD, BTC-USD, WTIOIL-USD… | +1.4% | +1.6% | +1.8% | +2.3% | 8.3 bps | 13.1% | 0 |
| 20 | `0x6b3d…5815` | 111 | WTIOIL-USD, BTC-USD, AAPL-USD, BABA-USD… | +2.8% | +2.6% | +2.5% | +2.7% | 1.0 bps | 4.3% | 0 |
| 21 | `0xd14d…811e` | 24 | LIT-USD, META-USD, AVGO-USD | +0.0% | +0.0% | +0.0% | +0.0% | 0.0 bps | 0.0% | 0 |
| 22 | `0xfb1b…1929` | 62 | BTC-USD | +11.3% | +11.7% | +11.4% | +13.1% | 0.5 bps | 4.0% | 0 |
| 23 | `0xe1ee…e7e7` | 106 | ETH-USD, CRCL-USD, SKHYNIX-USD, NVDA-USD… | +46.7% | +41.9% | +41.3% | +38.6% | 3.5 bps | 24.1% | 1 |
| 24 | `0x9c6c…712a` | 2466 | ARB-USD, ETH-USD, NEAR-USD, SOL-USD… | +11.3% | +11.2% | +11.2% | +11.0% | 2.3 bps | 6.6% | 17 |
| 25 | `0xba8a…31ae` | 31 | SOL-USD, BTC-USD, NVDA-USD, ANT-USD… | +10.0% | +9.1% | +8.1% | +3.4% | 2.7 bps | 5.1% | 0 |
| 26 | `0x0c3d…199a` | 452 | NAS100-USD, BTC-USD, ANT-USD, NVDA-USD… | +4.4% | +4.6% | +4.6% | +4.5% | 1.0 bps | 3.7% | 2 |
| 27 | `0x7e36…ea49` | 2 | BNB-USD | +0.0% | +0.0% | +0.0% | +0.0% | 0.0 bps | 0.0% | 0 |
| 28 | `0xd03a…096c` | 35 | 82, GOLD-USD, ARB-USD, UNI-USD… | +28.3% | +28.7% | +29.5% | +31.7% | 5.4 bps | 3.6% | 0 |
| 29 | `0x1b6d…0a50` | 166 | HYPE-USD, LIT-USD, BTC-USD, ETH-USD… | +9.0% | +13.0% | +8.3% | +7.9% | 10.0 bps | 17.4% | 0 |
| 30 | `0x5fb1…5a62` | 194 | BTC-USD, GOLD-USD, H100-USD, PONS-USD… | +25.0% | +12.5% | +11.0% | +13.2% | 10.8 bps | 6.6% | 0 |

Returns are on copier capital over the window. Slippage is the notional-weighted taker cost (half spread + depth impact).
"Skipped < $10" counts leader changes too small for the copier to mirror at this capital (exchange minimum notional).

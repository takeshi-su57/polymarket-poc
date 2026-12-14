# Perps copy simulation — 2026-11-14 to 2026-12-14

Copier: $10,000 capital, sized so its peak exposure is 3× capital when the leader is at their peak.
Executes as a taker after the delay, at the minute-interpolated mid plus depth-band slippage, 5 bps taker fee, hourly funding.
"Leader terms" = same sizing, but at the leader's own prices and fees with no delay: the ceiling.

## Summary

| | Leader terms | 5s delay | 30s delay | 120s delay |
|---|---|---|---|---|
| Leaders with positive copy return | 17/17 | 16/17 | 16/17 | 16/17 |
| Median return | +23.6% | +17.0% | +15.6% | +12.8% |

## Per leader

| Our # | Wallet | Fills | Instruments | Leader terms | 5s | 30s | 120s | Avg slippage | Max DD (5s) | Skipped < $10 |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `0x9bef…0e82` | 5279 | H100-USD, B300-USD, B200-USD | +45.7% | -7.6% | -9.3% | -10.2% | 25.7 bps | 14.7% | 4 |
| 2 | `0x965f…98d2` | 677 | H100-USD, B200-USD, B300-USD, XMR-USD | +38.0% | +9.7% | +8.0% | +10.5% | 69.9 bps | 6.3% | 20 |
| 3 | `0x15e8…7500` | 430 | 65, PONS-USD, FARTCOIN-USD, 83… | +42.3% | +41.0% | +41.0% | +40.4% | 4.6 bps | 33.6% | 1 |
| 4 | `0xa9a9…c961` | 374 | ANT-USD, MSTR-USD, AMZN-USD, NVDA-USD | +30.0% | +28.9% | +29.8% | +31.2% | 3.2 bps | 5.3% | 0 |
| 5 | `0xc6ec…c9fb` | 216 | XMR-USD, BTC-USD, NVDA-USD, GOOG-USD… | +88.9% | +89.6% | +90.3% | +93.2% | 3.7 bps | 34.4% | 1 |
| 6 | `0x1d61…fb01` | 226 | NVDA-USD, BABA-USD, NAS100-USD | +5.8% | +5.7% | +6.5% | +7.7% | 5.0 bps | 9.5% | 17 |
| 7 | `0x0c4a…281e` | 3696 | BTC-USD, SOL-USD, ANT-USD, ETH-USD… | +44.5% | +42.3% | +42.4% | +42.6% | 2.0 bps | 19.0% | 1307 |
| 8 | `0x2d51…2e60` | 62 | NVDA-USD, SPCX-USD, TSLA-USD, AMZN-USD… | +18.6% | +17.0% | +16.7% | +16.7% | 4.9 bps | 15.5% | 0 |
| 9 | `0x0c3d…199a` | 452 | NAS100-USD, BTC-USD, ANT-USD, NVDA-USD… | +4.5% | +4.7% | +4.7% | +4.6% | 1.0 bps | 3.7% | 2 |
| 10 | `0x5733…70db` | 1307 | NVDA-USD, NAS100-USD, BTC-USD, ANT-USD… | +8.2% | +7.8% | +7.7% | +7.8% | 0.5 bps | 5.6% | 48 |
| 11 | `0x4cd1…9a2a` | 389 | NVDA-USD, ANT-USD, AMD-USD, WTIOIL-USD… | +37.5% | +41.6% | +43.2% | +42.9% | 6.6 bps | 4.6% | 1 |
| 12 | `0xb277…1fbd` | 1291 | SOL-USD, ANT-USD, BTC-USD, SOXL-USD… | +10.5% | +8.8% | +8.5% | +8.2% | 1.7 bps | 15.9% | 8 |
| 13 | `0xf649…4e05` | 195 | WTIOIL-USD, BTC-USD, OPENAI-USD | +8.9% | +12.2% | +12.4% | +12.0% | 3.6 bps | 3.9% | 7 |
| 14 | `0x4cfc…fb7b` | 95 | BTC-USD, GOLD-USD, SP500-USD, ANT-USD… | +28.0% | +29.1% | +29.4% | +30.8% | 2.0 bps | 13.5% | 0 |
| 15 | `0x7f37…1876` | 360 | ANT-USD, HYPE-USD, NVDA-USD, BTC-USD… | +16.7% | +18.0% | +15.6% | +12.8% | 2.7 bps | 18.3% | 0 |
| 16 | `0xf429…6afe` | 3125 | BTC-USD, KPEPE-USD, HYPE-USD, CBRS-USD… | +6.0% | +6.4% | +6.9% | +6.7% | 1.5 bps | 7.8% | 547 |
| 17 | `0x9c13…3397` | 913 | ANT-USD, BTC-USD, OPENAI-USD, ETH-USD… | +23.6% | +23.2% | +22.8% | +24.5% | 2.8 bps | 17.9% | 7 |

Returns are on copier capital over the window. Slippage is the notional-weighted taker cost (half spread + depth impact).
"Skipped < $10" counts leader changes too small for the copier to mirror at this capital (exchange minimum notional).

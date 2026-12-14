# Prediction-market copy delay — 2026-12-14

For each top candidate's last 40 buys of at least $100: the token's price 1 and 5 minutes after the leader's fill, from Polymarket's 1-minute price history.
Positive drift = price moved up after the buy, so a copier pays more. Price history is the last trade in each minute, not the book: treat it as indicative.

Median across leaders: +1 min +0.6¢, +5 min +1.5¢.

**Edge after a 1-minute delay** = the leader's ROI per dollar deployed minus the median 1-minute drift (as % of price). Of 20 leaders with ≥ 10 samples: 12 keep more than half their edge, 5 lose all of it.

| Our # | Wallet | Name | Samples | Median entry | Drift +1 min | Drift +5 min | Drift +1 min (% of price) | Buys moved ≥2¢ in 1 min | Leader ROI | Edge after 1 min |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `0x7c3d…5c6b` | Car | 38 | 0.55 | +2.3¢ | +0.7¢ | 4.8% | 53% | 1.9% | -2.9% |
| 2 | `0xc23d…82c8` | ZaiZoiBele | 40 | 0.97 | +0.3¢ | +0.9¢ | 0.3% | 25% | 2.5% | 2.2% |
| 3 | `0xa797…dede` | LonnieHawkinss | 40 | 0.87 | +2.6¢ | +1.6¢ | 2.8% | 53% | 7.4% | 4.6% |
| 4 | `0xed10…d2e5` | elmcap2 | 40 | 0.99 | +0.1¢ | +0.1¢ | 0.1% | 0% | 0.7% | 0.6% |
| 5 | `0x9283…4277` | wangyou1288 | 21 | 0.66 | -0.5¢ | -0.5¢ | -0.8% | 10% | 20.0% | 20.7% |
| 6 | `0xeea3…a6a2` | thestingsnake | 40 | 0.79 | +1.1¢ | +2.0¢ | 1.4% | 38% | 2.1% | 0.7% |
| 7 | `0xed44…4f76` | iii252 | 0 |  |  |  |  |  | 2.8% |  |
| 8 | `0x401e…6fc9` | Lolakis | 40 | 0.62 | +0.6¢ | +0.6¢ | 1.2% | 18% | 1.2% | 0.0% |
| 9 | `0x000d…758e` | scottilicious | 3 | 0.98 | -0.6¢ | -0.5¢ | -0.6% | 33% | 3.0% |  |
| 10 | `0x73c5…2f80` | n.maga | 40 | 0.61 | +4.6¢ | +15.5¢ | 7.6% | 60% | 2.5% | -5.0% |
| 11 | `0x906f…88b4` | Moneyloverman | 5 | 0.53 | +3.6¢ | +3.1¢ | 6.4% | 80% | 3.6% |  |
| 12 | `0x32ed…f960` | sportmaster777 | 0 |  |  |  |  |  | 7.4% |  |
| 13 | `0x4ebc…a33d` | aaaa298 | 40 | 0.79 | +2.5¢ | +4.4¢ | 3.5% | 57% | 2.8% | -0.7% |
| 14 | `0x5b13…0263` | nomoredream | 40 | 0.69 | +4.5¢ | +9.6¢ | 7.8% | 65% | 3.8% | -4.0% |
| 15 | `0x6bab…1292` | Dropper | 6 | 0.54 | +2.8¢ | +4.0¢ | 9.9% | 50% | 4.3% |  |
| 16 | `0x7d67…5f14` | BACKTESTEOCARAIO1 | 40 | 0.63 | +0.4¢ | +3.5¢ | 0.5% | 45% | 1.4% | 0.9% |
| 17 | `0x0787…0ca3` | melonmanm | 40 | 0.51 | +0.6¢ | +0.6¢ | 1.5% | 28% | 7.6% | 6.1% |
| 18 | `0x5f97…5c9b` | BraziLSilva | 40 | 0.55 | +4.5¢ | +10.6¢ | 9.7% | 65% | 1.9% | -7.7% |
| 19 | `0xf705…3ca7` | 0xf705fa045201391d96 | 40 | 0.97 | -0.1¢ | -0.0¢ | -0.1% | 3% | 6.8% | 6.9% |
| 20 | `0xf2f6…5817` | gopfan2 | 0 |  |  |  |  |  | 5.6% |  |
| 21 | `0x5188…c804` | AllByMyseIf | 40 | 0.43 | +0.5¢ | +0.2¢ | 1.7% | 23% | 5.8% | 4.0% |
| 22 | `0xeda6…84c5` | arman1969 | 40 | 0.49 | +0.5¢ | +2.0¢ | 1.0% | 30% | 18.8% | 17.8% |
| 23 | `0x885f…8ed9` | forecastication4 | 0 |  |  |  |  |  | 8.9% |  |
| 24 | `0x5498…126f` | 45hfgh56uj5j7o | 40 | 0.98 | +0.5¢ | +1.3¢ | 0.5% | 15% | 2.2% | 1.7% |
| 25 | `0x38f5…6824` | CorruptionIsBad | 40 | 0.75 | +0.3¢ | +0.1¢ | 0.3% | 38% | 11.2% | 10.9% |
| 26 | `0x94d6…f121` | 0x94d6530C8d6CF9A89c | 7 | 0.90 | +8.8¢ | +8.3¢ | 9.7% | 57% | 20.8% |  |
| 27 | `0x0c0e…434e` | The Spirit of Ukrain | 40 | 0.99 | +0.0¢ | +0.1¢ | 0.0% | 3% | 4.4% | 4.4% |
| 28 | `0x6918…4726` | esticamos | 40 | 0.58 | +2.5¢ | +2.4¢ | 3.1% | 55% | 4.5% | 1.4% |
| 29 | `0xd1ac…08d5` | Kickstand7 | 0 |  |  |  |  |  | 3.9% |  |
| 30 | `0xad96…d498` | 0xAD96914D7762DAC84E | 0 |  |  |  |  |  | 1.4% |  |

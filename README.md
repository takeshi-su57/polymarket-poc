# polymarket-poc

Proof of concept: our own leaderboards for **Polymarket Perps** and **Polymarket prediction
markets**, and a first answer to "would copying these traders work?", as a step toward copy
trading them in LuckyPlans.

- Research and plan: [docs/research-spike.md](docs/research-spike.md)
- Results summary: [docs/poc-results.md](docs/poc-results.md); generated reports in [reports/](reports/)

## Status (2026-12-14)

POC complete. **Verdict: don't integrate yet.** Data and copy execution work; picking leaders doesn't.

- **Perps:** positions rebuilt exactly from public fills (PnL within 15% of Polymarket's for 1,090/1,239
  wallets). Copying is cheap on liquid markets (1–7 bps slippage; a 2-minute delay barely matters). But in a
  walk-forward test no ranking picked leaders that kept winning: copying our top 10 every 14 days averaged
  +2.6%, median pick 0%, 17/50 profitable.
- **Prediction markets:** our leaderboard covers 936 wallets (PnL within 20% of Polymarket's for 751/813) with
  263 copy candidates. Polymarket's own boards include non-trading wallets. A 1-minute copy delay leaves 12 of
  20 top leaders with more than half their edge (a price-history estimate; the book recorder is collecting
  real order books).
- **Still running** (user services on the LuckyPlans server): `polymarket-book-recorder` and
  `polymarket-daily.timer`. Revisit about mid-January 2027 with `perps:walkforward -- --sim --known-only`.

Details: [docs/poc-results.md](docs/poc-results.md).

Uses only public, read-only Polymarket APIs. No keys or secrets belong in this repo.
Plain Node (≥ 24, no dependencies). Raw data goes to `data/` (git-ignored), files first: JSON/JSONL.

## Perps

| Step | Command | Output |
|---|---|---|
| 1a Discover wallets from all 16 public boards (window × sort, top 1000 each) | `npm run perps:discover` | `data/perps/wallets.json` |
| 1b Backfill fills per wallet (incremental, resumable) | `npm run perps:backfill -- --board month:pnl --limit 1000` | `data/perps/fills/<addr>.jsonl` |
| 1c Snapshot open positions (only public source of leverage) | `npm run perps:portfolios` | `data/perps/portfolios/<day>.jsonl` |
| 2 Our leaderboard (`--as-of YYYY-MM-DD` ranks on earlier data only) | `npm run perps:leaderboard` | `reports/perps-leaderboard.md` |
| 3 Copy simulation (out of sample: `--leaderboard leaderboard-asof-<date>.json --start <date>`; `--max-cost-bps 15` skips costly adds) | `npm run perps:copysim -- --top 20 --days 30` | `reports/perps-copysim.md` |
| 3b Walk-forward: which pre-date features predict the next 14 days; selection rules compared; `--sim` runs the full copy sim on the picks; `--known-only` uses only wallets discovered before each date | `npm run perps:walkforward -- --sim` | `reports/perps-walkforward.md` |

How it works:

- **Positions are rebuilt exactly from fills.** Each fill carries `previous_size`, which is the position
  before the whole *order*. So the fills of one order are merged first, and orders in the same millisecond
  are chained by `previous_size` (trade ids are random). Contract splits (ANT-USD, Nov 2026) are detected; market-data history is split-adjusted but fills are not, so the copy sim converts pre-split fills. On the first wallets this gave zero gaps over
  14k fills, and our PnL for Polymarket's #1 wallet came within 0.03% of their number.
- **Ranking = consistency**: t-statistic of daily net PnL (realized − fees + estimated funding), after a
  copyability gate (`lib/perps/metrics.mjs`): profitable, ≥ 30 orders that realized PnL over ≥ 14 days,
  traded in the last 14 days, median hold ≥ 15 min, no single day > 35% of the profit, ≤ 70% maker
  (a copier is always a taker), and our PnL within 15% of Polymarket's.
- **Copy sim** (`lib/perps/copysim.mjs`) also liquidates the copier at maintenance margin (0.5 / max leverage,
  1% fee, loss capped at capital) and can skip opening/adding when the expected cost is too high.
  The copier follows the leader's position as a target size,
  scaled to its capital, after a delay; it pays the minute mid plus slippage from public depth bands
  (5–100 bps), a 5 bps taker fee and hourly funding. It's compared with copying at the leader's own
  prices and fees, so the gap is the cost of copying.
- Rate limit: 1,000 weight/min per IP; a fills call weighs 10. `lib/http.mjs` spaces calls 0.65 s apart
  and backs off on 429. Run one perps job at a time: separate processes don't share the spacing.

## Prediction markets

| Step | Command | Output |
|---|---|---|
| 4 Order-book recorder (long-running) | `npm run pm:recorder` (installed as a user service, see below) | `data/pm/{books,trades,markets,events}/<day>.jsonl[.gz]` |
| 5a Discover wallets from the PnL boards | `npm run pm:discover` | `data/pm/wallets.json` |
| 5b Positions (all statuses) + Polymarket's own PnL | `npm run pm:backfill -- --board month:pnl --limit 500` | `data/pm/wallets/<addr>.json` |
| 5c Our leaderboard | `npm run pm:leaderboard` | `reports/pm-leaderboard.md` |
| 5d Copy-delay estimate | `npm run pm:copydelay` | `reports/pm-copydelay.md` |

- PnL = Σ per-position `total_pnl` across OPEN / REDEEMABLE / MERGEABLE / CLOSED (REDEEMABLE_LOST is a subset
  of REDEEMABLE, so it's skipped). Checked against Polymarket's `position_pnl` from `user-stats`.
- Gate adds `fast-trader` (over half the money in positions held under 30 min, i.e. in-play / news
  sniping that a copier can't follow) and `unverified` (no Polymarket stats: these include zero-volume
  wallets ranked high on Polymarket's own weekly/monthly boards).
- The recorder keeps a full book per token from the market websocket and writes a 10-level snapshot of
  each of the top 40 markets' tokens every 30 s, plus every trade. Finished days are gzipped.

### Daily refresh

`scripts/daily.sh` (systemd timer, 03:00 UTC): snapshots every board to `data/{perps,pm}/boards/<day>.json`
(who was visible when, so past rankings can avoid survivorship bias), backfills the monthly leaders and newly
seen wallets incrementally, and rebuilds the leaderboards. Log: `data/logs/daily-<day>.log`.

```sh
cp deploy/polymarket-daily.{service,timer} ~/.config/systemd/user/
systemctl --user daemon-reload && systemctl --user enable --now polymarket-daily.timer
```

### Recorder service

```sh
cp deploy/polymarket-book-recorder.service ~/.config/systemd/user/
systemctl --user daemon-reload && systemctl --user enable --now polymarket-book-recorder
journalctl --user -u polymarket-book-recorder -f
```

## Tests

`npm test`: position rebuild (order merging, same-millisecond chaining, flips, gaps, funding sign) and
the copy sim (leader-terms parity, delay cost, pre-window positions, depth-band slippage).

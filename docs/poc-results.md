# POC results (2026-12-14)

What the first run of the pipeline found. The detail is in [reports/](../reports/), and how to re-run it
is in the [README](../README.md).

## Perps

**Data is solid.** We rebuild every wallet's positions from public fills exactly: zero gaps once each
order's fills are merged and contract splits are handled. Our PnL matches Polymarket's within 15% for
1,090 of 1,239 wallets with full history, and the eligible candidates match to within a few dollars.

**Our leaderboard** ([perps-leaderboard.md](../reports/perps-leaderboard.md)) covers 1,647 wallets
(1.2M fills, from the monthly and all-time boards). 66 pass the copyability gate. Polymarket's own
top 10 mostly fail it: maker-heavy, one lucky day, or scalping.

**Copy simulation** ($10k, 3× peak exposure, taker at mid + depth-band slippage, 5 bps fee, funding):

| | Leaders | Positive at 30 s delay | Median 30-day return: leader's prices → 5 s / 30 s / 120 s delay |
|---|---|---|---|
| In sample (top 30, ranked on the same 30 days) — [report](../reports/perps-copysim.md) | 30 | 23 | +11.3% → +9.7% / +8.7% / +8.3% |
| Out of sample (ranked on data before Nov 14, copied after) — [report](../reports/perps-copysim-asof-2026-11-14.md) | 22 | 13 | +3.9% → +2.8% / +2.6% / +2.8% |

- **Being out of sample is what matters.** On a first, smaller set (202 wallets, all from today's monthly
  board) the out-of-sample run showed 6/6 positive at about +25%. That was survivorship bias. With the
  fuller set it falls to a median of about +3% a month, with 9 of 22 losing. The ranking does not yet
  predict well enough to copy blindly.
- Copying itself is cheap on liquid markets (BTC, ETH, indices, oil, big stocks): 1–7 bps slippage, and a
  2-minute delay costs well under 1% a month. The edge is lost in *picking* leaders, not in executing.
- Thin markets break it: on the compute perps (H100/B200/B300) slippage is 25–70 bps, and one H100 leader
  shows −156% for the copier. The sim does not liquidate the copier yet, so read that as "wiped out".
- Remaining caveats: wallets still come from today's boards (some survivorship remains); copier sizing uses
  the leader's peak exposure in the window; there is no copier liquidation.

### Walk-forward test of leader selection (2026-12-14) — [report](../reports/perps-walkforward.md)

Five start dates (Oct 1 … Dec 1). Each ranks wallets using only data before its date, then looks 14 days
ahead. Selection is scored by whether those features predict the next 14 days, and the full copy sim is run
on each rule's top 10 (30 s delay, depth slippage, adds costing > 15 bps skipped, liquidation).

| Copy the top 10 every 14 days | Mean per 14 days | Median pick | Picks positive | Liquidated |
|---|---|---|---|---|
| Our leaderboard (gate + consistency) | +2.6% | 0.0% | 17/50 | 0 |
| Adaptive (features that predicted in earlier folds) | +0.9% | 0.0% | 11/50 | 1 |

- **No feature predicts reliably.** Rank correlations with the next 14 days are small (|IC| ≤ 0.11 on
  average), and most flip sign in the December fold. The steadiest is the share of profitable days
  (positive in 4 of 5 folds).
- Our leaderboard's mean comes from a few big winners (+58%, +32%, +26%); most picks are flat or idle
  (they held positions from before the window, or didn't trade).
- Neither rule beats averaging every eligible wallet (forward proxy +7.8% vs +3.8%). That average is itself
  inflated, since every wallet was found on today's PnL boards (survivorship).

**Verdict:** Polymarket Perps data and copy execution work, but we don't have a way to pick leaders that
holds up. **Don't build the `be` adapter yet.** The daily job (below) is now recording which wallets
are visible each day. After 4–6 weeks, re-run with `--known-only` for a survivorship-free answer.

## Prediction markets

**Our leaderboard** ([pm-leaderboard.md](../reports/pm-leaderboard.md)) covers 936 wallets and 4.9M
positions. Σ position PnL matches Polymarket's `position_pnl` within 20% for 751 of 813 wallets.
263 pass the gate.

- Polymarket's weekly and monthly boards include wallets that never traded: zero volume, and positions
  on years-old markets booked in one second. 36 of these are excluded as `unverified`.
- 126 wallets put most of their money into positions held under 30 minutes (in-play or news trading).
  A copier can't follow those, so they're excluded.

**Copy delay** ([pm-copydelay.md](../reports/pm-copydelay.md)): for the top 30, we priced their last 40
buys 1 and 5 minutes later. Of the 20 with enough samples, 12 keep more than half their edge after a
1-minute delay and 5 lose all of it. This uses last-trade prices, not the book. The
**order-book recorder** (top 40 markets, 10 levels every 30 s, running as a user service since
2026-12-14) collects the data needed to replace this with real book-based slippage.

## Open items

1. ~~Walk-forward test~~ done: no reliable selection signal yet (above).
2. ~~Daily discovery~~ done: `polymarket-daily.timer` (03:00 UTC) snapshots every board, backfills and
   rebuilds the leaderboards. Re-run `perps:walkforward -- --sim --known-only` from about mid-January 2027.
3. ~~Copier liquidation and cost skip~~ done in the copy sim.
4. Prediction markets: after about 2 weeks of recorded books, build a copy sim that uses the real book.
5. Then the phase-6 decision: a Polymarket Perps adapter in `be`. Execution stays parked; check
   jurisdiction first (perps orders are blocked from the US and Canada).

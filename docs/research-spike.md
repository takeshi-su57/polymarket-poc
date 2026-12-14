# Polymarket research spike (2026-12-14)

Goal: decide whether LuckyPlans can build its **own leaderboard** for Polymarket
Perps and Polymarket prediction markets, and later copy those traders.

All findings below were checked against the live public APIs on 2026-12-14,
except where marked *docs only*.

## Verdict

| | Perps | Prediction markets |
|---|---|---|
| Where trades live | Off-chain matching engine; only deposits/withdrawals and periodic state roots hit Polygon | On-chain fills on Polygon (CTF Exchange), mirrored in Data API v2 |
| Per-wallet history | **Public API**, `GET /v1/info/fills?address=` (paged; older windows via `start_timestamp`/`end_timestamp`) | **Public API**, `GET /v2/trades?user=`, `/v2/activity?user=`, `/v2/positions?user=` + on-chain `OrderFilled` |
| Wallet discovery | Public leaderboard, 43,646 accounts ranked (all-time) | Public leaderboard + every fill names `proxy_wallet` |
| Fits our copy model | Yes: leverage, margin, liquidation, funding, mark price, same as gTrade/GMX/Jupiter | Partly: binary 0–1 shares, no leverage, PnL at resolution |
| Hardest part | Rate limits on backfill | Copy slippage against thin order books |
| Recommendation | **Build first.** Closest to the existing engine, and the data is clean | Build the leaderboard second; copy only after book-aware simulation |

## Perps

Base: `https://api.perpetuals.polymarket.com`, WebSocket `wss://ws.perpetuals.polymarket.com/v1/ws`.
No auth for any `/v1/info/*` route.

### Data we can use

- `GET /v1/info/leaderboard?sort_by=pnl|notional|account_value|roi&window=day|week|month|all`.
  Entries: `rank, account, pnl, notional, account_value, roi, instruments_traded, top_instrument_ids`.
  Max 100 per page, only the top 1000 are pageable. Their PnL = realized − fees + funding (no unrealized).
  Use it **only for discovery**. Our ranking is computed from fills.
- `GET /v1/info/fills?address=`. One row per fill:
  `trade_id, order_id, instrument_id, side, price, quantity, taker, fee, total_fee, previous_size,
  previous_entry_price, pnl, liquidation, adl, settlement, timestamp`.
  `previous_size` + `previous_entry_price` let us rebuild position cycles (open / increase / reduce / flip / close)
  without guessing. 100 rows/page, `more` + `cursor`.
  - **Gotcha (found while building):** `previous_size` is the size before the whole *order*, so all fills of one
    order share it, and `trade_id` is random, not sequential. Merge each order's fills, then chain orders in the same
    millisecond by `previous_size`. Done that way: zero gaps over 14k fills, and our PnL for the #1 wallet came within
    0.03% of Polymarket's number.
  - With no time window it pages back **30 days** only (top wallet: 8,589 fills, 86 pages, earliest 2026-11-14).
  - With explicit `start_timestamp`/`end_timestamp` older windows return data (wallet #3, 2026-10-01 → 10-15: >100 fills).
    So full history is backfillable in windows.
- `GET /v1/info/portfolio?address=`: open positions with `leverage`, `entry_price`, `unrealized_pnl`, `equity`.
  This is the only place we see **leverage**, which fills don't carry. Snapshot it periodically.
- `GET /v1/info/position-fills?address=&instrument_id=`: fills of the current open cycle.
- Market data for simulation: `klines`, `mark-history`, `funding`, `book`, and
  **`book-history`** (30-second aggregated snapshots since 2026-05-05, *docs only*) and `book-depth`
  (spread + depth bands at 5–100 bps). We can model copy slippage without recording books ourselves.
- Public trade tape (`/v1/info/trades`, WS `trades::{iid}`) has **no account ids**. Discovery must go through the leaderboard.

### Limits and constraints

- Rate limit: 1,000 weight per minute per IP; a fills call weighs 10, so at most ~100 calls (10k fills) a minute.
  The monthly leaders are heavy traders (often 5k–30k fills each), so 1,000 wallets is roughly a day's backfill from
  one IP. Possible fit for the node fleet (own fleet only, per the network-scope rule).
- `leaderboard?address=` did not filter to that account in testing; it returned the normal top list.
- Execution: EIP-712 signed ops via a delegated proxy key (`POST /v1/account/proxy`, then `POST /v1/trade/orders`),
  default key expiry one week. Builder codes allow up to 10 bps fee to the integrator (*docs only*).
- **Order placement is blocked from the US, Canada** and sanctioned regions (*docs only*). Reading data is not restricted.
  Any live copy needs a legal/jurisdiction check first.
- Fees 5.0/2.0 bps taker/maker at the lowest tier; funding hourly, capped ±4 %/h; liquidation adds 1 % of notional (*docs only*).

## Prediction markets

Base: `https://data-api.polymarket.com/v2` (v1 is retired and returns an error). No auth.

- `GET /v2/leaderboard?time_period=day|…|all&order_by=PNL` (`user_id, pnl, volume, user_name`; cursor paging).
  Note: `volume` is in shares, not USDC.
- `GET /v2/trades?user=`: per-fill rows with `side, token_id, condition_id, size, price, timestamp, outcome,
  transaction_hash`, plus market title/slug.
- `GET /v2/activity?user=`: trades plus `usdc_size`, and non-trade types (redeem, merge, split).
- `GET /v2/positions?user=`: per-token `avg_price, realized_pnl, unrealized_pnl, total_pnl, status, negative_risk`.
- `closed-positions` returned 404 on v2, but `positions?status=CLOSED` (and OPEN / REDEEMABLE / MERGEABLE) gives
  per-position `total_pnl` with entry/exit times. Σ over statuses matches `user-stats.position_pnl`.
  REDEEMABLE_LOST is a subset of REDEEMABLE; don't add both.
- **Polymarket's own weekly/monthly boards rank wallets that never traded**: e.g. #9 weekly had zero volume, positions
  on years-old markets each at exactly −$540,000 stamped the same second, and no `user-stats`. Our leaderboard
  excludes wallets whose PnL can't be checked against `user-stats`.
- On-chain truth: CTF Exchange V2 `0xE111180000d2663C0091e4f400237545B87B996B`, plus a Neg-Risk exchange
  (two different addresses are published; verify on Polygonscan). V1 and V2 `OrderFilled` have different signatures,
  and each trade logs two `OrderFilled` events, so naive sums **double-count volume** (Paradigm, 2025-12).

### Why copying is harder here

- Example from today: the #1 daily wallet bought "Spurs" at 0.52 and sold at 0.989 within the same game.
  That is live in-game trading, and a copier seconds behind is buying a different price.
- Edge is often news timing; the book is thin; a 0–1 contract has little room for slippage.
- No historical order books from the API, so book-aware simulation needs **our own recorder, started early**.
- Leaderboard hygiene matters more: unresolved positions, few large wins, wash/market-making wallets.

## Plan

Each phase ends with something we can look at and decide on.

1. **Perps collector**: discover wallets from all leaderboard windows/sorts; backfill fills per wallet in time windows
   through a rate-limited queue; snapshot portfolios for leverage; store raw JSONL by day (files-first, like our
   event archives). Pull klines, funding and book-history for the instruments.
2. **Perps leaderboard v0**: rebuild position cycles from `previous_size`/`previous_entry_price`; compute our metrics
   (realized PnL, fees, funding, win rate, max drawdown, trade count, holding time, instrument concentration);
   check our PnL against Polymarket's leaderboard number per wallet; filters for sample size and recency.
3. **Perps copy simulation**: replay selected wallets with a copy delay + book-depth slippage from `book-history`,
   our leverage/size rules, fees and funding. Output: does copying the top N survive slippage?
4. **Prediction-market recorder**: start recording order books (WS) for the most active markets now, since
   history cannot be backfilled.
5. **Prediction-market leaderboard v0**: wallets from Data API leaderboard + trades; resolution-aware PnL;
   cross-check a sample against on-chain `OrderFilled` (taker side only).
6. **Integration decision**: if the simulations hold up, design the adapter for `be` (platform = Polymarket Perps),
   reusing the leaderboard/simulation pipeline. Execution stays parked (live mode is parked; jurisdiction check first).

Stack for the POC: plain Node scripts + JSONL/Parquet files, same as `gmtrade-poc`. Nothing here touches `be`/`fe`
until phase 6.

## Sources

- Perps docs: https://docs.polymarket.com/perps/overview, /perps/market-data, /perps/learn-about-trading/architecture, /perps/faq
- Data API: https://docs.polymarket.com/api-reference/data-api/overview
- Contracts: https://docs.polymarket.com/resources/contracts
- Double counting: https://www.paradigm.xyz/2025/12/polymarket-volume-is-being-double-counted
- Perps launch coverage: https://www.bloomberg.com/news/articles/2026-09-03/polymarket-launches-perpetual-oil-futures-in-24-7-trading-push

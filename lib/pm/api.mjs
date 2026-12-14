// Public Polymarket prediction-market APIs: Data API v2 (wallets, trades, positions, prices) and
// Gamma (market metadata). No auth.
import { getJson, qs } from '../http.mjs';

export const DATA_API = 'https://data-api.polymarket.com/v2';
export const GAMMA_API = 'https://gamma-api.polymarket.com';
export const CLOB_WS = 'wss://ws-subscriptions-clob.polymarket.com/ws/market';

const data = (route, params = {}) => getJson(`${DATA_API}/${route}?${qs(params)}`);

/** Follow cursor pagination until exhausted or maxRows reached. */
export async function paged(route, params, { maxRows = Infinity, pageSize = 1000 } = {}) {
  const rows = [];
  let cursor;
  while (rows.length < maxRows) {
    const d = await data(route, { ...params, limit: Math.min(pageSize, maxRows - rows.length), cursor });
    rows.push(...(d.data ?? []));
    cursor = d.pagination?.next_cursor;
    if (!d.pagination?.has_more || !cursor) return { rows, truncated: false };
  }
  return { rows, truncated: true };
}

export const PM_PERIODS = ['day', 'week', 'month', 'all'];

export const leaderboard = (timePeriod, { maxRows = 1000, sortBy = 'PNL', category = 'overall' } = {}) =>
  paged('leaderboard', { time_period: timePeriod, sort_by: sortBy, category }, { maxRows });

export const userStats = (user) => data('user-stats', { user });

/**
 * Every position of a wallet across statuses. REDEEMABLE_LOST is a subset of REDEEMABLE, so it
 * is skipped; rows are de-duplicated by token in case statuses overlap.
 */
export async function allPositions(user, { maxRows = 20_000 } = {}) {
  const byToken = new Map();
  let truncated = false;
  for (const status of ['OPEN', 'REDEEMABLE', 'MERGEABLE', 'CLOSED']) {
    const params = { user, status, ...(status === 'CLOSED' ? {} : { include_archived: true }) };
    const r = await paged('positions', params, { maxRows });
    truncated ||= r.truncated;
    for (const p of r.rows) if (!byToken.has(p.token_id)) byToken.set(p.token_id, { ...p, status: p.status ?? status });
  }
  return { rows: [...byToken.values()], truncated };
}

export const trades = (user, { maxRows = 5000, start, end } = {}) => paged('trades', { user, start, end }, { maxRows });

export const pricesHistory = (tokenId, start, end, bucketSeconds = 60) =>
  data('prices-history', { token_id: tokenId, start, end, bucket_seconds: bucketSeconds });

export const activeMarkets = (limit = 50) =>
  getJson(`${GAMMA_API}/markets?${qs({ active: true, closed: false, order: 'volume24hr', ascending: false, limit })}`);

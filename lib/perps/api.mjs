// Public (no-auth) Polymarket Perps API: https://api.perpetuals.polymarket.com/v1/info/*
import { getJson, qs } from '../http.mjs';

export const PERPS_API = 'https://api.perpetuals.polymarket.com';

const info = (route, params = {}) => getJson(`${PERPS_API}/v1/info/${route}?${qs(params)}`);

export const LEADERBOARD_WINDOWS = ['day', 'week', 'month', 'all'];
export const LEADERBOARD_SORTS = ['pnl', 'notional', 'account_value', 'roi'];

/** One leaderboard page. Only the top 1000 are pageable; max 100 per page. */
export const leaderboardPage = ({ window, sortBy, offset = 0, limit = 100 }) =>
  info('leaderboard', { window, sort_by: sortBy, offset, limit });

export const instruments = () => info('instruments');
/** 1-minute klines from startMs: [[ts, open, high, low, close, volume, trades], ...]. */
export const klines = (instrumentId, startMs, interval = '1m') => info('klines', { instrument_id: instrumentId, interval, start_timestamp: startMs });

/** Market list with 24h volume (used as a liquidity proxy). */
export const markets = () => info('markets');
export const portfolio = (address) => info('portfolio', { address });

/**
 * Fills for an address inside [startMs, endMs). With no window the API pages back 30 days
 * only; with an explicit window older fills come back. 100 per page, newest first, so a
 * capped read keeps the newest fills and reports truncated: true.
 */
export async function fillsInWindow(address, startMs, endMs, { maxPages = 10_000 } = {}) {
  const fills = [];
  let cursor;
  for (let page = 0; page < maxPages; page++) {
    const d = await info('fills', { address, start_timestamp: startMs, end_timestamp: endMs, cursor });
    fills.push(...(d.data ?? []));
    if (!d.more || !d.cursor || d.cursor === cursor) return { fills, truncated: false };
    cursor = d.cursor;
  }
  return { fills, truncated: true };
}

/** 1-minute book depth bands, ascending, 1000 rows per call. The API rejects windows over 31 days, so always send an end. */
export async function bookDepth(instrumentId, startMs, endMs) {
  const rows = [];
  let start = startMs;
  while (start < endMs) {
    const d = await info('book-depth', { instrument_id: instrumentId, interval: '1m', start_timestamp: start, end_timestamp: Math.min(endMs, start + 30 * 86_400_000) });
    const page = (d.data ?? []).filter((r) => r.timestamp < endMs);
    rows.push(...page);
    const last = d.data?.at(-1)?.timestamp;
    if (!d.more || last === undefined || last + 60_000 >= endMs) break;
    start = last + 60_000;
  }
  return rows;
}

/** Hourly funding rates inside [startMs, endMs). The API returns ≤100 rows, newest first, per window. */
export async function funding(instrumentId, startMs, endMs) {
  const STEP = 96 * 3_600_000; // 96 hourly points per call stays under the 100-row page
  const rows = [];
  for (let s = startMs; s < endMs; s += STEP) {
    const d = await info('funding', { instrument_id: instrumentId, start_timestamp: s, end_timestamp: Math.min(s + STEP, endMs) });
    rows.push(...(d.data ?? []));
  }
  const seen = new Set();
  return rows
    .filter((r) => (seen.has(r.timestamp) ? false : seen.add(r.timestamp)))
    .sort((a, b) => a.timestamp - b.timestamp);
}

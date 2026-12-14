// Cached perps market data. Files under data/perps/market/:
//   funding/<iid>.json          { from, to, rows: [{timestamp, rate}] }   (extended incrementally)
//   depth/<iid>/<YYYY-MM-DD>.jsonl  1-minute depth bands, only for finished UTC days
import { bookDepth, funding } from './api.mjs';
import { lowerBound } from './positions.mjs';
import { DAY_MS, dataPath, isoDay, readJson, readJsonl, writeJson, writeJsonl } from '../store.mjs';

export const DEPTH_BANDS_BPS = [5, 10, 20, 50, 100];

export async function fundingSeries(instrumentId, fromMs, toMs = Date.now()) {
  const file = dataPath('perps', 'market', 'funding', `${instrumentId}.json`);
  const doc = readJson(file, { from: null, to: null, rows: [] });
  const need = [];
  if (doc.from === null) need.push([fromMs, toMs]);
  else {
    if (fromMs < doc.from) need.push([fromMs, doc.from]);
    if (toMs > doc.to + 3_600_000) need.push([doc.to, toMs]);
  }
  if (!need.length) return doc.rows;
  for (const [a, b] of need) {
    const rows = await funding(instrumentId, a, b);
    doc.rows.push(...rows.map((r) => ({ timestamp: r.timestamp, rate: Number(r.funding_rate ?? r.fundingRate) })));
  }
  const seen = new Set();
  doc.rows = doc.rows.filter((r) => (seen.has(r.timestamp) ? false : seen.add(r.timestamp))).sort((a, b) => a.timestamp - b.timestamp);
  doc.from = Math.min(doc.from ?? fromMs, fromMs);
  doc.to = Math.max(doc.to ?? toMs, toMs);
  writeJson(file, doc);
  return doc.rows;
}

const depthMemo = new Map();

/** One-minute depth rows for the UTC day containing ts. Today's partial day is fetched but not cached. */
export async function depthDay(instrumentId, ts) {
  const day = isoDay(ts);
  const memoKey = `${instrumentId}:${day}`;
  if (depthMemo.has(memoKey)) return depthMemo.get(memoKey);
  const file = dataPath('perps', 'market', 'depth', String(instrumentId), `${day}.jsonl`);
  let rows = readJsonl(file);
  if (!rows.length) {
    const start = Date.parse(`${day}T00:00:00Z`);
    const end = Math.min(start + DAY_MS, Date.now());
    rows = (await bookDepth(instrumentId, start, end)).map(compactDepth);
    if (start + DAY_MS <= Date.now() && rows.length) writeJsonl(file, rows);
  }
  depthMemo.set(memoKey, rows);
  if (depthMemo.size > 400) depthMemo.delete(depthMemo.keys().next().value);
  return rows;
}

function compactDepth(r) {
  return {
    timestamp: r.timestamp,
    mid: Number(r.mid),
    spreadBps: Number(r.spread_bps),
    bid: DEPTH_BANDS_BPS.map((b) => Number(r.bid_depth?.[b] ?? 0)),
    ask: DEPTH_BANDS_BPS.map((b) => Number(r.ask_depth?.[b] ?? 0)),
  };
}

/** Book state at ts: the last 1-minute row at or before ts (falls back to the next one). */
export async function depthAt(instrumentId, ts) {
  let rows = await depthDay(instrumentId, ts);
  let i = lowerBound(rows, ts + 1) - 1;
  if (i < 0) {
    rows = await depthDay(instrumentId, ts - DAY_MS);
    if (rows.length) return rows.at(-1);
    rows = await depthDay(instrumentId, ts);
    i = 0;
  }
  return rows[i] ?? null;
}

/** Mid price at ts, linearly interpolated between 1-minute rows. */
export async function midAt(instrumentId, ts) {
  const rows = await depthDay(instrumentId, ts);
  const i = lowerBound(rows, ts);
  const b = rows[i];
  const a = rows[i - 1];
  if (a && b && b.timestamp > a.timestamp) return a.mid + ((b.mid - a.mid) * (ts - a.timestamp)) / (b.timestamp - a.timestamp);
  return (b ?? a ?? (await depthAt(instrumentId, ts)))?.mid ?? null;
}

/**
 * Taker cost in bps for a market order of `notional` on one side, from depth bands.
 * Depth band b = notional resting within b bps of mid. Marginal impact is where cumulative depth
 * reaches the order; the average fill sits about halfway there, plus half the spread.
 * Orders beyond the 100 bps band extrapolate linearly and are flagged; the cost is capped at maxBps
 * (instruments carry price_bounds of 2%: a market order cannot fill further than that from mark).
 */
export function takerCostBps(depth, notional, buy, maxBps = 200) {
  const bands = buy ? depth.ask : depth.bid;
  const half = depth.spreadBps / 2;
  let prevB = 0;
  let prevD = 0;
  for (let k = 0; k < DEPTH_BANDS_BPS.length; k++) {
    const b = DEPTH_BANDS_BPS[k];
    const d = bands[k];
    if (d >= notional) {
      const marginal = d > prevD ? prevB + ((b - prevB) * (notional - prevD)) / (d - prevD) : b;
      return { bps: Math.min(half + marginal / 2, maxBps), beyondBook: false };
    }
    prevB = b;
    prevD = d;
  }
  const top = bands.at(-1);
  const bps = top > 0 ? half + (100 * (notional / top)) / 2 : maxBps;
  return { bps: Math.min(bps, maxBps), beyondBook: true };
}

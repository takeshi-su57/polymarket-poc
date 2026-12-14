// Per-wallet prediction-market metrics and copyability gate, from positions (all statuses).
import { DAY_MS } from '../store.mjs';

export const PM_GATE = {
  minSettled: 30, // positions closed or resolved
  maxDaysSinceActive: 14,
  maxTopShare: 0.35, // biggest single position's share of gross profit
  maxFastShare: 0.5, // share of cost in positions held < 30 min (in-play / news sniping; copy delay kills it)
  maxPnlMismatch: 0.2, // Σ position PnL vs the exchange's position_pnl
};

const SETTLED = new Set(['CLOSED', 'REDEEMABLE']);

// Money put into a position. total_cost_usdc is what is LEFT after sells (near 0 once closed),
// so use average entry price × total size bought; this matches Polymarket's percent_realized_pnl.
const costOf = (p) => (p.avgPrice ?? 0) * (p.totalSize ?? 0);

export function pmWalletMetrics(doc, { now = Date.now() } = {}) {
  const ps = doc.positions ?? [];
  const settled = ps.filter((p) => SETTLED.has(p.status));
  const totalPnl = ps.reduce((a, p) => a + (p.totalPnl ?? 0), 0);
  const cost = ps.reduce((a, p) => a + costOf(p), 0);
  const wins = settled.filter((p) => p.totalPnl > 0);
  const grossWin = wins.reduce((a, p) => a + p.totalPnl, 0);
  const grossLoss = -settled.filter((p) => p.totalPnl <= 0).reduce((a, p) => a + p.totalPnl, 0);
  const best = settled.reduce((m, p) => Math.max(m, p.totalPnl), 0);

  const holdMin = settled.filter((p) => p.firstEntryAt && p.lastEventAt).map((p) => (p.lastEventAt - p.firstEntryAt) / 60);
  const fastCost = settled.filter((p) => p.firstEntryAt && p.lastEventAt && p.lastEventAt - p.firstEntryAt < 1800).reduce((a, p) => a + costOf(p), 0);
  const settledCost = settled.reduce((a, p) => a + costOf(p), 0);
  const avgEntry = cost ? ps.reduce((a, p) => a + (p.avgPrice ?? 0) * costOf(p), 0) / cost : 0;

  // Daily PnL by the day each position settled, for consistency (t-stat) and drawdown.
  const daily = new Map();
  for (const p of settled) {
    if (!p.lastEventAt) continue;
    const d = Math.floor((p.lastEventAt * 1000) / DAY_MS);
    daily.set(d, (daily.get(d) ?? 0) + p.totalPnl);
  }
  const days = [...daily.keys()].sort((a, b) => a - b);
  const series = [];
  if (days.length) for (let d = days[0]; d <= days.at(-1); d++) series.push(daily.get(d) ?? 0);
  const mean = series.reduce((a, b) => a + b, 0) / (series.length || 1);
  const sd = Math.sqrt(series.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, series.length - 1));
  let eq = 0;
  let peak = 0;
  let maxDd = 0;
  for (const x of series) {
    eq += x;
    peak = Math.max(peak, eq);
    maxDd = Math.max(maxDd, peak - eq);
  }

  const lastActive = Math.max(0, ...ps.map((p) => p.lastEventAt ?? 0)) * 1000;
  // position_pnl is the exchange's PnL on positions alone (economic_pnl adds rebates and rewards).
  const exchangePnl = doc.stats?.all_time_pnl?.position_pnl ?? null;
  const economicPnl = doc.stats?.all_time_pnl?.economic_pnl ?? null;
  const markets = new Set(ps.map((p) => p.conditionId)).size;
  const recent = settled.filter((p) => p.lastEventAt * 1000 > now - 30 * DAY_MS);

  return {
    positions: ps.length,
    markets,
    settled: settled.length,
    open: ps.length - settled.length,
    truncated: !!doc.truncated,
    totalPnl,
    exchangePnl,
    economicPnl,
    pnlMismatch: exchangePnl === null ? null : Math.abs(totalPnl - exchangePnl) / Math.max(Math.abs(exchangePnl), 100),
    cost,
    roi: cost ? totalPnl / cost : 0,
    winRate: settled.length ? wins.length / settled.length : 0,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : 0,
    topShare: grossWin > 0 ? best / grossWin : 0,
    medianHoldMin: median(holdMin),
    fastShare: settledCost ? fastCost / settledCost : 0,
    avgEntryPrice: avgEntry,
    daysSinceActive: lastActive ? (now - lastActive) / DAY_MS : null,
    settled30d: recent.length,
    pnl30d: recent.reduce((a, p) => a + p.totalPnl, 0),
    maxDrawdown: maxDd,
    tStat: sd > 0 ? (mean / sd) * Math.sqrt(series.length) : 0,
    tradeCount: doc.stats?.all_time_pnl?.trade_count ?? null,
  };
}

export function pmGateFailures(m, gate = PM_GATE) {
  const f = [];
  if (m.totalPnl <= 0) f.push('unprofitable');
  if (m.truncated) f.push('truncated');
  if (m.settled < gate.minSettled) f.push(`settled<${gate.minSettled}`);
  if (m.daysSinceActive === null || m.daysSinceActive > gate.maxDaysSinceActive) f.push('inactive');
  if (m.topShare > gate.maxTopShare) f.push('one-big-win');
  if (m.fastShare > gate.maxFastShare) f.push('fast-trader');
  if (m.exchangePnl === null) f.push('unverified');
  else if (m.pnlMismatch > gate.maxPnlMismatch) f.push('pnl-mismatch');
  return f;
}

function median(xs) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

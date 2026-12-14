// Per-wallet perps metrics and the copyability gate.
import { DAY_MS } from '../store.mjs';
import { mergeOrderFills, rebuildCycles } from './positions.mjs';

export const DEFAULT_GATE = {
  minRealizingOrders: 30, // orders that realized PnL; swing traders scale in/out and rarely go flat
  minSpanDays: 14,
  maxDaysSinceLastFill: 14,
  minMedianHoldMin: 15, // shorter than this is scalping; a copier's delay eats it
  maxBestDayShare: 0.35, // one day making most of the profit is luck, not skill
  maxMakerShare: 0.7, // copiers are takers: a maker's edge (spread, rebates) does not copy
  maxPnlMismatch: 0.15, // our fills-based PnL vs the exchange's number; bigger = data incomplete
};

const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * @param fills raw fills of one address
 * @param opts { lb: leaderboard all-time row, truncated, now, fundingEst }
 */
export function walletMetrics(fills, { lb = null, truncated = false, now = Date.now(), fundingEst = null } = {}) {
  const { cycles, open, gaps } = rebuildCycles(fills);
  const n = (v) => Number(v ?? 0);

  let realized = 0;
  let fees = 0;
  let notional = 0;
  let takerNotional = 0;
  let liquidations = 0;
  const daily = new Map();
  const instPnl = new Map();
  for (const f of fills) {
    const pnl = n(f.pnl);
    const fee = n(f.total_fee ?? f.fee);
    const notion = n(f.price) * n(f.quantity);
    realized += pnl;
    fees += fee;
    notional += notion;
    if (f.taker) takerNotional += notion;
    if (f.liquidation) liquidations++;
    const d = Math.floor(f.timestamp / DAY_MS);
    daily.set(d, (daily.get(d) ?? 0) + pnl - fee);
    instPnl.set(f.instrument_id, (instPnl.get(f.instrument_id) ?? 0) + pnl - fee);
  }
  const net = realized - fees;
  const orders = mergeOrderFills(fills);
  const realizingOrders = orders.filter((o) => n(o.pnl) !== 0).length;

  const firstTs = fills.length ? Math.min(...fills.map((f) => f.timestamp)) : null;
  const lastTs = fills.length ? Math.max(...fills.map((f) => f.timestamp)) : null;

  // Daily series including flat days, for consistency and drawdown.
  const series = [];
  if (firstTs !== null) for (let d = Math.floor(firstTs / DAY_MS); d <= Math.floor(lastTs / DAY_MS); d++) series.push(daily.get(d) ?? 0);
  const mean = series.reduce((a, b) => a + b, 0) / (series.length || 1);
  const sd = Math.sqrt(series.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, series.length - 1));
  const tStat = sd > 0 ? (mean / sd) * Math.sqrt(series.length) : 0;
  let peak = 0;
  let equity = 0;
  let maxDd = 0;
  for (const x of series) {
    equity += x;
    peak = Math.max(peak, equity);
    maxDd = Math.max(maxDd, peak - equity);
  }
  const posDays = series.filter((x) => x > 0).length;
  const grossPosDays = series.filter((x) => x > 0).reduce((a, b) => a + b, 0);
  const bestDay = series.reduce((m, x) => Math.max(m, x), 0);
  const activeDays = series.filter((x) => x !== 0).length;

  const closed = cycles.filter((c) => !c.incomplete);
  const wins = closed.filter((c) => c.net > 0);
  const grossWin = wins.reduce((a, c) => a + c.net, 0);
  const grossLoss = -closed.filter((c) => c.net <= 0).reduce((a, c) => a + c.net, 0);
  const bestCycle = closed.reduce((m, c) => Math.max(m, c.net), 0);
  const positiveTotal = Math.max(grossWin, 1e-9);
  const topInst = [...instPnl.entries()].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
  const absInst = [...instPnl.values()].reduce((a, b) => a + Math.abs(b), 0);

  const exchangePnl = lb?.pnl ?? null;
  const ourPnl = net + (fundingEst ?? 0);
  const pnlMismatch = exchangePnl === null ? null : Math.abs(ourPnl - exchangePnl) / Math.max(Math.abs(exchangePnl), 100);

  return {
    fills: fills.length,
    truncated,
    firstFill: firstTs,
    lastFill: lastTs,
    daysSinceLastFill: lastTs === null ? null : (now - lastTs) / DAY_MS,
    spanDays: series.length,
    activeDays,
    positiveDayShare: activeDays ? posDays / activeDays : 0,
    realizedPnl: realized,
    fees,
    fundingEst,
    netPnl: net,
    exchangePnl,
    pnlMismatch,
    accountValue: lb?.accountValue ?? null,
    notional,
    makerShare: notional ? 1 - takerNotional / notional : 0,
    liquidations,
    instruments: instPnl.size,
    topInstrument: topInst?.[0] ?? null,
    topInstrumentShare: absInst ? Math.abs(topInst[1]) / absInst : 0,
    orders: orders.length,
    realizingOrders,
    closedCycles: closed.length,
    openCycles: open.length,
    gaps: gaps.length,
    winRate: closed.length ? wins.length / closed.length : 0,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : 0,
    medianHoldMin: median(closed.map((c) => c.holdMs / 60_000)),
    medianCycleNotional: median(closed.map((c) => c.maxNotional)),
    bestCycleShare: bestCycle / positiveTotal,
    bestDayShare: grossPosDays > 0 ? bestDay / grossPosDays : 0,
    maxDrawdown: maxDd,
    recoveryFactor: maxDd > 0 ? net / maxDd : net > 0 ? Infinity : 0,
    dailyMean: mean,
    dailySd: sd,
    tStat,
  };
}

/** Returns the list of gate rules a wallet fails (empty = eligible copy candidate). */
export function gateFailures(m, gate = DEFAULT_GATE) {
  const fails = [];
  if (m.netPnl <= 0) fails.push('unprofitable');
  if (m.truncated) fails.push('hft-truncated');
  if (m.realizingOrders < gate.minRealizingOrders) fails.push(`orders<${gate.minRealizingOrders}`);
  if (m.spanDays < gate.minSpanDays) fails.push(`span<${gate.minSpanDays}d`);
  if (m.daysSinceLastFill === null || m.daysSinceLastFill > gate.maxDaysSinceLastFill) fails.push('inactive');
  if (m.medianHoldMin !== null && m.medianHoldMin < gate.minMedianHoldMin) fails.push('scalper');
  if (m.bestDayShare > gate.maxBestDayShare) fails.push('one-big-day');
  if (m.makerShare > gate.maxMakerShare) fails.push('maker');
  if (m.pnlMismatch !== null && m.pnlMismatch > gate.maxPnlMismatch) fails.push('pnl-mismatch');
  return fails;
}

// Copy simulation for one leader. Pure apart from the injected market-data functions, so it
// can be tested with fakes.
//
// Model
// - Sizing: copier target = k × leader size per instrument, k = capital × leverage / leader's peak
//   gross notional in the window. (Uses the window's peak: a sizing constant, not a signal.)
// - Instruments the leader already holds at window start are ignored until the leader is flat.
// - On each leader fill the copier moves to its new target after `delayMs`, if the change is at
//   least minNotional (or it closes the position). Execution = mid at t+delay ± taker cost from the
//   depth bands; fee = takerFeeBps.
// - "leader-terms" mode trades at the leader's own fill price and fee rate, with no delay: the
//   ceiling the copy can reach. Copy cost = leader-terms return − copy return.
// - Funding: hourly, −size × mid × rate, from the public funding history.
// - Open positions are marked at the mid at `endMs`.
// - Liquidation: checked at every copy trade and every hour. If equity (capital + realized + unrealized)
//   falls to the maintenance margin (Σ |notional| × mmr, mmr = 0.5 / max leverage per instrument), all
//   positions close at mid with a liquidation fee and copying stops. Loss is capped at the capital.
// - Cost skip: with maxCostBps set, the copier does not open or add when the expected taker cost is
//   above it (closes always go through), per the rule "skip positions where cost/slippage matters".
// - Sizing: peakNotional overrides the leader's in-window peak, so walk-forward tests can size from
//   data before the window (no look-ahead).

import { adjustForSplits, orderFills } from './positions.mjs';

const sign = (x) => (x > 1e-12 ? 1 : x < -1e-12 ? -1 : 0);

/**
 * @param {object} p
 * @param {object[]} p.fills         leader fills in the window, ascending
 * @param {number}   p.startMs, p.endMs
 * @param {object}   p.market        { midAt(iid, ts), depthAt(iid, ts), fundingRows(iid) -> [{timestamp, rate}] }
 * @param {Function} p.takerCostBps  (depth, notional, buy) -> { bps, beyondBook }
 */
export async function simulateCopy({
  fills: rawFills,
  startMs,
  endMs,
  market,
  takerCostBps,
  capital = 10_000,
  leverage = 3,
  delayMs = 0,
  leaderTerms = false,
  takerFeeBps = 5,
  minNotional = 10,
  mmrByInst = new Map(),
  defaultMmr = 0.025,
  liquidationFeeBps = 100,
  maxCostBps = Infinity,
  peakNotional = null,
}) {
  // Merge each order's fills, chain same-millisecond orders, and express pre-split fills in post-split
  // units: Polymarket's depth/kline history is split-adjusted, fills are not.
  const fills = adjustForSplits(orderFills(rawFills));
  const splits = fills.filter((f) => f.splitAdjusted).length;
  const k = (capital * leverage) / Math.max(peakNotional ?? peakGrossNotional(fills.filter((f) => f.timestamp >= startMs && f.timestamp < endMs)), 1e-9);

  const pos = new Map(); // iid -> { size, entry }
  const synced = new Map(); // iid -> bool

  let cash = 0; // realized pnl − fees + funding
  let fees = 0;
  let fundingPaid = 0;
  let trades = 0;
  let skippedSmall = 0;
  let beyondBook = 0;
  let costBpsSum = 0;
  let costNotional = 0;
  let peakEquity = 0;
  let maxDd = 0;
  const fundingIdx = new Map();
  let lastFundingTs = startMs;
  let skippedCostly = 0;
  let liquidatedAt = null;
  let lastCheckTs = startMs;

  const settleFunding = async (uptoTs) => {
    for (const [iid, p] of pos) {
      if (!p.size) continue;
      const rows = await market.fundingRows(iid);
      let i = fundingIdx.get(iid) ?? 0;
      while (i < rows.length && rows[i].timestamp <= lastFundingTs) i++;
      while (i < rows.length && rows[i].timestamp <= uptoTs) {
        const mid = (await market.midAt(iid, rows[i].timestamp)) ?? p.entry;
        const pay = -p.size * mid * rows[i].rate;
        cash += pay;
        fundingPaid -= pay;
        i++;
      }
      fundingIdx.set(iid, i);
    }
    lastFundingTs = uptoTs;
  };

  const trade = async (iid, target, ts, leaderPrice, leaderFeeRate) => {
    const p = pos.get(iid) ?? { size: 0, entry: 0 };
    let dq = target - p.size;
    if (Math.abs(dq) < 1e-12) return;
    let price;
    let feeRate;
    if (leaderTerms) {
      price = leaderPrice;
      feeRate = leaderFeeRate;
    } else {
      const mid = await market.midAt(iid, ts);
      const depth = await market.depthAt(iid, ts);
      if (!mid || !depth) return;
      const notional = Math.abs(dq) * mid;
      if (notional < minNotional && target !== 0) {
        skippedSmall++;
        return;
      }
      let cost = takerCostBps(depth, notional, dq > 0);
      const adds = sign(target) !== 0 && (sign(target) !== sign(p.size) || Math.abs(target) > Math.abs(p.size));
      if (adds && cost.bps > maxCostBps) {
        skippedCostly++;
        if (sign(p.size) === 0 || sign(target) === sign(p.size)) return; // skip the add
        dq = -p.size; // flip: still close, but don't open the other side
        cost = takerCostBps(depth, Math.abs(dq) * mid, dq > 0);
      }
      if (cost.beyondBook) beyondBook++;
      costBpsSum += cost.bps * Math.abs(dq) * mid;
      costNotional += Math.abs(dq) * mid;
      price = mid * (1 + (sign(dq) * cost.bps) / 10_000);
      feeRate = takerFeeBps / 10_000;
    }
    const fee = Math.abs(dq) * price * feeRate;
    cash -= fee;
    fees += fee;
    trades++;
    // realize the reduced part
    if (sign(p.size) !== 0 && sign(dq) !== sign(p.size)) {
      const closing = Math.min(Math.abs(dq), Math.abs(p.size));
      cash += closing * (price - p.entry) * sign(p.size);
    }
    const next = p.size + dq;
    if (sign(next) === 0) pos.set(iid, { size: 0, entry: 0 });
    else if (sign(p.size) === sign(next) && Math.abs(next) < Math.abs(p.size)) pos.set(iid, { size: next, entry: p.entry });
    else if (sign(p.size) !== sign(next)) pos.set(iid, { size: next, entry: price });
    else pos.set(iid, { size: next, entry: (Math.abs(p.size) * p.entry + Math.abs(dq) * price) / Math.abs(next) });
  };

  const unrealizedAndMaintenance = async (ts) => {
    let u = 0;
    let maint = 0;
    for (const [iid, p] of pos) {
      if (!p.size) continue;
      const mid = (await market.midAt(iid, ts)) ?? p.entry;
      u += p.size * (mid - p.entry);
      maint += Math.abs(p.size) * mid * (mmrByInst.get(iid) ?? defaultMmr);
    }
    return { u, maint };
  };

  const liquidateIfNeeded = async (ts) => {
    if (liquidatedAt !== null || leaderTerms) return;
    const { u, maint } = await unrealizedAndMaintenance(ts);
    if (maint === 0 || capital + cash + u > maint) return;
    for (const [iid, p] of pos) {
      if (!p.size) continue;
      const mid = (await market.midAt(iid, ts)) ?? p.entry;
      cash += p.size * (mid - p.entry) - (Math.abs(p.size) * mid * liquidationFeeBps) / 10_000;
      pos.set(iid, { size: 0, entry: 0 });
    }
    cash = Math.max(cash, -capital);
    liquidatedAt = ts;
  };

  // Hourly checkpoints between events: funding and liquidation.
  const advanceTo = async (ts) => {
    for (let h = Math.ceil((lastCheckTs + 1) / 3_600_000) * 3_600_000; h < ts && liquidatedAt === null; h += 3_600_000) {
      await settleFunding(h);
      await liquidateIfNeeded(h);
    }
    lastCheckTs = ts;
    await settleFunding(ts);
    await liquidateIfNeeded(ts);
  };

  const markEquity = async (ts) => {
    let u = 0;
    for (const [iid, p] of pos) if (p.size) u += p.size * (((await market.midAt(iid, ts)) ?? p.entry) - p.entry);
    const eq = cash + u;
    peakEquity = Math.max(peakEquity, eq);
    maxDd = Math.max(maxDd, peakEquity - eq);
    return eq;
  };

  for (const f of fills) {
    if (f.timestamp < startMs || f.timestamp >= endMs) continue;
    const iid = f.instrument_id;
    const prev = Number(f.previous_size);
    const next = prev + (f.side === 'long' ? 1 : -1) * Number(f.quantity);

    if (!synced.get(iid)) {
      if (sign(prev) !== 0) continue; // leader was already in this instrument before the window
      synced.set(iid, true);
    }
    const ts = f.timestamp + (leaderTerms ? 0 : delayMs);
    if (ts >= endMs) continue;
    await advanceTo(ts);
    if (liquidatedAt !== null) break;
    const notional = Number(f.price) * Number(f.quantity);
    const leaderFeeRate = notional ? Number(f.total_fee ?? f.fee ?? 0) / notional : 0;
    await trade(iid, k * next, ts, Number(f.price), leaderFeeRate);
    await liquidateIfNeeded(ts);
    await markEquity(ts);
  }
  if (liquidatedAt === null) await advanceTo(endMs);
  const finalEquity = Math.max(await markEquity(endMs), -capital);
  const openPositions = [...pos.values()].filter((p) => p.size).length;

  return {
    k,
    capital,
    leverage,
    delayMs,
    leaderTerms,
    pnl: finalEquity,
    returnPct: (finalEquity / capital) * 100,
    maxDrawdownPct: (maxDd / capital) * 100,
    fees,
    fundingPaid,
    trades,
    skippedSmall,
    beyondBook,
    avgCostBps: costNotional ? costBpsSum / costNotional : 0,
    openPositions,
    splits,
    skippedCostly,
    liquidatedAt,
  };
}

/** Max over time of Σ |size| × price across instruments, along the leader's own fill path. */
export function peakGrossNotional(rawFills) {
  const fills = adjustForSplits(orderFills(rawFills));
  const gross = new Map();
  let total = 0;
  let peak = 0;
  for (const f of fills) {
    const next = Number(f.previous_size) + (f.side === 'long' ? 1 : -1) * Number(f.quantity);
    const g = Math.abs(next) * Number(f.price);
    total += g - (gross.get(f.instrument_id) ?? 0);
    gross.set(f.instrument_id, g);
    peak = Math.max(peak, total);
  }
  return peak;
}

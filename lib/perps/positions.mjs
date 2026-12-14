// Rebuild perps position cycles from per-address fills.
//
// Each fill carries previous_size (signed size before the fill) and previous_entry_price, so the
// position path is exact: next = previous_size + (side === 'long' ? qty : -qty). A cycle runs from
// flat to flat on one instrument; a fill that crosses zero closes one cycle and opens the next.
// When previous_size disagrees with our running size, fills are missing (truncated history,
// pre-window position): we record a gap and resync to the exchange's number.

const EPS = 1e-9;
const sign = (x) => (x > EPS ? 1 : x < -EPS ? -1 : 0);
const num = (v) => (v === undefined || v === null || v === '' ? 0 : Number(v));

export function signedQty(fill) {
  const q = num(fill.quantity);
  return fill.side === 'long' ? q : -q;
}

/**
 * @param {object[]} fills  raw API fills, any order
 * @returns {{ cycles: object[], open: object[], gaps: object[], segments: object[] }}
 *   cycles   closed flat-to-flat cycles
 *   open     cycles still open after the last fill
 *   gaps     places where previous_size did not match the running size
 *   segments constant-size spans per instrument, for funding estimates
 */
export function rebuildCycles(fills) {
  const sorted = orderFills(fills);
  const byInst = new Map();
  const cycles = [];
  const gaps = [];
  const segments = [];

  for (const f of sorted) {
    const iid = f.instrument_id;
    let st = byInst.get(iid);
    if (!st) byInst.set(iid, (st = { size: 0, cycle: null, segStart: f.timestamp, entry: 0, known: false }));

    const prev = num(f.previous_size);
    const split = st.known && !sameSize(prev, st.size) ? splitFactor(st.size, st.lastPrice, prev, num(f.price)) : null;
    if (split) {
      // Rescale what we track; the exchange reports the post-split numbers from here on.
      st.size = prev;
      st.entry /= split;
      if (st.cycle) {
        st.cycle.splits = (st.cycle.splits ?? 0) + 1;
        st.cycle.maxSize *= split;
      }
    }
    if (st.known && !sameSize(prev, st.size)) {
      gaps.push({ instrumentId: iid, timestamp: f.timestamp, expected: st.size, reported: prev });
      if (st.cycle) {
        st.cycle.incomplete = true;
        if (sign(prev) !== st.cycle.dir) closeCycle(st, f.timestamp, cycles, true);
      }
    }
    if (sign(prev) !== 0 && !st.cycle) {
      // History starts mid-position (or resyncs after a gap): a cycle we only see part of.
      st.cycle = newCycle(iid, sign(prev), f.timestamp, prev, num(f.previous_entry_price));
      st.cycle.incomplete = true;
    }
    st.known = true;

    const dq = signedQty(f);
    const next = prev + dq;
    const price = num(f.price);
    const qty = Math.abs(dq);
    const fee = num(f.total_fee ?? f.fee);
    const pnl = num(f.pnl);

    // Segment bookkeeping (size constant between fills).
    if (sign(prev) !== 0) segments.push({ instrumentId: iid, from: st.segStart, to: f.timestamp, size: prev, entryPrice: num(f.previous_entry_price) || st.entry });
    st.segStart = f.timestamp;

    const crosses = sign(prev) !== 0 && sign(next) !== 0 && sign(prev) !== sign(next);
    const closingQty = sign(prev) === 0 ? 0 : sign(next) === sign(prev) && Math.abs(next) >= Math.abs(prev) ? 0 : Math.min(qty, Math.abs(prev));
    const openingQty = qty - closingQty;

    if (closingQty > 0) {
      const c = st.cycle;
      const share = closingQty / qty;
      c.fills++;
      c.realizedPnl += pnl; // exchange books all of a fill's pnl against the closed part
      c.fees += fee * share;
      c.closedQty += closingQty;
      c.exitNotional += closingQty * price;
      if (f.taker) c.takerNotional += closingQty * price;
      c.notional += closingQty * price;
      if (f.liquidation) c.liquidated = true;
      if (f.adl) c.adl = true;
      if (sign(next) === 0 || crosses) closeCycle(st, f.timestamp, cycles, false);
    }
    if (openingQty > 0) {
      if (!st.cycle) st.cycle = newCycle(iid, sign(dq), f.timestamp, 0, 0);
      const c = st.cycle;
      const share = openingQty / qty;
      if (closingQty === 0) c.fills++;
      c.fees += fee * share;
      c.openedQty += openingQty;
      c.entryNotional += openingQty * price;
      c.notional += openingQty * price;
      if (f.taker) c.takerNotional += openingQty * price;
      if (closingQty === 0) c.realizedPnl += pnl; // normally 0 on opens
    }
    if (st.cycle) {
      st.cycle.maxSize = Math.max(st.cycle.maxSize, Math.abs(next));
      st.cycle.maxNotional = Math.max(st.cycle.maxNotional, Math.abs(next) * price);
    }
    st.size = next;
    st.lastPrice = price;
    const prevEntry = num(f.previous_entry_price) || st.entry;
    const reducing = sign(next) === sign(prev) && Math.abs(next) < Math.abs(prev);
    st.entry = sign(next) === 0 ? 0 : reducing ? prevEntry : weightedEntry(prev, prevEntry, dq, price, next);
  }

  const open = [];
  for (const [iid, st] of byInst) {
    if (st.cycle) open.push({ ...st.cycle, size: st.size, entryPrice: st.entry });
    if (sign(st.size) !== 0) segments.push({ instrumentId: iid, from: st.segStart, to: null, size: st.size, entryPrice: st.entry });
  }

  return { cycles, open, gaps, segments };
}

/**
 * Contract splits (seen on ANT-USD, Nov 2026: 42.26 @ ~1,719 became 733.99 @ ~99, no fills between)
 * change size and price by inverse factors with notional kept. Detect: the size jumped by a factor far
 * from 1 and the price moved by roughly the inverse factor.
 * @returns the size factor, or null if this is not a split
 */
export function splitFactor(trackedSize, lastPrice, reportedSize, price) {
  if (!trackedSize || !reportedSize || !lastPrice || !price || sign(trackedSize) !== sign(reportedSize)) return null;
  const r = reportedSize / trackedSize;
  if (Math.abs(Math.log(r)) < Math.log(1.5)) return null;
  const priceRatio = lastPrice / price;
  return Math.abs(Math.log(priceRatio / r)) < 0.25 ? r : null;
}

/**
 * Polymarket's market-data history (book depth, klines) is back-adjusted for splits, but fills keep the
 * units they traded in. Convert fills before each split to post-split units (size × factor, price ÷
 * factor; PnL and fees unchanged) so fills and market data agree. Input: output of orderFills.
 */
export function adjustForSplits(ordered) {
  const last = new Map(); // iid -> { size, price }
  const splitsAt = new Map(); // iid -> [{ index, factor }]
  ordered.forEach((f, index) => {
    const iid = f.instrument_id;
    const prev = num(f.previous_size);
    const l = last.get(iid);
    if (l && !sameSize(prev, l.size)) {
      const factor = splitFactor(l.size, l.price, prev, num(f.price));
      if (factor) (splitsAt.get(iid) ?? splitsAt.set(iid, []).get(iid)).push({ index, factor });
    }
    last.set(iid, { size: prev + signedQty(f), price: num(f.price) });
  });
  if (!splitsAt.size) return ordered;
  return ordered.map((f, index) => {
    const splits = splitsAt.get(f.instrument_id);
    if (!splits) return f;
    const factor = splits.filter((sp) => sp.index > index).reduce((a, sp) => a * sp.factor, 1);
    if (factor === 1) return f;
    return {
      ...f,
      quantity: String(num(f.quantity) * factor),
      previous_size: String(num(f.previous_size) * factor),
      price: String(num(f.price) / factor),
      previous_entry_price: String(num(f.previous_entry_price) / factor),
      splitAdjusted: factor,
    };
  });
}

const sameSize = (a, b) => Math.abs(a - b) <= EPS * Math.max(1, Math.abs(a), Math.abs(b));

/**
 * previous_size is the position before the whole ORDER, so the fills of one order (one taker
 * order sweeping several makers in the same millisecond) all carry the same previous_size.
 * Merge them into one fill: quantities, pnl and fees add up, price is volume-weighted.
 */
export function mergeOrderFills(fills) {
  const merged = new Map();
  const out = [];
  for (const f of fills) {
    const key = `${f.order_id}:${f.timestamp}:${f.previous_size}`;
    const m = merged.get(key);
    if (!m) {
      const copy = { ...f, _n: 1 };
      merged.set(key, copy);
      out.push(copy);
      continue;
    }
    const q0 = num(m.quantity);
    const q1 = num(f.quantity);
    m.price = String((num(m.price) * q0 + num(f.price) * q1) / (q0 + q1));
    m.quantity = String(q0 + q1);
    m.pnl = String(num(m.pnl) + num(f.pnl));
    m.fee = String(num(m.fee) + num(f.fee));
    m.total_fee = String(num(m.total_fee ?? m.fee) + num(f.total_fee ?? f.fee));
    m.taker = m.taker || f.taker;
    m.liquidation = m.liquidation || f.liquidation;
    m.adl = m.adl || f.adl;
    m._n++;
  }
  return out;
}

/**
 * Chronological order of order-merged fills. trade_id is not sequential, so ties (several orders in
 * one millisecond) are ordered by chaining previous_size: within one instrument and timestamp, each
 * fill's previous_size must equal the size after the fill before it.
 */
export function orderFills(fills) {
  const byTs = mergeOrderFills(fills).sort((a, b) => a.timestamp - b.timestamp);
  const out = [];
  const running = new Map(); // instrument -> size after the last placed fill
  for (let i = 0; i < byTs.length; ) {
    let j = i;
    while (j < byTs.length && byTs[j].timestamp === byTs[i].timestamp) j++;
    const groups = new Map();
    for (let k = i; k < j; k++) {
      const g = groups.get(byTs[k].instrument_id);
      if (g) g.push(byTs[k]);
      else groups.set(byTs[k].instrument_id, [byTs[k]]);
    }
    for (const [iid, group] of groups) {
      let size = running.get(iid);
      if (group.length > 1) {
        // Start from the fill continuing the running size; if none, from the fill no other fill leads into.
        const rest = [...group];
        while (rest.length) {
          let idx = size === undefined ? -1 : rest.findIndex((f) => sameSize(num(f.previous_size), size));
          if (idx < 0) idx = rest.findIndex((f) => !rest.some((o) => o !== f && sameSize(num(o.previous_size) + signedQty(o), num(f.previous_size))));
          if (idx < 0) idx = 0;
          const [f] = rest.splice(idx, 1);
          out.push(f);
          size = num(f.previous_size) + signedQty(f);
        }
      } else {
        out.push(group[0]);
        size = num(group[0].previous_size) + signedQty(group[0]);
      }
      running.set(iid, size);
    }
    i = j;
  }
  return out;
}

function weightedEntry(prev, prevEntry, dq, price, next) {
  if (sign(prev) === 0 || sign(prev) !== sign(next)) return price; // fresh or flipped
  return (Math.abs(prev) * prevEntry + Math.abs(dq) * price) / Math.abs(next);
}

function newCycle(instrumentId, dir, ts, size, entry) {
  return {
    instrumentId,
    dir,
    openTs: ts,
    closeTs: null,
    fills: 0,
    openedQty: Math.abs(size),
    closedQty: 0,
    entryNotional: Math.abs(size) * entry,
    exitNotional: 0,
    notional: 0,
    takerNotional: 0,
    maxSize: Math.abs(size),
    maxNotional: Math.abs(size) * entry,
    realizedPnl: 0,
    fees: 0,
    liquidated: false,
    adl: false,
    incomplete: false,
  };
}

function closeCycle(st, ts, cycles, forced) {
  const c = st.cycle;
  c.closeTs = ts;
  if (forced) c.incomplete = true;
  c.holdMs = c.closeTs - c.openTs;
  c.net = c.realizedPnl - c.fees;
  c.entryPrice = c.openedQty ? c.entryNotional / c.openedQty : 0;
  c.exitPrice = c.closedQty ? c.exitNotional / c.closedQty : 0;
  cycles.push(c);
  st.cycle = null;
}

/**
 * Funding estimate: for each funding print while a segment is open, payment = -size * price * rate
 * (positive rate: longs pay shorts). Price is the position's entry price; good enough at 1h scale.
 * @param segments from rebuildCycles
 * @param fundingByInst Map<instrumentId, [{timestamp, funding_rate}]> sorted ascending
 */
export function estimateFunding(segments, fundingByInst, nowMs = Date.now()) {
  let total = 0;
  const byInst = new Map();
  for (const s of segments) {
    const series = fundingByInst.get(s.instrumentId);
    if (!series?.length) continue;
    const to = s.to ?? nowMs;
    for (let i = lowerBound(series, s.from); i < series.length && series[i].timestamp < to; i++) {
      if (series[i].timestamp <= s.from) continue;
      const pay = -s.size * s.entryPrice * num(series[i].funding_rate);
      total += pay;
      byInst.set(s.instrumentId, (byInst.get(s.instrumentId) ?? 0) + pay);
    }
  }
  return { total, byInst };
}

export function lowerBound(arr, ts, key = 'timestamp') {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid][key] < ts) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * What the leader's own trading inside [startMs, endMs) made, in the copier's terms: exact exchange PnL
 * and fees of fills on instruments the leader was flat in at (or after) the window start, plus open
 * positions marked at markAt(iid) at the end. Instruments already held at the start are ignored until
 * the leader is flat, as in the copy sim. Fills must be split-adjusted to match the marks.
 */
export async function leaderWindowPnl(rawFills, startMs, endMs, markAt) {
  const fills = adjustForSplits(orderFills(rawFills)).filter((f) => f.timestamp >= startMs && f.timestamp < endMs);
  const st = new Map(); // iid -> { synced, size, entry }
  let realized = 0;
  for (const f of fills) {
    const iid = f.instrument_id;
    const prev = num(f.previous_size);
    let s = st.get(iid);
    if (!s) st.set(iid, (s = { synced: false, size: 0, entry: 0 }));
    if (!s.synced) {
      if (sign(prev) !== 0) continue;
      s.synced = true;
    }
    const dq = signedQty(f);
    const next = prev + dq;
    const price = num(f.price);
    const prevEntry = num(f.previous_entry_price) || s.entry;
    realized += num(f.pnl) - num(f.total_fee ?? f.fee);
    const reducing = sign(next) === sign(prev) && Math.abs(next) < Math.abs(prev);
    s.entry = sign(next) === 0 ? 0 : reducing ? prevEntry : weightedEntry(prev, prevEntry, dq, price, next);
    s.size = next;
  }
  let unrealized = 0;
  let unmarked = 0;
  for (const [iid, s] of st) {
    if (!s.synced || sign(s.size) === 0) continue;
    const mark = await markAt(iid);
    if (!mark) {
      unmarked++;
      continue;
    }
    unrealized += s.size * (mark - s.entry);
  }
  return { realized, unrealized, total: realized + unrealized, unmarked };
}

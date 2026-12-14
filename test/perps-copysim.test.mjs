import assert from 'node:assert/strict';
import { test } from 'node:test';
import { peakGrossNotional, simulateCopy } from '../lib/perps/copysim.mjs';
import { takerCostBps } from '../lib/perps/market.mjs';

const f = (ts, side, qty, price, prev, extra = {}) => ({ instrument_id: 1, side, quantity: String(qty), price: String(price), previous_size: String(prev), total_fee: '0', timestamp: ts, ...extra });

// Price path: 100 until t=60s, then 110.
const flatBook = { mid: 0, spreadBps: 2, bid: [1e9, 1e9, 1e9, 1e9, 1e9], ask: [1e9, 1e9, 1e9, 1e9, 1e9] };
const market = {
  midAt: async (_iid, ts) => (ts < 60_000 ? 100 : 110),
  depthAt: async () => flatBook,
  fundingRows: async () => [],
};

const fills = [f(0, 'long', 1, 100, 0), f(120_000, 'short', 1, 110, 1)];

test('leader-terms copy reproduces the leader trade scaled to capital', async () => {
  const r = await simulateCopy({ fills, startMs: 0, endMs: 1e6, market, takerCostBps, capital: 1000, leverage: 1, leaderTerms: true });
  assert.equal(r.k, 10); // 1000 capital / 100 peak notional
  assert.equal(r.pnl, 100); // 10 units × +10
  assert.equal(r.returnPct, 10);
});

test('a delay past the move loses the edge; spread and fees are charged', async () => {
  const r = await simulateCopy({ fills, startMs: 0, endMs: 1e6, market, takerCostBps, capital: 1000, leverage: 1, delayMs: 90_000, takerFeeBps: 5 });
  // buys at 110 + 1 bp half-spread, sells at 110 − 1 bp: about −2 bps plus 2 × 5 bps fees on ~1100 notional
  assert.ok(r.pnl < 0 && r.pnl > -2, `pnl ${r.pnl}`);
  assert.equal(r.trades, 2);
});

test('positions held before the window are ignored until the leader is flat', async () => {
  const r = await simulateCopy({ fills: [f(0, 'short', 1, 100, 2), f(10, 'short', 1, 100, 1)], startMs: 0, endMs: 1e6, market, takerCostBps, capital: 1000, leaderTerms: true });
  assert.equal(r.trades, 0);
});

test('depth bands: cost grows with size and flags orders beyond the 100 bps band', () => {
  const book = { spreadBps: 2, ask: [1000, 2000, 4000, 10_000, 20_000], bid: [1000, 2000, 4000, 10_000, 20_000] };
  const small = takerCostBps(book, 500, true);
  const mid = takerCostBps(book, 3000, true);
  const huge = takerCostBps(book, 40_000, true);
  assert.equal(small.bps, 1 + 2.5 / 2);
  assert.ok(mid.bps > small.bps);
  assert.equal(huge.beyondBook, true);
});

test('peak gross notional spans instruments', () => {
  const peak = peakGrossNotional([f(0, 'long', 1, 100, 0), { ...f(1, 'short', 2, 50, 0), instrument_id: 2 }, f(2, 'short', 1, 100, 1)]);
  assert.equal(peak, 200);
});

test('pre-split fills are expressed in post-split units, like the market data', async () => {
  // Market history is back-adjusted: ~100 before and after the 17x split.
  const splitMarket = { midAt: async (_i, ts) => (ts < 3000 ? 100 : 105), depthAt: async () => flatBook, fundingRows: async () => [] };
  const r = await simulateCopy({
    fills: [f(1000, 'long', 10, 1700, 0), f(5000, 'short', 170, 105, 170)],
    startMs: 0, endMs: 1e6, market: splitMarket, takerCostBps, capital: 17_000, leverage: 1, leaderTerms: true,
  });
  assert.equal(r.splits, 1); // one fill adjusted
  // 10 @ 1700 == 170 @ 100 after the split; sold at 105 -> +5 × 170 = +850 (k = 1)
  assert.ok(Math.abs(r.pnl - 850) < 1e-6, `leader-terms pnl ${r.pnl}`);
  const copy = await simulateCopy({
    fills: [f(1000, 'long', 10, 1700, 0), f(5000, 'short', 170, 105, 170)],
    startMs: 0, endMs: 1e6, market: splitMarket, takerCostBps, capital: 17_000, leverage: 1, delayMs: 0, takerFeeBps: 0,
  });
  assert.ok(Math.abs(copy.pnl - 850) < 5, `copy pnl ${copy.pnl}`); // mid 100 -> 105, ± 1 bp half spread
});

test('slippage is capped at the price band when the book side is empty', () => {
  const empty = { spreadBps: 4, ask: [0, 0, 0, 0, 0], bid: [0, 0, 0, 0, 0] };
  assert.deepEqual(takerCostBps(empty, 1000, true), { bps: 200, beyondBook: true });
});

test('a copier that runs out of margin is liquidated and loses at most its capital', async () => {
  // Leader goes 3x long at 100; price crashes to 50 an hour later.
  const crash = { midAt: async (_i, ts) => (ts < 3_600_000 ? 100 : 50), depthAt: async () => flatBook, fundingRows: async () => [] };
  const r = await simulateCopy({
    fills: [f(1000, 'long', 3, 100, 0), f(7_200_000, 'short', 3, 50, 3)],
    startMs: 0, endMs: 1e8, market: crash, takerCostBps, capital: 100, leverage: 3, takerFeeBps: 0,
  });
  assert.equal(r.liquidatedAt, 3_600_000);
  assert.ok(r.pnl >= -100 && r.pnl < -90, `pnl ${r.pnl}`);
});

test('maxCostBps skips opening on a thin book but still closes', async () => {
  const thin = { spreadBps: 2, ask: [10, 10, 10, 10, 10], bid: [10, 10, 10, 10, 10] };
  const m = { midAt: async () => 100, depthAt: async () => thin, fundingRows: async () => [] };
  const r = await simulateCopy({ fills: [f(0, 'long', 1, 100, 0), f(10, 'short', 1, 100, 1)], startMs: 0, endMs: 1e6, market: m, takerCostBps, capital: 1000, leverage: 1, maxCostBps: 15 });
  assert.equal(r.skippedCostly, 1);
  assert.equal(r.trades, 0);
});

test('peakNotional overrides in-window sizing', async () => {
  const r = await simulateCopy({ fills, startMs: 0, endMs: 1e6, market, takerCostBps, capital: 1000, leverage: 1, leaderTerms: true, peakNotional: 200 });
  assert.equal(r.k, 5);
});

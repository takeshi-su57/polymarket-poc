import assert from 'node:assert/strict';
import { test } from 'node:test';
import { estimateFunding, rebuildCycles } from '../lib/perps/positions.mjs';

let id = 0;
const fill = (ts, side, qty, price, prevSize, prevEntry = 0, extra = {}) => ({
  trade_id: ++id,
  order_id: id,
  instrument_id: 1,
  side,
  quantity: String(qty),
  price: String(price),
  previous_size: String(prevSize),
  previous_entry_price: String(prevEntry),
  pnl: '0',
  total_fee: '1',
  taker: true,
  liquidation: false,
  adl: false,
  timestamp: ts,
  ...extra,
});

test('open, add, partial close, close makes one cycle', () => {
  const { cycles, open, gaps } = rebuildCycles([
    fill(1000, 'long', 1, 100, 0),
    fill(2000, 'long', 1, 110, 1, 100),
    fill(3000, 'short', 0.5, 120, 2, 105, { pnl: '7.5' }),
    fill(4000, 'short', 1.5, 130, 1.5, 105, { pnl: '37.5' }),
  ]);
  assert.equal(gaps.length, 0);
  assert.equal(open.length, 0);
  assert.equal(cycles.length, 1);
  const c = cycles[0];
  assert.equal(c.dir, 1);
  assert.equal(c.fills, 4);
  assert.equal(c.realizedPnl, 45);
  assert.equal(c.fees, 4);
  assert.equal(c.net, 41);
  assert.equal(c.holdMs, 3000);
  assert.equal(c.entryPrice, 105);
  assert.equal(c.maxSize, 2);
  assert.equal(c.incomplete, false);
});

test('a fill that crosses zero closes the long and opens a short', () => {
  const { cycles, open } = rebuildCycles([
    fill(1000, 'long', 2, 100, 0),
    fill(2000, 'short', 3, 90, 2, 100, { pnl: '-20', total_fee: '3' }),
  ]);
  assert.equal(cycles.length, 1);
  assert.equal(cycles[0].dir, 1);
  assert.equal(cycles[0].realizedPnl, -20);
  assert.equal(cycles[0].fees, 1 + 2); // 2 of 3 units closed -> 2/3 of the 3 fee
  assert.equal(open.length, 1);
  assert.equal(open[0].dir, -1);
  assert.equal(open[0].size, -1);
  assert.equal(open[0].fees, 1);
  assert.equal(open[0].entryPrice, 90);
});

test('history that starts mid-position yields an incomplete cycle, no gap', () => {
  const { cycles, gaps } = rebuildCycles([fill(5000, 'short', 1, 50, 1, 40, { pnl: '10' })]);
  assert.equal(gaps.length, 0);
  assert.equal(cycles.length, 1);
  assert.equal(cycles[0].incomplete, true);
  assert.equal(cycles[0].realizedPnl, 10);
});

test('missing fills are reported as a gap and resynced', () => {
  const { cycles, gaps, open } = rebuildCycles([
    fill(1000, 'long', 1, 100, 0),
    // the API says we were 3 long before this fill: two units of buys are missing
    fill(2000, 'short', 3, 110, 3, 100, { pnl: '30' }),
  ]);
  assert.equal(gaps.length, 1);
  assert.deepEqual([gaps[0].expected, gaps[0].reported], [1, 3]);
  assert.equal(cycles.length, 1);
  assert.equal(cycles[0].incomplete, true);
  assert.equal(open.length, 0);
});

test('instruments are tracked separately', () => {
  const { cycles } = rebuildCycles([
    fill(1000, 'long', 1, 100, 0),
    { ...fill(1500, 'short', 1, 10, 0), instrument_id: 2 },
    fill(2000, 'short', 1, 101, 1, 100, { pnl: '1' }),
    { ...fill(2500, 'long', 1, 9, -1, 10, { pnl: '1' }), instrument_id: 2 },
  ]);
  assert.equal(cycles.length, 2);
  assert.deepEqual(cycles.map((c) => c.instrumentId).sort(), [1, 2]);
});

test('funding: positive rate charges longs and pays shorts', () => {
  const { segments } = rebuildCycles([
    fill(0, 'long', 2, 100, 0),
    { ...fill(0, 'short', 1, 50, 0), instrument_id: 2 },
    fill(10_000, 'short', 2, 100, 2, 100),
    { ...fill(10_000, 'long', 1, 50, -1, 50), instrument_id: 2 },
  ]);
  const rates = [{ timestamp: 5000, funding_rate: '0.001' }];
  const { total, byInst } = estimateFunding(segments, new Map([[1, rates], [2, rates]]));
  assert.equal(byInst.get(1), -0.2); // long 2 @100 pays 0.1%
  assert.equal(byInst.get(2), 0.05); // short 1 @50 receives
  assert.ok(Math.abs(total - -0.15) < 1e-12);
});

test('same-millisecond fills are ordered by chaining previous_size, not by trade_id', () => {
  // One order filled against three makers at t=1000; trade ids are random.
  const fills = [
    { ...fill(1000, 'long', 1, 100, 2), trade_id: 5 },
    { ...fill(1000, 'long', 1, 100, 0), trade_id: 9 },
    { ...fill(1000, 'long', 1, 100, 1), trade_id: 1 },
    fill(2000, 'short', 3, 101, 3, 100, { pnl: '3' }),
  ];
  const { cycles, gaps } = rebuildCycles(fills);
  assert.equal(gaps.length, 0);
  assert.equal(cycles.length, 1);
  assert.equal(cycles[0].incomplete, false);
  assert.equal(cycles[0].fills, 4);
});

test('fills of one order share previous_size and are merged', () => {
  // One taker order swept two makers: both fills report the size before the order.
  const fills = [
    { ...fill(1000, 'long', 0.75, 100, 0), order_id: 42, pnl: '0', total_fee: '1' },
    { ...fill(1000, 'long', 0.25, 104, 0), order_id: 42, pnl: '0', total_fee: '0.5' },
    fill(2000, 'short', 1, 110, 1, 101, { pnl: '9' }),
  ];
  const { cycles, gaps } = rebuildCycles(fills);
  assert.equal(gaps.length, 0);
  assert.equal(cycles.length, 1);
  assert.equal(cycles[0].incomplete, false);
  assert.equal(cycles[0].entryPrice, 101);
  assert.equal(cycles[0].fees, 2.5);
  assert.equal(cycles[0].fills, 2);
});

test('a contract split rescales size and entry instead of reporting a gap', () => {
  // 10 @ 1700, then a 17x split: next fill reports 170 @ ~100
  const { cycles, gaps } = rebuildCycles([
    fill(1000, 'long', 10, 1700, 0),
    fill(5000, 'short', 170, 105, 170, 100, { pnl: '850' }),
  ]);
  assert.equal(gaps.length, 0);
  assert.equal(cycles.length, 1);
  assert.equal(cycles[0].incomplete, false);
  assert.equal(cycles[0].splits, 1);
});

test('leaderWindowPnl: exact pnl on synced instruments, pre-window positions ignored, open marked', async () => {
  const { leaderWindowPnl } = await import('../lib/perps/positions.mjs');
  const fills = [
    fill(100, 'long', 1, 100, 0, 0, { total_fee: '1' }), // inst 1 opens in window
    fill(200, 'short', 1, 110, 1, 100, { pnl: '10', total_fee: '1' }), // closes +10
    fill(300, 'long', 2, 100, 0, 0, { total_fee: '0' }), // reopens, still open at end
    { ...fill(150, 'short', 1, 50, 5, 40, { pnl: '10' }), instrument_id: 2 }, // held before window: ignored
  ];
  const r = await leaderWindowPnl(fills, 0, 1000, async (iid) => (iid === 1 ? 105 : 60));
  assert.equal(r.realized, 10 - 2);
  assert.equal(r.unrealized, 2 * 5);
  assert.equal(r.total, 18);
});

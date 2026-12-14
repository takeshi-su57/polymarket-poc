// Phase 5b: per-wallet positions (all statuses) + the exchange's own PnL accounting.
//   node scripts/pm-backfill.mjs [--limit 1000] [--board all:pnl] [--max-age-h 24]
// Output: data/pm/wallets/<address>.json  { fetchedAt, stats, positions, truncated }
import { allPositions, userStats } from '../lib/pm/api.mjs';
import { dataPath, log, parseArgs, readJson, writeJson } from '../lib/store.mjs';

const args = parseArgs();
const limit = Number(args.limit ?? Infinity);
const maxAgeMs = Number(args['max-age-h'] ?? 24) * 3_600_000;
const board = args.board;

const wallets = Object.values(readJson(dataPath('pm', 'wallets.json'))?.wallets ?? {});
const rank = (w) => (board ? w.boards[board] ?? Infinity : Math.min(...Object.values(w.boards)));
const queue = wallets.filter((w) => Number.isFinite(rank(w))).sort((a, b) => rank(a) - rank(b) || (a.boards['all:pnl'] ?? 1e9) - (b.boards['all:pnl'] ?? 1e9)).slice(0, limit);

let done = 0;
const t0 = Date.now();
for (const w of queue) {
  const file = dataPath('pm', 'wallets', `${w.address}.json`);
  const prev = readJson(file);
  if (prev && Date.now() - prev.fetchedAt < maxAgeMs) continue;
  try {
    const [pos, stats] = [await allPositions(w.address), (await userStats(w.address)).data];
    writeJson(file, { address: w.address, fetchedAt: Date.now(), stats, positions: pos.rows.map(slim), truncated: pos.truncated });
  } catch (err) {
    log(`! ${w.address}: ${err.message}`);
  }
  if (++done % 25 === 0) log(`${done}/${queue.length} wallets, ${((Date.now() - t0) / done / 1000).toFixed(1)} s/wallet`);
}
log(`done: ${done} wallets fetched`);

function slim(p) {
  return {
    tokenId: p.token_id,
    conditionId: p.condition_id,
    status: p.status,
    outcome: p.outcome,
    eventId: p.event_id,
    eventTitle: p.event_title,
    title: p.title,
    negRisk: p.negative_risk,
    avgPrice: p.avg_price,
    totalSize: p.total_size,
    currentSize: p.current_size,
    totalCost: p.total_cost_usdc,
    fees: p.entry_fees_usdc,
    currentValue: p.current_value,
    realizedPnl: p.realized_pnl,
    unrealizedPnl: p.unrealized_pnl,
    totalPnl: p.total_pnl,
    firstEntryAt: p.first_entry_at,
    lastEventAt: p.last_event_at,
    endDate: p.end_date,
  };
}

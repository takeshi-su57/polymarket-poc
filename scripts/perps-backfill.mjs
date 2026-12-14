// Phase 1b: backfill every discovered wallet's fills into data/perps/fills/<address>.jsonl.
// Incremental and resumable: state in data/perps/backfill-state.json. Re-running only asks for
// fills after the last one stored (minus an overlap), so it can run on a timer.
//
//   node scripts/perps-backfill.mjs [--limit 500] [--board all:pnl] [--max-pages 300] [--address 0x..] [--missing]
//   --missing: only wallets never backfilled (newly discovered), best-ranked first
import { fillsInWindow } from '../lib/perps/api.mjs';
import { DAY_MS, dataPath, log, parseArgs, readJson, readJsonl, writeJson, writeJsonl } from '../lib/store.mjs';

const args = parseArgs();
const HISTORY_START = Date.parse(args.since ?? '2026-07-01T00:00:00Z'); // first instruments went live 2026-08-01
const OVERLAP_MS = DAY_MS;
const MAX_PAGES = Number(args['max-pages'] ?? 300); // 30k fills; beyond that it is a market maker, not a copy target
const limit = Number(args.limit ?? Infinity);

const wallets = readJson(dataPath('perps', 'wallets.json'))?.wallets ?? {};
const stateFile = dataPath('perps', 'backfill-state.json');
const state = readJson(stateFile, {});

// Priority: best rank on any board (all-time PnL first on ties), so a partial run covers the useful wallets.
const bestRank = (w) => {
  if (args.board) return w.boards[args.board] ?? Infinity;
  return Math.min(...Object.values(w.boards));
};
let queue = Object.values(wallets).sort((a, b) => bestRank(a) - bestRank(b) || (a.boards['all:pnl'] ?? 1e9) - (b.boards['all:pnl'] ?? 1e9));
if (args.board) queue = queue.filter((w) => Number.isFinite(bestRank(w)));
if (args.missing) queue = queue.filter((w) => !state[w.address]?.lastRunAt);
if (args.address) queue = [{ address: String(args.address).toLowerCase() }];
queue = queue.slice(0, limit);

const key = (f) => `${f.trade_id}:${f.order_id}`;
let done = 0;
let totalNew = 0;
const t0 = Date.now();

for (const w of queue) {
  const st = (state[w.address] ??= {});
  const file = dataPath('perps', 'fills', `${w.address}.jsonl`);
  const start = st.lastFillTs ? st.lastFillTs - OVERLAP_MS : HISTORY_START;
  const end = Date.now();

  let rows;
  try {
    rows = await fillsInWindow(w.address, start, end, { maxPages: MAX_PAGES });
  } catch (err) {
    log(`! ${w.address}: ${err.message}`);
    st.lastError = err.message;
    continue;
  }

  const existing = readJsonl(file);
  const seen = new Set(existing.map(key));
  const fresh = rows.fills.filter((f) => !seen.has(key(f)));
  const all = existing.concat(fresh).sort((a, b) => a.timestamp - b.timestamp || a.trade_id - b.trade_id);
  if (fresh.length || !existing.length) writeJsonl(file, all);

  Object.assign(st, {
    lastRunAt: end,
    fills: all.length,
    lastFillTs: all.at(-1)?.timestamp ?? st.lastFillTs,
    firstFillTs: all[0]?.timestamp,
    truncated: rows.truncated || st.truncated || false,
    lastError: undefined,
  });
  totalNew += fresh.length;
  done++;
  writeJson(stateFile, state);
  if (done % 10 === 0) {
    const rate = (Date.now() - t0) / done / 1000;
    log(`${done}/${queue.length} wallets, +${totalNew} fills, ${rate.toFixed(1)} s/wallet, eta ${(((queue.length - done) * rate) / 60).toFixed(0)} min`);
  }
}

writeJson(stateFile, state);
log(`done: ${done} wallets, +${totalNew} new fills`);

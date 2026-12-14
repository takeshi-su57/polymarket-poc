// Phase 5a: discover prediction-market wallets from the public PnL boards (day/week/month/all).
//   node scripts/pm-discover.mjs [--depth 1000]
// Output: data/pm/wallets.json
import { PM_PERIODS, leaderboard } from '../lib/pm/api.mjs';
import { dataPath, log, parseArgs, readJson, writeJson } from '../lib/store.mjs';

const args = parseArgs();
const depth = Number(args.depth ?? 1000);
const file = dataPath('pm', 'wallets.json');
const doc = readJson(file, { updatedAt: null, wallets: {} });

for (const period of PM_PERIODS) {
  const { rows } = await leaderboard(period, { maxRows: depth });
  for (const e of rows) {
    const addr = e.user_id.toLowerCase();
    const w = (doc.wallets[addr] ??= { address: addr, firstSeen: Date.now(), boards: {} });
    w.boards[`${period}:pnl`] = e.rank;
    w.name = e.user_name || w.name;
    w.lastSeen = Date.now();
    if (period === 'all') w.lb = { pnl: e.pnl, volumeShares: e.volume };
  }
  log(`${period}:pnl -> ${rows.length}`);
}
doc.updatedAt = Date.now();
writeJson(file, doc);
log(`wallets known: ${Object.keys(doc.wallets).length}`);

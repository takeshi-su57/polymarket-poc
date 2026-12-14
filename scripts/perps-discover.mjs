// Phase 1a: discover perps wallets from every public leaderboard board (window × sort, top 1000 each).
// Output: data/perps/wallets.json  { address -> { boards: {"all:pnl": rank, ...}, lb: latest all-time row } }
import { LEADERBOARD_SORTS, LEADERBOARD_WINDOWS, leaderboardPage } from '../lib/perps/api.mjs';
import { dataPath, log, parseArgs, readJson, writeJson } from '../lib/store.mjs';

const args = parseArgs();
const depth = Math.min(Number(args.depth ?? 1000), 1000);
const file = dataPath('perps', 'wallets.json');
const doc = readJson(file, { updatedAt: null, wallets: {} });

for (const window of LEADERBOARD_WINDOWS) {
  for (const sortBy of LEADERBOARD_SORTS) {
    let n = 0;
    let total;
    for (let offset = 0; offset < depth; offset += 100) {
      const d = await leaderboardPage({ window, sortBy, offset, limit: Math.min(100, depth - offset) });
      total = d.total;
      for (const e of d.entries ?? []) {
        const addr = e.account.toLowerCase();
        const w = (doc.wallets[addr] ??= { address: addr, firstSeen: Date.now(), boards: {} });
        w.boards[`${window}:${sortBy}`] = e.rank;
        w.lastSeen = Date.now();
        if (window === 'all') w.lb = { pnl: Number(e.pnl), notional: Number(e.notional), accountValue: Number(e.account_value), roi: Number(e.roi), instrumentsTraded: e.instruments_traded, at: d.timestamp };
        n++;
      }
      if ((d.entries ?? []).length < 100) break;
    }
    log(`${window}:${sortBy} -> ${n} entries (board total ${total})`);
  }
}

doc.updatedAt = Date.now();
writeJson(file, doc);
log(`wallets known: ${Object.keys(doc.wallets).length} -> ${file}`);

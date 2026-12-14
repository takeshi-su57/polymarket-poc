// Phase 1a: discover perps wallets from every public leaderboard board (window × sort, top 1000 each).
// Output: data/perps/wallets.json  { address -> { boards: {"all:pnl": rank, ...}, lb: latest all-time row } }
import { LEADERBOARD_SORTS, LEADERBOARD_WINDOWS, leaderboardPage } from '../lib/perps/api.mjs';
import { dataPath, isoDay, log, parseArgs, readJson, writeJson } from '../lib/store.mjs';

const args = parseArgs();
const depth = Math.min(Number(args.depth ?? 1000), 1000);
const file = dataPath('perps', 'wallets.json');
const doc = readJson(file, { updatedAt: null, wallets: {} });
// Daily snapshot of every board: who was visible on which day. Rankings "as of" a past date should
// only use wallets known then (avoids survivorship bias).
const snapshot = { at: Date.now(), boards: {} };
// Ranks are today's only (history lives in the dated snapshots).
for (const w of Object.values(doc.wallets)) w.boards = {};

for (const window of LEADERBOARD_WINDOWS) {
  for (const sortBy of LEADERBOARD_SORTS) {
    let n = 0;
    let total;
    for (let offset = 0; offset < depth; offset += 100) {
      const d = await leaderboardPage({ window, sortBy, offset, limit: Math.min(100, depth - offset) });
      total = d.total;
      const board = (snapshot.boards[`${window}:${sortBy}`] ??= []);
      for (const e of d.entries ?? []) {
        board.push({ rank: e.rank, account: e.account.toLowerCase(), pnl: e.pnl, notional: e.notional, accountValue: e.account_value, roi: e.roi });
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
writeJson(dataPath('perps', 'boards', `${isoDay(snapshot.at)}.json`), snapshot);
log(`wallets known: ${Object.keys(doc.wallets).length} -> ${file}`);

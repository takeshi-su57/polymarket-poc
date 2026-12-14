// Phase 1c: snapshot open positions (the only public source of a wallet's leverage).
//   node scripts/perps-portfolios.mjs [--top 100]
// Appends to data/perps/portfolios/<YYYY-MM-DD>.jsonl. Run it on a timer to build a leverage history.
import { portfolio } from '../lib/perps/api.mjs';
import { appendJsonl, dataPath, isoDay, log, parseArgs, readJson } from '../lib/store.mjs';

const args = parseArgs();
const TOP = Number(args.top ?? 100);
const lb = readJson(dataPath('perps', 'leaderboard.json'));
const addrs = (lb?.rows ?? []).filter((r) => r.ourRank).slice(0, TOP).map((r) => r.address);
if (!addrs.length) throw new Error('no ranked wallets: run perps:leaderboard first');

const out = [];
for (const address of addrs) {
  try {
    const p = await portfolio(address);
    out.push({ address, at: p.timestamp ?? Date.now(), equity: Number(p.equity), positions: (p.positions ?? []).map((x) => ({ instrumentId: x.instrument_id, symbol: x.symbol, size: Number(x.size), entryPrice: Number(x.entry_price), leverage: x.leverage, unrealizedPnl: Number(x.unrealized_pnl) })) });
  } catch (err) {
    log(`! ${address}: ${err.message}`);
  }
}
appendJsonl(dataPath('perps', 'portfolios', `${isoDay(Date.now())}.jsonl`), out);
log(`snapshotted ${out.length} portfolios`);

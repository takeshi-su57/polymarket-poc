// Phase 2: our perps leaderboard, computed from fills (not from Polymarket's ranking).
//   node scripts/perps-leaderboard.mjs [--top 50] [--funding-top 50]
// Output: data/perps/leaderboard.json (every wallet) and reports/perps-leaderboard.md (summary).
import fs from 'node:fs';
import { instruments as fetchInstruments } from '../lib/perps/api.mjs';
import { fundingSeries } from '../lib/perps/market.mjs';
import { DEFAULT_GATE, gateFailures, walletMetrics } from '../lib/perps/metrics.mjs';
import { estimateFunding, rebuildCycles } from '../lib/perps/positions.mjs';
import { REPORTS, dataPath, ensureDir, isoDay, log, parseArgs, readJson, readJsonl, writeJson } from '../lib/store.mjs';

const args = parseArgs();
const TOP = Number(args.top ?? 50);
const FUNDING_TOP = Number(args['funding-top'] ?? 50);
const now = Date.now();

const wallets = readJson(dataPath('perps', 'wallets.json'))?.wallets ?? {};
const state = readJson(dataPath('perps', 'backfill-state.json'), {});
const symbols = await instrumentSymbols();

const fillsDir = dataPath('perps', 'fills');
const addrs = fs.existsSync(fillsDir) ? fs.readdirSync(fillsDir).filter((f) => f.endsWith('.jsonl')).map((f) => f.slice(0, -6)) : [];
const rows = [];
for (const addr of addrs) {
  const fills = readJsonl(dataPath('perps', 'fills', `${addr}.jsonl`));
  if (!fills.length) continue;
  const m = walletMetrics(fills, { lb: wallets[addr]?.lb, truncated: !!state[addr]?.truncated, now });
  rows.push({ address: addr, boards: wallets[addr]?.boards ?? {}, ...m, fails: gateFailures(m) });
}
log(`metrics for ${rows.length} wallets`);

// Funding is a small share of PnL and expensive to fetch, so estimate it for the leading candidates only.
const byScore = (a, b) => b.tStat - a.tStat || b.netPnl - a.netPnl;
const prelim = rows.filter((r) => r.fails.every((f) => f === 'pnl-mismatch')).sort(byScore).slice(0, FUNDING_TOP);
for (const r of prelim) {
  const fills = readJsonl(dataPath('perps', 'fills', `${r.address}.jsonl`));
  const { segments } = rebuildCycles(fills);
  const insts = [...new Set(segments.map((s) => s.instrumentId))];
  const fundingByInst = new Map();
  for (const iid of insts) {
    const series = await fundingSeries(iid, r.firstFill, now);
    fundingByInst.set(iid, series.map((x) => ({ timestamp: x.timestamp, funding_rate: x.rate })));
  }
  const fundingEst = estimateFunding(segments, fundingByInst, now).total;
  const m = walletMetrics(fills, { lb: wallets[r.address]?.lb, truncated: r.truncated, now, fundingEst });
  Object.assign(r, m, { fails: gateFailures(m) });
}

const eligible = rows.filter((r) => !r.fails.length).sort(byScore);
eligible.forEach((r, i) => (r.ourRank = i + 1));
writeJson(dataPath('perps', 'leaderboard.json'), { generatedAt: now, gate: DEFAULT_GATE, rows: rows.sort((a, b) => (a.ourRank ?? 1e9) - (b.ourRank ?? 1e9) || byScore(a, b)) });

const usd = (x) => (x === null || x === undefined ? '' : `${x < 0 ? '-' : ''}$${Math.round(Math.abs(x)).toLocaleString('en-US')}`);
const pct = (x) => (x === null || x === undefined ? '' : `${(x * 100).toFixed(0)}%`);
const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;

const GATE_TEXT = {
  unprofitable: 'not profitable in our window',
  'hft-truncated': `more than 30k fills: market maker / bot, only newest fills kept`,
  'orders<': `fewer than ${DEFAULT_GATE.minRealizingOrders} orders that realized PnL`,
  'span<d': `traded over fewer than ${DEFAULT_GATE.minSpanDays} days`,
  inactive: `no fill in ${DEFAULT_GATE.maxDaysSinceLastFill} days`,
  scalper: `median hold under ${DEFAULT_GATE.minMedianHoldMin} min; copy delay eats it`,
  'one-big-day': `best day is over ${pct(DEFAULT_GATE.maxBestDayShare)} of the profit from winning days`,
  maker: `over ${pct(DEFAULT_GATE.maxMakerShare)} of notional as maker; a copier pays taker`,
  'pnl-mismatch': `our PnL differs from Polymarket's by over ${pct(DEFAULT_GATE.maxPnlMismatch)} (history incomplete)`,
};

// ---- report ----
const failCounts = {};
for (const r of rows) for (const f of r.fails) failCounts[f] = (failCounts[f] ?? 0) + 1;
const withLb = rows.filter((r) => r.pnlMismatch !== null && !r.truncated);
const mismatchOk = withLb.filter((r) => r.pnlMismatch <= DEFAULT_GATE.maxPnlMismatch).length;

const lines = [
  `# Perps leaderboard (ours) — ${isoDay(now)}`,
  '',
  `Built from ${rows.reduce((a, r) => a + r.fills, 0).toLocaleString('en-US')} fills of ${rows.length} wallets discovered on Polymarket's public boards.`,
  `Ranked by **consistency** (t-statistic of daily net PnL), after the copyability gate. Polymarket ranks by raw PnL.`,
  '',
  `**PnL check:** our fills-based PnL is within ${pct(DEFAULT_GATE.maxPnlMismatch)} of Polymarket's all-time number for ${mismatchOk} of ${withLb.length} wallets (complete history, not truncated).`,
  '',
  `## Top ${Math.min(TOP, eligible.length)} copy candidates (${eligible.length} pass the gate)`,
  '',
  '| # | Wallet | PM all-time rank | Net PnL | PM PnL | t-stat | Win rate (cycles) | Realizing orders | Median hold | Max DD | Taker | Top instrument | Last fill |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|---|',
  ...eligible.slice(0, TOP).map((r) =>
    [
      r.ourRank,
      `\`${short(r.address)}\``,
      r.boards['all:pnl'] ?? '–',
      usd(r.netPnl + (r.fundingEst ?? 0)),
      usd(r.exchangePnl),
      r.tStat.toFixed(1),
      `${pct(r.winRate)} (${r.closedCycles})`,
      r.realizingOrders,
      r.medianHoldMin >= 120 ? `${(r.medianHoldMin / 60).toFixed(1)} h` : `${Math.round(r.medianHoldMin)} min`,
      usd(r.maxDrawdown),
      pct(1 - r.makerShare),
      `${symbols[r.topInstrument] ?? r.topInstrument} (${pct(r.topInstrumentShare)})`,
      `${r.daysSinceLastFill.toFixed(0)} d ago`,
    ].join(' | ').replace(/^/, '| ').replace(/$/, ' |'),
  ),
  '',
  '## Why wallets fail the gate',
  '',
  '| Rule | Wallets | Meaning |',
  '|---|---|---|',
  ...Object.entries(failCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `| ${k} | ${v} | ${GATE_TEXT[k.replace(/\d+/, '')] ?? ''} |`),
  '',
  'A wallet can fail several rules. Full rows: `data/perps/leaderboard.json`.',
  '',
  '## Polymarket\'s top 10 by all-time PnL, through our gate',
  '',
  '| PM rank | Wallet | PM PnL | Our net | Realizing orders | Median hold | Taker | Fails |',
  '|---|---|---|---|---|---|---|---|',
  ...rows
    .filter((r) => r.boards['all:pnl'] <= 10)
    .sort((a, b) => a.boards['all:pnl'] - b.boards['all:pnl'])
    .map((r) => `| ${r.boards['all:pnl']} | \`${short(r.address)}\` | ${usd(r.exchangePnl)} | ${usd(r.netPnl + (r.fundingEst ?? 0))} | ${r.realizingOrders} | ${r.medianHoldMin === null ? '' : Math.round(r.medianHoldMin) + ' min'} | ${pct(1 - r.makerShare)} | ${r.fails.join(', ') || '**eligible**'} |`),
  '',
  'Notes: net PnL = realized − fees (+ funding estimate for the leading candidates). Funding is estimated from public hourly rates at entry price.',
  'Max DD is on daily realized PnL. "Taker" is the share of the wallet\'s notional traded as taker.',
  '',
];
ensureDir(REPORTS);
fs.writeFileSync(`${REPORTS}/perps-leaderboard.md`, lines.join('\n'));
log(`eligible ${eligible.length}/${rows.length} -> reports/perps-leaderboard.md`);

async function instrumentSymbols() {
  const file = dataPath('perps', 'instruments.json');
  let list = readJson(file);
  if (!list || now - (fs.statSync(file).mtimeMs ?? 0) > 86_400_000) {
    list = await fetchInstruments();
    writeJson(file, list);
  }
  return Object.fromEntries(list.map((i) => [i.instrument_id, i.symbol]));
}

// Phase 5c: our prediction-market leaderboard from positions.
//   node scripts/pm-leaderboard.mjs [--top 50]
// Output: data/pm/leaderboard.json and reports/pm-leaderboard.md
import fs from 'node:fs';
import path from 'node:path';
import { PM_GATE, pmGateFailures, pmWalletMetrics } from '../lib/pm/metrics.mjs';
import { REPORTS, dataPath, ensureDir, isoDay, log, parseArgs, readJson, writeJson } from '../lib/store.mjs';

const args = parseArgs();
const TOP = Number(args.top ?? 50);
const now = Date.now();
const wallets = readJson(dataPath('pm', 'wallets.json'))?.wallets ?? {};
const dir = dataPath('pm', 'wallets');
const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')) : [];

const rows = files.map((f) => {
  const doc = readJson(path.join(dir, f));
  const m = pmWalletMetrics(doc, { now });
  return { address: doc.address, name: wallets[doc.address]?.name ?? '', boards: wallets[doc.address]?.boards ?? {}, ...m, fails: pmGateFailures(m) };
});
const byScore = (a, b) => b.tStat - a.tStat || b.totalPnl - a.totalPnl;
const eligible = rows.filter((r) => !r.fails.length).sort(byScore);
eligible.forEach((r, i) => (r.ourRank = i + 1));
writeJson(dataPath('pm', 'leaderboard.json'), { generatedAt: now, gate: PM_GATE, rows: rows.sort((a, b) => (a.ourRank ?? 1e9) - (b.ourRank ?? 1e9) || byScore(a, b)) });

const usd = (x) => (x === null || x === undefined ? '' : `${x < 0 ? '-' : ''}$${Math.round(Math.abs(x)).toLocaleString('en-US')}`);
const pct = (x) => (x === null || x === undefined ? '' : `${(x * 100).toFixed(0)}%`);
const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const hold = (m) => (m === null ? '' : m >= 2880 ? `${(m / 1440).toFixed(0)} d` : m >= 120 ? `${(m / 60).toFixed(0)} h` : `${Math.round(m)} min`);
const GATE_TEXT = {
  unprofitable: 'not profitable',
  truncated: 'over 20k positions in one status (bot)',
  'settled<': `fewer than ${PM_GATE.minSettled} settled positions`,
  inactive: `nothing settled or traded in ${PM_GATE.maxDaysSinceActive} days`,
  'one-big-win': `best position is over ${pct(PM_GATE.maxTopShare)} of gross profit`,
  'fast-trader': `over ${pct(PM_GATE.maxFastShare)} of cost in positions held under 30 min (in-play / news); copy delay kills it`,
  'pnl-mismatch': `Σ position PnL differs from Polymarket's position PnL by over ${pct(PM_GATE.maxPnlMismatch)}`,
  unverified: 'Polymarket returns no PnL stats for the wallet, so our numbers cannot be checked',
};
const failCounts = {};
for (const r of rows) for (const f of r.fails) failCounts[f] = (failCounts[f] ?? 0) + 1;
const checked = rows.filter((r) => r.pnlMismatch !== null && !r.truncated);

const lines = [
  `# Prediction-market leaderboard (ours) — ${isoDay(now)}`,
  '',
  `${rows.length} wallets from Polymarket's PnL boards, ${rows.reduce((a, r) => a + r.positions, 0).toLocaleString('en-US')} positions. Ranked by consistency (t-statistic of daily settled PnL) after the copyability gate.`,
  '',
  `**PnL check:** Σ position PnL is within ${pct(PM_GATE.maxPnlMismatch)} of Polymarket's own position PnL for ${checked.filter((r) => r.pnlMismatch <= PM_GATE.maxPnlMismatch).length} of ${checked.length} wallets.`,
  '',
  `## Top ${Math.min(TOP, eligible.length)} copy candidates (${eligible.length} pass the gate)`,
  '',
  '| # | Wallet | Name | PM all-time rank | PnL | PnL 30d | ROI | t-stat | Win rate | Settled | Median hold | Avg entry | Top position share |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|---|',
  ...eligible.slice(0, TOP).map((r) => `| ${r.ourRank} | \`${short(r.address)}\` | ${r.name.slice(0, 20)} | ${r.boards['all:pnl'] ?? '–'} | ${usd(r.totalPnl)} | ${usd(r.pnl30d)} | ${pct(r.roi)} | ${r.tStat.toFixed(1)} | ${pct(r.winRate)} | ${r.settled} | ${hold(r.medianHoldMin)} | ${r.avgEntryPrice.toFixed(2)} | ${pct(r.topShare)} |`),
  '',
  '## Why wallets fail the gate',
  '',
  '| Rule | Wallets | Meaning |',
  '|---|---|---|',
  ...Object.entries(failCounts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `| ${k} | ${v} | ${GATE_TEXT[k.replace(/\d+/, '')] ?? ''} |`),
  '',
  "## Polymarket's top 10 all-time, through our gate",
  '',
  '| PM rank | Wallet | Name | PnL | Settled | Top position share | Fails |',
  '|---|---|---|---|---|---|---|',
  ...rows.filter((r) => r.boards['all:pnl'] <= 10).sort((a, b) => a.boards['all:pnl'] - b.boards['all:pnl']).map((r) => `| ${r.boards['all:pnl']} | \`${short(r.address)}\` | ${r.name.slice(0, 20)} | ${usd(r.totalPnl)} | ${r.settled} | ${pct(r.topShare)} | ${r.fails.join(', ') || '**eligible**'} |`),
  '',
  'Avg entry = cost-weighted average entry price (near 0 = longshots, near 1 = favourites). Median hold = first entry to last event per position.',
  '',
];
ensureDir(REPORTS);
fs.writeFileSync(`${REPORTS}/pm-leaderboard.md`, lines.join('\n'));
log(`eligible ${eligible.length}/${rows.length} -> reports/pm-leaderboard.md`);

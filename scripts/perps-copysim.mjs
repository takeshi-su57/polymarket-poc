// Phase 3: does copying our top perps candidates survive delay, slippage, fees and funding?
//   node scripts/perps-copysim.mjs [--top 20] [--days 30] [--capital 10000] [--leverage 3] [--delays 5,30,120]
//   node scripts/perps-copysim.mjs --address 0x...
// Output: data/perps/copysim.json and reports/perps-copysim.md
//   Out-of-sample: --leaderboard leaderboard-asof-2026-11-14.json --start 2026-11-14
//   picks leaders ranked on data before the start and copies them after it.
import fs from 'node:fs';
import { simulateCopy } from '../lib/perps/copysim.mjs';
import { depthAt, fundingSeries, midAt, takerCostBps } from '../lib/perps/market.mjs';
import { DAY_MS, REPORTS, dataPath, ensureDir, isoDay, log, parseArgs, readJson, readJsonl, writeJson } from '../lib/store.mjs';

const args = parseArgs();
const TOP = Number(args.top ?? 20);
const DAYS = Number(args.days ?? 30);
const CAPITAL = Number(args.capital ?? 10_000);
const LEVERAGE = Number(args.leverage ?? 3);
const DELAYS_S = String(args.delays ?? '5,30,120').split(',').map(Number);
const latest = Math.floor(Date.now() / 60_000) * 60_000 - 5 * 60_000; // leave room for depth rows to exist
const startMs = args.start ? Date.parse(`${args.start}T00:00:00Z`) : latest - DAYS * DAY_MS;
const endMs = args.start ? Math.min(startMs + DAYS * DAY_MS, latest) : latest;
const LB_FILE = args.leaderboard ?? 'leaderboard.json';
const suffix = args.leaderboard ? `-${String(LB_FILE).replace(/^leaderboard-?|\.json$/g, '')}` : '';

const lb = readJson(dataPath('perps', LB_FILE));
const instrumentList = readJson(dataPath('perps', 'instruments.json')) ?? [];
const symbols = Object.fromEntries(instrumentList.map((i) => [i.instrument_id, i.symbol]));
const mmrByInst = new Map(instrumentList.map((i) => [i.instrument_id, 0.5 / (i.max_leverage || 20)]));
const MAX_COST_BPS = args['max-cost-bps'] === undefined ? Infinity : Number(args['max-cost-bps']);
let leaders = args.address ? [{ address: String(args.address).toLowerCase() }] : (lb?.rows ?? []).filter((r) => r.ourRank).slice(0, TOP);
if (!leaders.length) throw new Error('no candidates: run perps:backfill and perps:leaderboard first');

const fundingCache = new Map();
const market = {
  midAt,
  depthAt,
  fundingRows: async (iid) => {
    if (!fundingCache.has(iid)) fundingCache.set(iid, await fundingSeries(iid, startMs, endMs));
    return fundingCache.get(iid);
  },
};

const results = [];
for (const L of leaders) {
  const fills = readJsonl(dataPath('perps', 'fills', `${L.address}.jsonl`)).filter((f) => f.timestamp >= startMs && f.timestamp < endMs);
  if (!fills.length) {
    log(`${L.address}: no fills in window`);
    continue;
  }
  const base = { fills, startMs, endMs, market, takerCostBps, capital: CAPITAL, leverage: LEVERAGE, mmrByInst, maxCostBps: MAX_COST_BPS };
  const t0 = Date.now();
  const leaderTerms = await simulateCopy({ ...base, leaderTerms: true });
  const runs = [];
  for (const s of DELAYS_S) runs.push(await simulateCopy({ ...base, delayMs: s * 1000 }));
  const insts = [...new Set(fills.map((f) => f.instrument_id))].map((i) => symbols[i] ?? i);
  results.push({ address: L.address, ourRank: L.ourRank ?? null, fills: fills.length, instruments: insts, leaderTerms, runs });
  log(`${L.address} (#${L.ourRank ?? '-'}) leader-terms ${leaderTerms.returnPct.toFixed(1)}% | ${runs.map((r) => `${r.delayMs / 1000}s ${r.returnPct.toFixed(1)}%`).join(' | ')} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  writeJson(dataPath('perps', `copysim${suffix}.json`), { generatedAt: Date.now(), startMs, endMs, capital: CAPITAL, leverage: LEVERAGE, delaysS: DELAYS_S, results });
}

// ---- report ----
const pct = (x) => `${x >= 0 ? '+' : ''}${x.toFixed(1)}%`;
const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const survivors = (s) => results.filter((r) => r.runs.find((x) => x.delayMs === s * 1000)?.returnPct > 0).length;
const medianOf = (xs) => {
  const v = [...xs].sort((a, b) => a - b);
  return v.length ? (v.length % 2 ? v[v.length >> 1] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : 0;
};

const lines = [
  `# Perps copy simulation — ${isoDay(startMs)} to ${isoDay(endMs)}${suffix ? ` (leaders from ${LB_FILE}: ranked before the window, out of sample)` : ' (leaders ranked on this same window: in sample)'}`,
  '',
  `Copier: $${CAPITAL.toLocaleString('en-US')} capital, sized so its peak exposure is ${LEVERAGE}× capital when the leader is at their peak.`,
  `Executes as a taker after the delay, at the minute-interpolated mid plus depth-band slippage, 5 bps taker fee, hourly funding; liquidated at maintenance margin (loss capped at capital).${Number.isFinite(MAX_COST_BPS) ? ` Skips opening/adding when expected cost > ${MAX_COST_BPS} bps.` : ''}`,
  `"Leader terms" = same sizing, but at the leader's own prices and fees with no delay: the ceiling.`,
  '',
  '## Summary',
  '',
  `| | Leader terms | ${DELAYS_S.map((s) => `${s}s delay`).join(' | ')} |`,
  `|---|---|${DELAYS_S.map(() => '---').join('|')}|`,
  `| Leaders with positive copy return | ${results.filter((r) => r.leaderTerms.returnPct > 0).length}/${results.length} | ${DELAYS_S.map((s) => `${survivors(s)}/${results.length}`).join(' | ')} |`,
  `| Median return | ${pct(medianOf(results.map((r) => r.leaderTerms.returnPct)))} | ${DELAYS_S.map((s) => pct(medianOf(results.map((r) => r.runs.find((x) => x.delayMs === s * 1000).returnPct)))).join(' | ')} |`,
  '',
  '## Per leader',
  '',
  `| Our # | Wallet | Fills | Instruments | Leader terms | ${DELAYS_S.map((s) => `${s}s`).join(' | ')} | Avg slippage | Max DD (${DELAYS_S[0]}s) | Skipped < $10 | Skipped (cost) | Liquidated |`,
  `|---|---|---|---|---|${DELAYS_S.map(() => '---').join('|')}|---|---|---|---|---|`,
  ...results.map((r) => {
    const first = r.runs[0];
    return `| ${r.ourRank ?? '–'} | \`${short(r.address)}\` | ${r.fills} | ${r.instruments.slice(0, 4).join(', ')}${r.instruments.length > 4 ? '…' : ''} | ${pct(r.leaderTerms.returnPct)} | ${r.runs.map((x) => pct(x.returnPct)).join(' | ')} | ${first.avgCostBps.toFixed(1)} bps | ${first.maxDrawdownPct.toFixed(1)}% | ${first.skippedSmall} | ${first.skippedCostly} | ${r.runs.some((x) => x.liquidatedAt) ? 'yes' : ''} |`;
  }),
  '',
  'Returns are on copier capital over the window. Slippage is the notional-weighted taker cost (half spread + depth impact).',
  '"Skipped < $10" counts leader changes too small for the copier to mirror at this capital (exchange minimum notional).',
  '',
];
ensureDir(REPORTS);
fs.writeFileSync(`${REPORTS}/perps-copysim${suffix}.md`, lines.join('\n'));
log(`-> reports/perps-copysim${suffix}.md (${results.length} leaders)`);

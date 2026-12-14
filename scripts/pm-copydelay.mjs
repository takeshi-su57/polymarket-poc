// Phase 5d: how much does the price move against a copier after a leader buys?
// For recent BUY trades of our top candidates, compare the leader's price with the 1-minute
// price-history at +1 min and +5 min. Positive drift = the copier pays more than the leader.
// This is a stand-in for book-based slippage until the recorder has collected books.
//   node scripts/pm-copydelay.mjs [--top 30] [--trades 40] [--min-usdc 100]
import fs from 'node:fs';
import { pricesHistory, trades } from '../lib/pm/api.mjs';
import { REPORTS, dataPath, ensureDir, isoDay, log, parseArgs, readJson, writeJson } from '../lib/store.mjs';

const args = parseArgs();
const TOP = Number(args.top ?? 30);
const PER = Number(args.trades ?? 40);
const MIN_USDC = Number(args['min-usdc'] ?? 100);
const HORIZONS_S = [60, 300];

const lb = readJson(dataPath('pm', 'leaderboard.json'));
const leaders = (lb?.rows ?? []).filter((r) => r.ourRank).slice(0, TOP);
if (!leaders.length) throw new Error('run pm:leaderboard first');

const results = [];
for (const L of leaders) {
  const { rows } = await trades(L.address, { maxRows: 500 });
  const buys = rows.filter((t) => t.side === 'BUY' && t.size * t.price >= MIN_USDC).slice(0, PER);
  const samples = [];
  for (const t of buys) {
    let hist;
    try {
      hist = (await pricesHistory(t.token_id, t.timestamp - 60, t.timestamp + Math.max(...HORIZONS_S) + 120, 60)).data ?? [];
    } catch {
      continue;
    }
    const at = (ts) => hist.find((h) => h.timestamp >= ts)?.price;
    const s = { price: t.price, usdc: t.size * t.price, ts: t.timestamp };
    for (const h of HORIZONS_S) {
      const p = at(t.timestamp + h);
      if (p !== undefined) s[`d${h}`] = p - t.price;
    }
    if (s.d60 !== undefined) samples.push(s);
  }
  const med = (k) => median(samples.map((s) => s[k]).filter((x) => x !== undefined));
  const r = {
    address: L.address,
    name: L.name,
    ourRank: L.ourRank,
    samples: samples.length,
    medianEntry: median(samples.map((s) => s.price)),
    medDrift60: med('d60'),
    medDrift300: med('d300'),
    shareAgainst2c60: samples.length ? samples.filter((s) => s.d60 >= 0.02).length / samples.length : null,
    medDriftPct60: median(samples.filter((s) => s.price > 0).map((s) => s.d60 / s.price)),
  };
  results.push(r);
  log(`#${L.ourRank} ${L.address}: n=${r.samples} drift60 ${fmtC(r.medDrift60)} drift300 ${fmtC(r.medDrift300)}`);
}
writeJson(dataPath('pm', 'copydelay.json'), { generatedAt: Date.now(), horizonsS: HORIZONS_S, results });

const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const lines = [
  `# Prediction-market copy delay — ${isoDay(Date.now())}`,
  '',
  `For each top candidate's last ${PER} buys of at least $${MIN_USDC}: the token's price 1 and 5 minutes after the leader's fill, from Polymarket's 1-minute price history.`,
  'Positive drift = price moved up after the buy, so a copier pays more. Price history is the last trade in each minute, not the book: treat it as indicative.',
  '',
  `Median across leaders: +1 min ${fmtC(median(results.map((r) => r.medDrift60).filter(Number.isFinite)))}, +5 min ${fmtC(median(results.map((r) => r.medDrift300).filter(Number.isFinite)))}.`,
  '',
  '| Our # | Wallet | Name | Samples | Median entry | Drift +1 min | Drift +5 min | Drift +1 min (% of price) | Buys moved ≥2¢ in 1 min |',
  '|---|---|---|---|---|---|---|---|---|',
  ...results.map((r) => `| ${r.ourRank} | \`${short(r.address)}\` | ${(r.name ?? '').slice(0, 20)} | ${r.samples} | ${r.medianEntry?.toFixed(2) ?? ''} | ${fmtC(r.medDrift60)} | ${fmtC(r.medDrift300)} | ${r.medDriftPct60 === null ? '' : (r.medDriftPct60 * 100).toFixed(1) + '%'} | ${r.shareAgainst2c60 === null ? '' : Math.round(r.shareAgainst2c60 * 100) + '%'} |`),
  '',
];
ensureDir(REPORTS);
fs.writeFileSync(`${REPORTS}/pm-copydelay.md`, lines.join('\n'));
log('-> reports/pm-copydelay.md');

function median(xs) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function fmtC(x) {
  return x === null || x === undefined || !Number.isFinite(x) ? '' : `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}¢`;
}

// Walk-forward test of perps leader selection: does anything we can measure BEFORE a date predict
// how copying a wallet goes AFTER it?
//
//   node scripts/perps-walkforward.mjs [--starts 2026-10-01,2026-10-15,2026-11-01,2026-11-15,2026-12-01]
//        [--horizon 14] [--top 10] [--sim] [--delay 30] [--max-cost-bps 15] [--known-only]
//   --known-only: in each fold use only wallets discovered before its start date (survivorship-free;
//                 needs the daily discovery job to have run since before the first start date)
//
// For each start date D (a "fold"):
//   features  from fills before D only (lib/perps/metrics.mjs + a few extras below)
//   target    "forward copy proxy": the leader's own result in [D, D+H) (exact exchange PnL and fees,
//             open positions marked at the window-end close; instruments already held at D ignored until
//             flat, as in the copy sim), on copier capital (3× the leader's peak exposure in the 30 days
//             before D)
//   IC        Spearman correlation of each feature with the target across eligible wallets
// Selection rules compared per fold (top N each):
//   gate+tstat   our current leaderboard (copyability gate, ranked by consistency)
//   adaptive     average rank of the features whose IC was positive in EVERY earlier fold (no peeking);
//                the first fold falls back to gate+tstat
//   recent-pnl   last 14 days' net PnL (naive momentum)
//   all          every eligible wallet (baseline)
// With --sim, the top N of gate+tstat and adaptive also go through the full copy sim (delay, depth
// slippage, fees, funding, liquidation, cost skip) on [D, D+H).
import fs from 'node:fs';
import { klines, markets } from '../lib/perps/api.mjs';
import { simulateCopy, peakGrossNotional } from '../lib/perps/copysim.mjs';
import { depthAt, fundingSeries, midAt, takerCostBps } from '../lib/perps/market.mjs';
import { gateFailures, walletMetrics } from '../lib/perps/metrics.mjs';
import { leaderWindowPnl } from '../lib/perps/positions.mjs';
import { mean, median, spearman } from '../lib/stats.mjs';
import { DAY_MS, REPORTS, dataPath, ensureDir, isoDay, log, parseArgs, readJson, readJsonl, writeJson } from '../lib/store.mjs';

const args = parseArgs();
const STARTS = String(args.starts ?? '2026-10-01,2026-10-15,2026-11-01,2026-11-15,2026-12-01').split(',').map((d) => Date.parse(`${d}T00:00:00Z`));
const H = Number(args.horizon ?? 14) * DAY_MS;
const TOP = Number(args.top ?? 10);
const LEVERAGE = 3;
const CAPITAL = 10_000;
const DELAY_MS = Number(args.delay ?? 30) * 1000;
const MAX_COST_BPS = Number(args['max-cost-bps'] ?? 15);
const latest = Date.now() - 10 * 60_000;

// Liquidity proxy: instruments in the bottom half by 24h volume count as thin.
const mk = await markets();
const vols = (mk.markets ?? []).map((m) => [m.instrument_id, Number(m.volume ?? 0) * Number(m.mark_price ?? 1)]);
const volMedian = median(vols.map((v) => v[1]));
const thin = new Set(vols.filter((v) => v[1] < volMedian).map((v) => v[0]));
const instrumentList = readJson(dataPath('perps', 'instruments.json')) ?? [];
const mmrByInst = new Map(instrumentList.map((i) => [i.instrument_id, 0.5 / (i.max_leverage || 20)]));

const FEATURES = ['tStat', 'netPnl', 'pnl14', 'roiPre', 'winRate', 'profitFactorC', 'positiveDayShare', 'medianHoldMin', 'makerShare', 'bestDayShare', 'realizingOrders', 'activeDays', 'maxDrawdownRel', 'recoveryFactorC', 'thinShare', 'instruments', 'liquidations'];

// Window-end marks: close of the last 1-minute kline before the end (split-adjusted, like the history).
const markFile = dataPath('perps', 'market', 'marks.json');
const marks = readJson(markFile, {});
const markAt = (end) => async (iid) => {
  const key = `${iid}:${end}`;
  if (!(key in marks)) {
    try {
      const d = await klines(iid, end - 10 * 60_000);
      const rows = (d.data ?? []).filter((k) => k[0] < end);
      marks[key] = rows.length ? Number(rows.at(-1)[4]) : null;
    } catch {
      marks[key] = null;
    }
  }
  return marks[key];
};

const fillsDir = dataPath('perps', 'fills');
const addrs = fs.readdirSync(fillsDir).filter((f) => f.endsWith('.jsonl')).map((f) => f.slice(0, -6));
const state = readJson(dataPath('perps', 'backfill-state.json'), {});
const walletDoc = readJson(dataPath('perps', 'wallets.json'))?.wallets ?? {};
const folds = STARTS.map((D) => ({ D, end: Math.min(D + H, latest), rows: [] }));

let n = 0;
for (const addr of addrs) {
  if (state[addr]?.truncated) continue;
  const all = readJsonl(`${fillsDir}/${addr}.jsonl`);
  if (!all.length) continue;
  for (const fold of folds) {
    const { D, end } = fold;
    if (args['known-only'] && !((walletDoc[addr]?.firstSeen ?? Infinity) < D)) continue;
    const pre = all.filter((f) => f.timestamp < D);
    if (!pre.some((f) => f.timestamp >= D - 14 * DAY_MS)) continue; // must be active in the 14 days before D
    const m = walletMetrics(pre, { now: D });
    if (m.realizingOrders < 10) continue;

    const pre30 = pre.filter((f) => f.timestamp >= D - 30 * DAY_MS);
    const peakPre = peakGrossNotional(pre30);
    if (!(peakPre > 0)) continue;
    let notional = 0;
    let thinNotional = 0;
    let pnl14 = 0;
    for (const f of pre) {
      const x = Number(f.price) * Number(f.quantity);
      notional += x;
      if (thin.has(f.instrument_id)) thinNotional += x;
      if (f.timestamp >= D - 14 * DAY_MS) pnl14 += Number(f.pnl) - Number(f.total_fee ?? f.fee ?? 0);
    }

    const copierCapitalUnits = peakPre / LEVERAGE; // leader-side capital that maps to the copier's capital
    const win = all.filter((f) => f.timestamp >= D && f.timestamp < end);
    const w = win.length ? await leaderWindowPnl(win, D, end, markAt(end)) : { total: 0, unmarked: 0 };
    const fwd = Math.max(-1, w.total / copierCapitalUnits); // a copier can lose at most its capital

    fold.rows.push({
      address: addr,
      gateFails: gateFailures(m).filter((g) => g !== 'pnl-mismatch'),
      peakPre,
      fwd,
      fwdFills: win.length,
      unmarked: w.unmarked,
      f: {
        tStat: m.tStat,
        netPnl: m.netPnl,
        pnl14,
        roiPre: m.netPnl / copierCapitalUnits,
        winRate: m.winRate,
        profitFactorC: Math.min(m.profitFactor, 10),
        positiveDayShare: m.positiveDayShare,
        medianHoldMin: m.medianHoldMin,
        makerShare: m.makerShare,
        bestDayShare: m.bestDayShare,
        realizingOrders: m.realizingOrders,
        activeDays: m.activeDays,
        maxDrawdownRel: m.maxDrawdown / copierCapitalUnits,
        recoveryFactorC: Math.max(-10, Math.min(m.recoveryFactor, 10)),
        thinShare: notional ? thinNotional / notional : 0,
        instruments: m.instruments,
        liquidations: m.liquidations,
      },
    });
  }
  if (++n % 200 === 0) {
    log(`${n}/${addrs.length} wallets scanned`);
    writeJson(markFile, marks);
  }
}
writeJson(markFile, marks);

// ---- information coefficients ----
for (const fold of folds) {
  fold.ic = {};
  for (const k of FEATURES) fold.ic[k] = spearman(fold.rows.map((r) => r.f[k]), fold.rows.map((r) => r.fwd));
}

// ---- selection rules ----
const pctRank = (rows, key, dir) => {
  const sorted = [...rows].sort((a, b) => (a.f[key] ?? -Infinity) - (b.f[key] ?? -Infinity));
  const out = new Map();
  sorted.forEach((r, i) => out.set(r.address, dir > 0 ? i / (sorted.length - 1 || 1) : 1 - i / (sorted.length - 1 || 1)));
  return out;
};

folds.forEach((fold, i) => {
  const earlier = folds.slice(0, i);
  // Features whose IC had the same sign in every earlier fold (and |mean| ≥ 0.03); sign gives the direction.
  const chosen = earlier.length < 1 ? [] : FEATURES.map((k) => {
    const ics = earlier.map((e) => e.ic[k]).filter((x) => x !== null);
    if (ics.length !== earlier.length) return null;
    const m = mean(ics);
    const consistent = ics.every((x) => Math.sign(x) === Math.sign(m));
    return consistent && Math.abs(m) >= 0.03 ? { k, dir: Math.sign(m) } : null;
  }).filter(Boolean);
  fold.chosen = chosen;

  const gated = fold.rows.filter((r) => !r.gateFails.length);
  const byT = [...gated].sort((a, b) => b.f.tStat - a.f.tStat);
  let adaptive;
  if (!chosen.length) adaptive = byT;
  else {
    const pr = chosen.map(({ k, dir }) => pctRank(fold.rows, k, dir));
    adaptive = [...fold.rows].map((r) => ({ r, s: mean(pr.map((p) => p.get(r.address))) })).sort((a, b) => b.s - a.s).map((x) => x.r);
  }
  fold.rules = {
    'gate+tstat': byT.slice(0, TOP),
    adaptive: adaptive.slice(0, TOP),
    'recent-pnl': [...fold.rows].sort((a, b) => b.f.pnl14 - a.f.pnl14).slice(0, TOP),
    all: fold.rows,
  };
});

// ---- optional full copy sim on the picks ----
if (args.sim) {
  const fundingCache = new Map();
  for (const fold of folds) {
    const market = {
      midAt,
      depthAt,
      fundingRows: async (iid) => {
        const key = `${iid}:${fold.D}`;
        if (!fundingCache.has(key)) fundingCache.set(key, await fundingSeries(iid, fold.D, fold.end));
        return fundingCache.get(key);
      },
    };
    fold.sim = {};
    for (const rule of ['gate+tstat', 'adaptive']) {
      fold.sim[rule] = [];
      for (const r of fold.rules[rule]) {
        const fills = readJsonl(`${fillsDir}/${r.address}.jsonl`).filter((f) => f.timestamp >= fold.D && f.timestamp < fold.end);
        if (!fills.length) {
          fold.sim[rule].push({ address: r.address, returnPct: 0, idle: true });
          continue;
        }
        const res = await simulateCopy({ fills, startMs: fold.D, endMs: fold.end, market, takerCostBps, capital: CAPITAL, leverage: LEVERAGE, delayMs: DELAY_MS, mmrByInst, maxCostBps: MAX_COST_BPS, peakNotional: r.peakPre });
        fold.sim[rule].push({ address: r.address, returnPct: res.returnPct, liquidated: !!res.liquidatedAt, skippedCostly: res.skippedCostly, avgCostBps: res.avgCostBps });
      }
      log(`${isoDay(fold.D)} ${rule}: mean ${mean(fold.sim[rule].map((x) => x.returnPct))?.toFixed(1)}%`);
    }
  }
}

writeJson(dataPath('perps', 'walkforward.json'), {
  generatedAt: Date.now(),
  horizonDays: H / DAY_MS,
  top: TOP,
  folds: folds.map((f) => ({ D: f.D, end: f.end, eligible: f.rows.length, ic: f.ic, chosen: f.chosen, picks: Object.fromEntries(Object.entries(f.rules).map(([k, v]) => [k, k === 'all' ? v.length : v.map((r) => ({ address: r.address, fwd: r.fwd }))])), sim: f.sim })),
});

// ---- report ----
const pct = (x) => (x === null || x === undefined ? '' : `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`);
const ic = (x) => (x === null ? '' : x.toFixed(2));
const lines = [
  `# Perps walk-forward: does pre-date data predict copy results? — ${isoDay(Date.now())}`,
  '',
  `Folds: ${folds.map((f) => isoDay(f.D)).join(', ')}; each looks ${H / DAY_MS} days ahead. Eligible = active in the 14 days before the date, ≥ 10 realizing orders, not a bot.`,
  'Target = forward copy proxy: the leader\'s own result inside the window (exact exchange PnL and fees, open positions marked at the window-end close, instruments already held at the start ignored), on copier capital (3× the leader\'s pre-date peak exposure). Copy costs are not in the proxy; the full sim below adds them.',
  '',
  '## Which features predict? (Spearman IC with the forward proxy)',
  '',
  `| Feature | ${folds.map((f) => isoDay(f.D)).join(' | ')} | Mean | Same sign in all folds |`,
  `|---|${folds.map(() => '---').join('|')}|---|---|`,
  ...FEATURES.map((k) => {
    const ics = folds.map((f) => f.ic[k]);
    const m = mean(ics);
    const same = ics.every((x) => x !== null && Math.sign(x) === Math.sign(m));
    return `| ${k} | ${ics.map(ic).join(' | ')} | **${ic(m)}** | ${same ? 'yes' : ''} |`;
  }),
  `| *eligible wallets* | ${folds.map((f) => f.rows.length).join(' | ')} | | |`,
  '',
  '## Selection rules: forward proxy of the top ' + TOP + ' (equal-weight average = what a copier of all ' + TOP + ' gets)',
  '',
  `| Rule | ${folds.map((f) => isoDay(f.D)).join(' | ')} | Average across folds |`,
  `|---|${folds.map(() => '---').join('|')}|---|`,
  ...['gate+tstat', 'adaptive', 'recent-pnl', 'all'].map((rule) => {
    const avgs = folds.map((f) => mean(f.rules[rule].map((r) => r.fwd)));
    const cells = folds.map((f, i) => {
      const rs = f.rules[rule];
      const active = rs.filter((r) => r.fwd !== 0);
      return `${pct(avgs[i])} (${active.filter((r) => r.fwd > 0).length}+/${active.length} active of ${rs.length})`;
    });
    return `| ${rule} | ${cells.join(' | ')} | **${pct(mean(avgs))}** |`;
  }),
  '',
  'Cells: average forward proxy (wallets with a positive result / wallets that traded in the window / picks). Idle picks count as 0.',
  '',
  `Adaptive features chosen per fold (from earlier folds only): ${folds.map((f) => `${isoDay(f.D)}: ${f.chosen.length ? f.chosen.map((c) => (c.dir > 0 ? '+' : '−') + c.k).join(', ') : '(none → gate+tstat)'}`).join('; ')}.`,
  '',
];
if (args.sim) {
  lines.push(
    `## Full copy sim of the picks (${DELAY_MS / 1000} s delay, depth slippage, skip adds costing > ${MAX_COST_BPS} bps, liquidation)`,
    '',
    `| Rule | ${folds.map((f) => isoDay(f.D)).join(' | ')} | All folds |`,
    `|---|${folds.map(() => '---').join('|')}|---|`,
    ...['gate+tstat', 'adaptive'].map((rule) => {
      const cells = folds.map((f) => {
        const xs = f.sim[rule].map((x) => x.returnPct);
        return `${mean(xs)?.toFixed(1) ?? ''}% (${xs.filter((x) => x > 0).length}/${xs.length}${f.sim[rule].some((x) => x.liquidated) ? `, ${f.sim[rule].filter((x) => x.liquidated).length} liq` : ''})`;
      });
      const allXs = folds.flatMap((f) => f.sim[rule].map((x) => x.returnPct));
      return `| ${rule} | ${cells.join(' | ')} | **mean ${mean(allXs)?.toFixed(1)}%**, median ${median(allXs)?.toFixed(1)}%, ${allXs.filter((x) => x > 0).length}/${allXs.length} positive |`;
    }),
    '',
    'Cells: average copier return over the window across the picks (positive / picks, liquidations). Last fold may be shorter than the horizon.',
    '',
  );
}
ensureDir(REPORTS);
fs.writeFileSync(`${REPORTS}/perps-walkforward.md`, lines.join('\n'));
log('-> reports/perps-walkforward.md');

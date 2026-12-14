// Phase 4: record prediction-market order books, which the public API cannot give us historically.
//   node scripts/pm-recorder.mjs [--markets 40] [--snapshot-s 30] [--levels 10]
// Writes (UTC days, previous days gzipped):
//   data/pm/books/<day>.jsonl    {t, a: asset, b: [[p,s]..], k: [[p,s]..]} every snapshot interval
//   data/pm/trades/<day>.jsonl   {t, a, p, s, side} from last_trade_price events
//   data/pm/markets/<day>.jsonl  market set each time it is refreshed
//   data/pm/events/<day>.jsonl   resolutions and tick-size changes
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { CLOB_WS, activeMarkets } from '../lib/pm/api.mjs';
import { appendJsonl, dataPath, isoDay, log, parseArgs } from '../lib/store.mjs';

const args = parseArgs();
const N_MARKETS = Number(args.markets ?? 40);
const SNAPSHOT_MS = Number(args['snapshot-s'] ?? 30) * 1000;
const LEVELS = Number(args.levels ?? 10);
const REFRESH_MS = 30 * 60_000;

const books = new Map(); // asset -> { bids: Map<price,size>, asks: Map<price,size>, at }
let assets = [];
let ws = null;
let backoff = 1000;
let msgs = 0;
let trades = 0;
let currentDay = isoDay(Date.now());

async function refreshMarkets() {
  const list = await activeMarkets(N_MARKETS);
  const next = [];
  const meta = [];
  for (const m of Array.isArray(list) ? list : list.data ?? []) {
    let ids = m.clobTokenIds;
    if (typeof ids === 'string') ids = JSON.parse(ids);
    let outcomes = m.outcomes;
    if (typeof outcomes === 'string') outcomes = JSON.parse(outcomes);
    if (!ids?.length) continue;
    next.push(...ids);
    meta.push({ conditionId: m.conditionId, question: m.question, tokens: ids, outcomes, endDate: m.endDate, negRisk: m.negRisk, volume24hr: m.volume24hr });
  }
  const changed = next.length !== assets.length || next.some((a, i) => a !== assets[i]);
  if (changed) {
    assets = next;
    appendJsonl(dayFile('markets'), [{ t: Date.now(), markets: meta }]);
    log(`market set: ${meta.length} markets, ${assets.length} tokens`);
  }
  return changed;
}

function connect() {
  ws = new WebSocket(CLOB_WS);
  let ping;
  ws.addEventListener('open', () => {
    backoff = 1000;
    books.clear();
    ws.send(JSON.stringify({ type: 'market', assets_ids: assets }));
    ping = setInterval(() => ws.readyState === WebSocket.OPEN && ws.send('PING'), 10_000);
    log(`connected, subscribed ${assets.length} tokens`);
  });
  ws.addEventListener('message', (ev) => {
    if (ev.data === 'PONG') return;
    let msg;
    try {
      msg = JSON.parse(ev.data);
    } catch {
      return;
    }
    for (const m of Array.isArray(msg) ? msg : [msg]) handle(m);
  });
  ws.addEventListener('close', () => {
    clearInterval(ping);
    log(`socket closed, reconnecting in ${backoff} ms`);
    setTimeout(connect, backoff);
    backoff = Math.min(backoff * 2, 60_000);
  });
  ws.addEventListener('error', (e) => log(`socket error: ${e.message ?? 'unknown'}`));
}

function handle(m) {
  msgs++;
  switch (m.event_type) {
    case 'book': {
      const b = { bids: new Map(), asks: new Map(), at: Number(m.timestamp) || Date.now() };
      for (const l of m.bids ?? m.buys ?? []) b.bids.set(l.price, Number(l.size));
      for (const l of m.asks ?? m.sells ?? []) b.asks.set(l.price, Number(l.size));
      books.set(m.asset_id, b);
      break;
    }
    case 'price_change':
      for (const c of m.price_changes ?? []) {
        const b = books.get(c.asset_id);
        if (!b) continue;
        const side = c.side === 'BUY' ? b.bids : b.asks;
        if (Number(c.size) === 0) side.delete(c.price);
        else side.set(c.price, Number(c.size));
        b.at = Number(m.timestamp) || Date.now();
      }
      break;
    case 'last_trade_price':
      trades++;
      appendJsonl(dayFile('trades'), [{ t: Number(m.timestamp) || Date.now(), a: m.asset_id, p: Number(m.price), s: Number(m.size), side: m.side }]);
      break;
    case 'market_resolved':
    case 'tick_size_change':
      appendJsonl(dayFile('events'), [{ t: Date.now(), ...m }]);
      break;
    default:
  }
}

function snapshot() {
  rollDay();
  const t = Date.now();
  const rows = [];
  for (const [a, b] of books) {
    const bids = [...b.bids].map(([p, s]) => [Number(p), s]).sort((x, y) => y[0] - x[0]).slice(0, LEVELS);
    const asks = [...b.asks].map(([p, s]) => [Number(p), s]).sort((x, y) => x[0] - y[0]).slice(0, LEVELS);
    rows.push({ t, a, b: bids, k: asks });
  }
  appendJsonl(dayFile('books'), rows);
}

function dayFile(kind, day = isoDay(Date.now())) {
  return dataPath('pm', kind, `${day}.jsonl`);
}

function rollDay() {
  const day = isoDay(Date.now());
  if (day === currentDay) return;
  const prev = currentDay;
  currentDay = day;
  for (const kind of ['books', 'trades', 'markets', 'events']) gzipFile(dayFile(kind, prev));
}

async function gzipFile(file) {
  if (!fs.existsSync(file)) return;
  try {
    await pipeline(fs.createReadStream(file), zlib.createGzip(), fs.createWriteStream(`${file}.gz`));
    fs.unlinkSync(file);
  } catch (err) {
    log(`gzip ${path.basename(file)} failed: ${err.message}`);
  }
}

// Compress any finished days left over from a previous run.
for (const kind of ['books', 'trades', 'markets', 'events']) {
  const dir = dataPath('pm', kind);
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.jsonl') && f.slice(0, 10) < currentDay) await gzipFile(path.join(dir, f));
}

await refreshMarkets();
connect();
setInterval(snapshot, SNAPSHOT_MS);
setInterval(async () => {
  try {
    if (await refreshMarkets()) ws?.close(); // reconnect subscribes the new set
  } catch (err) {
    log(`market refresh failed: ${err.message}`);
  }
}, REFRESH_MS);
setInterval(() => log(`alive: ${books.size} books, ${msgs} msgs, ${trades} trades`), 10 * 60_000);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => (snapshot(), process.exit(0)));

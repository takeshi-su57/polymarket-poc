// Polite JSON GET for public Polymarket APIs: one queue per host, fixed spacing
// between calls, and backoff on 429 / 5xx / network errors.

const HOST_SPACING_MS = {
  'api.perpetuals.polymarket.com': 650, // IP budget 1,000 weight/min; fills weigh 10 -> ≤ 100 calls/min
  'data-api.polymarket.com': 400,
  'gamma-api.polymarket.com': 400,
};
const DEFAULT_SPACING_MS = 500;
const USER_AGENT = 'polymarket-poc';

const nextSlot = new Map(); // host -> earliest time the next call may start

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitTurn(host) {
  const spacing = HOST_SPACING_MS[host] ?? DEFAULT_SPACING_MS;
  const now = Date.now();
  const at = Math.max(now, nextSlot.get(host) ?? 0);
  nextSlot.set(host, at + spacing);
  if (at > now) await sleep(at - now);
}

function pushBack(host, ms) {
  nextSlot.set(host, Math.max(nextSlot.get(host) ?? 0, Date.now() + ms));
}

export class HttpError extends Error {
  constructor(status, url, body) {
    super(`HTTP ${status} ${url} ${String(body).slice(0, 200)}`);
    this.status = status;
  }
}

export async function getJson(url, { retries = 8 } = {}) {
  const host = new URL(url).host;
  for (let attempt = 0; ; attempt++) {
    await waitTurn(host);
    let res;
    try {
      res = await fetch(url, { headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(30_000) });
    } catch (err) {
      if (attempt >= retries) throw err;
      pushBack(host, 2000 * 2 ** Math.min(attempt, 5));
      continue;
    }
    if (res.ok) return res.json();
    const body = await res.text();
    if ((res.status === 429 || res.status >= 500) && attempt < retries) {
      const retryAfter = Number(res.headers.get('retry-after'));
      const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 5000 * 2 ** Math.min(attempt, 4);
      if (process.env.HTTP_DEBUG) console.error(`[http] ${res.status} on ${host}, waiting ${wait} ms`);
      pushBack(host, wait);
      continue;
    }
    throw new HttpError(res.status, url, body);
  }
}

export function qs(params) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') u.set(k, String(v));
  return u.toString();
}

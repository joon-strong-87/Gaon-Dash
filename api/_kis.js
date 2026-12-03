// 한국투자증권 Open API 공통 헬퍼 (Vercel 서버리스, Node 18+)
// 파일명이 _로 시작하므로 Vercel이 엔드포인트로 노출하지 않습니다.

const BASE = process.env.KIS_BASE_URL || "https://openapi.koreainvestment.com:9443"; // 모의투자: https://openapivts.koreainvestment.com:29443
const APP_KEY = process.env.KIS_APP_KEY;
const APP_SECRET = process.env.KIS_APP_SECRET;

export const DEFAULT_CODE = process.env.STOCK_CODE || "000500"; // 가온전선

// ── 토큰 캐시 ───────────────────────────────────────────────
// KIS 접근토큰은 24시간 유효하고, 발급은 1분에 1회로 제한됩니다.
// 서버리스는 콜드스타트마다 메모리가 비므로, Upstash Redis(=Vercel KV)가
// 연결돼 있으면 거기에 저장해 인스턴스끼리 공유합니다. 없으면 메모리만 씁니다.
let mem = null; // { token, exp }
const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const KV_KEY = "kis:access_token";

async function kv(cmd) {
  if (!KV_URL || !KV_TOKEN) return null;
  try {
    const r = await fetch(KV_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${KV_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify(cmd),
    });
    if (!r.ok) return null;
    return (await r.json()).result ?? null;
  } catch {
    return null;
  }
}

// 동시에 들어온 요청들이 토큰을 각자 발급받지 않도록 진행 중인 발급을 공유
let inflight = null;
function getToken() {
  if (!inflight) inflight = fetchToken().finally(() => (inflight = null));
  return inflight;
}

async function fetchToken() {
  const now = Date.now();
  if (mem && mem.exp - now > 5 * 60_000) return mem.token;

  const cached = await kv(["GET", KV_KEY]);
  if (cached) {
    try {
      const c = JSON.parse(cached);
      if (c.exp - now > 5 * 60_000) return (mem = c).token;
    } catch {}
  }

  if (!APP_KEY || !APP_SECRET) throw new HttpError(500, "KIS_APP_KEY / KIS_APP_SECRET 환경변수가 없습니다.");
  const r = await fetch(`${BASE}/oauth2/tokenP`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ grant_type: "client_credentials", appkey: APP_KEY, appsecret: APP_SECRET }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) {
    throw new HttpError(502, `토큰 발급 실패: ${j.error_description || j.msg1 || r.status}`);
  }
  const ttl = Number(j.expires_in || 86400);
  mem = { token: j.access_token, exp: now + ttl * 1000 };
  await kv(["SET", KV_KEY, JSON.stringify(mem), "EX", String(ttl - 60)]);
  return mem.token;
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// ── 시세 조회 (GET) ────────────────────────────────────────
export async function kisGet(path, trId, params, retry = true) {
  const token = await getToken();
  const url = `${BASE}${path}?${new URLSearchParams(params)}`;
  const r = await fetch(url, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      authorization: `Bearer ${token}`,
      appkey: APP_KEY,
      appsecret: APP_SECRET,
      tr_id: trId,
      custtype: "P",
    },
  });
  const j = await r.json().catch(() => ({}));
  // 토큰 만료(EGW00123) 시 한 번만 재발급 후 재시도
  if (retry && (j.msg_cd === "EGW00123" || r.status === 401)) {
    mem = null;
    await kv(["DEL", KV_KEY]);
    return kisGet(path, trId, params, false);
  }
  if (!r.ok || j.rt_cd !== "0") {
    throw new HttpError(502, `KIS ${trId} 오류: ${j.msg1 || j.msg_cd || r.status}`);
  }
  return j;
}

// ── 응답 헬퍼 ──────────────────────────────────────────────
export function json(data, sMaxAge) {
  return new Response(JSON.stringify(data), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      // Vercel CDN이 짧게 캐시 → 동시 접속자가 많아도 KIS 호출 수는 일정
      "Cache-Control": `public, s-maxage=${sMaxAge}, stale-while-revalidate=${sMaxAge * 2}`,
    },
  });
}

export function fail(e) {
  return new Response(JSON.stringify({ error: e.message || String(e) }), {
    status: e.status || 500,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export function codeFrom(request) {
  const c = new URL(request.url).searchParams.get("code") || DEFAULT_CODE;
  if (!/^[0-9A-Z]{6}$/.test(c)) throw new HttpError(400, "종목코드는 6자리여야 합니다.");
  return c;
}

export const num = (v) => (v === undefined || v === null || v === "" ? null : Number(v));

// 한국 시간 기준 현재 시각
export function kstNow() {
  const d = new Date(Date.now() + 9 * 3600_000);
  const p = (n) => String(n).padStart(2, "0");
  return {
    date: `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}`,
    hms: `${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`,
    dow: d.getUTCDay(),
  };
}

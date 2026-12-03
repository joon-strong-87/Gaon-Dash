// GET /api/intraday?code=000500 — 오늘(또는 마지막 거래일) 1분봉 전체
// KIS 분봉 API는 한 번에 30개씩, 입력 시각부터 과거 방향으로 돌려줍니다.
import { kisGet, json, fail, codeFrom, num, kstNow } from "./_kis.js";

const OPEN = "090000";
const CLOSE = "153000";

export async function GET(request) {
  try {
    const code = codeFrom(request);
    const now = kstNow();
    let cursor = now.hms > CLOSE || now.hms < OPEN ? CLOSE : now.hms;

    const bars = new Map(); // "date+time" -> bar
    let day = null;
    for (let i = 0; i < 16; i++) {
      const j = await kisGet(
        "/uapi/domestic-stock/v1/quotations/inquire-time-itemchartprice",
        "FHKST03010200",
        {
          FID_ETC_CLS_CODE: "",
          FID_COND_MRKT_DIV_CODE: "J",
          FID_INPUT_ISCD: code,
          FID_INPUT_HOUR_1: cursor,
          FID_PW_DATA_INCU_YN: "Y", // 장 마감 후·주말에도 직전 거래일 분봉을 받기 위해
        }
      );
      const rows = (j.output2 || []).filter((r) => r.stck_cntg_hour);
      if (!rows.length) break;
      day ??= rows[0].stck_bsop_date; // 가장 최근 거래일만 사용
      let oldest = null;
      for (const r of rows) {
        if (r.stck_bsop_date !== day) continue;
        bars.set(r.stck_cntg_hour, {
          t: r.stck_cntg_hour,
          o: num(r.stck_oprc),
          h: num(r.stck_hgpr),
          l: num(r.stck_lwpr),
          c: num(r.stck_prpr),
          v: num(r.cntg_vol),
        });
        if (!oldest || r.stck_cntg_hour < oldest) oldest = r.stck_cntg_hour;
      }
      if (!oldest || oldest <= OPEN) break;
      cursor = prevMinute(oldest);
    }

    const list = [...bars.values()].sort((a, b) => (a.t < b.t ? -1 : 1));
    return json({ code, date: day, bars: list }, 20);
  } catch (e) {
    return fail(e);
  }
}

function prevMinute(hms) {
  let h = +hms.slice(0, 2), m = +hms.slice(2, 4) - 1;
  if (m < 0) { m = 59; h -= 1; }
  return `${String(h).padStart(2, "0")}${String(m).padStart(2, "0")}00`;
}

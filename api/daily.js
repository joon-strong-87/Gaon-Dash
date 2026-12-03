// GET /api/daily?code=000500 — 최근 약 100거래일 일봉 (수정주가)
import { kisGet, json, fail, codeFrom, num, kstNow } from "./_kis.js";

export async function GET(request) {
  try {
    const code = codeFrom(request);
    const end = kstNow().date;
    const s = new Date(Date.now() + 9 * 3600_000 - 160 * 86400_000);
    const start = `${s.getUTCFullYear()}${String(s.getUTCMonth() + 1).padStart(2, "0")}${String(s.getUTCDate()).padStart(2, "0")}`;

    const j = await kisGet(
      "/uapi/domestic-stock/v1/quotations/inquire-daily-itemchartprice",
      "FHKST03010100",
      {
        FID_COND_MRKT_DIV_CODE: "J",
        FID_INPUT_ISCD: code,
        FID_INPUT_DATE_1: start,
        FID_INPUT_DATE_2: end,
        FID_PERIOD_DIV_CODE: "D",
        FID_ORG_ADJ_PRC: "0", // 0 = 수정주가
      }
    );
    const o1 = j.output1 || {};
    const bars = (j.output2 || [])
      .filter((r) => r.stck_bsop_date)
      .map((r) => ({
        d: r.stck_bsop_date,
        o: num(r.stck_oprc),
        h: num(r.stck_hgpr),
        l: num(r.stck_lwpr),
        c: num(r.stck_clpr),
        v: num(r.acml_vol),
      }))
      .sort((a, b) => (a.d < b.d ? -1 : 1));

    return json({ code, name: o1.hts_kor_isnm || null, bars }, 300);
  } catch (e) {
    return fail(e);
  }
}

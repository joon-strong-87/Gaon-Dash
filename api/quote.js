// GET /api/quote?code=000500 — 현재가 + 10단계 호가
import { kisGet, json, fail, codeFrom, num } from "./_kis.js";

export async function GET(request) {
  try {
    const code = codeFrom(request);
    const q = { FID_COND_MRKT_DIV_CODE: "J", FID_INPUT_ISCD: code };
    const [price, book] = await Promise.all([
      kisGet("/uapi/domestic-stock/v1/quotations/inquire-price", "FHKST01010100", q),
      kisGet("/uapi/domestic-stock/v1/quotations/inquire-asking-price-exp-ccn", "FHKST01010200", q),
    ]);
    const o = price.output || {};
    const b = book.output1 || {};

    const asks = [], bids = [];
    for (let i = 1; i <= 10; i++) {
      asks.push({ price: num(b[`askp${i}`]), qty: num(b[`askp_rsqn${i}`]) });
      bids.push({ price: num(b[`bidp${i}`]), qty: num(b[`bidp_rsqn${i}`]) });
    }

    return json(
      {
        code,
        market: o.rprs_mrkt_kor_name || null,
        sector: o.bstp_kor_isnm || null,
        price: num(o.stck_prpr),
        change: num(o.prdy_vrss),
        sign: o.prdy_vrss_sign || null, // 1 상한 2 상승 3 보합 4 하한 5 하락
        changeRate: num(o.prdy_ctrt),
        open: num(o.stck_oprc),
        high: num(o.stck_hgpr),
        low: num(o.stck_lwpr),
        base: num(o.stck_sdpr), // 기준가(전일 종가)
        upperLimit: num(o.stck_mxpr),
        lowerLimit: num(o.stck_llam),
        volume: num(o.acml_vol),
        tradeValue: num(o.acml_tr_pbmn),
        volumeVsPrevDay: num(o.prdy_vrss_vol_rate),
        marketCap: num(o.hts_avls), // 억원
        per: num(o.per),
        pbr: num(o.pbr),
        foreignRatio: num(o.hts_frgn_ehrt),
        foreignNetBuy: num(o.frgn_ntby_qty),
        programNetBuy: num(o.pgtr_ntby_qty),
        high250: num(o.d250_hgpr),
        low250: num(o.d250_lwpr),
        halted: o.temp_stop_yn === "Y",
        book: {
          time: b.aspr_acpt_hour || null,
          asks,
          bids,
          totalAsk: num(b.total_askp_rsqn),
          totalBid: num(b.total_bidp_rsqn),
        },
        fetchedAt: new Date().toISOString(),
      },
      2
    );
  } catch (e) {
    return fail(e);
  }
}

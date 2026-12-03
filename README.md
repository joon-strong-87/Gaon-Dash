# 가온전선(000500) 실시간 대시보드

한국투자증권 Open API로 KRX 시세를 받아 Vercel에 띄우는 대시보드입니다.

- 현재가·등락률 (장중 3초 갱신, 가격 변동 시 깜빡임)
- 오늘 1분봉 캔들 + 거래량, 전일 종가 기준선 / 최근 100거래일 일봉
- 10단계 호가와 잔량
- 시가·고가·저가, 거래량·거래대금, 시가총액, PER/PBR, 외국인 소진율·순매수, 프로그램 순매수, 250일 고저
- `?code=005930`처럼 붙이면 다른 종목도 볼 수 있음

## 구조

```
api/_kis.js       토큰 발급·캐시, KIS 호출 공통 (엔드포인트 아님)
api/quote.js      /api/quote     현재가 + 호가      (CDN 캐시 2초)
api/intraday.js   /api/intraday  당일 1분봉 전체   (30개씩 페이징, 캐시 20초)
api/daily.js      /api/daily     일봉 ~100거래일   (캐시 5분)
public/index.html 대시보드 (lightweight-charts)
```

앱키는 서버리스 함수 안에만 있고 브라우저로는 나가지 않습니다.
CDN 캐시 덕분에 접속자가 여럿이어도 KIS 호출량은 거의 일정합니다.

## 배포

1. **KIS 앱키 발급** — [KIS Developers](https://apiportal.koreainvestment.com)에서 한투 계좌로 API 신청 → App Key / App Secret 발급 (실전 투자용 권장. 모의투자 키라면 `KIS_BASE_URL`을 모의 서버로 바꿔야 함)
2. **GitHub에 올리고 Vercel에서 Import** (Framework Preset: Other, 빌드 설정 없음)
3. **환경변수** — Vercel 프로젝트 Settings → Environment Variables
   - `KIS_APP_KEY`, `KIS_APP_SECRET` (필수)
   - `STOCK_CODE` (선택, 기본 000500)
4. **(권장) Upstash Redis 연결** — Vercel Marketplace → Upstash Redis → 프로젝트에 연결하면 `KV_REST_API_URL` / `KV_REST_API_TOKEN`이 자동으로 들어갑니다.
   KIS 접근토큰은 1분에 1회만 발급되고, 너무 잦은 발급은 제한될 수 있습니다. 서버리스는 콜드스타트마다 메모리가 비기 때문에 Redis에 토큰을 공유해 두는 게 안전합니다. 없어도 동작은 합니다.
5. Deploy

로컬 실행: `npm i -g vercel && vercel link && vercel env pull && vercel dev`

## 알아둘 점

- **"실시간"의 정도**: REST 폴링(3초)이라 체결 하나하나를 받는 건 아닙니다. 틱 단위가 필요하면 KIS WebSocket(H0STCNT0)을 써야 하는데, Vercel 서버리스는 연결을 계속 들고 있을 수 없어 별도 상시 서버(예: 로컬 PC, Fly.io, Railway)가 필요합니다.
- **장 시간**: 평일 09:00–15:30 KST 기준으로 폴링 간격을 바꿉니다. 휴장일은 따로 모르기 때문에 휴일엔 60초 간격으로 전일 데이터만 보입니다. NXT(대체거래소) 시세는 포함하지 않습니다(`FID_COND_MRKT_DIV_CODE=J`).
- **URL 공개 시**: 누구나 열 수 있고, 호출은 내 앱키로 나갑니다. CDN 캐시로 호출 수는 제한되지만, 링크 허브에 공개로 올릴 생각이면 Vercel의 Deployment Protection(비밀번호)을 켜는 걸 고려하세요.
- 시세 데이터의 재배포·상업적 이용은 KIS/KRX 약관을 따릅니다. 개인용 대시보드로 쓰세요.

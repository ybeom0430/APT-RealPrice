// 시·도 화면 /m/s/{시도}, 시·군·구 화면 /m/{지역코드} — 검색엔진용 내용을 미리 끼워 넣는다 (functions-lib/seo.js)
import { serve, regionPage, sidoPage } from "../../functions-lib/seo.js";
export const onRequest = ctx => serve(ctx, async get => {
  const p = (ctx.params.path || []).map(decodeURIComponent);
  if (p[0] === "s" && p[1]) return sidoPage(p[1], await get("/data/regions.json"));
  if (!/^\d{5}$/.test(p[0] || "") || p[1]) return null;  // 동 단위 화면(/m/코드/동)은 원래대로
  const [list, regions] = await Promise.all([get(`/data/c/${p[0]}.json`), get("/data/regions.json")]);
  return regionPage(p[0], list, regions);
});

// 시·도 화면 /m/s/{시도}, 시·군·구 화면 /m/{지역코드} — 검색엔진용 내용을 미리 끼워 넣는다 (functions-lib/seo.js)
import { serve, regionPage, sidoPage, NONE } from "../../functions-lib/seo.js";
export const onRequest = ctx => serve(ctx, async get => {
  const p = (ctx.params.path || []).map(decodeURIComponent);
  const regions = await get("/data/regions.json");
  if (!regions) return null;
  if (p[0] === "s" && p[1]) return sidoPage(p[1], regions) || NONE;
  if (!regions.some(r => r.code === p[0])) return NONE;
  if (p[1]) return null;  // 동 단위 화면(/m/코드/동)은 원래대로
  const list = await get(`/data/c/${p[0]}.json`);
  return list && regionPage(p[0], list, regions);
});

// 청약 공고 화면 /a/{공고번호} — 검색엔진용 내용을 미리 끼워 넣는다 (functions-lib/seo.js)
import { serve, applyPage, NONE } from "../../functions-lib/seo.js";
export const onRequest = ctx => serve(ctx, async get => {
  const no = decodeURIComponent((ctx.params.path || [])[0] || "");
  if (!/^[0-9A-Za-z_-]+$/.test(no)) return NONE;
  const [x, regions] = await Promise.all([get(`/data/a/${no}.json`), get("/data/regions.json")]);
  if (!regions) return null;
  return applyPage(x, regions) || NONE;
});

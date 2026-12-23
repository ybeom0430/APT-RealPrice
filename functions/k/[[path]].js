// 매매 거래가 없는 단지(임대 등) 화면 /k/{번호} — 검색엔진용 내용 (functions-lib/seo.js rentalPage)
import { serve, rentalPage, NONE } from "../../functions-lib/seo.js";
export const onRequest = ctx => serve(ctx, async get => {
  const [d, regions] = await Promise.all([get("/data/rentals.json"), get("/data/regions.json")]);
  if (!d || !regions) return null;
  return rentalPage(decodeURIComponent((ctx.params.path || [])[0] || ""), d.items, regions) || NONE;
});

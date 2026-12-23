// 단지 화면 /c/{지역코드}/{단지번호}[/평형] — 검색엔진용 내용을 미리 끼워 넣는다 (functions-lib/seo.js)
import { serve, complexPage, NONE } from "../../functions-lib/seo.js";
export const onRequest = ctx => serve(ctx, async get => {
  const [code, seq] = (ctx.params.path || []).map(decodeURIComponent);
  if (!/^\d{5}$/.test(code || "") || !seq) return NONE;
  const [list, regions] = await Promise.all([get(`/data/c/${code}.json`), get("/data/regions.json")]);
  if (!regions) return null;
  return (list && complexPage(code, seq, list, regions)) || NONE;
});

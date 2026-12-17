// /bunyang 메뉴 화면 — 검색엔진용 제목·설명·내용 (functions-lib/seo.js menuPage)
import { serve, menuPage } from "../functions-lib/seo.js";
export const onRequest = ctx => serve(ctx, async get => {
  const [ap, regions] = await Promise.all([get("/data/apply-now.json"), get("/data/regions.json")]);
  return menuPage("/bunyang", (ap && ap.items) || [], regions);
});

// /trend 메뉴 화면 — 검색엔진용 제목·설명·지역 링크 (functions-lib/seo.js menuPage)
import { serve, menuPage } from "../functions-lib/seo.js";
export const onRequest = ctx => serve(ctx, async get => menuPage("/trend", [], await get("/data/regions.json")));

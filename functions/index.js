// 홈 — 검색엔진이 따라갈 지역 링크를 미리 끼워 넣는다 (functions-lib/seo.js homePage)
import { serve, homePage } from "../functions-lib/seo.js";
export const onRequest = ctx => serve(ctx, async get => homePage(await get("/data/regions.json")));

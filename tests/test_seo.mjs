// 검색엔진용 미리 그린 화면(functions-lib/seo.js) 시험 — 작은 가짜 자료로
import assert from "node:assert/strict";
import { complexPage, regionPage, sidoPage, applyPage, menuPage, homePage, serve, NONE, fullName, won } from "../functions-lib/seo.js";
const R = [
  { code: "41463", sido: "경기", name: "용인기흥" }, { code: "41465", sido: "경기", name: "용인수지" },
  { code: "41390", sido: "경기", name: "시흥" }, { code: "41820", sido: "경기", name: "가평" },
  { code: "36110", sido: "세종", name: "세종" }, { code: "43111", sido: "충북", name: "청주 상당구", city: "청주", gu: "상당구", lc: 1 },
  { code: "51820", sido: "강원", name: "강원 고성군", lc: 1 }, { code: "28110", sido: "인천", name: "인천제물포구" },
];
const names = Object.fromEntries(R.map(r => [r.code, fullName(r, R)]));
assert.deepEqual(names, { 41463: "경기 용인시 기흥구", 41465: "경기 용인시 수지구", 41390: "경기 시흥시", 41820: "경기 가평군",
  36110: "세종", 43111: "충북 청주시 상당구", 51820: "강원 고성군", 28110: "인천 제물포구" });
assert.equal(won(42400), "4억 2,400만원"); assert.equal(won(70000), "7억원"); assert.equal(won(9500), "9,500만원");
const L = [
  { s: "41463-59", n: "쌍용<스윗>", d: "보라동", y: "2002", hh: 1596, t: [84], p: { a: 84, v: 42400, dt: 20261124, f: 11 }, g: 9.4, c3: 22 },
  { s: "41463-1", n: "다른단지", d: "동백동", p: { a: 59, v: 53000, dt: 20261101, f: 3 }, c3: 30 },
];
const c = complexPage("41463", "41463-59", L, R);
assert.ok(c.body.includes("쌍용&lt;스윗&gt; 실거래가</h1>"));       // 이름 속 기호는 글자로
assert.ok(c.body.includes("4억 2,400만원 · 전용 84㎡ · 11층 · 2026.11.24 계약"));
assert.ok(c.body.includes('href="/c/41463/41463-1"'));              // 같은 지역 다른 단지 링크
assert.equal(complexPage("41463", "없음", L, R), null);              // 없는 단지 → 원래 화면
assert.equal(complexPage("99999", "41463-59", L, R), null);
assert.ok(regionPage("41463", L, R).body.includes("경기 용인시 기흥구 아파트 2개 단지"));
assert.ok(sidoPage("충북", R).body.includes('href="/m/43111"'));
assert.equal(sidoPage("없는도", R), null);
const ap = applyPage({ no: "2026000611", n: "병점<복합>", g: "41463", sido: "경기", st: "청약 중", sp: "2026-12-07", rb: "2026-12-07", re: "2026-12-10", pz: "2026-12-23",
  hh: 726, mv: "203006", m: [{ ty: "84.9A", ex: 84.9, n: 10, p: 69218 }, { ty: "59A", ex: 59, n: 5, p: 50089 }], nv: [69218, 85000, 9] }, R);
assert.ok(ap.body.includes("병점&lt;복합&gt; 분양가·청약 일정</h1>"));
assert.ok(ap.body.includes("5.01억~6.92억") && ap.body.includes("19% 낮음") && ap.body.includes("12.10"));
assert.equal(applyPage(null, R), null);
const mp = menuPage("/bunyang", [{ no: "1", n: "가<나>", g: "41463", st: "청약 중" }, { no: "2", n: "끝", g: "41463", st: "분양 완료" }], R);
assert.ok(mp.body.includes("가&lt;나&gt;") && !mp.body.includes(">끝<") && mp.body.includes("1곳"));
assert.ok(menuPage("/find", [], R).body.includes("조건으로 단지 찾기")); assert.equal(menuPage("/없음", [], R), null);

// 홈·메뉴에서 모든 지역으로, 지역에서 모든 단지로 이어지는지
const hp = homePage(R); R.forEach(r => assert.ok(hp.body.includes(`href="/m/${r.code}"`)));
assert.equal(homePage(null), null);
for (const p of ["/map", "/rank", "/trend"]) assert.ok(menuPage(p, [], R).body.includes('href="/m/41463"'));
const many = Array.from({ length: 60 }, (_, i) => ({ s: `x-${i}`, n: `단지${i}`, d: "가동", ...(i % 2 ? { p: { a: 84, v: 50000, dt: 20261101, f: 3 } } : {}) }));
many.forEach(x => assert.ok(regionPage("41463", many, R).body.includes(`href="/c/41463/${x.s}"`)));
// 없는 주소는 404, 자료를 못 읽었을 때는 원래 화면 그대로 200
globalThis.HTMLRewriter ??= class { on() { return this; } transform(r) { return r; } };
const ctx = () => ({ request: new Request("https://x.dev/c/1/2"), env: { ASSETS: { fetch: async () => new Response("", { status: 500 }) } }, next: async () => new Response("<p>", { headers: { "content-type": "text/html" } }) });
assert.equal((await serve(ctx(), async () => NONE)).status, 404);
assert.equal((await serve(ctx(), async () => null)).status, 200);
assert.equal((await serve(ctx(), async get => get("/data/regions.json"))).status, 200);
console.log("검색엔진용 화면 시험 통과");
// 4층 이하(연립주택)는 아파트 자료에 안 나올 뿐이므로 '거래 없음'이라고 적지 않는다
const { rentalPage } = await import("../functions-lib/seo.js");
const descOf = (flr, sale) => {
  let d = ""; const el = { setInnerContent() {}, append() {}, setAttribute(_, v) { d = v; } };
  rentalPage("A1", [["A1", "낮은단지", "41463", 37, 127, 136, 9, flr, "200903", "", "", "", sale, "주소"]], R).rules[1][1](el); return d;
};
assert.ok(!descOf(4, "분양").includes("거래는 없") && !descOf(20, "임대").includes("거래는 없") && descOf(20, "분양").includes("아파트 매매 거래는 없"));
// 거래가 있는 연립주택은 가격까지
const h = rentalPage("A1", [["A1", "낮은단지", "41463", 37, 127, 136, 9, 4, "200903", "", "", "", "분양", "주소", 46500, 119, 20260606, null]], R).body;
assert.ok(h.includes("4억 6,500만원 · 전용 119㎡ · 2026.06.06 계약") && h.includes("연립주택"));

/* 검색엔진용 미리 그린 화면 (단지 /c/…, 지역 /m/…, 시·도 /m/s/…)
   브라우저는 원래대로 화면을 그리고, 구글·네이버는 처음 받은 HTML에서 바로 단지 이름·최근 거래값을 읽는다.
   무슨 문제가 생기든 원래 화면(index.html)을 그대로 돌려준다 — 사이트가 멈추는 일은 없게. */

export const BASE = "https://jipdojang.pages.dev";
const GUN = new Set(["가평", "양평", "연천"]);

export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const won = v => { const e = Math.floor(v / 10000), m = v % 10000; return !e ? `${m.toLocaleString("ko-KR")}만원` : m ? `${e}억 ${m.toLocaleString("ko-KR")}만원` : `${e}억원`; };
const ymd = n => { const s = String(n); return `${s.slice(0, 4)}.${s.slice(4, 6)}.${s.slice(6, 8)}`; };
const pct = g => g == null ? "" : `${g > 0 ? "+" : ""}${g}%`;

/* 지역 이름을 사람들이 검색하는 모양으로: 성남분당 → 경기 성남시 분당구, 청주 상당구 → 충북 청주시 상당구 */
export function fullName(r, regions) {
  const n = r.name, sd = r.sido;
  if (n === sd) return sd;  // 세종
  if (r.city && r.gu) return `${sd} ${r.city}시 ${r.gu}`;
  if (r.lc) return n.startsWith(sd + " ") ? n : `${sd} ${n}`;
  if (sd === "경기") {
    if (n.length > 2 && regions.filter(x => x.sido === "경기" && x.name.slice(0, 2) === n.slice(0, 2)).length > 1) return `경기 ${n.slice(0, 2)}시 ${n.slice(2)}구`;
    return `경기 ${n}${GUN.has(n) ? "군" : "시"}`;
  }
  if (sd === "인천") return `인천 ${n.replace(/^인천/, "")}`;
  return `${sd} ${n}`;
}

function head({ title, desc, url, ld }) {
  return [
    ["title", el => el.setInnerContent(title)],
    ['meta[name="description"]', el => el.setAttribute("content", desc)],
    ['meta[property="og:title"]', el => el.setAttribute("content", title)],
    ['meta[property="og:description"]', el => el.setAttribute("content", desc)],
    ['meta[property="og:url"]', el => el.setAttribute("content", url)],
    ["head", el => el.append(`<link rel="canonical" href="${esc(url)}">` + (ld ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>` : ""), { html: true })],
  ];
}
const crumbs = list => ({ "@context": "https://schema.org", "@type": "BreadcrumbList",
  itemListElement: list.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: BASE + path })) });

/* 단지 화면: 이름·위치·최근 매매/전세·1년 변동·세대수·준공 + 같은 지역 다른 단지 링크 */
export function complexPage(code, seq, list, regions) {
  const r = regions.find(x => x.code === code), c = list.find(x => x.s === seq);
  if (!r || !c) return null;
  const where = fullName(r, regions), loc = `${where}${c.d ? " " + c.d : ""}`, url = `${BASE}/c/${code}/${encodeURIComponent(seq)}`;
  const facts = [];
  if (c.p) facts.push(["최근 매매", `${won(c.p.v)} · 전용 ${c.p.a}㎡ · ${c.p.f}층 · ${ymd(c.p.dt)} 계약`]);
  if (c.jv) facts.push(["최근 전세", `${won(c.jv.v)} · ${ymd(c.jv.dt)} 계약`]);
  if (c.g != null && c.p) facts.push([`1년 전보다 (${c.p.a}㎡, 최근 3개월 중간값)`, pct(c.g)]);
  if (c.jr) facts.push(["전세가율", `${c.jr}%`]);
  if (c.hh) facts.push(["세대수", `${(+c.hh).toLocaleString("ko-KR")}세대${c.dn ? ` · ${c.dn}개 동` : ""}`]);
  if (c.y) facts.push(["준공", `${c.y}년`]);
  if (c.t && c.t.length) facts.push(["평형(전용)", c.t.map(t => `${t}㎡`).join(", ")]);
  if (c.bc) facts.push(["시공사", c.bc]);
  if (c.r) facts.push(["도로명", `${where} ${c.r}`]);
  const title = `${c.n} 실거래가 · ${where} · 집도장`;
  const desc = [`${c.n}(${loc}) 아파트 실거래가.`,
    c.p ? `최근 매매 ${won(c.p.v)}(전용 ${c.p.a}㎡, ${ymd(c.p.dt)}).` : "",
    c.jv ? `최근 전세 ${won(c.jv.v)}.` : "",
    c.hh ? `${(+c.hh).toLocaleString("ko-KR")}세대${c.y ? `, ${c.y}년 준공` : ""}.` : "",
    "국토교통부 신고 자료를 매일 갱신해요."].filter(Boolean).join(" ");
  const near = list.filter(x => x.s !== seq && x.p).sort((a, b) => (b.d === c.d) - (a.d === c.d) || (b.c3 || 0) - (a.c3 || 0)).slice(0, 12);  // 같은 동 먼저
  const body = `<div class="pv seo"><article>
<p class="seo-path"><a href="/">집도장</a> › <a href="/m/s/${encodeURIComponent(r.sido)}">${esc(r.sido)}</a> › <a href="/m/${code}">${esc(where)}</a></p>
<h1>${esc(c.n)} 실거래가</h1><p>${esc(loc)}</p>
<dl>${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
<p>평형별 거래 내역·그래프·신고가는 잠시 뒤 이 화면에 그려져요. 금액은 국토교통부 실거래가 공개 자료 기준이에요.</p>
${near.length ? `<h2>${esc(where)} 다른 단지</h2><ul>${near.map(x => `<li><a href="/c/${code}/${encodeURIComponent(x.s)}">${esc(x.n)} 실거래가</a> ${esc(won(x.p.v))}</li>`).join("")}</ul>` : ""}
</article></div>`;
  return { rules: head({ title, desc, url, ld: crumbs([["집도장", "/"], [r.sido, `/m/s/${encodeURIComponent(r.sido)}`], [where, `/m/${code}`], [c.n, `/c/${code}/${encodeURIComponent(seq)}`]]) }), body };
}

/* 매매 거래가 없는 단지 화면 /k/번호 (임대 등): K-apt 기본정보. k = rentals.json 한 줄 */
export function rentalPage(no, items, regions) {
  const k = (items || []).find(x => x[0] === no);
  if (!k) return null;
  const [, name, code, , , hh, dn, flr, ym, bc, heat, , kind, addr, pv, pa, pd] = k, r = regions.find(x => x.code === code), where = r ? fullName(r, regions) : "", url = `${BASE}/k/${no}`;
  const rent = kind === "임대" || kind === "혼합", what = pv ? "실거래가" : rent ? "임대 단지 정보" : "단지 정보";
  const facts = [["최근 매매", pv ? `${won(pv)} · 전용 ${pa}㎡ · ${String(pd).slice(0, 4)}.${String(pd).slice(4, 6)}.${String(pd).slice(6)} 계약` : ""], ["주소", addr], ["구분", pv ? "연립주택(4층 이하)" : kind], ["세대수", hh ? `${(+hh).toLocaleString("ko-KR")}세대${dn ? ` · ${dn}개 동` : ""}` : ""], ["사용승인", ym ? `${String(ym).slice(0, 4)}.${String(ym).slice(4, 6)}` : ""], ["시공사", bc], ["난방", heat]].filter(f => f[1]);
  const title = `${name} ${what} · ${where} · 집도장`;
  const desc = `${name}(${addr || where}) ${what}.${hh ? ` ${(+hh).toLocaleString("ko-KR")}세대.` : ""}${ym ? ` ${String(ym).slice(0, 4)}년 준공.` : ""}${pv ? ` 최근 매매 ${won(pv)}(전용 ${pa}㎡).` : ""}${pv || rent || (flr > 0 && flr <= 4) ? "" : " 최근 3년 안에 신고된 아파트 매매 거래는 없어요."}`;
  const body = `<div class="pv seo"><article>
<p class="seo-path"><a href="/">집도장</a>${r ? ` › <a href="/m/${code}">${esc(where)}</a>` : ""}</p>
<h1>${esc(name)}</h1><dl>${facts.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join("")}</dl>
<p>자료: 공동주택관리정보시스템(K-apt)${pv ? ", 국토교통부 실거래가" : ""}</p></article></div>`;
  return { rules: head({ title, desc, url, ld: crumbs([["집도장", "/"], ...(r ? [[where, `/m/${code}`]] : []), [name, `/k/${no}`]]) }), body };
}

/* 시·군·구 화면: 거래 많은 단지 목록(링크) */
export function regionPage(code, list, regions) {
  const r = regions.find(x => x.code === code);
  if (!r) return null;
  const where = fullName(r, regions), url = `${BASE}/m/${code}`;
  const top = list.filter(x => x.p).sort((a, b) => (b.c3 || 0) - (a.c3 || 0) || (b.hh || 0) - (a.hh || 0)).slice(0, 40);
  const rest = list.filter(x => !top.includes(x)).sort((a, b) => (a.d || "").localeCompare(b.d || "", "ko") || a.n.localeCompare(b.n, "ko"));
  const title = `${where} 아파트 실거래가·시장 흐름 · 집도장`;
  const desc = `${where} 아파트 ${list.length.toLocaleString("ko-KR")}개 단지의 매매·전세 실거래가와 신고가, 1년 변동을 단지별로 봐요. 국토교통부 신고 자료를 매일 갱신해요.`;
  const body = `<div class="pv seo"><article>
<p class="seo-path"><a href="/">집도장</a> › <a href="/m/s/${encodeURIComponent(r.sido)}">${esc(r.sido)}</a></p>
<h1>${esc(where)} 아파트 실거래가</h1><p>${esc(desc)}</p>
<h2>최근 거래가 많은 단지</h2><ul>${top.map(x => `<li><a href="/c/${code}/${encodeURIComponent(x.s)}">${esc(x.n)}</a>${x.d ? ` ${esc(x.d)}` : ""} · 최근 ${esc(won(x.p.v))} (전용 ${x.p.a}㎡)</li>`).join("")}</ul>
${rest.length ? `<h2>다른 단지</h2><p>${rest.map(x => `<a href="/c/${code}/${encodeURIComponent(x.s)}">${esc(x.n)}</a>${x.d ? ` ${esc(x.d)}` : ""}`).join(", ")}</p>` : ""}
</article></div>`;
  return { rules: head({ title, desc, url, ld: crumbs([["집도장", "/"], [r.sido, `/m/s/${encodeURIComponent(r.sido)}`], [where, `/m/${code}`]]) }), body };
}

/* 시·도 화면: 시·군·구 목록(링크) */
export function sidoPage(sd, regions) {
  const rs = regions.filter(x => x.sido === sd);
  if (!rs.length) return null;
  const url = `${BASE}/m/s/${encodeURIComponent(sd)}`;
  const title = `${sd} 아파트 실거래가·시장 흐름 · 집도장`;
  const desc = `${sd} ${rs.length}개 시·군·구 아파트 매매·전세 실거래가와 신고가, 청약 일정을 매일 갱신해요.`;
  const body = `<div class="pv seo"><article>
<p class="seo-path"><a href="/">집도장</a></p>
<h1>${esc(sd)} 아파트 실거래가</h1><p>${esc(desc)}</p>
<ul>${rs.map(x => `<li><a href="/m/${x.code}">${esc(fullName(x, regions))} 아파트 실거래가</a></li>`).join("")}</ul>
</article></div>`;
  return { rules: head({ title, desc, url, ld: crumbs([["집도장", "/"], [sd, `/m/s/${encodeURIComponent(sd)}`]]) }), body };
}

/* 시·도마다 시·군·구 링크 한 줄씩 — 검색엔진이 홈에서 지역으로, 지역에서 단지로 따라갈 수 있게 */
export function regionLinks(regions) {
  const by = new Map();
  regions.forEach(r => { if (!by.has(r.sido)) by.set(r.sido, []); by.get(r.sido).push(r); });
  return `<div class="seo-l">` + [...by].map(([sd, rs]) => `<p><a href="/m/s/${encodeURIComponent(sd)}"><b>${esc(sd)}</b></a> ${rs.map(r => `<a href="/m/${r.code}">${esc(fullName(r, regions).replace(sd + " ", ""))}</a>`).join(" ")}</p>`).join("") + `</div>`;
}
/* 홈: 제목·설명은 원래 것 그대로, 대표 주소와 지역 링크만 */
export function homePage(regions) {
  if (!regions || !regions.length) return null;
  return { rules: [["head", el => el.append(`<link rel="canonical" href="${BASE}/">`, { html: true })]],
    body: `<div class="seo"><h1>전국 아파트 실거래가</h1>${regionLinks(regions)}</div>` };
}

/* 청약 공고 화면: 일정·분양가·세대수·주택형 표 (data/a/{번호}.json) */
const md = d => d ? `${+d.slice(5, 7)}.${+d.slice(8, 10)}` : "";
const wonS = v => v >= 10000 ? `${(v / 10000).toFixed(2).replace(/0$/, "").replace(/\.0$/, "")}억` : `${v.toLocaleString("ko-KR")}만`;
export function applyPage(x, regions) {
  if (!x || !x.no) return null;
  const r = regions.find(y => y.code === x.g), where = r ? fullName(r, regions) : (x.sido || ""), url = `${BASE}/a/${encodeURIComponent(x.no)}`;
  const ps = (x.m || []).map(m => m.p).filter(Boolean), range = ps.length ? (Math.min(...ps) === Math.max(...ps) ? wonS(ps[0]) : `${wonS(Math.min(...ps))}~${wonS(Math.max(...ps))}`) : "";
  const steps = [["특별공급", x.sp, x.sp], ["청약 접수", x.rb || x.sp, x.re], ["당첨자 발표", x.pz, x.pz], ["계약", x.cb, x.ce]].filter(z => z[1]);
  const span = z => `${z[1].replace(/-/g, ".")}${z[2] && z[2] !== z[1] ? " ~ " + z[2].replace(/-/g, ".") : ""}`;
  const nv = x.nv ? (() => { const d = (x.nv[0] / x.nv[1] - 1) * 100; return Math.abs(d) < 3 ? "주변 새 아파트 시세와 비슷" : `주변 새 아파트보다 ${Math.abs(d).toFixed(0)}% ${d < 0 ? "낮음" : "높음"}`; })() : "";
  const mv = x.mv ? `${x.mv.slice(0, 4)}.${x.mv.slice(4, 6)}` : "";
  const title = `${x.n} 분양가·청약 일정 · 집도장`;
  const desc = [`${x.n}(${where}) ${x.st}.`, steps.length ? steps.map(z => `${z[0]} ${md(z[1])}${z[2] && z[2] !== z[1] ? "~" + md(z[2]) : ""}`).join(", ") + "." : "",
    range ? `분양가 ${range}.` : "", nv ? `84㎡ ${nv}.` : "", x.hh ? `${x.hh.toLocaleString("ko-KR")}세대${mv ? `, ${mv} 입주 예정` : ""}.` : ""].filter(Boolean).join(" ");
  const facts = [["지금 단계", x.st], ...steps.map(z => [z[0], span(z)]), ["분양가", range], ["84㎡ 분양가 비교", nv], ["공급 세대", x.hh ? `${x.hh.toLocaleString("ko-KR")}세대` : ""],
    ["입주 예정", mv], ["시공", x.bc], ["시행", x.by], ["위치", x.a]].filter(f => f[1]);
  const rows = (x.m || []).filter(m => m.ty).slice(0, 30);
  const body = `<div class="pv seo"><article>
<p class="seo-path"><a href="/">집도장</a> › <a href="/bunyang">청약</a>${r ? ` › <a href="/m/${r.code}">${esc(where)}</a>` : ""}</p>
<h1>${esc(x.n)} 분양가·청약 일정</h1><p>${esc(where)}</p>
<dl>${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
${rows.length ? `<h2>주택형별 분양가</h2><ul>${rows.map(m => `<li>${esc(m.ty)} · 전용 ${m.ex}㎡${m.n ? ` · ${m.n}세대` : ""}${m.p ? ` · 최고 ${esc(wonS(m.p))}` : ""}</li>`).join("")}</ul>` : ""}
<p>자료: 한국부동산원 청약홈 모집공고. 자격과 일정은 꼭 모집공고문에서 확인해 주세요. 달력·경쟁률·주변 시세 비교는 잠시 뒤 이 화면에 그려져요.</p>
</article></div>`;
  return { rules: head({ title, desc, url, ld: crumbs([["집도장", "/"], ["청약", "/bunyang"], [x.n, `/a/${encodeURIComponent(x.no)}`]]) }), body };
}

/* Cloudflare 쪽: 원래 화면을 받아 위 내용을 끼워 넣는다 */
async function getJSON(env, req, path) {
  const res = await env.ASSETS.fetch(new URL(path, req.url));
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(path + " " + res.status);
  if ((res.headers.get("content-type") || "").includes("text/html")) return null;  // 없는 자료는 첫 화면이 대신 온다
  return res.json();
}
/* 메뉴 화면(/bunyang 청약, /ipju 입주, /find 단지 찾기): 제목·설명 + 지금 진행 중인 공고 이름 몇 개 (검색엔진이 화면 내용을 알 수 있게) */
export function menuPage(path, items, regions) {
  const by = Object.fromEntries((regions || []).map(r => [r.code, r]));
  const now = (items || []).filter(x => x.st !== "분양 완료");
  const li = L => `<ul>${L.slice(0, 20).map(x => `<li><a href="/a/${encodeURIComponent(x.no)}">${esc(x.n)}</a> · ${esc(by[x.g] ? fullName(by[x.g], regions) : x.sido || "")} · ${esc(x.st)}</li>`).join("")}</ul>`;
  const P = {
    "/bunyang": ["청약 달력·일정·결과 · 집도장", `전국 아파트 청약 접수·당첨자 발표·계약 일정을 달력으로, 청약 결과(1순위 마감·미달)와 경쟁률, 분양가·평당가, 주변 새 아파트 대비 분양가까지 한눈에. 지금 청약·계약 ${now.length}곳.`,
      `<h1>청약 달력·일정</h1><p>지금 청약·계약 진행 중인 곳 ${now.length}곳</p>${li(now.filter(x => ["청약 예정", "청약 중"].includes(x.st)).concat(now.filter(x => !["청약 예정", "청약 중"].includes(x.st))))}`],
    "/ipju": ["입주 예정 아파트 · 집도장", "달을 골라 전국 입주 예정 아파트의 분양가·평당가·분양권 실거래와 동네 전세 흐름을 확인하세요.", "<h1>입주 예정 아파트</h1><p>모집공고에 적힌 입주 예정 달 기준</p>"],
    "/find": ["조건으로 단지 찾기 · 집도장", "예산(매매·전세)·평형·지역·준공 연도로 최근 1년 실거래 중간값에 맞는 아파트 단지를 찾고, 같은 동네 비슷한 연식 단지보다 싼지 비교하세요.", "<h1>조건으로 단지 찾기</h1><p>예산·평형·지역·준공으로 맞는 단지를 최근 1년 실거래 중간값 기준으로 보여드려요.</p>"],
    "/map": ["아파트 실거래가 지도 · 집도장", "전국 아파트 매매·전세 실거래가와 평당가, 분양·임대 단지를 지도에서 한눈에 보세요. 면적·세대수·준공·가격으로 골라 볼 수 있어요.", `<h1>아파트 실거래가 지도</h1>${regionLinks(regions || [])}`],
    "/rank": ["아파트값 순위 · 집도장", "같은 단지·같은 평형끼리 비교한 전국 시·도, 시·군·구 아파트값 상승률 순위를 주간·월간·분기·반기로 보세요.", `<h1>아파트값 순위</h1>${regionLinks(regions || [])}`],
    "/trend": ["아파트 시장 흐름 · 집도장", "시·도와 시·군·구별 84㎡ 거래가 흐름, 거래량, 상승거래 비중을 월별로 보세요.", `<h1>아파트 시장 흐름</h1>${regionLinks(regions || [])}`],
  }[path];
  if (!P) return null;
  const [title, desc, body] = P;
  return { rules: head({ title, desc, url: BASE + path, ld: crumbs([["집도장", "/"], [title.split(" · ")[0], path]]) }), body: `<div class="seo">${body}</div>` };
}

export const NONE = Symbol("없는 주소");  // 이걸 돌려주면 화면은 그대로 두고 '없는 주소(404)'로 답한다
export async function serve(ctx, build) {
  const page = await ctx.next();
  if (ctx.request.method !== "GET" || !(page.headers.get("content-type") || "").includes("text/html")) return page;
  let out;
  try { out = await build((p) => getJSON(ctx.env, ctx.request, p)); } catch (e) { out = null; }
  const none = out === NONE;
  const res = out && !none ? (() => {
    let rw = new HTMLRewriter();
    for (const [sel, fn] of out.rules) rw = rw.on(sel, { element: fn });
    rw = rw.on("#pv", { element: el => el.setInnerContent(out.body, { html: true }) });
    return rw.transform(page);
  })() : page;
  const h = new Headers(res.headers);
  h.set("X-Robots-Tag", "noai, noimageai");  // _headers 파일은 이 경로에 안 붙어서 여기서 직접
  return new Response(res.body, { status: none ? 404 : res.status, headers: h });
}

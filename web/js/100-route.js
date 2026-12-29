async function boot() {
  try {
    [regions, meta] = await Promise.all([getJSON("data/regions.json"), getJSON("data/meta.json")]);
    regions.forEach(r => (byCode[r.code] = r)); setSidos(regions);
    // 맨 위 날짜 = 자료가 마지막으로 바뀐 날(국토부 공개일). 계약일 기준은 마우스를 올리면·출처 줄에
    getDays().then(D => { const k = Object.keys(D).sort().pop(), a = $("#asof");
      a.textContent = k ? `${+k.slice(5, 7)}.${+k.slice(8)} 업데이트` : `${ymd(meta.asof)} 계약분까지`;
      a.title = `국토교통부 공개 자료 · ${ymd(meta.asof)} 계약분까지 반영 · 매일 아침 갱신`; });
    route(); if (favs().length) favNews().then(favDot);
  } catch (e) { fail(); }
  if (!document.body.classList.contains("wide")) startMap();
}
/* 주소: 예전 #/ 방식 대신 깔끔한 경로(/map, /c/…)를 쓴다. 안에서는 "#/…" 모양 문자열을 그대로 쓰고 여기서 바꾼다 */
const here = () => "#" + (location.pathname || "/");
const toPath = h => (String(h).replace(/^#/, "") || "/");
function nav(h, replace) { const p = toPath(h); if (p === location.pathname) { if (!replace) route(); return; } history[replace ? "replaceState" : "pushState"](null, "", p); route(); }
if (location.hash.startsWith("#/")) history.replaceState(null, "", toPath(location.hash));  // 예전 주소로 들어와도 새 주소로
document.addEventListener("click", e => {  // 사이트 안 링크는 새로고침 없이 화면만 바꾼다
  const a = e.target.closest("a[href]"); if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target) return;
  const h = a.getAttribute("href"); if (!h || !(h.startsWith("#/") || (h.startsWith("/") && !h.startsWith("//")))) return;
  if (/^\/(data|og\.png|favicon|apple-touch|robots|sitemap)/.test(h)) return;
  e.preventDefault(); nav(h);
});
const fixHrefs = root => root.querySelectorAll('a[href^="#/"]').forEach(a => a.setAttribute("href", toPath(a.getAttribute("href"))));  // 새 탭으로 열어도 깔끔한 주소
new MutationObserver(ms => { for (const m of ms) if (m.type === "attributes" ? m.target.getAttribute("href")?.startsWith("#/") : m.addedNodes.length) { fixHrefs(document.body); break; } })
  .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["href"] });
let mode = "deal"; const navStack = [];
const backBtn = up => `<button class="back" data-up="${up}" aria-label="뒤로"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>`;
document.addEventListener("click", e => { const b = e.target.closest(".back"); if (!b) return;
  if (navStack.length > 1) history.back(); else nav(b.dataset.up); });
function setMode(m) {
  $("#mtool").querySelectorAll("button[data-m]").forEach(b => b.classList.toggle("on", b.dataset.m === m));
  $("#mpk").classList.toggle("off", m !== "deal");  // 매매·전세 바꾸기는 실거래 탭에서만
  if (m === mode) return; mode = m; drawMap();
}
$("#mtool").querySelectorAll("button[data-m]").forEach(b => b.onclick = () => setMode(b.dataset.m));
/* 지도 조건(면적·세대수·준공): 지도 표시와 왼쪽 단지 목록에 같이 적용 */
const mf = { a: "", h: 0, y: 0, p: "" }; let listRerender = null, bndOn = true;
/* 매매가 ↔ 전세가: 지도 숫자·색 단계·가격대 조건·왼쪽 목록이 같이 바뀐다(기기에 기억) */
let pk = "s"; try { pk = { j: "j", p: "p" }[localStorage.getItem("mpk")] || "s"; } catch (e) {}
/* 평당가 보기: 사이트 다른 화면과 같은 기준 — 거래가 ÷ 전용면적(평), 만원 */
const ppaOf = (v, a) => v && a ? v * 3.3058 / a : null;
const ppaS = v => `${Math.round(v).toLocaleString()}만`;
const jCut = () => (+meta.asof || 0) - 10000;  // 전세는 최근 1년 안 거래만 시세로 쓴다
const cJv = c => c.jv && c.jv.dt >= jCut() ? c.jv.v : null;
const cxOk = c => (pk !== "j" || c[14] || !mf.p) && mfOk(c[6], c[8], c[10], (pk === "j" ? c[14] : c[5]) || undefined);
function setPk(k) { pk = k; try { localStorage.setItem("mpk", k); } catch (e) {}
  $("#mpk").querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.k === k)); drawMap(); if (listRerender) listRerender(); }
$("#mpk").querySelectorAll("button").forEach(b => { b.classList.toggle("on", b.dataset.k === pk); b.onclick = () => { if (b.dataset.k !== pk) setPk(b.dataset.k); }; });
const nowYear = () => +String(meta.asof || "").slice(0, 4) || new Date().getFullYear();
const mfOk = (area, hh, y, pr) => (pr === undefined || inBand(pr, mf.p)) && (!mf.a || (mf.a === "s" ? area <= 60 : mf.a === "m" ? area > 60 && area <= 85 : area > 85)) && (!mf.h || (hh || 0) >= mf.h) &&
  (!mf.y || (y ? (mf.y > 0 ? nowYear() - y <= mf.y : nowYear() - y > -mf.y) : false));
$("#mfil").querySelectorAll("select").forEach(sl => sl.onchange = () => { mf[sl.dataset.k] = sl.dataset.k === "a" || sl.dataset.k === "p" ? sl.value : +sl.value; sl.classList.toggle("on", !!mf[sl.dataset.k]); drawMap(); if (listRerender) listRerender(); });
document.querySelectorAll(".mzoom button").forEach(b => b.onclick = () => { if (map) map.setLevel(Math.max(1, Math.min(14, map.getLevel() + +b.dataset.z)), { animate: true }); });
$("#pfold").onclick = () => { const f = document.body.classList.toggle("folded"); $("#pfold").textContent = f ? "›" : "‹"; $("#pfold").title = f ? "목록 펼치기" : "목록 접기";
  setTimeout(() => { if (map) { const c = map.getCenter(); map.relayout(); map.setCenter(c); } }, 260); };
$("#mtool").querySelector("button[data-b]").onclick = e => { bndOn = !bndOn; e.currentTarget.classList.toggle("on", bndOn); shapes.forEach(g => g.setMap(bndOn ? map : null)); };
/* 지도(카카오 지도·지역 요약 map.json 약 60KB)는 지도 화면을 처음 열 때 불러온다 — 홈·분양 목록은 지도 없이 가볍게 */
let mapStarted = false;
const startMap = () => { if (!mapStarted) { mapStarted = true; initMap(); } };
function setLayout(tab, wide) {
  if (!wide) startMap();
  document.querySelectorAll("#ttabs a,#bnav a").forEach(a => a.classList.toggle("on", a.dataset.t === tab));
  const was = document.body.classList.contains("wide");
  document.body.classList.toggle("wide", wide);
  if (was && !wide && map) setTimeout(() => { map.relayout(); drawMap(); }, 0);
}
/* 대표 주소: 화면마다 자기 주소를 대표로 (예전엔 모든 화면이 홈을 대표로 가리켜 구글이 홈 말고는 색인하지 않았음).
   단지 화면은 평형 칸(/84)을 떼어 한 단지 = 한 주소 */
function setCanon() {
  let c = document.querySelector('link[rel="canonical"]');
  if (!c) { c = document.createElement("link"); c.rel = "canonical"; document.head.appendChild(c); }
  const p = location.pathname.replace(/^(\/c\/[^/]+\/[^/]+)\/.*$/, "$1");
  c.href = "https://jipdojang.pages.dev" + p;
  document.querySelector("#noidx")?.remove();
}
const noIndex = () => { if (!$("#noidx")) document.head.insertAdjacentHTML("beforeend", `<meta id="noidx" name="robots" content="noindex">`); };  // 없는 주소는 검색에 넣지 않게
function route() {
  clearObs(); listRerender = null; setCanon();
  { const n0 = showN; clearTimeout(route.sk); route.sk = setTimeout(() => { if (showN === n0) pv.innerHTML = `<div class="pv">${SKEL}</div>`; }, 180); }  // 자료 받는 동안 빈 화면 대신 뼈대
  const fromFollow = followReplace;
  if (followReplace) { followReplace = false; navStack[Math.max(0, navStack.length - 1)] = here(); }  // 지도 따라가기: 뒤로 기록을 늘리지 않음
  else if (navStack.length > 1 && navStack[navStack.length - 2] === here()) navStack.pop(); else if (navStack[navStack.length - 1] !== here()) navStack.push(here());
  const h = here().replace(/^#\/?/, "").split("/");
  const H = h[0];
  setLayout(H === "" || H === "trend" || H === "m" || H === "hi" ? "home" : H === "bunyang" || H === "a" ? "bun" : H === "ipju" ? "ipju" : "map", H === "" || H === "trend" || H === "bunyang" || H === "ipju" || H === "m" || H === "hi");
  if (H === "bunyang" || H === "ipju" || H === "a" || (H === "p" && h[4] === "bun") || (H === "map" && h[1] === "bun")) setMode("bun");
  else if (H === "map" && h[1] === "rent") setMode("rent");
  else if ((H === "c" && !keepRent) || H === "s" || H === "p") setMode("deal");
  keepRent = false;
  if (H === "fav") { setLayout("fav", true); viewFav(); return; }
  if (H === "find") { setLayout("find", true); viewFind(); return; }
  if (H === "vs") { setLayout("vs", true); viewVs(h.length > 1 ? h[1] : ""); return; }
  if (H === "rank") { setLayout("rank", true); if (h[1] === "ud") viewUD(h[2] || "", h[3] || ""); else viewRank(h[1] || "w", h[2] || "", h[3] || ""); if (mobile()) setSnap("half"); return; }
  if (H === "trend") { if (h[1] && GROUPS.some(g => g[0] === h[1])) trGroup = h[1]; viewTrend(); if (mobile()) setSnap("half"); return; }
  if (H === "hi") { setLayout("home", true); viewHighs(h[1] || "", h[2] === "s" ? "" : h[2] || "", h[2] === "s" ? decodeURIComponent(h[3] || "") : ""); return; }
  if (H === "m" && h[1] === "s" && SIDO.includes(decodeURIComponent(h[2] || ""))) { viewSido(decodeURIComponent(h[2])); return; }
  if (H === "m" && isLocal(h[1])) { nav(`#/map/r/${h[1]}${h[2] ? "/" + h[2] : ""}`, 1); return; }
  if (H === "m" && byCode[h[1]]) { viewScope(h[1], decodeURIComponent(h[2] || "")); return; }
  if (H === "map") { viewMapHome(h.slice(1).map(decodeURIComponent)); if (mobile() && !fromFollow) setSnap("half"); return; }
  if (h[0] !== "p" && placePin) { placePin = null; drawMap(); }
  if (scope && !(H === "map" && h[1] === "r")) setScope(null);
  if (H !== "a" && apFocus) { apFocus = ""; drawMap(); }
  if (H !== "k" && rentFocus) { rentFocus = ""; drawMap(); }
  if (h[0] === "p" && h[1]) { viewPlace(+h[1], +h[2], decodeURIComponent(h[3] || "")); if (mobile()) setSnap("half"); return; }
  if (h[0] === "r" && byCode[h[1]]) { nav(`#/map/r/${h[1]}`, 1); return; }  // 예전 지역 주소 → 지도 탭 단지 비교
  if (h[0] === "a" && h[1]) { viewApply(h[1]); if (mobile()) setSnap("full"); return; }
  if (h[0] === "bunyang") { viewBunyang(); if (mobile()) setSnap("half"); return; }
  if (h[0] === "ipju") { viewIpju(); if (mobile()) setSnap("half"); return; }
  if (h[0] === "k" && h[1]) { viewRental(h[1], h[2]); if (mobile()) setSnap("half"); return; }
  if ((h[0] === "c" || h[0] === "s") && byCode[h[1]]) { viewComplex(h[1], decodeURIComponent(h[2] || ""), h[3], h[0]); if (mobile()) setSnap("full"); return; }
  if (H === "") { viewHome(); if (mobile()) setSnap("half"); return; }
  setLayout("", true); viewNotFound();
}
addEventListener("popstate", route);
addEventListener("hashchange", () => { if (location.hash.startsWith("#/")) { history.replaceState(null, "", toPath(location.hash)); route(); } });  // 옛 #/ 주소 링크를 눌러도
function viewNotFound() {
  document.title = "페이지를 찾을 수 없어요 · 집도장"; noIndex();
  show(`<div class="nf"><span class="mark nf-m">집</span><h1>페이지를 찾을 수 없어요</h1><p>주소가 바뀌었거나 없어진 페이지예요.<br>단지 이름으로 다시 찾아보세요.</p>
    <div class="nf-b"><a class="btn" href="/">홈으로</a><a class="btn ghost" href="/map">지도에서 찾기</a></div></div>`);
}


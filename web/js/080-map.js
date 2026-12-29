/* 카카오 지도 (지금은 핀 없이 배경으로만) */
let map = null;
let kakaoP = null;  // 카카오 지도 도구는 한 번만 받는다 (지도 화면 + 검색창의 역·학교·주소 찾기가 같이 씀)
const kakaoSdk = () => kakaoP || (kakaoP = new Promise((ok, no) => {
  const s = document.createElement("script");
  s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${KAKAO_KEY}&autoload=false&libraries=services`;
  s.onload = () => { try { kakao.maps.load(ok); } catch (e) { no(e); } };
  s.onerror = no;
  document.head.appendChild(s);
}));
function initMap() {
  kakaoSdk().then(() => { try { {
    map = new kakao.maps.Map($("#mapc"), { center: new kakao.maps.LatLng(37.42, 127.0), level: 10 });
    map.setMaxLevel(12);
    addEventListener("resize", () => map && map.relayout());
    $(".mapnote").remove();
    getJSON("data/map.json").then(d => { mapData = { ...d, cx: [], rx: [] }; mapReadyRes(); kakao.maps.event.addListener(map, "idle", drawMap); kakao.maps.event.addListener(map, "dragend", () => setTimeout(followMap, 50)); drawMap(); if (pendingFocus) focusMap(...pendingFocus); else if (pendingApply) focusApply(pendingApply); else if (pendingPan) { panTo(...pendingPan); pendingPan = null; } else if (here().startsWith("#/map/r/")) route(); }).catch(() => {});
  } } catch (e) { mapFail(); } }, mapFail);
}
function mapFail() {
  const n = $(".mapnote"); if (n) n.innerHTML = `<span class="dot"><svg viewBox="0 0 24 24" fill="none" stroke-width="1.75"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16v.5"/></svg></span><span><b>지도를 불러오지 못했어요</b>잠시 뒤 새로고침해 주세요. ${mobile() ? "아래" : "왼쪽"} 목록은 그대로 쓸 수 있어요.</span>`;
}
/* 지도 위 가격: 멀리서는 시·군·구, 가까이서는 동, 더 가까이서는 단지 */
let mapData = null, mapOv = [], pendingFocus = null, focusSeq = "", focusPx = null;  // focusPx: 단지 화면에서 고른 평형의 가격(지도 표시를 같게)
function mapTag(html, lat, lng, onClick, cls) {
  const el = document.createElement("div"); el.className = "mk " + (cls || ""); el.innerHTML = html;
  el.onclick = e => { e.stopPropagation(); onClick(); };
  const ov = new kakao.maps.CustomOverlay({ position: new kakao.maps.LatLng(lat, lng), content: el, yAnchor: 1.15, clickable: true, zIndex: /\bon\b/.test(cls || "") ? 10 : /\bpre\b/.test(cls || "") || /rentk/.test(cls || "") ? 3 : /\bsub\b/.test(cls || "") ? 6 : /\bhi\b/.test(cls || "") ? 4 : /\bap\b/.test(cls || "") ? 1 : /nh/.test(html) ? 3 : 2 });
  ov.setMap(map); mapOv.push(ov); return el;
}
let heat = null;  // 84㎡ 시세 순위 → 색 단계(넓게 볼 때 비싼 곳이 진하게)
const HEAT = ["#EEF0F2", "#C9CDD3", "#8B929B", "#4B525B", "#22252A"];  // 홈과 같은 먹색 단계(비쌀수록 진하게)
function heatOf(kind, p) {
  const j = pk === "j" ? 1 : pk === "p" ? 2 : 0;  // 매매/전세/평당가 따로 단계를 잡는다
  if (!heat) heat = {}; if (!heat[pk]) { const q = a => { const v = a.filter(Boolean).sort((x, y) => x - y); return [.2, .4, .6, .8].map(t => v[Math.floor(v.length * t)]); };
    heat[pk] = { rg: q(Object.values(mapData.rg).map(x => x[3 + j])), dg: q(mapData.dg.map(x => x[5 + j])) }; }
  if (!p) return 0; const t = heat[pk][kind]; let i = 0; while (i < 4 && p > t[i]) i++; return i;  // 0·1단계는 밝아서 글자를 먹색으로
}
/* 단지 자료는 가까이 볼 때, 화면에 걸치는 시·군·구 것만 받는다 (data/mc/시군구.json: cx 실거래 단지 · rt 거래 없는 단지 · ap 입주 전 분양) */
const mcGot = {}, mcWait = {};  // 시·군·구 → 받은 자료 / 받는 중인 약속
const mcIn = (s, w, n, e) => Object.entries(mapData.bb).filter(([, b]) => b[0] <= n && b[2] >= s && b[1] <= e && b[3] >= w).map(([k]) => k);
const mcLoad = c => mcWait[c] ||= getJSON(`data/mc/${c}.json`).then(d => { mcGot[c] = d; addAp(d.ap);
  // 받은 순서와 상관없이 늘 같은 차례로 (겹칠 때 어느 단지를 먼저 보일지가 달라지지 않게)
  const G = regions.map(r => mcGot[r.code]).filter(Boolean);
  mapData.cx = G.flatMap(x => x.cx); if (!rentFull) rentals = G.flatMap(x => x.rt);
}).catch(() => {}).finally(() => { delete mcWait[c]; });
async function needMc(codes) {  // 다 받을 때까지 기다린다(이미 받는 중인 것도). 새로 받은 게 있으면 true
  const L = codes.filter(c => mapData.bb[c] && !mcGot[c]); if (!L.length) return false;
  await Promise.all(L.map(mcLoad)); return L.some(c => mcGot[c]);
}
let rentFull = null;  // 임대 탭·임대 단지 화면은 전국 임대 목록이 필요하다
const fullRentals = () => rentFull || (rentFull = getJSON("data/rentals.json").then(d => { rentals = d.items || []; if (mapData) mapData.rx = d.cx || []; else mapReady.then(() => { mapData.rx = d.cx || []; }); }).catch(() => { rentFull = null; }));
function drawMap() {
  if (!map || !mapData) return;
  mapOv.forEach(o => o.setMap(null)); mapOv = [];
  const lv = map.getLevel(), b = map.getBounds(), sw = b.getSouthWest(), ne = b.getNorthEast();
  const inB = (la, lo) => la >= sw.getLat() && la <= ne.getLat() && lo >= sw.getLng() && lo <= ne.getLng();
  const short = v => v >= 10000 ? (v / 10000).toFixed(v >= 100000 ? 0 : 1).replace(/\.0$/, "") + "억" : Math.round(v / 1000) / 10 + "천";
  const bun = mode === "bun", rentM = mode === "rent", tradeOff = bun || rentM;  // 분양·임대 탭에선 매매 표시 없음
  const heatTag = (name, p, n, la, lo, kind, go, extra) => { const i = heatOf(kind, p);
    const el = mapTag(`<b>${esc(name)}</b><span>${p ? (pk === "p" ? ppaS(p) : short(p)) : n + "곳"}</span>`, la, lo, go, `${kind} ${i <= 1 ? "lt" : ""} ${extra || ""}`); el.style.background = HEAT[i]; el.style.setProperty("--tip", HEAT[i]); };
  if (bun && !apFull) setTimeout(locateApply, 0);
  if (rentM && !rentFull) fullRentals().then(() => { if (rentFull) drawMap(); });
  if (!tradeOff && (lv < 7 || (scope && scope.dong))) needMc([...new Set([...(lv < 7 ? mcIn(sw.getLat() - .02, sw.getLng() - .025, ne.getLat() + .02, ne.getLng() + .025) : []), ...(scope && scope.dong ? [scope.code] : [])])]).then(ok => { if (ok) drawMap(); });
  // 넓게 볼 때(레벨 11 이상)는 시·도 하나씩 → 10 이하로 확대해야 시·군·구 (전국 같은 기준)
  const sdWide = () => lv >= 11;
  if (lv >= 11 && !tradeOff && mapData.sd) {
    Object.entries(mapData.sd).forEach(([sd, [la, lo, n, p0, j0, q0]]) => { if (!sdWide(sd)) return; const c = sidoC(sd), y = c ? c[0] : la, x = c ? c[1] : lo; if (!inB(y, x)) return;
      heatTag(sd, pk === "j" ? j0 : pk === "p" ? q0 : p0, n, y, x, "rg", () => { nav(`#/map/s/${encodeURIComponent(sd)}`); }); });
  }
  if (lv >= 12 && !tradeOff && mapData.sd) {
  } else if (lv >= 9) {
    const cnt = {}; if (bun && applyData) applyData.forEach(x => { if (apSub(x) && !x.rent && isLead(x)) cnt[x.g] = (cnt[x.g] || 0) + 1; });
    if (rentM) { rentals.forEach(k => { if (isRentK(k)) cnt[k[2]] = (cnt[k[2]] || 0) + 1; }); mapData.rx.forEach(c => { if (c[12]) cnt[c[3]] = (cnt[c[3]] || 0) + 1; }); }
    const roomR = roomer(lv);  // 겹치면 단지 많은 곳만 남긴다 (지방 군·광역시 구가 촘촘히 겹치지 않게)
    Object.entries(mapData.rg).sort((a, b) => b[1][2] - a[1][2]).forEach(([code, [la, lo, n, p0, j0, q0]]) => { const r = byCode[code], p = pk === "j" ? j0 : pk === "p" ? q0 : p0; if (!r || !inB(la, lo)) return;
      if (!tradeOff && sdWide(r.sido)) return;
      if (!tradeOff && !roomR(la, lo, 74, 40)) return;
      if (bun || rentM) { if (cnt[code]) mapTag(`<b>${esc(r.name)}</b><span>${rentM ? "임대" : "청약"} ${cnt[code]}곳</span>`, la, lo, () => { map.setLevel(rentM ? 6 : 7); map.panTo(new kakao.maps.LatLng(la, lo)); }, rentM ? "rg rnt" : "rg ap"); return; }
      heatTag(r.name, p, n, la, lo, "rg", () => { nav(`#/map/r/${code}`); }); });
  } else if (lv >= 7) {
    mapData.dg.forEach(([code, dong, la, lo, n, p0, j0, q0]) => { const p = pk === "j" ? j0 : pk === "p" ? q0 : p0; if (!inB(la, lo) || (scope && scope.dong && (code !== scope.code || dong !== scope.dong))) return;
      if (!tradeOff) heatTag(dong, p, n, la, lo, "dg", () => { nav(`#/map/r/${code}/${encodeURIComponent(dong)}`); }); });
  }
  if (lv <= 8) setTimeout(locateApply, 0);
  // 청약 예정·청약 중 = 큰 표시(넓게 봐도), 그 밖의 입주 전 단지 = 작은 표시(가까이 볼 때만; 분양 탭에선 조금 더 넓게)
  const room = lv < 7 && !tradeOff ? roomer(lv) : () => true;  // 분양 표시가 먼저 자리를 잡고, 매매 단지는 남은 자리에
  // 같은 단지의 공고가 여러 개면(본 공고 + 무순위·임의공급 2차·3차 …) 지도에는 하나만: 지금 청약 중·예정인 것 → 본 공고 → 최근 공고 순으로 고른다
  const apKey = (x, la, lo) => la.toFixed(4) + "," + lo.toFixed(4) + "|" + cleanN(x.n.replace(/\(.*$/, "")).replace(/\s+/g, ""), apDrawn = new Set();  // 같은 자리·같은 이름(블록이 다르면 자리가 달라 따로)
  const apRank = m => [m.x.no === apFocus ? 0 : 1, apGroup(m.x).some(apSub) ? 0 : 1, m.x.rm ? 1 : 0];
  const apOrd = apMarks.slice().sort((a, b) => { const A = apRank(a), B = apRank(b); return A[0] - B[0] || A[1] - B[1] || A[2] - B[2] || (b.x.pb || "").localeCompare(a.x.pb || ""); });
  if (lv <= 8) apOrd.forEach(({ x, la, lo, approx }) => { if (!inB(la, lo) || !isLead(x)) return;  // 묶인 공고는 대표 하나만
    if (apDrawn.has(apKey(x, la, lo))) return;
    const grp = apGroup(x), foc = grp.some(y => y.no === apFocus);
    if (!foc && (rentM ? !x.rent : !!x.rent)) return;  // 민간임대 공고는 임대 탭에서만
    const sub = grp.some(apSub) || foc; if (!sub && (lv > (tradeOff ? 8 : 6) || !grp.some(apLive))) return;
    apDrawn.add(apKey(x, la, lo));
    const lo1 = apSame(x).flatMap(y => y.m || []).map(m => m.p).filter(Boolean), [tag, cls] = subTag(x);
    if (!sub) room(la, lo, 120, 40, true);
    if (!sub) return mapTag(`<span class="sd past">${tag}</span><b>${esc(cleanN(x.n.replace(/\(.*$/, "")))}</b>${lo1.length ? `<span class="sp">분양가 ${short(Math.min(...lo1))}~</span>` : ""}`, la, lo, () => { nav(`#/a/${x.no}`); }, "sub pre");
    room(la, lo, 130, 50, true);
    mapTag(`<span class="sd ${cls}">${tag}</span><b>${esc(cleanN(x.n.replace(/\(.*$/, "")))}</b><span class="sp">${lo1.length ? short(Math.min(...lo1)) + "~ · " : ""}${esc(x.ch === "민간참여" ? "공공" : x.ch || "")}${approx ? " · 대략 위치" : ""}</span>`, la, lo, () => { nav(`#/a/${x.no}`); }, `sub ${foc ? "on" : bun ? "hi" : ""}`); });
  if (placePin) mapTag(esc(placePin[2]), placePin[0], placePin[1], () => {}, "pin hi");
  if (rentM && lv <= 8) rentals.forEach(k => {  // 임대 탭: 임대·혼합 단지
    if (!isRentK(k) && k[0] !== rentFocus) return;  // 임대 단지: 매매가 없으니 가격 대신 '임대'와 세대수·준공
    if (!inB(k[3], k[4]) && k[0] !== rentFocus) return;
    if (scope && scope.dong && k[2] !== scope.code) return;
    const y = +k[8].slice(0, 4) || null; if (!mfOk(84, k[5], y) && k[0] !== rentFocus) return;
    if (!isRentK(k)) return;  // 거래 없는 분양 단지는 아래 실거래 표시에서
    mapTag(`<span class="sd">${k[12] === "혼합" ? "임대·분양" : "임대"}</span><b>${esc(k[1])}</b><span class="sp">${k[5] ? k[5].toLocaleString() + "세대" : ""}${y ? ` · ${y}년` : ""}</span>`, k[3], k[4],
      () => { nav(`#/k/${k[0]}`); }, `sub rentk ${k[0] === rentFocus ? "on" : ""}`); });
  if (rentM && lv <= 8) mapData.rx.forEach(c => {  // 실거래도 있는 임대·혼합 단지(분양분 매매 + 임대분)
    if (!c[12] || !inB(c[0], c[1]) || (scope && scope.dong && (c[3] !== scope.code || c[9] !== scope.dong)) || !mfOk(c[6], c[8], c[10])) return;
    mapTag(`<span class="sd">${c[12] === "혼합" ? "임대·분양" : "임대"}</span><b>${esc(c[2])}</b><span class="sp">${c[8] ? c[8].toLocaleString() + "세대" : ""}${c[10] ? ` · ${c[10]}년` : ""}</span>`, c[0], c[1],
      () => { keepRent = true; nav(`#/c/${c[3]}/${encodeURIComponent(c[4])}`); }, `sub rentk ${c[4] === focusSeq ? "on" : ""}`); });
  if (lv < 7 && !tradeOff) {  // 분양·임대 탭에서는 매매 표시를 아예 숨긴다
    const jn = pk === "j", vis = mapData.cx.filter(c => inB(c[0], c[1]) && (!scope || !scope.dong || (c[3] === scope.code && c[9] === scope.dong)) && cxOk(c));
    vis.sort((a, b) => (b[4] === focusSeq) - (a[4] === focusSeq) || (jn && (!!b[14] - !!a[14])) || (b[11] || 0) - (a[11] || 0) || (b[8] || 0) - (a[8] || 0));  // 보던 단지 → 신고가 → 세대수 큰 단지 순으로 자리를 먼저 차지
    // 표시끼리 겹치면 뒤에 오는 단지는 작은 점으로(누르면 그 단지로)
    vis.slice(0, lv >= 5 ? 150 : 400).forEach(c0 => { const on = c0[4] === focusSeq, fp = on && focusPx && focusPx.seq === c0[4] ? focusPx : null;
      const c = fp ? Object.assign(c0.slice(), { 5: fp.s, 6: fp.a, 7: fp.g, 11: fp.h, 14: fp.j, 15: fp.jr }) : c0;  // 보고 있는 단지는 단지 화면에서 고른 평형으로
      const g = c[7], v = jn ? c[14] : c[5], pp = pk === "p", vs = x => pp ? ppaS(ppaOf(x, c[6])) : short(x), go = () => { nav(`#/c/${c[3]}/${encodeURIComponent(c[4])}`); };
      if (!v && on) return mapTag(`<b class="nt">${jn ? "전세 없음" : "거래 없음"}</b><span class="ar">${c[6]}㎡</span>`, c[0], c[1], go, "cpx ntk on");
      if (!v) return dotTag(c[0], c[1], `${c[2]} · 최근 1년 전세 거래 없음`, go, 0, "nj");  // 전세 보기: 전세 기록 없는 단지는 회색 점
      if (!on && !room(c[0], c[1], lv <= 3 ? 96 : 66, lv <= 3 ? 48 : 36)) return dotTag(c[0], c[1], `${c[2]} · ${jn ? "전세 " : pp ? "평당 " : ""}${vs(v)}`, go, !jn && c[11]);
      const em = jn ? (c[15] ? `<em class="jr">${c[15]}%</em>` : "") : g != null && Math.abs(g) >= 0.5 ? `<em class="${g > 0 ? "u" : "d"}">${g > 0 ? "▲" : "▼"}${Math.abs(Math.round(g))}%</em>` : "";
      mapTag(`${c[13] ? `<i class="dj" title="${esc(c[9])} 대장 단지">${CROWN}</i>` : ""}${!jn && c[11] ? `<i class="nh">신고가</i>` : ""}<b>${vs(v)}</b><span class="ar">${pp ? "평당 · " : ""}${c[6]}㎡${em}</span>${lv <= 3 ? `<span class="n">${esc(c[2])}${c[10] ? ` · ${c[10]}` : ""}</span>` : ""}`, c[0], c[1],
        go, `cpx ${jn ? "jn" : ""} ${on ? "on" : ""}`).title = `${c[2]}${c[10] ? ` (${c[10]}년)` : ""}${jn && c[15] ? ` · 전세가율 ${c[15]}%` : ""}`; });
    if (!mf.p && !jn) rentals.forEach(k => {  // 최근 3년 매매 신고가 없는 단지: 가격 대신 '거래 없음'과 세대수 (자리가 남을 때만)
      if (!inB(k[3], k[4]) || (scope && scope.dong && k[2] !== scope.code)) return;  // 임대 단지도 '임대'로 함께 보인다
      const y = +k[8].slice(0, 4) || null, rk = isRentK(k); if (!mfOk(84, k[5], y) && k[0] !== rentFocus) return;
      if (k[0] !== rentFocus && !room(k[3], k[4], lv <= 3 ? 96 : 66, lv <= 3 ? 48 : 36)) return;
      if (k[14]) return mapTag(`<b>${pk === "p" ? ppaS(ppaOf(k[14], k[15])) : short(k[14])}</b><span class="ar">연립 · ${k[15]}㎡</span>${lv <= 3 ? `<span class="n">${esc(k[1])}</span>` : ""}`, k[3], k[4], () => { nav(`#/k/${k[0]}`); }, `cpx ${k[0] === rentFocus ? "on" : ""}`);
      mapTag(`<b class="nt${rk ? " rt" : ""}">${rk ? (k[12] === "혼합" ? "임대·분양" : "임대") : "거래 없음"}</b><span class="ar">${k[5] ? k[5].toLocaleString() + "세대" : "&nbsp;"}</span>${lv <= 3 ? `<span class="n">${esc(k[1])}</span>` : ""}`, k[3], k[4],
        () => { nav(`#/k/${k[0]}`); }, `cpx ntk ${k[0] === rentFocus ? "on" : ""}`); });
  }
  drawPill(lv);
}
/* 겹침 피하기: 화면 좌표로 표시 상자를 잡아 두고, 이미 잡힌 자리와 겹치면 false */
function roomer(lv) {
  let pj = null; try { pj = map.getProjection(); } catch (e) {}
  const boxes = [];
  return (la, lo, w, h, force) => {
    if (!pj || !pj.containerPointFromCoords) return true;
    const pt = pj.containerPointFromCoords(new kakao.maps.LatLng(la, lo)), x = pt.x - w / 2, y = pt.y - h - 8;
    if (!force && boxes.some(b => x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1])) return false;
    boxes.push([x, y, w, h]); return true;
  };
}
function dotTag(la, lo, title, go, hi, cls) {
  const el = document.createElement("div"); el.className = "mdot" + (hi ? " hi" : "") + (cls ? " " + cls : ""); el.title = title;
  el.onclick = e => { e.stopPropagation(); go(); };
  const ov = new kakao.maps.CustomOverlay({ position: new kakao.maps.LatLng(la, lo), content: el, yAnchor: 0.5, clickable: true, zIndex: 1 });
  ov.setMap(map); mapOv.push(ov);
}
/* 아래 가운데: 지금 보는 곳(가운데에서 가장 가까운 동/시·군·구)과 그곳 단지 비교로 가기 */
function drawPill(lv) {
  const el = $("#mpill"); if (!el) return;
  if (lv >= 9 || mode !== "deal" || document.body.classList.contains("wide")) { el.style.display = "none"; return; }
  const c = map.getCenter(), la = c.getLat(), lo = c.getLng();
  let txt = "", go = "";
  if (scope && scope.dong) { const n = mapData.cx.filter(x => x[3] === scope.code && x[9] === scope.dong && cxOk(x)).length;
    txt = `${esc(scope.dong)}${mcGot[scope.code] ? ` · 단지 ${n}곳` : ""}<small>목록 보기 ›</small>`; go = "list"; }
  else if (lv >= 7) { let best = null, bd = 1e9; Object.entries(mapData.rg).forEach(([k, v]) => { const d = km(la, lo, v[0], v[1]); if (d < bd) { bd = d; best = k; } });
    if (best && byCode[best]) { txt = `${esc(byCode[best].name)} · 단지 ${mapData.rg[best][2].toLocaleString()}곳<small>비교 ›</small>`; go = `#/map/r/${best}`; } }
  else { let best = null, bd = 1e9; mapData.dg.forEach(v => { const d = km(la, lo, v[2], v[3]); if (d < bd) { bd = d; best = v; } });
    if (best && bd < 3) { const n = mapData.cx.filter(x => x[3] === best[0] && x[9] === best[1] && cxOk(x)).length;
      txt = `${esc(best[1])}${mcGot[best[0]] ? ` · 단지 ${n}곳` : ""}<small>비교 ›</small>`; go = `#/map/r/${best[0]}/${encodeURIComponent(best[1])}`; } }
  if (!txt) { el.style.display = "none"; return; }
  el.innerHTML = txt; el.style.display = "block";
  el.onclick = () => { if (go === "list") { if (mobile()) setSnap("full"); else panel.scrollTo({ top: 0, behavior: "smooth" }); } else nav(go); };
}
/* 분양 단지 위치: 아직 도로명주소·실거래가 없어서 저장된 좌표가 없다.
   화면을 열 때마다 카카오 지도 검색으로 위치를 찾아 표시만 한다(좌표를 저장하지 않음).
   1) 공고 주소에 번지가 있으면 그 지번 주소로 2) 없으면 단지명으로 검색, 해당 시·군·구 중심에서 8km 안의 결과만 인정 */
/* 지도에 쓸 분양 공고: 진행 중인 것(apply-now)은 전국, 입주 전인 것은 본 시·군·구만(data/mc). 청약 탭·임대 탭은 전체 목록 */
let apPool = [], apNow = false, apFull = false; const apSeen = new Set();
function addAp(L) { L.forEach(x => { if (apSeen.has(x.no)) return; apSeen.add(x.no); apPool.push(x); if (apLive(x)) apTodo.push(x); }); }
let apMarks = [], apTodo = [], apBusy = false, apFocus = "", placePin = null;
const apSub = x => x.st === "청약 예정" || x.st === "청약 중";  // 지도에 띄우는 분양: 청약을 앞두었거나 접수 중
const subTag = x => { const t0 = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), d = x.sp || x.rb;
  const R = x.rent ? "임대 " : x.rm ? "무순위 " : "";
  if (x.st === "청약 중") return [`${R}청약 중 ~${md2(x.re)}`, "live"];
  if (x.st === "청약 예정" && d) { const n = Math.round((new Date(d) - new Date(t0)) / 864e5); return [n <= 0 ? `${R}오늘 청약` : `${R}청약 D-${n}`, x.rent ? "rent" : ""]; }
  return [x.st === "분양 완료" ? (x.mv ? `입주 ${x.mv.slice(2, 4)}.${+x.mv.slice(4)} 예정` : "분양 완료") : x.st, "past"]; };
const apLive = x => x.st !== "분양 완료" || (x.mv && x.mv >= YM);  // 분양 진행 중이거나 아직 입주 전
const km = (a, b, c, d) => Math.hypot((a - c) * 111, (b - d) * 88.2);
let mapReadyRes; const mapReady = new Promise(r => (mapReadyRes = r));
const apNear = (x, la, lo) => { const c = mapData && mapData.rg[x.g]; return !c || Math.hypot((la - c[0]) * 111, (lo - c[1]) * 88) < 8; };
async function apLocate(x) {  // 1) 공고 주소의 지번  2) 단지명 검색 — 해당 시·군·구 중심 8km 안만 인정
  const hit = apMarks.find(m => m.x.no === x.no); if (hit) return hit;
  const geo = new kakao.maps.services.Geocoder(), ps = new kakao.maps.services.Places(), OK = kakao.maps.services.Status.OK;
  const clean = n => n.replace(/\(.*?\)/g, " ").replace(/신혼희망타운|공공분양주택|공공분양|본청약|잔여세대|추가입주자|토지임대부|이익공유형|분양주택|지분적립형|후속사업|사전청약/g, " ").replace(/\s+/g, " ").trim();
  let pos = null;
  const m = (x.a || "").match(/^(.*?(?:동|읍|면|리|가))\s*(산\s*)?(\d+)(?:-(\d+))?(?:\s*번지)?(?!\d)/);
  if (m) pos = await new Promise(r => geo.addressSearch(`${m[1]} ${m[2] || ""}${m[3]}${m[4] ? "-" + m[4] : ""}`, (res, st) => r(st === OK && res[0] ? [+res[0].y, +res[0].x] : null)));
  const kw = q => new Promise(r => ps.keywordSearch(q, (res, st) => { const h = st === OK && res.find(p => apNear(x, +p.y, +p.x)); r(h ? [+h.y, +h.x] : null); }));
  if (!pos) pos = await kw(clean(x.n));
  let approx = false;
  if (!pos) {  // 3) 지구 이름 + 블록 (예: 안산신길2 B-1블록)
    const zg = (x.a || "").match(/(\S+?)\s*(?:공공주택지구|택지개발지구|도시개발구역|지구|복합타운)/), bl = (x.a + " " + x.n).match(/([A-Z]{0,2}-?\d+(?:-\d+)?)\s*(?:블록|BL)/i);
    if (zg && bl) pos = await kw(`${zg[1]} ${bl[1]}블록`);
  }
  if (!pos) {  // 4) 마지막 수단: 공고 주소의 동(읍·면·리) 중심 — 대략 위치로 표시
    const toks = (x.a || "").split(/\s+/), q = [];
    for (const t of toks) { const w = t.replace(/,$/, ""); q.push(w); if (/(동|읍|면|리|가)$/.test(w) && !/(동|읍|면|리|가)$/.test((toks[q.length] || "").replace(/,$/, "")) || /,$/.test(t)) break; }
    if (q.length >= 3 && /(동|읍|면|리|가)$/.test(q[q.length - 1])) pos = await new Promise(r => geo.addressSearch(q.join(" "), (res, st) => r(st === OK && res[0] ? [+res[0].y, +res[0].x] : null)));
    approx = !!pos;
  }
  if (!pos || !apNear(x, pos[0], pos[1])) return null;
  const mk = { x, la: pos[0], lo: pos[1], approx }; apMarks.push(mk); return mk;
}
async function locateApply() {  // 지도에 보이는 시·군·구의 분양 단지만, 필요할 때 위치를 찾는다
  if (!(window.kakao && kakao.maps.services && mapData) || apBusy) return;
  if (mode !== "deal" ? !apFull : !apNow) {
    if (mode !== "deal") { addAp(await loadApply()); apFull = apNow = true; drawMap(); } else { apNow = true; addAp(await loadApplyNow()); }
  }
  if (map.getLevel() > 8) return;
  const b = map.getBounds(), sw = b.getSouthWest(), ne = b.getNorthEast(), pad = 0.08;
  const want = apTodo.filter(x => { const c = mapData.rg[x.g]; return c && c[0] > sw.getLat() - pad && c[0] < ne.getLat() + pad && c[1] > sw.getLng() - pad && c[1] < ne.getLng() + pad; });
  if (!want.length) return;
  apBusy = true;
  for (const x of want) { apTodo = apTodo.filter(y => y !== x); await apLocate(x); }
  apBusy = false;
  drawMap();
}
let pendingApply = null;
async function focusApply(x) {
  if (!map || !mapData || !kakao.maps.services) { pendingApply = x; return; }
  apFocus = x.no; focusSeq = "";
  const mk = await apLocate(x.grp && applyData ? applyData.find(y => y.no === x.grp) || x : x);  // 묶인 공고는 대표 공고 위치로
  if (here() !== `#/a/${x.no}`) return;
  const note = $("#apx");
  if (!mk) {  // 위치를 못 찾으면 그 시·군·구로라도 이동
    const c = mapData.rg[x.g]; if (c) { map.setLevel(8); map.panTo(new kakao.maps.LatLng(c[0], c[1])); }
    drawMap(); if (note) note.textContent = "지도 위치는 대략(시·군·구 중심)이에요."; return; }
  if (note && mk.approx) note.textContent = "공고 주소에 번지가 없어 지도에는 동 중심에 대략 표시했어요.";
  if (map.getLevel() > 5) map.setLevel(5);
  map.panTo(new kakao.maps.LatLng(mk.la, mk.lo)); drawMap();
}
function focusMap(lat, lng, seq) {
  if (!map || !mapData) { pendingFocus = [lat, lng, seq]; return; }
  focusSeq = seq || "";
  if (map.getLevel() > 4) map.setLevel(4);
  map.panTo(new kakao.maps.LatLng(lat, lng));
  drawMap();
}


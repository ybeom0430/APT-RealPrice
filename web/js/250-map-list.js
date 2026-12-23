/* 지도 탭 첫 화면: 서울·경기·인천 → 시·군·구 → 동 → 단지 로 좁혀 가기
   주소: #/map  #/map/s/경기  #/map/s/경기/고양  #/map/r/41220  #/map/r/41220/동삭동 */
const GUN = new Set(["가평", "양평", "연천"]);
const SIDO_C0 = { 서울: [37.55, 126.99, 10], 경기: [37.42, 127.1, 11], 인천: [37.47, 126.66, 10] };
const isLocal = () => false;  // 예전 "지방 거점(지도만)" 구분 — 이제 광역시도 시장 흐름까지 다 있다
const sidoC = sd => SIDO_C0[sd] || (rs => { const c = rs.length && avgLL(rs); return c ? [c[0], c[1], sd === "세종" ? 8 : /^(강원|충북|충남|전북|전남|경북|경남)$/.test(sd) ? 11 : sd === "제주" ? 10 : 9] : null; })(regions.filter(r => r.sido === sd));
function cityGroups(sd) {  // 경기의 구가 있는 시(고양덕양·고양일산동…)를 '고양' 하나로 묶는다
  const L = regions.filter(r => r.sido === sd), cnt = {};
  if (sd === "경기") L.forEach(r => { const k = r.name.slice(0, 2); cnt[k] = (cnt[k] || 0) + 1; });
  const out = new Map();
  L.forEach(r => { const k = r.city || (sd === "경기" && cnt[r.name.slice(0, 2)] > 1 && r.name.length > 2 ? r.name.slice(0, 2) : r.code);
    if (!out.has(k)) out.set(k, []); out.get(k).push(r); });
  return [...out.entries()].map(([k, rs]) => ({ k, rs, multi: rs.length > 1 })).sort((a, b) => gName(a).localeCompare(gName(b)));
}
const gName = g => g.multi ? g.k + "시" : rName(g.rs[0]);
const rName = r => r.gu ? r.gu : r.lc ? r.name.replace(new RegExp(`^${r.sido}\\s+`), "") || r.name : r.sido === "경기" ? (r.name.length > 2 && regions.filter(x => x.sido === "경기" && x.name.slice(0, 2) === r.name.slice(0, 2)).length > 1 ? r.name.slice(2) + "구" : r.name + (GUN.has(r.name) ? "군" : "시")) : r.sido === "인천" ? r.name.replace(/^인천/, "") : r.name;
/* 지도 범위 표시: 시·군·구를 고르면 동 경계를 가는 선으로, 동을 고르면 그 동만 칠하고 그 동 단지만 보인다 */
let scope = null, shapes = [];
const inPoly = (la, lo, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [y1, x1] = ring[i], [y2, x2] = ring[j]; if ((y1 > la) !== (y2 > la) && lo < (x2 - x1) * (la - y1) / (y2 - y1) + x1) c = !c; } return c; };
function clearShapes() { shapes.forEach(s => s.setMap(null)); shapes = []; }
async function setScope(code, dong, list) {
  scope = code ? { code, dong } : null; clearShapes();
  if (!code) { drawMap(); return null; }
  let b; try { b = await getJSON(`data/bnd/${code}.json`); } catch (e) { drawMap(); return null; }
  await mapReady;
  if (!scope || scope.code !== code || scope.dong !== dong) return null;
  let pick = null;
  if (dong) {  // 그 동 단지들이 가장 많이 들어가는 법정동 경계를 고른다(이름이 같은 것 우선)
    const pts = (list || []).filter(c => c.la).map(c => [+c.la, +c.lo]), score = {};
    Object.entries(b).forEach(([k, v]) => { score[k] = pts.filter(([la, lo]) => v.p.some(r => inPoly(la, lo, r))).length + (v.n === dong ? 0.5 : 0); });
    pick = Object.entries(score).sort((x, y) => y[1] - x[1])[0];
    pick = pick && pick[1] > 0 ? pick[0] : null;
  }
  const P = (ring, o) => { const g = new kakao.maps.Polygon({ path: ring.map(([la, lo]) => new kakao.maps.LatLng(la, lo)), ...o }); if (bndOn) g.setMap(map); shapes.push(g); };
  Object.entries(b).forEach(([k, v]) => v.p.forEach(r => {
    if (dong && k === pick) P(r, { strokeWeight: 3, strokeColor: "#0E7C86", strokeOpacity: .95, fillColor: "#0E7C86", fillOpacity: .08, zIndex: 2 });
    else if (!dong) P(r, { strokeWeight: 2, strokeColor: "#0A5E66", strokeOpacity: .85, fillColor: "#0E7C86", fillOpacity: .04 });
  }));
  drawMap();
  return pick ? b[pick].n : null;
}
/* 지도를 끌어 옮기면 왼쪽 목록도 지도 가운데의 시·군·구(가까이 볼 때는 동)로 바꾼다.
   경계(bnd) 안에 가운데가 들어가는 곳을 찾고, 목록이 바뀌어도 지도는 다시 움직이지 않는다. */
let followNoPan = false, followReplace = false;
let rentals = [], rentFocus = "", keepRent = false; const isRentK = k => k[12] === "임대" || k[12] === "혼합";  // 매매 거래가 없는 임대 단지(K-apt) — [kaptCode, 이름, 지역, 위도, 경도, 세대, 동, 최고층, 준공년월, 시공사, 난방, 복도, 임대/혼합, 도로명]
async function followMap() {
  const h = here();
  if (!/^#\/map(\/|$)/.test(h) || mode !== "deal") return;  // 분양 탭에서는 목록을 바꾸지 않는다
  const lv = map.getLevel(); if (lv >= 9) return;
  const c = map.getCenter(), la = c.getLat(), lo = c.getLng();
  const near = Object.entries(mapData.rg).map(([k, v]) => [km(la, lo, v[0], v[1]), k]).sort((a, b) => a[0] - b[0]).slice(0, 4);
  let code = near.length ? near[0][1] : null, bnd = null, hit = null;
  for (const [, k] of near) {  // 가장 가까운 몇 곳의 동 경계 안에 가운데가 있는지
    let b; try { b = await getJSON(`data/bnd/${k}.json`); } catch (e) { continue; }
    const f = Object.values(b).find(v => v.p.some(r => inPoly(la, lo, r)));
    if (f) { code = k; bnd = b; hit = f.n; break; }
  }
  if (!code || !byCode[code]) return;
  const cur = decodeURIComponent(h).split("/"), curDong = cur[2] === "r" ? cur[4] || "" : "";
  let dong = "";
  if (curDong || lv <= 6) {  // 동까지: 경계 이름과 같은 동, 읍·면이면 그 읍·면에 속한 동 중 가운데에서 가장 가까운 것
    const ds = mapData.dg.filter(v => v[0] === code);
    const pick = ds.filter(v => hit && (v[1] === hit || v[1].startsWith(hit + " "))).sort((a, b) => km(la, lo, a[2], a[3]) - km(la, lo, b[2], b[3]))[0]
      || ds.sort((a, b) => km(la, lo, a[2], a[3]) - km(la, lo, b[2], b[3]))[0];
    dong = pick ? pick[1] : "";
  }
  const target = `#/map/r/${code}${dong ? "/" + encodeURIComponent(dong) : ""}`;
  if (decodeURIComponent(target) !== decodeURIComponent(h)) { followNoPan = true; followReplace = true; nav(target, 1); }
}
let pendingPan = null, regionSort = "busy", regionTab = "apt";
const panTo = (la, lo, lv) => { if (!map || !mapData) { pendingPan = [la, lo, lv]; return; }
  // 처음 열 때 지도 크기가 아직 0일 수 있어(화면 전환 중) 크기를 다시 잡고, 애니메이션 없이 바로 옮긴다
  map.relayout(); map.setLevel(lv); map.setCenter(new kakao.maps.LatLng(la, lo)); };
const avgLL = rs => { const c = rs.map(r => mapData && mapData.rg[r.code]).filter(Boolean); return c.length ? [c.reduce((a, x) => a + x[0], 0) / c.length, c.reduce((a, x) => a + x[1], 0) / c.length] : null; };
async function viewMapHome(h) {
  document.title = "지도로 찾기 · 집도장";
  const [kind, a1, a2] = h[0] === "bun" || h[0] === "rent" ? [] : h;
  const crumb = (parts, up) => `<div class="crumb">${up ? backBtn(up) : ""}<a href="/map">전체</a>${parts.map(([t, u]) => `<span>›</span>${u ? `<a href="${u}">${esc(t)}</a>` : `<span>${esc(t)}</span>`}`).join("")}</div>`;
  const chips = L => `<div class="gochips">${L.map(([t, u, sub]) => `<a href="${u}">${esc(t)}${sub ? ` <small style="color:var(--ink3);font-weight:500">${sub}</small>` : ""}</a>`).join("")}</div>`;
  const legend = `<section class="card"><div class="lg" style="gap:16px"><span><i class="sq" style="background:var(--teal)"></i>시·군·구 / 동 시세</span><span><i class="sq" style="background:#fff;box-shadow:inset 0 0 0 1px #CDD1D6"></i>단지 최근 거래가</span><span><i class="sq" style="background:#F06A00"></i>분양·입주 예정</span><span><i class="sq" style="background:#7B4FB5"></i>임대·혼합 단지</span><span>${CROWN}동 대장(84㎡ 1년 거래가 1위)</span><span><b>전세</b> 보기: 숫자 옆 %는 전세가율(전세÷매매)</span></div></section>`;
  if (kind === "s" && regions.some(r => r.sido === a1)) {
    const gs = cityGroups(a1), g = a2 && gs.find(x => x.k === a2 && x.multi);
    if (g) {
      mapReady.then(() => { const c = avgLL(g.rs); if (c) panTo(c[0], c[1], 9); });  // 주소로 바로 들어오면 지도 자료가 아직 없다 → 받은 뒤 이동
      return show(`${crumb([[a1, `#/map/s/${a1}`], [g.k + "시"]], `#/map/s/${a1}`)}<h1>${esc(g.k)}시</h1><p class="sub">구를 고르면 동이 나와요.</p>
        <section class="card">${chips(g.rs.map(r => [rName(r), `#/map/r/${r.code}`, r.m84 ? wonS(r.m84) : ""]))}</section>${legend}`);
    }
    mapReady.then(() => { const sc = sidoC(a1); if (sc) panTo(sc[0], sc[1], sc[2]); });
    return show(`${crumb([[a1]], "#/map")}<h1>${a1}</h1><p class="sub">옆 숫자는 84㎡ 시세</p>
      <section class="card">${chips(gs.map(g => g.multi ? [g.k + "시", `#/map/s/${a1}/${g.k}`, `구 ${g.rs.length}곳 ›`] : [rName(g.rs[0]), `#/map/r/${g.rs[0].code}`, g.rs[0].m84 ? wonS(g.rs[0].m84) : ""]))}</section>${legend}`);
  }
  if (kind === "r" && byCode[a1]) {
    const reg = byCode[a1], gs = cityGroups(reg.sido), grp = gs.find(g => g.multi && g.rs.includes(reg));
    const path = [[reg.sido, `#/map/s/${reg.sido}`], ...(grp ? [[grp.k + "시", `#/map/s/${reg.sido}/${grp.k}`]] : [])];
    const up = grp ? `#/map/s/${reg.sido}/${grp.k}` : `#/map/s/${reg.sido}`;
    show(`${crumb([...path, [rName(reg)]], up)}<h1>${esc(rName(reg))}</h1>${SKEL}`);
    let cl, sl; try { [cl, sl] = await Promise.all([getJSON(`data/c/${a1}.json`), getJSON(`data/s/${a1}.json`).catch(() => ({ list: [] }))]); } catch (e) { return fail(); }
    if (!here().startsWith(`#/map/r/${a1}`)) return;
    const dong = a2 && cl.some(c => c.d === a2) ? a2 : "";
    const L = dong ? cl.filter(c => c.d === dong) : cl;
    const center = X => { const v = X.filter(c => c.la); return v.length ? [md(v.map(c => +c.la)), md(v.map(c => +c.lo))] : null; };
    // 처음 바로 열 때는 지도 자료(map.json)가 아직 없을 수 있어 단지 좌표 가운데로
    const cc = dong ? center(L) : (mapData && mapData.rg[a1]) || center(cl); if (cc && !followNoPan) panTo(cc[0], cc[1], dong ? 5 : 7);
    followNoPan = false;
    setScope(a1, dong, L).then(nm => { const el = $("#bndn"); if (el && nm && dong && nm !== dong) el.textContent = ` · 지도 범위는 ${nm} 전체`; });
    const dongs = [...new Set(cl.map(c => c.d).filter(Boolean))].sort();
    const p84 = L.filter(c => c.p && c.p.a >= 84 && c.p.a < 86).map(c => c.p.v);
    show(`${crumb([...path, ...(dong ? [[rName(reg), `#/map/r/${a1}`], [dong]] : [[rName(reg)]])], dong ? `#/map/r/${a1}` : up)}
      <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap"><h1 style="margin:0">${esc(dong || rName(reg))}</h1><a href="/m/${a1}${dong ? "/" + encodeURIComponent(dong) : ""}" style="color:var(--teal-dk);font-weight:700;font-size:14px">시장 흐름 보기 ›</a></div>
      <p class="sub">단지 ${L.length}곳${p84.length >= 3 ? ` · 84㎡ 최근가 중간값 ${wonS(md(p84))}` : ""}<span id="bndn"></span></p>
      <div class="chips" id="dongs" style="margin-top:10px">${[`<a class="chip ${!dong ? "on" : ""}" href="/map/r/${a1}">전체 동</a>`].concat(dongs.map(d => `<a class="chip ${d === dong ? "on" : ""}" href="/map/r/${a1}/${encodeURIComponent(d)}">${esc(d)}</a>`)).join("")}</div>
      <section class="card">
        <div class="card-h"><div class="seg" id="rtab"><button data-k="apt">아파트 <span class="num">${L.length}</span></button><button data-k="silv">분양권·입주권 <span class="num">${sl.list.filter(c => !dong || c.d === dong).length}</span></button></div>
          <select id="srt" aria-label="정렬"><option value="busy">거래 많은 순</option><option value="price">가격 높은 순</option><option value="chg">1년 상승률 순</option><option value="date">최근 거래 순</option><option value="hh">세대수 많은 순</option><option value="new">새 아파트 순</option></select></div>
        <div class="findrow"><input class="find" id="lq" placeholder="단지명 찾기" aria-label="단지명 찾기"></div>
        <p class="sub" style="margin:2px 0 4px"><span id="lhd"></span><span id="mfn"></span></p>
        <div id="cl"></div><button class="more" id="more">더 보기</button>
      </section>${srcFoot(["rt", "ka", "ad"])}`);
    let shown = 30;
    const render = () => {
      const jn = pk === "j" && regionTab === "apt", pp = pk === "p" && regionTab === "apt", val = c => jn ? cJv(c) : c.p.v;  // 전세 보기: 최근 1년 전세 있는 단지만
      const ppv = c => ppaOf(c.p.v, c.p.a);  // 평당가 보기
      const src = (regionTab === "apt" ? L : sl.list.filter(c => !dong || c.d === dong)).filter(c => c.p && (!jn || cJv(c)));
      const q = $("#lq").value.trim().replace(/\s+/g, "");
      const rows = src.filter(c => (!q || c.n.replace(/\s+/g, "").includes(q)) && (regionTab !== "apt" || mfOk(c.p.a, c.hh, +c.y, val(c))));
      $("#lhd").innerHTML = jn ? "84㎡(없으면 가까운 평형) 최근 1년 전세 보증금 · <b>%</b>는 전세가율(전세÷매매)" : pp ? "84㎡(없으면 가까운 평형) 최근 거래가의 <b>평당가</b> — 거래가 ÷ 전용면적(평)" : "84㎡(없으면 가까운 평형) 최근 거래가";
      const fl = [mf.a && { s: "60㎡ 이하", m: "60~85㎡", l: "85㎡ 초과" }[mf.a], mf.h && `${mf.h.toLocaleString()}세대+`, mf.y && (mf.y > 0 ? `${mf.y}년 이내` : "20년 넘음")].filter(Boolean);
      $("#mfn").textContent = fl.length ? ` · 지금 조건: ${fl.join(", ")} (${rows.length}곳)` : "";
      rows.sort(regionSort === "price" ? (pp ? (a, b) => ppv(b) - ppv(a) : (a, b) => val(b) - val(a)) : regionSort === "date" ? (a, b) => b.p.dt - a.p.dt : regionSort === "chg" ? (a, b) => (b.g ?? -99) - (a.g ?? -99) : regionSort === "hh" ? (a, b) => (b.hh || 0) - (a.hh || 0) : regionSort === "new" ? (a, b) => (+b.y || 0) - (+a.y || 0) : (a, b) => b.c3 - a.c3 || b.n36 - a.n36);
      const pre = regionTab === "apt" ? "c" : "s";
      $("#cl").innerHTML = rows.slice(0, shown).map(c => { const d = String(jn ? c.jv.dt : c.p.dt); return `<a class="li" href="/${pre}/${a1}/${encodeURIComponent(c.s)}">
        <span class="nm"><b>${c.dj ? CROWN : ""}${esc(c.n)}</b><span>${dong ? "" : esc(c.d) + " · "}${c.y ? `${c.y}년 · ` : ""}${c.hh ? `${c.hh.toLocaleString()}세대 · ` : ""}3개월 ${c.c3}건</span></span>
        <span class="pr num"><b>${jn ? `<small class="jt">전세</small>` : pp ? `<small class="jt">평당</small>` : ""}${pp ? ppaS(ppv(c)) : won(val(c))}</b><span class="sub2">${sqp(c.p.a)} · ${d.slice(2, 4)}.${d.slice(4, 6)}.${d.slice(6)} ${jn ? (c.jr ? `<em class="jr">${c.jr}%</em>` : "") : chg(c.g)}</span></span></a>`; }).join("") || `<div class="msg">조건에 맞는 단지가 없습니다.</div>`;
      $("#more").style.display = shown < rows.length ? "block" : "none";
      pv.querySelectorAll("#rtab button").forEach(b => b.classList.toggle("on", b.dataset.k === regionTab));
    };
    $("#srt").value = regionSort;
    $("#srt").onchange = e => { regionSort = e.target.value; shown = 30; render(); };
    listRerender = () => { shown = 30; render(); };
    $("#lq").oninput = () => { shown = 30; render(); };
    pv.querySelectorAll("#rtab button").forEach(b => b.onclick = () => { regionTab = b.dataset.k; shown = 30; render(); });
    $("#more").onclick = () => { shown += 30; render(); };
    const on = $("#dongs .chip.on"); if (on) on.scrollIntoView({ block: "nearest", inline: "center" });
    return render();
  }
  show(`<h1>지도로 찾기</h1>
    <p class="sub">실거래·분양·임대는 지도 오른쪽 버튼으로 전환</p>
    <section class="card"><div class="sido3">${GROUPS.map(([, l, L]) => `<p class="sgl">${l}</p>` + L.map(sd => { const rs = regions.filter(r => r.sido === sd);
      return `<a href="${rs.length === 1 ? `#/map/r/${rs[0].code}` : `#/map/s/${sd}`}"><b>${sd}</b><small>${rs.length === 1 ? "시 전체" : sd === "경기" ? cityGroups(sd).length + "개 시·군" : rs.length + "개 구·군"}</small></a>`; }).join("")).join("")}</div></section>
${legend}${srcFoot(["rt", "ad"])}`);
}


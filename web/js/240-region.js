/* 보는 범위 고르기: 수도권 › 시·군·구 › 동 */
let dongList = null;
const loadDongs = async () => dongList || (dongList = await loadSearch().then(l => { const m = new Map(); l.forEach(([, , d, g]) => d && m.set(g + "|" + d, [g, d])); return [...m.values()]; }));
const scopeBar = (code, dong, sido) => { const r = byCode[code], sd = r ? r.sido : sido;
  const path = [`<a href="/trend">${SCOPE}</a>`];
  if (sd) path.push(r ? `<a href="/m/s/${sd}">${sd}</a>` : `<b>${sd}</b>`);
  if (r) path.push(dong ? `<a href="/m/${code}">${esc(r.name)}</a>` : `<b>${esc(r.name)}</b>`);
  if (dong) path.push(`<b>${esc(dong)}</b>`);
  return `<div class="scope"><span class="lbl">보는 범위</span><span class="path">${path.join("<span>›</span>")}</span>
    ${!code && !sido ? `<span class="sdc">${SIDO.map(x => `<a class="chip" href="/m/s/${x}">${x}</a>`).join("")}</span>` : ""}
    <div class="pick"><input id="spq" placeholder="시·군·구나 동 이름 (예: 평택, 동삭동)" autocomplete="off" aria-label="보는 범위 바꾸기"><div class="sug"></div></div></div>`; };
function regionHits(q, noLocal) {  // 시·군·구 + 동 이름 찾기 → [[이름, 보조, code, dong]] (noLocal: 지방 빼기 — 시장 흐름용)
  const s = q.replace(/\s+/g, ""), out = [], ok = g => !(noLocal && isLocal(g));
  regions.forEach(r => { const n = r.name.replace(/\s+/g, ""); if (ok(r.code) && (n.includes(s) || (r.sido + n).includes(s))) out.push([r.name, r.sido, r.code, ""]); });
  (dongList || []).forEach(([g, d]) => { if (d.includes(s) && byCode[g] && ok(g)) out.push([d, byCode[g].name, g, d]); });
  return out.slice(0, 12);
}
function mountScope() {
  const box = $(".scope .pick"); if (!box) return;
  const inp = $("input", box), sug = $(".sug", box);
  inp.addEventListener("focus", () => loadDongs().catch(() => {}));
  inp.addEventListener("input", async () => { await loadDongs().catch(() => {}); const q = inp.value.trim();
    if (!q) { sug.style.display = "none"; return; }
    const hits = regionHits(q, true);
    sug.innerHTML = hits.length ? hits.map(([n, sub, g, d]) => `<a href="/m/${g}${d ? "/" + encodeURIComponent(d) : ""}"><span><i class="ic ${d ? "ad" : "apt"}">${d ? "동" : "시·군·구"}</i>${esc(n)}</span><small>${esc(sub)}</small></a>`).join("") : `<div class="empty">찾는 지역이 없어요.</div>`;
    sug.style.display = "block"; });
  inp.addEventListener("keydown", e => { if (e.key === "Enter") { const a = $("a", sug); if (a) a.click(); } });
  sug.addEventListener("click", () => { sug.style.display = "none"; });
  document.addEventListener("click", e => { if (!box.contains(e.target)) sug.style.display = "none"; });
}
let sdSort = "m84";
async function viewSido(sd) {
  document.title = `${sd} 아파트 시장 흐름 · 집도장`;
  let recent; try { recent = await getJSON("data/recent.json"); } catch (e) { return fail(); }
  const ap = await loadApply(), sp = (meta.sp || {})[sd], sv = (meta.sv || {})[sd], sg = (meta.sg || {})[sd];
  const n = meta.months.length, rs = regions.filter(r => r.sido === sd), v3 = rs.reduce((a, r) => a + (r.v3 || 0), 0);
  const apL = ap.filter(x => x.sido === sd && apLive(x)).sort((a, b) => (a.rb || "").localeCompare(b.rb || ""));
  const soon = apL.filter(x => ["청약 예정", "청약 중"].includes(x.st));
  const last = sp ? sp[n - 2] : null, lm = meta.months[n - 2] % 100;
  const items = recent.items.filter(x => byCode[x.g] && byCode[x.g].sido === sd);
  const COLS = [["name", "시·군·구"], ["m84", "84㎡ 시세"], ["g", "1년"], ["v3", "3개월 거래"], ["jr", "전세가율"]];
  show(`${scopeBar("", "", sd)}
    <div class="hero2">
      <div><p class="sub" style="color:var(--teal-dk);font-weight:700;margin:0">${sd} 아파트</p>
        <h1>최근 3개월, ${sd} 아파트<br><span class="num" style="color:var(--teal)">${v3.toLocaleString()}건</span>이 거래됐어요</h1>
        <p class="say">${last ? `${lm}월 84㎡ 거래가 중간값은 <b>${wonS(last)}</b>이에요. ` : ""}${sg != null ? `같은 단지끼리 비교하면 1년 동안 <b class="${sg > 0 ? "up" : sg < 0 ? "dn" : ""}">${sg > 0 ? "+" : ""}${sg}%</b> 움직였어요. ` : ""}청약은 <b>${soon.length}곳</b>이 예정·접수 중이에요.</p>
        <p class="sub" style="margin-top:8px">${ymd(meta.asof)} 계약분까지 · 시·군·구 ${rs.length}곳 · <a href="/map/s/${sd}" style="color:var(--teal-dk);font-weight:700">지도에서 단지 비교 ›</a></p></div>
      <div class="kpis">
        <div class="kpi"><span>3개월 거래</span><b class="num">${v3.toLocaleString()}</b><small>건</small></div>
        <div class="kpi"><span>${lm}월 84㎡ 중간값</span><b class="num">${last ? wonS(last) : "-"}</b></div>
        <div class="kpi"><span>1년 변동 · 같은 단지</span><b class="num" style="color:${sg > 0 ? "var(--up)" : sg < 0 ? "var(--down)" : "var(--ink)"}">${sg == null ? "-" : `${sg > 0 ? "+" : ""}${sg}%`}</b></div>
        <div class="kpi"><span>청약 예정·접수 중</span><b class="num" style="color:#F06A00">${soon.length}</b><small>곳</small></div>
      </div>
    </div>
    <div class="hgrid">
      ${recent.mode === "new" ? `<section class="card s12" id="today"></section>` : ""}
      <section class="card s12"><div class="card-h"><h2>84㎡ 거래가 흐름</h2><div class="lg">${sameGroup(sd).filter(k => (meta.sp || {})[k]).map(k => `<span><i style="background:${k === sd ? SC[k] : "#B9BFC7"}"></i>${k}</span>`).join("")}</div></div>
        ${figHTML("sp3", 230)}<p class="sub fn f6">회색은 같은 권역의 다른 시·도 · 굵은 선 3개월 평균, 옅은 선 그달 중간값 · 신고 중인 이번 달 제외</p></section>
      <section class="card s7"><div class="card-h"><h2>시·군·구 비교</h2><span class="sub m0">누르면 그 지역 시장 흐름 · 제목을 누르면 정렬</span></div>
        <div class="dl" id="sdt"></div></section>
      <section class="card s5"><div class="card-h"><h2>청약 일정</h2><a href="/bunyang" class="sub" style="margin:0;color:var(--teal-dk);font-weight:700">전체 보기 ›</a></div>${applyRows(soon.slice(0, 8), true) || `<div class="msg">예정된 청약이 없어요.</div>`}</section>
      <section class="card s12"><div class="card-h"><h2>새로 신고된 거래</h2></div><div id="srl"></div><button class="more" id="srm">더 보기</button></section>
    </div>
    <p class="foot">84㎡ 시세 = 단지별 대표 거래가의 중간값 · 1년 변동 = 같은 단지끼리 비교한 변동률의 중간값</p>${srcFoot(["rt", "ap"])}`);
  mountScope(); mountToday(items, sd);
  const ser = {}, col = {}; sameGroup(sd).forEach(k => { if ((meta.sp || {})[k]) { ser[k] = meta.sp[k]; col[k] = k === sd ? SC[k] : "#B9BFC7"; } });
  if (sp) smoothFig($("#sp3"), ser, { col, per: 36, what: "84㎡ 3개월 평균" });
  const drawT = () => {
    const v = (r, k) => k === "name" ? r.name : k === "v3" ? r.v3 : r[k];
    const L = rs.slice().sort((a, b) => sdSort === "name" ? a.name.localeCompare(b.name) : (v(b, sdSort) ?? -1e9) - (v(a, sdSort) ?? -1e9));
    $("#sdt").innerHTML = `<div class="h">${COLS.map(([k, l], i) => `<span data-k="${k}" class="${i ? "r " : ""}${k === sdSort ? "on" : ""}">${l}</span>`).join("")}</div>` +
      L.map(r => `<a href="/m/${r.code}"><b>${esc(r.name)}</b><span class="r num">${r.m84 ? wonS(r.m84) : "-"}</span><span class="r num">${r.g == null ? "-" : `<span class="${r.g > 0 ? "up" : r.g < 0 ? "dn" : ""}">${r.g > 0 ? "+" : ""}${r.g}%</span>${(r.ng || 0) < 10 ? `<span class="few" title="${FEW_TIP}">적음</span>` : ""}`}</span><span class="r num">${(r.v3 || 0).toLocaleString()}</span><span class="r num">${r.jr ? r.jr + "%" : "-"}</span></a>`).join("");
    $("#sdt").querySelectorAll(".h span").forEach(x => x.onclick = () => { sdSort = x.dataset.k; drawT(); });
  };
  drawT();
  let shown = 10;
  const drawR = () => { $("#srl").innerHTML = items.slice(0, shown).map(x => { const r = byCode[x.g], d = String(x.dt);
      return `<a class="li" href="/c/${x.g}/${encodeURIComponent(x.s)}/${typeOf(x.a)}"><span class="dt num"><b>${+d.slice(6)}</b>${+d.slice(4, 6)}월</span><span class="nm"><b>${esc(x.n)}</b><span>${esc(r.name)} · ${sqp(typeOf(x.a))} · ${x.f}층</span>${x.h && !x.x ? hiNote(x.pv, x.pd, x.v) : ""}</span><span class="pr num"><b class="${x.x ? "cx" : ""}">${won(x.v)}</b>${x.x ? `<span class="bdg b-cx">${x.x === 2 ? "시세 제외" : "취소"}</span>` : x.h ? `<span class="bdg b-hi stamp">신고가</span>` : ""}</span></a>`; }).join("") || `<div class="msg">새로 신고된 거래가 없어요.</div>`;
    $("#srm").style.display = shown < items.length ? "block" : "none"; };
  $("#srm").onclick = () => { shown += 20; drawR(); }; drawR();
}
async function viewScope(code, dong) {
  const reg = byCode[code], name = dong ? `${reg.name} ${dong}` : reg.name;
  document.title = `${name} 아파트 시장 흐름 · 집도장`;
  show(`${scopeBar(code, dong)}${SKEL}`); mountScope();
  let cl, tr; try { [cl, tr] = await Promise.all([getJSON(`data/c/${code}.json`), getJSON(`data/t/${code}.json`)]); } catch (e) { return fail(); }
  const ap = await loadApply();
  if (here().replace(/^#\/?/, "").split("/")[1] !== code) return;
  const cx = dong ? cl.filter(c => c.d === dong) : cl, bySeq = Object.fromEntries(cl.map(c => [c.s, c]));
  const M = meta.months, mi = Object.fromEntries(M.map((m, i) => [m, i])), n = M.length;
  const asof = String(meta.asof), d0 = new Date(+asof.slice(0, 4), +asof.slice(4, 6) - 1, +asof.slice(6));
  const dAgo = k => { const d = new Date(d0 - k * 864e5); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
  const cut3 = dAgo(91), cut7 = dAgo(7);
  const vol = Array(n).fill(0), p84 = M.map(() => []), rows = [], p84r = [];
  let n3 = 0, n7 = 0; const dn = {};  // 동별: 최근 3개 달 거래 수, 최근 91일 84㎡ 거래가
  cx.forEach(c => { const D = dn[c.d || "기타"] = dn[c.d || "기타"] || { n: 0, p: [] };
    (tr[c.s] || []).forEach(r => { rows.push([c, r]); if (r[4]) return;
    const i = mi[Math.floor(r[0] / 100)]; if (i != null) { vol[i]++; if (i >= n - 3) D.n++; if (r[1] >= 84 && r[1] < 86) p84[i].push(r[3]); }
    if (r[0] >= cut3 && r[1] >= 84 && r[1] < 86) { p84r.push(r[3]); D.p.push(r[3]); } if (r[0] >= cut7) n7++; }); });
  n3 = vol[n - 1] + vol[n - 2] + vol[n - 3];  // 지역 화면의 '3개월 거래'와 같은 기준(최근 3개 달)
  const med84 = p84.map(a => a.length >= (dong ? 3 : 5) ? md(a) : null);
  const mOf = (arr, k) => { const v = arr.map(c => c[k]).filter(x => x != null && x !== ""); return v.length >= 3 ? md(v.map(Number)) : null; };
  const g = dong ? mOf(cx, "g") : reg.g, jr = dong ? mOf(cx, "jr") : reg.jr, m84 = p84r.length >= 3 ? md(p84r) : null;
  const gFew = g != null && (dong ? cx.filter(c => c.g != null && c.g !== "").length < 5 : (reg.ng || 0) < 10);
  const apL = ap.filter(x => x.g === code && (!dong || (x.a || "").includes(dong)) && apLive(x)).sort((a, b) => (a.rb || "").localeCompare(b.rb || ""));
  const sdS = (meta.sp || {})[reg.sido];
  // 동별(시·군·구 범위) 또는 단지별(동 범위) 표
  const groups = {};
  if (!dong) cx.forEach(c => { const k = c.d || "기타"; (groups[k] = groups[k] || []).push(c); });
  const dongRows = Object.entries(groups).map(([d, L]) => ({ d, n3: dn[d].n, p: dn[d].p.length >= 3 ? md(dn[d].p) : null, g: mOf(L, "g"), ng: L.filter(c => c.g != null && c.g !== "").length })).sort((a, b) => b.n3 - a.n3);
  const top = cx.slice().sort((a, b) => (+b.c3 || 0) - (+a.c3 || 0) || (+b.n36 || 0) - (+a.n36 || 0));
  const recentRows = rows.filter(([, r]) => r[0] >= dAgo(60)).sort((a, b) => b[1][0] - a[1][0] || b[1][3] - a[1][3]);
  const prevHi = (c, r) => { if (r[4]) return null; const t = typeOf(r[1]); let best = null;  // 같은 평형 이전 정상 거래 중 최고가
    (tr[c.s] || []).forEach(q => { if (!q[4] && typeOf(q[1]) === t && q[0] < r[0] && (!best || q[3] > best[3])) best = q; });
    return best && r[3] > best[3] ? best : null; };
  const pct = v => v == null ? "-" : `<span class="${v > 0 ? "up" : v < 0 ? "dn" : ""}">${v > 0 ? "+" : ""}${(+v).toFixed(1)}%</span>`;
  show(`${scopeBar(code, dong)}
    <div class="hero2">
      <div><h1>${esc(reg.sido === reg.name ? "" : reg.sido + " ")}${esc(name)} 아파트</h1>
        <p class="sub" style="margin-top:8px">${ymd(meta.asof)} 계약분까지 · 단지 ${cx.length.toLocaleString()}곳 · <a href="/map/r/${code}${dong ? "/" + encodeURIComponent(dong) : ""}" style="color:var(--teal-dk);font-weight:700">지도에서 단지 비교 ›</a></p>
        <button class="tshare" id="townShare" style="margin-top:10px">공유 이미지</button></div>
      <div class="kpis">
        <div class="kpi"><span>최근 3개월 거래</span><b class="num">${n3.toLocaleString()}</b><small>건</small></div>
        <div class="kpi"><span>지난 7일 거래</span><b class="num">${n7.toLocaleString()}</b><small>건</small></div>
        <div class="kpi"><span>84㎡ 중간값 · 3개월</span><b class="num">${m84 ? wonS(m84) : "-"}</b></div>
        <div class="kpi"><span>1년 변동 · 같은 단지${few(gFew)}</span><b class="num" style="color:${g > 0 ? "var(--up)" : g < 0 ? "var(--down)" : "var(--ink)"}">${g == null ? "-" : `${g > 0 ? "+" : ""}${(+g).toFixed(1)}%`}</b>${(meta.sg || {})[reg.sido] != null ? `<small>${reg.sido} ${meta.sg[reg.sido] > 0 ? "+" : ""}${meta.sg[reg.sido]}%</small>` : ""}</div>
        <div class="kpi"><span>전세가율</span><b class="num">${jr ? Math.round(jr) + "%" : "-"}</b></div>
        <div class="kpi"><span>분양·입주 예정</span><b class="num" style="color:#F06A00">${apL.length}</b><small>곳</small></div>
      </div>
    </div>
    <div class="hgrid">
      <section class="card s12"><div class="card-h"><h2>84㎡ 거래가 흐름</h2><div class="lg"><span><i style="background:${SC[reg.sido] === "var(--ink)" ? "#0E7C86" : SC[reg.sido] || "#0E7C86"}"></i>${esc(dong || reg.name)}</span>${sdS ? `<span><i style="background:#B9BFC7"></i>${reg.sido} 전체</span>` : ""}</div></div>
        ${figHTML("sp2", 230)}<p class="sub fn f6">월별 중간값, 거래 ${dong ? 3 : 5}건 미만인 달은 비움</p></section>
      ${dong ? "" : `<section class="card s7"><div class="card-h"><h2>동별 비교</h2><span class="sub m0">동을 누르면 그 동 시장 흐름 · 거래 많은 순 · 84㎡ 시세는 최근 3개월 거래가 중간값</span></div>
        <div class="dl"><div class="h"><span>동</span><span class="r">거래</span><span class="r">84㎡ 시세</span><span class="r">1년</span></div>${dongRows.map(x => `<a href="/m/${code}/${encodeURIComponent(x.d)}"><b>${esc(x.d)}</b><span class="r num">${x.n3.toLocaleString()}</span><span class="r num">${x.p ? wonS(x.p) : "-"}</span><span class="r num">${pct(x.g)}${x.g != null && (x.ng < 5 || x.n3 < 10) ? `<span class="few" title="${FEW_TIP}">적음</span>` : ""}</span></a>`).join("")}</div></section>`}
      <section class="card ${dong ? "s7" : "s5"}"><div class="card-h"><h2>${dong ? "단지" : "거래 많은 단지"}</h2><span class="sub m0">최근 3개월</span></div>
        <div class="plist">${top.slice(0, dong ? 30 : 10).map(c => `<a href="/c/${code}/${encodeURIComponent(c.s)}"><span><b>${esc(c.n)}</b><small>${esc(c.d || "")}${c.hh ? ` · ${(+c.hh).toLocaleString()}세대` : ""}${c.y ? ` · ${c.y}년` : ""} · 3개월 ${c.c3 || 0}건</small></span><span class="r num">${c.p ? `<b>${wonS(c.p.v)}</b><small>최근 ${sqp(c.p.a)}</small>` : ""}</span></a>`).join("") || `<div class="msg">거래된 단지가 없어요.</div>`}</div></section>
      <section class="card ${dong ? "s5" : "s7"}"><div class="card-h"><h2>최근 거래</h2><span class="sub m0">계약일 순 · 60일</span></div><div id="srl"></div><button class="more" id="srm">더 보기</button></section>
      <section class="card ${dong ? "s12" : "s5"}"><div class="card-h"><h2>분양·입주 예정</h2></div>${dong ? "" : unsoldBars(byCode[code])}${supplyBars(ap, code, dong)}${applyRows(apL.slice(0, 10), false) || `<div class="msg">분양 중이거나 입주 예정인 단지가 없어요.</div>`}</section>
    </div>
    <p class="foot">취소·시세와 크게 다른 거래는 가격 계산에서 뺌 · 1년 변동 = 같은 단지끼리 비교한 변동률의 중간값</p>${srcFoot(["rt", "ap"])}`);
  $("#townShare").onclick = () => { const cut30 = dAgo(30), R = rows.filter(([, r]) => r[0] >= cut30 && !r[4]);
    const H = R.map(([c, r]) => [c, r, prevHi(c, r)]).filter(o => o[2]).sort((a, b) => b[1][3] / b[2][3] - a[1][3] / a[2][3]);
    shareImage(() => makeTownCard({ name: dong ? `${reg.name} ${dong}` : reg.name, n30: R.length, m84, g, jr, apN: apL.length, hi: H, top: R.slice().sort((a, b) => b[1][3] - a[1][3]).slice(0, 3) }),
      `집도장_${name}_동네리포트.png`, `${name} 아파트 동네 리포트`, `${name} 아파트 동네 리포트 · 집도장\n${location.origin}${location.pathname}`); };
  mountScope();
  trendFig($("#sp2"), sdS ? { [dong || reg.name]: med84, [reg.sido + " 전체"]: sdS } : { [dong || reg.name]: med84 }, { [dong || reg.name]: SC[reg.sido] === "var(--ink)" ? "#0E7C86" : SC[reg.sido] || "#0E7C86", [reg.sido + " 전체"]: "#B9BFC7" });
  let shown = 10;
  const drawR = () => { $("#srl").innerHTML = recentRows.slice(0, shown).map(([c, r]) => { const d = String(r[0]);
      return `<a class="li" href="/c/${code}/${encodeURIComponent(c.s)}/${typeOf(r[1])}"><span class="dt num"><b>${+d.slice(6)}</b>${+d.slice(4, 6)}월</span><span class="nm"><b>${esc(c.n)}</b><span>${esc(c.d || "")} · ${sqp(typeOf(r[1]))} · ${r[2]}층</span>${(ph => ph ? hiNote(ph[3], ph[0], r[3]) : "")(r[4] ? null : prevHi(c, r))}</span><span class="pr num"><b class="${r[4] ? "cx" : ""}">${won(r[3])}</b>${r[4] ? `<span class="bdg b-cx">${r[4] === 2 ? "시세 제외" : "취소"}</span>` : prevHi(c, r) ? `<span class="bdg b-hi stamp">신고가</span>` : ""}</span></a>`; }).join("") || `<div class="msg">최근 60일 거래가 없어요.</div>`;
    $("#srm").style.display = shown < recentRows.length ? "block" : "none"; };
  $("#srm").onclick = () => { shown += 20; drawR(); }; drawR();
}


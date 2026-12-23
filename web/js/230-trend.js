/* 시장 흐름 맨 위: 시·도 한눈 요약 카드 */
function sumCard(sd, lm, i0) {
  const sp = (meta.sp || {})[sd] || [], sv = (meta.sv || {})[sd] || [], g = (meta.sg || {})[sd], n = meta.months.length;
  const v = sp[i0], e = n - 2, vNow = sv.slice(e - 3, e).reduce((a, x) => a + (x || 0), 0), vAgo = sv.slice(e - 15, e - 12).reduce((a, x) => a + (x || 0), 0);
  const vc = vNow && vAgo ? Math.round((vNow / vAgo - 1) * 100) : null, m0 = meta.months[e - 3] % 100, m1 = meta.months[e - 1] % 100;
  const dir = g == null ? null : g >= 3 ? ["u", "오르는 중"] : g <= -3 ? ["d", "내리는 중"] : ["f", "보합"];
  const ma = []; for (let i = i0 - 11; i <= i0; i++) { const w = [sp[i - 2], sp[i - 1], sp[i]].filter(x => x); ma.push(w.length ? w.reduce((a, x) => a + x, 0) / w.length : null); }
  const ok = ma.filter(x => x), lo = Math.min(...ok), hi = Math.max(...ok), W = 300, H = 38;
  const pts = ma.map((y, i) => y ? `${(i / 11 * W).toFixed(1)},${(H - 4 - (hi > lo ? (y - lo) / (hi - lo) : .5) * (H - 8)).toFixed(1)}` : null).filter(Boolean);
  const col = dir && dir[0] === "u" ? "var(--up)" : dir && dir[0] === "d" ? "var(--down)" : "var(--ink2)";
  return `<a class="tcard" href="/m/s/${sd}"><div class="th"><b>${sd}</b>${dir ? `<span class="tdir ${dir[0]}">${dir[1]}</span>` : ""}</div>
    <div class="tl">${lm}월 84㎡ 거래가 중간값</div><div class="tv num">${v ? won(v) : "-"}</div>
    <div class="tm"><span>1년 변동 <b class="num ${g > 0 ? "up" : g < 0 ? "dn" : ""}">${g == null ? "-" : (g > 0 ? "+" : "") + g + "%"}</b></span><span>${m0}~${m1}월 거래 ${vc == null ? "<b>-</b>" : `작년보다 <b class="num ${vc > 0 ? "up" : vc < 0 ? "dn" : ""}">${vc > 0 ? "+" : ""}${vc}%</b>`}</span></div>
    ${pts.length > 1 ? `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.join(" ")}" fill="none" stroke="${col}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>` : ""}</a>`;
}
/* 시장 흐름 가운데: 지역 하나씩 — 84㎡ 거래가 흐름 + 상승거래 비중 (고른 지역·기간은 유지) */
const figSt = { sd: "", p: 36 };
function mountFlow(sds) {
  const box = $("#flow"), sp = meta.sp || {}, su = meta.su || {}, sg = meta.sg || {}; if (!box) return;
  const L = sds.filter(k => sp[k] || su[k]); if (!L.length) { box.style.display = "none"; return; }
  if (!L.includes(figSt.sd)) figSt.sd = L[0];
  const i0 = meta.months.length - 2;
  const draw = () => {
    const sd = figSt.sd, p = sp[sd] || [], u = su[sd] || [];
    const w = [p[i0 - 2], p[i0 - 1], p[i0]].filter(x => x), pv = w.length ? w.reduce((x, y) => x + y, 0) / w.length : null, g = sg[sd];
    const wu = [u[i0 - 2], u[i0 - 1], u[i0]].filter(x => x != null), uv = wu.length >= 2 ? wu.reduce((x, y) => x + y, 0) / wu.length : null;
    box.innerHTML = `<div class="card-h"><h2>지역별 흐름</h2><div class="seg" id="fpp"><button data-p="12">1년</button><button data-p="36">3년</button></div></div>
      <div class="chips" id="fsd">${L.map(k => `<button class="chip ${k === sd ? "on" : ""}" data-s="${k}">${k}</button>`).join("")}</div>
      <div class="flow2">
        <div><div class="fh"><span>84㎡ 거래가</span><b class="num">${pv ? wonS(Math.round(pv)) : "-"}</b><small>최근 3개월 평균${g != null ? ` · 같은 단지 1년 <em class="${g > 0 ? "up" : g < 0 ? "dn" : ""}">${g > 0 ? "+" : ""}${g}%</em>` : ""}</small></div>${figHTML("hp", 200)}</div>
        <div><div class="fh"><span>상승거래 비중</span><b class="num ${uv >= 50 ? "up" : "dn"}">${uv != null ? Math.round(uv) + "%" : "-"}</b><small>${uv != null ? `최근 3개월 평균 · 직전 거래보다 1% 넘게 오른 거래 · <a href="/rank/ud/-/${encodeURIComponent("s:" + sd)}">달별로 보기 ›</a>` : "비교할 거래가 적어요"}</small></div>${figHTML("hu", 200)}</div>
      </div>
      <p class="sub fn">선은 3개월 평균 · 상승거래 비중은 같은 단지·같은 평형의 직전 거래보다 1% 넘게 비싸게 팔린 거래의 비율이에요. 50% 위(빨강)면 절반 넘게 올라서 팔렸다는 뜻 · 신고 중인 이번 달 제외</p>`;
    box.querySelectorAll("#fpp button").forEach(b => { b.classList.toggle("on", +b.dataset.p === figSt.p); b.onclick = () => { figSt.p = +b.dataset.p; draw(); }; });
    box.querySelectorAll("#fsd .chip").forEach(b => b.onclick = () => { figSt.sd = b.dataset.s; draw(); });
    if (sp[sd]) smoothFig($("#hp"), { [sd]: sp[sd] }, { col: { [sd]: SC[sd] || "var(--ink)" }, per: figSt.p, what: "84㎡ 3개월 평균" });
    if (su[sd]) smoothFig($("#hu"), { [sd]: su[sd] }, { col: { [sd]: "var(--ink)" }, per: figSt.p, base: 50, fmt: v => `${Math.round(v)}%`, what: "상승거래 비중 3개월 평균" });
  };
  draw();
}
async function viewTrend() {
  document.title = `${SCOPE} 아파트 시장 흐름 · 집도장`;
  let recent; try { recent = await getJSON("data/recent.json"); } catch (e) { return fail(); }
  const isNew = recent.mode === "new", sp = meta.sp || {};
  // 지난달(마감된 달) 84㎡ 중간값과 1년 전 비교 — 시·도별
  const i0 = meta.months.length - 2;
  const lm = meta.months[i0] % 100;
  show(`
    ${scopeBar("", "")}
    <div class="tr-top"><div class="tr-h"><h1>시장 흐름</h1>${GROUPS.length > 1 ? `<div class="seg" id="tgrp">${GROUPS.map(([k, l]) => `<button data-g="${k}" class="${k === trGroup ? "on" : ""}">${l}</button>`).join("")}</div>` : ""}</div>
      <div class="tsum">${grpSidos().map(k => sumCard(k, lm, i0)).join("")}</div></div>
    <div class="hgrid">
      <section class="card s12" id="flow"></section>
      <section class="card s12"><div class="card-h"><h2>월별 거래량 흐름</h2><div class="lg" id="vlg"></div></div>
        <div id="vnav"></div>${figHTML("hv", 210)}<p class="sub fn f6">월별 매매 건수(취소 제외) · 신고 중인 이번 달 제외, 지난달은 조금 더 늘 수 있음</p></section>
      <section class="card s12"><div class="card-h"><h2>지역 순위</h2><select id="rks" aria-label="순위 기준">${RANK.map(([k, l]) => `<option value="${k}" ${k === rankKey ? "selected" : ""}>${l}</option>`).join("")}</select></div>
        <div class="cols3">${grpSidos().map(k => `<div><h3>${k}</h3><div id="rk-${k}"></div></div>`).join("")}</div></section>
      ${isNew ? `<section class="card s12" id="today"></section>` : ""}
      <section class="card s12">
        <div class="card-h"><h2>${isNew ? "새로 신고된 거래" : "최근 계약된 거래"}</h2><div class="seg"><button data-hi="0" class="${!recentHi ? "on" : ""}">전체</button><button data-hi="1" class="${recentHi ? "on" : ""}">신고가</button></div></div>
        <div id="rl"></div><button class="more" id="rm">더 보기</button></section>
      <details class="card s12"><summary><h2>시·군·구 요약표 · 최근 1년</h2></summary><div class="in">
        <div class="chips" id="sido">${SIDO.map(s => `<button class="chip ${s === homeSido ? "on" : ""}" data-s="${s}">${s}</button>`).join("")}</div>
        <p class="sub" style="margin:8px 0">해제 거래 제외 · 평당가 = 거래금액 ÷ 전용면적(평), 만원 · 제목을 누르면 정렬</p>
        <div class="scroll"><table><thead><tr>${SUMCOLS.map(([k, l]) => `<th class="${k === "name" ? "" : "r "}sortable" data-k="${k}">${l}</th>`).join("")}</tr></thead><tbody id="sumt"></tbody></table></div></div></details>
    </div>
    <details class="foot"><summary>계산 기준</summary>계약일 기준이고 신고 기한이 30일이라 최근 거래는 더 늘어요. 맨 위 요약의 '오르는 중'은 같은 단지끼리 비교한 1년 변동이 +3% 이상, '내리는 중'은 −3% 이하, 그 사이는 '보합'이에요. 거래량은 신고가 거의 끝난 최근 3개월을 작년 같은 3개월과 비교했어요. 작은 그래프와 84㎡ 흐름의 굵은 선은 월 중간값의 3개월 평균이에요. 상승거래 비중은 같은 단지·같은 평형의 직전 정상 거래보다 1% 넘게 비싸게 팔린 거래의 비율이에요(직거래 제외, 1% 안은 보합, 층·향 차이는 반영하지 않아요). 한 달 비교 건수가 30건이 안 되면 비워 둬요. 취소·시세와 크게 다른 거래는 가격 계산에서 뺐어요. 신고가는 최근 3년 안 같은 평형의 이전 최고가를 넘은 거래, 1년 변동은 같은 단지끼리 비교한 변동률의 중간값이에요. 비교 단지가 적은 곳은 <span class="few">거래 적음</span>으로 표시했어요.</details>${srcFoot(["rt", "ap"])}`);
  mountFlow(grpSidos());
  mountVol();
  if ($("#tgrp")) $("#tgrp").querySelectorAll("button").forEach(b => b.onclick = () => { trGroup = b.dataset.g; volSel.sd = ""; volSel.g = volSel.code = volSel.dong = ""; viewTrend(); });
  const drawRank = () => grpSidos().forEach(sd => {
    const list = regions.filter(r => r.sido === sd && rv(r, rankKey) != null).sort((a, b) => rv(b, rankKey) - rv(a, rankKey));
    const mx = Math.max(...list.map(r => Math.abs(rv(r, rankKey))), 1);
    $(`#rk-${sd}`).innerHTML = list.slice(0, 10).map((r, i) => { const v = rv(r, rankKey);
      const txt = rankKey === "m84" ? wonS(v) : rankKey === "ppa" ? v.toLocaleString() + "만" : rankKey === "n" ? v.toLocaleString() + "건" : rankKey === "jr" ? v + "%" : "";
      return `<a class="rk" href="/m/${r.code}"><span class="n num">${i + 1}</span><span class="nm">${esc(r.name)}</span>
      <span class="bar"><i style="width:${(Math.abs(v) / mx * 100).toFixed(1)}%;${rankKey === "g" && v < 0 ? "background:var(--down)" : ""}"></i></span>
      <span class="v num">${txt ? `<b>${txt}</b>` : ""}${rankKey !== "n" && rankKey !== "jr" ? chg(r.g) + few(r.g != null && (r.ng || 0) < 10) : ""}</span></a>`; }).join("") || `<div class="msg">자료가 없어요.</div>`;
  });
  let shown = 8;
  const drawRecent = () => {
    const items = recent.items.filter(x => !recentHi || x.h);
    $("#rl").innerHTML = items.slice(0, shown).map(x => { const r = byCode[x.g], d = String(x.dt);
      return `<a class="li" href="/c/${x.g}/${encodeURIComponent(x.s)}/${typeOf(x.a)}"><span class="dt num"><b>${+d.slice(6)}</b>${+d.slice(4, 6)}월</span>
        <span class="nm"><b>${esc(x.n)}</b><span>${esc(r ? r.name : "")} · ${sqp(typeOf(x.a))} · ${x.f}층${x.d ? " · 직거래" : ""}</span>${x.h && !x.x ? hiNote(x.pv, x.pd, x.v) : ""}</span>
        <span class="pr num"><b class="${x.x ? "cx" : ""}">${won(x.v)}</b>${x.x ? `<span class="bdg b-cx">${x.x === 2 ? "시세 제외" : "취소"}</span>` : x.h ? `<span class="bdg b-hi stamp">신고가</span>` : ""}</span></a>`; }).join("") || `<div class="msg">해당 거래가 없습니다.</div>`;
    $("#rm").style.display = shown < items.length ? "block" : "none";
  };
  const drawSum = () => {
    const list = regions.filter(r => r.sido === homeSido).sort((a, b) => sumKey === "name" ? a.name.localeCompare(b.name) : (rv(b, sumKey) ?? -1e9) - (rv(a, sumKey) ?? -1e9));
    $("#sumt").innerHTML = list.map(r => { const x = r.s12 || {}; return `<tr><td><a href="/m/${r.code}" style="font-weight:700;color:var(--teal-dk)">${esc(r.name)}</a></td>
      <td class="r num">${(x.n || 0).toLocaleString()}</td><td class="r num">${x.avg ? wonS(x.avg) : "-"}</td><td class="r num">${x.med ? wonS(x.med) : "-"}</td>
      <td class="r num">${x.ppa ? x.ppa.toLocaleString() : "-"}</td><td class="r num">${x.a84 ? wonS(x.a84) : "-"}</td><td class="r num">${r.g == null ? "-" : chg(r.g) + few((r.ng || 0) < 10)}</td><td class="r num">${(x.cx || 0).toLocaleString()}</td></tr>`; }).join("");
    pv.querySelectorAll("th.sortable").forEach(th => th.classList.toggle("on", th.dataset.k === sumKey));
  };
  $("#rks").onchange = e => { rankKey = e.target.value; drawRank(); };
  pv.querySelectorAll("#sido .chip").forEach(b => b.onclick = () => { homeSido = b.dataset.s; pv.querySelectorAll("#sido .chip").forEach(x => x.classList.toggle("on", x === b)); drawSum(); });
  pv.querySelectorAll("[data-hi]").forEach(b => b.onclick = () => { recentHi = b.dataset.hi === "1"; shown = 8; pv.querySelectorAll("[data-hi]").forEach(x => x.classList.toggle("on", x === b)); drawRecent(); });
  $("#rm").onclick = () => { shown += 15; drawRecent(); };
  pv.querySelectorAll("th.sortable").forEach(th => th.onclick = () => { sumKey = th.dataset.k; drawSum(); });
  drawRank(); drawRecent(); drawSum(); mountScope(); mountToday(recent.items, SCOPE);
}


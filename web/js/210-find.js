/* 관심 단지(휴대폰 아래 메뉴 '관심'): 홈의 관심 단지 칸을 한 화면으로 */
/* 조건으로 단지 찾기: 예산·평형대·지역·준공 → 최근 1년 실거래 중간값으로 조건에 맞는 단지 (data/find/<시·도>.json, 고른 시·도만 받음)
   주소에 조건을 담아(/find?k=s&b=7&p=m&sd=경기&g=41463,41465&y=10&o=v) 뒤로 가기·링크 공유에도 그대로 */
const FIND_P = [["s", "20평대", "전용 59㎡ 안팎"], ["m", "30평대", "전용 74·84㎡"], ["l", "40평대 이상", "전용 100㎡ 넘게"]];
const FIND_Y = [["", "전체"], ["5", "5년 이내"], ["10", "10년 이내"], ["20", "20년 이내"]];
const FIND_O = [["v", "가성비"], ["n", "신축"], ["h", "대단지"], ["p", "낮은 가격"]];
async function viewFind() {
  document.title = "조건으로 단지 찾기 · 집도장";
  const q = new URLSearchParams(location.search), sds = SIDO.length ? SIDO : SIDO_ORDER;
  const F = { k: q.get("k") === "j" ? "j" : "s", b: +q.get("b") || 0, p: ["s", "m", "l"].includes(q.get("p")) ? q.get("p") : "m",
    sd: sds.includes(q.get("sd")) ? q.get("sd") : "서울", g: (q.get("g") || "").split(",").filter(c => byCode[c]), y: q.get("y") || "", o: q.get("o") || "v" };
  let shown = 30;
  const save = () => { const u = new URLSearchParams({ k: F.k, ...(F.b ? { b: F.b } : {}), p: F.p, sd: F.sd, ...(F.g.length ? { g: F.g.join(",") } : {}), ...(F.y ? { y: F.y } : {}), o: F.o });
    history.replaceState(null, "", `/find?${u}`); };
  show(`<div class="pg-h"><h1>조건으로 단지 찾기</h1><p class="sub">최근 1년 실거래 중간값으로 예산·평형·지역·준공에 맞는 단지를 보여드려요</p></div>
    <section class="card fd"><div id="fdf"></div></section><section class="card"><div id="fdr"><div class="msg">불러오는 중…</div></div></section>`);
  let data = null, dataSd = "";
  const load = async () => { if (dataSd === F.sd && data) return data; try { data = await getJSON(`data/find/${F.sd}.json`); dataSd = F.sd; } catch (e) { data = null; } return data; };
  const seg = (key, L) => `<div class="seg">${L.map(([v, l]) => `<button data-f="${key}" data-v="${v}" class="${String(F[key]) === v ? "on" : ""}">${l}</button>`).join("")}</div>`;
  const form = () => {
    const regs = regions.filter(r => r.sido === F.sd && !isLocal(r.code)).sort((a, b) => a.name.localeCompare(b.name));
    $("#fdf").innerHTML = `
      <div class="fd-r"><span class="fd-l">찾는 것</span>${seg("k", [["s", "매매"], ["j", "전세"]])}</div>
      <div class="fd-r"><span class="fd-l">예산</span><div class="fd-b"><label class="fd-in"><input id="fdb" type="number" inputmode="decimal" min="0" step="0.5" placeholder="예: 7" value="${F.b || ""}"><span>억 원 이하</span></label>
        <div class="chips">${(F.k === "j" ? [2, 3, 4, 5, 7] : [3, 5, 7, 10, 15]).map(v => `<button class="chip ${F.b === v ? "on" : ""}" data-bq="${v}">${v}억</button>`).join("")}</div></div></div>
      <div class="fd-r"><span class="fd-l">평형</span>${seg("p", FIND_P.map(([v, l]) => [v, l]))}</div>
      <div class="fd-r"><span class="fd-l">지역</span><div class="fd-b"><div class="chips">${sds.map(k => `<button class="chip ${F.sd === k ? "on" : ""}" data-sd="${k}">${k}</button>`).join("")}</div>
        ${regs.length > 1 ? `<div class="chips fd-g"><button class="chip ${F.g.length ? "" : "on"}" data-g="">${F.sd} 전체</button>${regs.map(r => `<button class="chip ${F.g.includes(r.code) ? "on" : ""}" data-g="${r.code}">${esc(r.name)}</button>`).join("")}</div>` : ""}</div></div>
      <div class="fd-r"><span class="fd-l">준공</span>${seg("y", FIND_Y)}</div>`;
    $("#fdf").querySelectorAll("[data-f]").forEach(b => b.onclick = () => { F[b.dataset.f] = b.dataset.v; if (b.dataset.f === "k") F.b = 0; shown = 30; redraw(); });
    $("#fdf").querySelectorAll("[data-bq]").forEach(b => b.onclick = () => { F.b = F.b === +b.dataset.bq ? 0 : +b.dataset.bq; shown = 30; redraw(); });
    $("#fdf").querySelectorAll("[data-sd]").forEach(b => b.onclick = () => { F.sd = b.dataset.sd; F.g = []; shown = 30; redraw(); });
    $("#fdf").querySelectorAll("[data-g]").forEach(b => b.onclick = () => { const c = b.dataset.g; F.g = !c ? [] : F.g.includes(c) ? F.g.filter(x => x !== c) : [...F.g, c]; shown = 30; redraw(); });
    const gbox = $("#fdf .fd-g"), on1 = gbox && gbox.querySelector(".chip.on[data-g]:not([data-g=''])"); if (on1 && gbox.scrollTop === 0) gbox.scrollTop = Math.max(0, on1.offsetTop - gbox.offsetTop - 8);  // 고른 시·군·구가 보이게
    const inp = $("#fdb"); let tm; inp.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { F.b = Math.max(0, parseFloat(inp.value) || 0); shown = 30; save(); results(); syncBq(); }, 350); };
  };
  const syncBq = () => $("#fdf").querySelectorAll("[data-bq]").forEach(b => b.classList.toggle("on", F.b === +b.dataset.bq));
  const results = async () => {
    const box = $("#fdr"); const D = await load(); if (!box.isConnected) return;
    if (!D) { box.innerHTML = `<div class="msg">자료를 불러오지 못했어요. 인터넷 연결을 확인한 뒤 다시 열어 주세요.</div>`; return; }
    const j = F.k === "j", P = F.p, cy = +String(D.asof).slice(0, 4);
    const val = e => { const b = e[9][P]; return !b ? 0 : j ? b[3] : b[0]; }, cnt = e => { const b = e[9][P]; return !b ? 0 : j ? b[4] : b[1]; };
    // 가성비 기준: 같은 시·군·구, 비슷한 연식(5년 묶음), 같은 평형대 단지들의 중간값(매매는 ㎡당 가격, 전세는 보증금). 묶음이 3곳 미만이면 시·군·구 전체로
    const band = e => e[4] ? Math.floor(e[4] / 5) * 5 : 0, base = {};
    D.list.forEach(e => { const b = e[9][P]; if (!b || !(j ? b[4] : b[1])) return; const v = j ? b[3] : b[2];
      (base[e[1]] = base[e[1]] || []).push(v); if (band(e)) (base[e[1] + ":" + band(e)] = base[e[1] + ":" + band(e)] || []).push(v); });
    Object.keys(base).forEach(c => base[c] = base[c].length >= 3 ? md(base[c]) : null);
    const baseOf = e => base[e[1] + ":" + band(e)] ? [base[e[1] + ":" + band(e)], 1] : base[e[1]] ? [base[e[1]], 0] : [null, 0];
    const rel = e => { const b = e[9][P], [m] = baseOf(e); return m && b ? ((j ? b[3] : b[2]) / m - 1) * 100 : null; };
    let L = D.list.filter(e => cnt(e) > 0 && (!F.b || val(e) <= F.b * 10000) && (!F.g.length || F.g.includes(e[1])) && (!F.y || (e[4] && cy - e[4] <= +F.y)));
    const few = e => cnt(e) < 3 || (e[5] && e[5] < 100) ? 1 : 0;  // 거래 3건 미만이나 100세대 미만 단지는 가성비 비교에서 뒤로
    const by = { v: (a, b) => few(a) - few(b) || (rel(a) ?? 99) - (rel(b) ?? 99), n: (a, b) => (b[4] || 0) - (a[4] || 0) || (b[5] || 0) - (a[5] || 0),
      h: (a, b) => (b[5] || 0) - (a[5] || 0) || (b[4] || 0) - (a[4] || 0), p: (a, b) => val(a) - val(b) };
    L.sort(by[F.o] || by.v);
    const pl = FIND_P.find(x => x[0] === P);
    const row = e => { const r = byCode[e[1]], v = rel(e), n = cnt(e);
      return `<a class="fdi" href="/c/${e[1]}/${encodeURIComponent(e[0])}"><span class="nm"><b>${esc(e[2])}</b><small>${esc(r ? r.name : "")} ${esc(e[3])}${e[4] ? ` · ${e[4]}년` : ""}${e[5] ? ` · ${e[5].toLocaleString()}세대` : ""}</small>
        ${v != null && !few(e) ? `<small class="fdv ${Math.abs(v) < 3 ? "" : v < 0 ? "dn" : "up"}">${esc(r ? r.name : "")} ${baseOf(e)[1] ? `${band(e)}~${String(band(e) + 4).slice(2)}년 준공` : "같은 평형대"} 단지보다 ${Math.abs(v) < 3 ? "비슷" : `${Math.abs(v).toFixed(0)}% ${v < 0 ? "낮음" : "높음"}`}</small>` : ""}</span>
        <span class="pr num"><b>${won(val(e))}</b><small>${j ? "전세 " : ""}1년 중간값 · ${n}건${n < 3 ? " · 거래 적음" : ""}</small></span></a>`; };
    box.innerHTML = `<div class="card-h"><h2>조건에 맞는 단지 <span class="num" style="color:var(--teal)">${L.length.toLocaleString()}곳</span></h2>${seg("o", FIND_O)}</div>
      <p class="sub fd-sumr" style="margin:0 0 8px"><button class="tshare" id="fdlink" type="button">이 조건 링크 복사</button> ${F.g.length ? F.g.map(c => byCode[c].name).join("·") : F.sd + " 전체"} · ${pl[1]}(${pl[2]}) · ${j ? "전세" : "매매"} ${F.b ? `${F.b}억 이하` : "예산 무관"}${F.y ? ` · 준공 ${F.y}년 이내` : ""}</p>
      ${L.slice(0, shown).map(row).join("") || `<div class="msg">조건에 맞는 단지가 없어요. 예산을 올리거나 지역·준공 조건을 넓혀 보세요.</div>`}
      ${shown < L.length ? `<button class="more" id="fdm">더 보기 (${(L.length - shown).toLocaleString()}곳 남음)</button>` : ""}
      <details class="foot"><summary>계산 기준</summary>국토교통부 실거래가, ${ymd(D.asof)} 계약분까지. 가격은 최근 1년 이 평형대 거래(취소·시세와 크게 다른 거래 제외)의 중간값이라 지금 호가와 다를 수 있어요.
        '가성비'는 같은 시·군·구에서 비슷한 시기(5년 묶음)에 준공한 같은 평형대 단지들의 중간값과 비교해요(매매는 ㎡당 가격, 전세는 보증금). 거래가 3건 미만이거나 100세대 미만인 단지는 비교하지 않고 뒤에 보여요. 신축·대단지·학군·역 거리 같은 조건은 가격에 이미 반영돼 있을 수 있어요.</details>`;
    box.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { F.o = b.dataset.v; save(); results(); });
    if ($("#fdm")) $("#fdm").onclick = () => { shown += 30; results(); };
    $("#fdlink").onclick = async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(location.href); b.textContent = "복사했어요"; } catch (er) { prompt("아래 주소를 복사하세요", location.href); } };
  };
  const redraw = () => { save(); form(); results(); };
  redraw();
}

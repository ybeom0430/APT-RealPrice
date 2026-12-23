const SC = { 서울: "#0E7C86", 경기: "var(--ink)", 인천: "#D08A1E" };  // setSidos에서 시·도마다 채운다
function trendFig(el, series, colors, opt = {}) {  // series: {이름: [36개월 값|null]} · opt: 거래량처럼 다른 단위일 때
  const fmtA = opt.axis || wonS, fmtT = opt.tip || won, what = opt.what || "84㎡ 중간값", ok = p => opt.zero ? p != null : !!p;
  mountFig(el, (W, H) => {
    const L = 8, R = 46, T = 10, B = 22, n = meta.months.length, bw = (W - L - R) / n;
    const all = Object.values(series).map(v => v.slice(0, -1)).flat().filter(ok); if (!all.length) all.push(0, 1);
    const st = opt.zero ? Math.max(1, Math.ceil(niceStep(Math.max(...all) / 4 || 1))) : niceStep((Math.max(...all) - Math.min(...all)) / 4 || 1000), lo = opt.zero ? 0 : Math.max(0, Math.floor(Math.min(...all) / st) * st), hi = Math.ceil(Math.max(...all) / st) * st;
    const x = i => L + i * bw + bw / 2, y = v => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
    let s = "";
    for (let v = lo; v <= hi + 1; v += st) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--grid)"/><text x="${W - R + 6}" y="${y(v) + 4}" font-size="11" fill="var(--ink3)">${fmtA(v)}</text>`;
    meta.months.forEach((m, i) => { if (m % 100 === 1) s += `<text x="${x(i)}" y="${H - 5}" font-size="11" text-anchor="middle" fill="var(--ink3)">${Math.floor(m / 100)}</text>`; });
    Object.entries(series).forEach(([k, v]) => {
      const col = (colors || SC)[k], dash = col === "#B9BFC7" ? ` stroke-dasharray="5 4"` : "";
      s += `<polyline points="${v.map((p, i) => ok(p) && i < n - 1 ? `${x(i).toFixed(1)},${y(p).toFixed(1)}` : null).filter(Boolean).join(" ")}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linejoin="round"${dash}/>`;
      const li = v.slice(0, n - 1).map((p, i) => ok(p) ? i : -1).filter(i => i >= 0).pop();
      if (li != null && !dash) s += `<circle cx="${x(li)}" cy="${y(v[li])}" r="3.5" fill="${col}"/>`;
    });
    s += `<rect x="${L}" y="${T}" width="${Math.max(0, W - L - R)}" height="${H - T - B}" fill="transparent" class="hit"/>`;
    $("svg", el).innerHTML = s;
    const hit = $(".hit", el);
    hit.onmousemove = e => { const r = el.getBoundingClientRect(), i = Math.max(0, Math.min(n - 2, Math.floor((e.clientX - r.left - L) / bw))), m = meta.months[i];
      tipAt(el, x(i), T + 10, `${Math.floor(m / 100)}년 ${m % 100}월 · ${what}<br>${Object.entries(series).map(([k, v]) => `${esc(k)} <b>${ok(v[i]) ? fmtT(v[i]) : "-"}</b>`).join("<br>")}`); };
    hit.onmouseleave = () => hideTip(el);
  });
}
/* 흐름 그래프(보기 좋게): 3개월 평균 굵은 선 + 월 값 옅은 선, 끝에 이름표, 손 올리면 세로선
   series: {이름: [월 값|null]} · o: {per 개월, mode "won"|"pct"(기간 처음=0%)|"raw", base(가운데 기준선), fmt, what, col} */
function smoothFig(el, series, o = {}) {
  const n = meta.months.length, end = n - 2, per = o.per || 36, st = Math.max(2, end - per + 1), mode = o.mode || "won";
  const ma = v => v.map((_, i) => { const w = [v[i - 2], v[i - 1], v[i]].filter(x => x != null && x !== 0); return i <= end && w.length >= 2 ? w.reduce((a, x) => a + x, 0) / w.length : null; });
  const S = Object.entries(series).map(([k, v]) => { const m = ma(v), b = m[st] || m.slice(st).find(x => x);
    const tr = x => x == null || !x && mode !== "raw" ? null : mode === "pct" ? (b ? (x / b - 1) * 100 : null) : x;
    return { k, raw: v.map((x, i) => i <= end ? tr(x) : null), sm: m.map(tr), rawV: v, smV: m, col: (o.col || SC)[k] || "var(--ink)" }; });
  const fmt = mode === "pct" ? (v => `${v > 0 ? "+" : ""}${v.toFixed(1)}%`) : (o.fmt || wonS), fmtA = mode === "pct" ? (v => `${v > 0 ? "+" : ""}${Math.round(v)}%`) : (o.fmtA || o.fmt || wonS);
  mountFig(el, (W, H) => {
    const narrow = W < 520, L = narrow ? 36 : 44, R = S.length === 1 ? 10 : o.noName ? (narrow ? 50 : 58) : narrow ? 70 : 96, T = 12, B = 24, cnt = end - st + 1, bw = (W - L - R) / Math.max(1, cnt - 1);
    const vals = S.flatMap(s => s.sm.slice(st, end + 1).concat(o.raw ? s.raw.slice(st, end + 1) : [])).filter(x => x != null);
    if (o.base != null) vals.push(o.base); if (mode === "pct") vals.push(0); if (!vals.length) vals.push(0, 1);
    let lo = Math.min(...vals), hi = Math.max(...vals); if (o.base == null && mode === "won") { const pd = (hi - lo) * .4; lo = Math.max(0, lo - pd); hi += pd * .25; }  // 금액은 위아래 여유를 둬 오르내림이 과장돼 보이지 않게
    const step = niceStep((hi - lo) / 4 || 1); lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
    const x = i => L + (i - st) * bw, y = v => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
    let s = "";
    for (let v = lo; v <= hi + step / 2; v += step) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${(mode === "pct" && Math.abs(v) < 1e-9) || v === o.base ? "var(--ink3)" : "var(--grid)"}"${v === o.base ? ' stroke-dasharray="4 3"' : ""}/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="var(--ink3)">${fmtA(v)}</text>`;
    for (let i = st; i <= end; i++) { const m = meta.months[i];
      if (per <= 13 ? (m % 100) % 3 === 0 || i === st : m % 100 === 1) s += `<text x="${x(i)}" y="${H - 6}" font-size="11" text-anchor="middle" fill="var(--ink3)">${per <= 13 ? `${m % 100}월` : Math.floor(m / 100)}</text>`; }
    // 거래가 없는 달이 2달 이하면 앞뒤를 이어 그린다(끝에 점 하나만 떠 보이지 않게). 그보다 길면 끊는다
    const line = (arr, col, w, op) => { let d = "", on = false, gap = 0; for (let i = st; i <= end; i++) { const v = arr[i]; if (v == null) { if (++gap > 2) on = false; continue; } d += `${on ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`; on = true; gap = 0; }
      return d ? `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" opacity="${op}"/>` : ""; };
    if (o.raw) S.forEach(q => { s += line(q.raw, q.col, 1.2, .28); });
    if (S.length === 1) { const q = S[0], pts = []; for (let i = st; i <= end; i++) if (q.sm[i] != null) pts.push([x(i), y(q.sm[i])]);
      if (pts.length > 1) { const yb = o.base != null ? y(o.base) : H - B, poly = `M${pts[0][0]},${yb}` + pts.map(p => `L${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("") + `L${pts[pts.length - 1][0]},${yb}Z`;
        if (o.base != null) { const id = "c" + Math.random().toString(36).slice(2, 7);
          s += `<clipPath id="${id}a"><rect x="0" y="0" width="${W}" height="${yb}"/></clipPath><clipPath id="${id}b"><rect x="0" y="${yb}" width="${W}" height="${H}"/></clipPath>`
            + `<path d="${poly}" fill="var(--up)" opacity=".16" clip-path="url(#${id}a)"/><path d="${poly}" fill="var(--down)" opacity=".16" clip-path="url(#${id}b)"/>`; }
        else s += `<path d="${poly}" fill="${q.col}" opacity=".07"/>`; } }
    S.forEach(q => { s += line(q.sm, q.col, 2.6, 1); });
    const tags = S.map(q => { let i = end; while (i >= st && q.sm[i] == null) i--; return i >= st ? { q, i, v: q.sm[i], yy: y(q.sm[i]) } : null; }).filter(Boolean).sort((a, b) => a.yy - b.yy);
    for (let j = 1; j < tags.length; j++) if (tags[j].yy - tags[j - 1].yy < 15) tags[j].yy = tags[j - 1].yy + 15;
    tags.forEach(t => { s += `<circle cx="${x(t.i)}" cy="${y(t.v)}" r="3.6" fill="${t.q.col}"/>` + (S.length === 1 ? "" : `<text x="${x(end) + 8}" y="${t.yy + 4}" font-size="12" font-weight="700" fill="${t.q.col}">${S.length > 1 && !o.noName ? esc(t.q.k) + " " : ""}<tspan font-weight="800">${fmt(t.v)}</tspan></text>`); });
    s += `<line class="vg" x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="var(--ink)" stroke-width="1" opacity="0"/><g class="vd"></g><rect x="${L}" y="${T}" width="${Math.max(0, W - L - R)}" height="${H - T - B}" fill="transparent" class="hit"/>`;
    $("svg", el).innerHTML = s;
    const hit = $(".hit", el), vg = $(".vg", el), vd = $(".vd", el);
    hit.onmousemove = e => { const r = el.getBoundingClientRect(), i = Math.max(st, Math.min(end, Math.round((e.clientX - r.left - L) / bw) + st)), m = meta.months[i];
      vg.setAttribute("x1", x(i)); vg.setAttribute("x2", x(i)); vg.setAttribute("opacity", ".25");
      vd.innerHTML = S.filter(q => q.sm[i] != null).map(q => `<circle cx="${x(i)}" cy="${y(q.sm[i])}" r="4" fill="#fff" stroke="${q.col}" stroke-width="2"/>`).join("");
      tipAt(el, x(i), T + 6, `${Math.floor(m / 100)}년 ${m % 100}월 · ${o.what || "3개월 평균"}<br>${S.map(q => `${esc(q.k)} <b>${q.sm[i] != null ? fmt(q.sm[i]) : "-"}</b>${o.raw && q.rawV[i] ? ` <span style="opacity:.7">(그달 ${(o.fmtRaw || o.fmt || wonS)(q.rawV[i])})</span>` : ""}`).join("<br>")}`); };
    hit.onmouseleave = () => { hideTip(el); vg.setAttribute("opacity", "0"); vd.innerHTML = ""; };
  });
}
/* 시장 흐름: 월별 거래량 — 수도권 → 시·도 → 시·군·구 → 동 */
const volSel = { sd: "", g: "", code: "", dong: "" }, dongVolCache = {};
async function dongVols(code) {  // 동별 월 거래량(취소 제외) — 단지 목록 + 거래 파일에서 계산
  if (dongVolCache[code]) return dongVolCache[code];
  const [cl, tr] = await Promise.all([getJSON(`data/c/${code}.json`), getJSON(`data/t/${code}.json`)]);
  const dOf = {}; cl.forEach(c => { dOf[c.s] = c.d || "기타"; });
  const mi = {}; meta.months.forEach((m, i) => { mi[m] = i; });
  const out = {};
  Object.entries(tr).forEach(([seq, rows]) => { const d = dOf[seq]; if (!d) return;
    const v = out[d] = out[d] || meta.months.map(() => 0);
    rows.forEach(r => { const i = mi[Math.floor(r[0] / 100)]; if (!r[4] && i != null) v[i]++; }); });
  return dongVolCache[code] = out;
}
async function mountVol() {
  const nav = $("#vnav"), fig = $("#hv"); if (!nav || !fig) return;
  const S = volSel, sv = meta.sv || {}, chips = (L, on, key) => `<div class="chips vrow">${L.map(([v, t]) => `<button class="chip ${v === on ? "on" : ""}" data-${key}="${esc(v)}">${esc(t)}</button>`).join("")}</div>`;
  const sum = rs => meta.months.map((_, i) => rs.reduce((a, r) => a + ((r.vol || [])[i] || 0), 0));
  let rows = chips([["", (GROUPS.find(g => g[0] === trGroup) || [, SCOPE])[1]], ...grpSidos().map(k => [k, k])], S.sd, "sd");
  let series, colors = SC, name = "";
  const gs = S.sd ? cityGroups(S.sd) : [], g = gs.find(x => x.k === S.g), reg = S.code && byCode[S.code];
  if (!S.sd) series = Object.fromEntries(grpSidos().filter(k => sv[k]).map(k => [k, sv[k]]));
  else {
    rows += chips([["", `${S.sd} 전체`], ...gs.map(x => [x.k, x.multi ? gName(x) + " ›" : rName(x.rs[0])])], S.g, "g");
    if (g && g.multi) rows += chips([["", `${gName(g)} 전체`], ...g.rs.map(r => [r.code, r.name])], S.code, "code");
    if (reg) {
      let dv = null; try { dv = await dongVols(reg.code); } catch (e) {}
      if (S.code !== reg.code || !$("#vnav")) return;
      const ds = dv ? Object.keys(dv).filter(d => d !== "기타").sort((a, b) => dv[b].reduce((x, y) => x + y, 0) - dv[a].reduce((x, y) => x + y, 0)) : [];
      if (ds.length) rows += chips([["", `${rName(reg)} 전체`], ...ds.map(d => [d, d])], S.dong, "dong");
      name = S.dong && dv && dv[S.dong] ? S.dong : rName(reg);
      series = { [name]: name === S.dong ? dv[S.dong] : reg.vol };
    } else if (g) { name = gName(g); series = { [name]: g.multi ? sum(g.rs) : g.rs[0].vol }; }
    else { name = S.sd; series = { [name]: sv[S.sd] || sum(regions.filter(r => r.sido === S.sd)) }; }
    colors = { [name]: SC[S.sd] || "#0E7C86" };
  }
  nav.innerHTML = rows;
  $("#vlg").innerHTML = Object.keys(series).map(k => `<span><i style="background:${colors[k]}"></i>${esc(k)}</span>`).join("");
  nav.querySelectorAll("button").forEach(b => b.onclick = () => {
    const d = b.dataset;
    if ("sd" in d) Object.assign(S, { sd: d.sd, g: "", code: "", dong: "" });
    else if ("g" in d) { const x = gs.find(y => y.k === d.g); Object.assign(S, { g: d.g, code: x && !x.multi ? x.rs[0].code : "", dong: "" }); }
    else if ("code" in d) Object.assign(S, { code: d.code, dong: "" });
    else if ("dong" in d) S.dong = d.dong;
    mountVol();
  });
  fig.outerHTML = figHTML("hv", 210);  // 새 그림판(이전 그래프의 크기 감시를 끊음)
  trendFig($("#hv"), series, colors, { zero: true, axis: v => v.toLocaleString(), tip: v => v.toLocaleString() + "건", what: "매매 거래량" });
}

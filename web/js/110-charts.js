/* 그래프 */
function mountFig(el, draw) { const ro = new ResizeObserver(() => el.clientWidth && draw(el.clientWidth, el.clientHeight)); ro.observe(el); observers.push(ro); }
function tipAt(fig, x, y, html) { const t = $(".tip", fig); t.innerHTML = html; t.style.left = Math.max(64, Math.min(fig.clientWidth - 64, x)) + "px"; t.style.top = y + "px"; t.style.display = "block"; }
const hideTip = fig => { $(".tip", fig).style.display = "none"; };
const figHTML = (id, h) => `<div class="fig" id="${id}" style="--h:${h}px"><svg></svg><div class="tip"></div></div>`;

const JC = "#D08A1E";
function tradeFig(el, ok, hiSet, js = [], ex = []) {
  mountFig(el, (W, H) => {
    const L = 44, R = 8, T = 10, B = 22;
    const start = shiftM(meta.asof, -36), x0 = ymI(start), x1 = ymI(meta.asof);
    const toX = n => L + (ymI(n) - x0) / (x1 - x0) * (W - L - R);
    const vals = ok.map(r => r[3]).concat(js.map(r => r[3]), ex.map(r => r[3])), vmin = Math.min(...vals), vmax = Math.max(...vals);
    const st = niceStep((vmax - vmin) / 3 || 1000), lo = Math.max(0, Math.floor(vmin / st) * st - st), hi = Math.floor(vmax / st) * st + st;
    const toY = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    let s = "";
    for (let v = lo; v <= hi + 1; v += st) s += `<line x1="${L}" x2="${W - R}" y1="${toY(v)}" y2="${toY(v)}" stroke="var(--grid)"/><text x="${L - 6}" y="${toY(v) + 4}" font-size="11" text-anchor="end" fill="var(--ink3)">${wonS(v)}</text>`;
    for (let y = Math.floor(start / 10000) + 1; y <= Math.floor(meta.asof / 10000); y++) { const x = toX(y * 10000 + 101); s += `<line x1="${x}" x2="${x}" y1="${T}" y2="${H - B}" stroke="var(--grid)"/><text x="${x}" y="${H - 5}" font-size="11" text-anchor="middle" fill="var(--ink3)">${y}</text>`; }
    const byM = {}; ok.forEach(r => { const k = Math.floor(r[0] / 100); (byM[k] = byM[k] || []).push(r[3]); });
    const line = Object.keys(byM).sort().map(k => `${toX(+k * 100 + 15).toFixed(1)},${toY(md(byM[k])).toFixed(1)}`).join(" ");
    const byJ = {}; js.forEach(r => { const k = Math.floor(r[0] / 100); (byJ[k] = byJ[k] || []).push(r[3]); });
    js.forEach(r => { s += `<circle cx="${toX(r[0]).toFixed(1)}" cy="${toY(r[3]).toFixed(1)}" r="2.6" fill="${JC}" fill-opacity=".28"/>`; });
    if (js.length) s += `<polyline points="${Object.keys(byJ).sort().map(k => `${toX(+k * 100 + 15).toFixed(1)},${toY(md(byJ[k])).toFixed(1)}`).join(" ")}" fill="none" stroke="${JC}" stroke-width="2" stroke-linejoin="round"/>`;
    ok.forEach(r => { const h = hiSet.has(r), t = r === hiSet.top; s += t ? `<circle cx="${toX(r[0]).toFixed(1)}" cy="${toY(r[3]).toFixed(1)}" r="5" fill="#E5383B" stroke="#fff" stroke-width="1.5"/>`
      : h ? `<circle cx="${toX(r[0]).toFixed(1)}" cy="${toY(r[3]).toFixed(1)}" r="3.6" fill="#fff" stroke="#E5383B" stroke-width="1.5" stroke-opacity=".7"/>`
      : `<circle cx="${toX(r[0]).toFixed(1)}" cy="${toY(r[3]).toFixed(1)}" r="3" fill="#0E7C86" fill-opacity=".3"/>`; });
    s += `<polyline points="${line}" fill="none" stroke="#0A6A73" stroke-width="2.2" stroke-linejoin="round"/>`;
    ex.forEach(r => { s += `<circle cx="${toX(r[0]).toFixed(1)}" cy="${toY(r[3]).toFixed(1)}" r="4.5" fill="#fff" stroke="#4B5563" stroke-width="1.8" stroke-dasharray="2 1.5"/>`; });
    s += `<rect x="${L}" y="${T}" width="${Math.max(0, W - L - R)}" height="${H - T - B}" fill="transparent" class="hit"/>`;
    $("svg", el).innerHTML = s;
    const pts = ok.map(r => [toX(r[0]), toY(r[3]), r]).concat(js.map(r => [toX(r[0]), toY(r[3]), r, 1]), ex.map(r => [toX(r[0]), toY(r[3]), r, 2])), hit = $(".hit", el);
    hit.onmousemove = e => { const b = el.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top;
      let best = null, bd = 1e9; for (const p of pts) { const d = (p[0] - mx) ** 2 + (p[1] - my) ** 2; if (d < bd) { bd = d; best = p; } }
      if (!best || bd > 900) return hideTip(el);
      const r = best[2]; tipAt(el, best[0], best[1] - 6, `${ymd(r[0])} · ${r[2]}층<br>${best[3] === 1 ? "전세 " : ""}<b>${won(r[3])}</b>${r === hiSet.top ? " · 신고가(3년 최고)" : hiSet.has(r) ? " · 당시 최고가(이후 경신)" : best[3] === 2 ? ` · 시세 제외${r[5] ? "(직거래)" : ""}` : ""}`); };
    hit.onmouseleave = () => hideTip(el);
  });
}
function lineFig(el, months, series, colors, names) {
  mountFig(el, (W, H) => {
    const L = 44, R = 8, T = 10, B = 22;
    const all = series.flat().filter(v => v != null);
    if (!all.length) { $("svg", el).innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-size="13" fill="var(--ink3)">비교할 거래가 없습니다</text>`; return; }
    const st = niceStep((Math.max(...all) - Math.min(...all)) / 3 || 100), lo = Math.max(0, Math.floor(Math.min(...all) / st) * st - st), hi = Math.floor(Math.max(...all) / st) * st + st;
    const n = months.length, toX = i => L + (n === 1 ? .5 : i / (n - 1)) * (W - L - R), toY = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    let s = "";
    for (let v = lo; v <= hi + 1; v += st) s += `<line x1="${L}" x2="${W - R}" y1="${toY(v)}" y2="${toY(v)}" stroke="var(--grid)"/><text x="${L - 6}" y="${toY(v) + 4}" font-size="11" text-anchor="end" fill="var(--ink3)">${Math.round(v).toLocaleString()}</text>`;
    const every = Math.ceil(n / Math.max(2, Math.floor((W - L - R) / 52)));
    months.forEach((m, i) => { if ((i % every === 0 && n - 1 - i >= every / 2) || i === n - 1) s += `<text x="${toX(i)}" y="${H - 5}" font-size="11" text-anchor="middle" fill="var(--ink3)">${String(Math.floor(m / 100)).slice(2)}.${String(m % 100).padStart(2, "0")}</text>`; });
    series.forEach((ser, si) => {
      let p = "", pen = false;
      ser.forEach((v, i) => { if (v == null) { pen = false; return; } p += `${pen ? "L" : "M"}${toX(i).toFixed(1)},${toY(v).toFixed(1)}`; pen = true; });
      s += `<path d="${p}" fill="none" stroke="${colors[si]}" stroke-width="${si ? 1.8 : 2.4}" ${si ? 'stroke-dasharray="5 4"' : ""}/>`;
      if (!si) ser.forEach((v, i) => { if (v != null) s += `<circle cx="${toX(i).toFixed(1)}" cy="${toY(v).toFixed(1)}" r="3.2" fill="${colors[0]}"/>`; });
    });
    s += `<rect x="${L}" y="${T}" width="${Math.max(0, W - L - R)}" height="${H - T - B}" fill="transparent" class="hit"/>`;
    $("svg", el).innerHTML = s;
    const hit = $(".hit", el);
    hit.onmousemove = e => { const b = el.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.round((e.clientX - b.left - L) / ((W - L - R) / Math.max(1, n - 1))))), m = months[i];
      tipAt(el, toX(i), toY(Math.max(...series.map(x => x[i] ?? lo))), `${Math.floor(m / 100)}년 ${m % 100}월<br>${series.map((x, k) => `${names[k]} <b>${x[i] == null ? "-" : Math.round(x[i]).toLocaleString() + "만"}</b>`).join("<br>")}`); };
    hit.onmouseleave = () => hideTip(el);
  });
}


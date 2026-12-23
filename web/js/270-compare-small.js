/* 단지 화면 › 다른 단지와 비교: 같은 평형(없으면 가까운 평형) 월 거래가를 3개월 평균 선으로 겹쳐 본다 (최대 3곳) */
const CMPC = ["#0E7C86", "#D08A1E", "#7B5EA7"];
let cmpSel = [], cmpBase = "", cmpMode = "";
const cmpTypes = rows => { const c0 = shiftM(meta.asof, -36); return [...new Set(rows.filter(r => !r[4] && r[0] >= c0).map(r => typeOf(r[1])))]; };
const cmpPick = (rows, t) => { const L = cmpTypes(rows); return !L.length ? null : L.includes(t) ? t : L.sort((a, b) => Math.abs(a - t) - Math.abs(b - t))[0]; };
const cmpSer = (rows, t) => { const by = {}; rows.forEach(r => { if (r[4] || typeOf(r[1]) !== t) return; (by[Math.floor(r[0] / 100)] ||= []).push(r[3]); }); return meta.months.map(m => by[m] ? md(by[m]) : null); };
/* 단지 비교 그래프: L 각 단지의 rows(x) 거래를 3개월 평균 선으로 */
const cmpFig = (el, L, lab, rows, o) => smoothFig(el, Object.fromEntries(L.map(x => [lab(x), cmpSer(rows(x), x.t)])), { noName: 1, col: Object.fromEntries(L.map(x => [lab(x), x.col])), ...o });
async function mountCmp(base) {
  const box = $("#cmpc"); if (!box) return;
  if (cmpBase !== base.s) { cmpSel = []; cmpBase = base.s; }
  const load = async x => { const [L, T] = await Promise.all([getJSON(`data/c/${x.g}.json`), loadCx(x.g, x.s)]); return { ...x, c: L.find(y => y.s === x.s), rows: T ? T[0] : [] }; };
  let others = []; try { others = await Promise.all(cmpSel.map(load)); } catch (e) {}
  if (!$("#cmpc") || cmpBase !== base.s) return;
  const all = [{ ...base, c: base.c, rows: base.rows, me: 1 }, ...others].map((x, i) => { const t = x.me ? base.type : cmpPick(x.rows, base.type); return { ...x, t, col: CMPC[i], ok: t != null ? x.rows.filter(r => !r[4] && typeOf(r[1]) === t) : [] }; });
  const lab = x => `${cleanN(x.n)}${x.t != null && x.t !== base.type ? ` (${x.t}㎡)` : ""}`;
  const quick = base.list.filter(y => y.s !== base.s && y.d === base.d && !cmpSel.some(z => z.s === y.s) && y.p).sort((a, b) => (b.dj || 0) - (a.dj || 0) || b.n36 - a.n36).slice(0, 4);
  const lastV = all.map(x => (x.ok[x.ok.length - 1] || [])[3]).filter(Boolean), auto = lastV.length > 1 && Math.max(...lastV) / Math.min(...lastV) > 1.8 ? "pct" : "won", mode = cmpMode || auto;  // 값 차이가 크면 변화율로
  const vsHref = `/vs/${[{ s: base.s, t: base.type }, ...all.slice(1).map(x => ({ s: x.s, t: x.t }))].map(x => `${x.s}.${x.t || ""}`).join(",")}`;
  box.innerHTML = `<div class="card-h"><h2>다른 단지와 비교</h2>${others.length ? `<div class="seg" id="cmpm"><button data-m="won" class="${mode === "won" ? "on" : ""}">금액</button><button data-m="pct" class="${mode === "pct" ? "on" : ""}">변화율</button></div>` : `<span class="sub m0">${base.type}㎡ 기준</span>`}</div>
    <div class="cmpchips">${all.map((x, i) => `<span class="cmpc" style="--c:${x.col}"><i></i>${esc(lab(x))}${i ? `<button type="button" data-x="${esc(x.s)}" aria-label="비교에서 빼기">×</button>` : ""}</span>`).join("")}
      ${cmpSel.length < 2 ? `<button type="button" class="cmpadd" id="cmpadd">+ 단지 추가</button>` : ""}</div>
    <div class="cmppick" id="cmppick" hidden><input id="cmpq" placeholder="비교할 단지 이름 (예: 헬리오시티)" autocomplete="off"><div id="cmpr"></div></div>
    ${others.length ? `${figHTML("cmpf", 220)}<p class="sub" id="cmpn" style="margin:4px 0 8px;font-size:12px"></p><a class="hm-go" href="${vsHref}" style="margin:0 0 10px">자세히 비교 · 전세·평당가·단지 정보까지 ›</a>
      <div class="scroll"><table class="cmpt"><thead><tr><th>단지</th><th class="r">최근 거래가</th><th class="r">3년 최고가</th><th class="r">세대·준공</th></tr></thead><tbody>${all.map(x => { const l = x.ok[x.ok.length - 1], mx = x.ok.filter(r => r[0] >= shiftM(meta.asof, -36)).reduce((a, r) => !a || r[3] > a[3] ? r : a, null);
        return `<tr><td><span class="cmpdot" style="background:${x.col}"></span>${x.me ? `<b>${esc(lab(x))}</b>` : `<a href="/c/${x.g}/${encodeURIComponent(x.s)}">${esc(lab(x))}</a>`}</td><td class="r num">${l ? `<b>${wonS(l[3])}</b><small>${String(l[0]).slice(2, 4)}.${+String(l[0]).slice(4, 6)}</small>` : "-"}</td><td class="r num">${mx ? wonS(mx[3]) : "-"}</td><td class="r num">${x.c && x.c.hh ? x.c.hh.toLocaleString() + "세대" : "-"}<small>${x.c && x.c.y ? x.c.y + "년" : ""}</small></td></tr>`; }).join("")}</tbody></table></div>`
      : `${quick.length ? `<p class="cmpqk"><span>같은 동에서 많이 거래된 단지</span>${quick.map(y => `<button type="button" class="chip" data-g="${base.g}" data-s="${esc(y.s)}" data-n="${esc(y.n)}">${esc(cleanN(y.n))}</button>`).join("")}</p>` : ""}`}`;
  const add = (g, s, n) => { if (cmpSel.length >= 2 || s === base.s || cmpSel.some(z => z.s === s)) return; cmpSel.push({ g, s, n }); mountCmp(base); };
  box.querySelectorAll("[data-x]").forEach(b => b.onclick = () => { cmpSel = cmpSel.filter(z => z.s !== b.dataset.x); mountCmp(base); });
  box.querySelectorAll(".cmpqk .chip").forEach(b => b.onclick = () => add(b.dataset.g, b.dataset.s, b.dataset.n));
  const ab = $("#cmpadd"); if (ab) ab.onclick = () => { const pk = $("#cmppick"); pk.hidden = !pk.hidden; if (!pk.hidden) $("#cmpq").focus(); };
  const q = $("#cmpq"); if (q) q.oninput = async () => { const s = q.value.replace(/\s+/g, ""); const out = $("#cmpr"); if (s.length < 2) { out.innerHTML = ""; return; }
    let list = []; try { list = await loadSearch(); } catch (e) {}
    const hit = list.filter(it => it[0][0] !== "k" && it[0] !== base.s && it[1].replace(/\s+/g, "").includes(s)).sort((a, b) => (b[1].replace(/\s+/g, "").startsWith(s) - a[1].replace(/\s+/g, "").startsWith(s)) || (b[6] || 0) - (a[6] || 0)).slice(0, 8);
    out.innerHTML = hit.map(([sq, n, d, g, v, ar, hh]) => `<a href="javascript:void 0" data-g="${g}" data-s="${esc(sq)}" data-n="${esc(n)}" class="sx"><span class="sxl"><b>${esc(n)}</b><small>${esc(byCode[g]?.name || "")} ${esc(d)}${hh ? ` · ${hh.toLocaleString()}세대` : ""}</small></span>${v ? `<span class="sxr num"><b>${wonS(v)}</b><small>${ar}㎡</small></span>` : ""}</a>`).join("") || `<p class="sub" style="margin:8px 4px">찾는 단지가 없어요.</p>`;
    out.querySelectorAll("a").forEach(a => a.onclick = e => { e.preventDefault(); add(a.dataset.g, a.dataset.s, a.dataset.n); }); };
  box.querySelectorAll("#cmpm button").forEach(b => b.onclick = () => { cmpMode = b.dataset.m; mountCmp(base); });
  if (others.length) { cmpFig($("#cmpf"), all.filter(x => x.t != null), lab, x => x.rows, { per: 36, mode, what: mode === "pct" ? "3년 전 대비 (3개월 평균)" : "3개월 평균 거래가" });
    $("#cmpn").textContent = mode === "pct" ? "3년 전(그래프 첫 달)을 0%로 놓고 각 단지가 얼마나 올랐는지 · 3개월 평균 · 값 차이가 큰 단지끼리는 변화율이 비교하기 좋아요" : `${base.type}㎡(없으면 가까운 평형) 거래가 · 3개월 평균`; }
}

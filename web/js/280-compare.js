/* 비교 탭(/vs): 단지 최대 4곳을 같은 기준으로 나란히 — 가격·전세 흐름 그래프 + 비교표. 주소에 담겨 공유된다 (/vs/단지.평형,단지.평형) */
const VSC = ["#0E7C86", "#D08A1E", "#7B5EA7", "#E5383B"], VS_MAX = 4;
let vsSel = [], vsSt = { m: "won", p: 36 };
const vsPath = () => `/vs${vsSel.length ? "/" + vsSel.map(x => `${x.s}.${x.t || ""}`).join(",") : ""}`;
async function viewVs(arg) {
  document.title = "단지 비교 · 집도장";
  // 단지 번호 앞자리와 지역이 다를 수 있는 곳(화성 등)이 섞였을 때만 검색 목록(큼)을 받는다
  const odd = arg !== undefined && String(arg || "").split(",").some(x => { const p = decodeURIComponent(x).split("-")[0]; return x && (!byCode[p] || (meta.mxp || []).includes(p)); });
  let codeOf = {}; if (odd) try { (await loadSearch()).forEach(it => { codeOf[it[0]] = it[3]; }); } catch (e) {}  // 단지 번호 앞자리와 지역이 다른 곳(구가 새로 생긴 화성 등)이 있어 검색 목록에서 지역을 찾는다
  if (arg !== undefined) vsSel = String(arg || "").split(",").filter(Boolean).slice(0, VS_MAX).map(x => { const [s, t] = decodeURIComponent(x).split("."); return { s, g: codeOf[s] || s.split("-")[0], t: +t || 0 }; }).filter(x => byCode[x.g]);
  const load = async x => { const [L, T] = await Promise.all([getJSON(`data/c/${x.g}.json`), loadCx(x.g, x.s)]);
    const c = L.find(y => y.s === x.s), [rows, rents] = T || [[], []]; if (!c) return null;
    const t = x.t && cmpTypes(rows).includes(x.t) ? x.t : cmpPick(rows, x.t || (c.p ? c.p.a : 84)); return { ...x, c, rows, rents, t, types: cmpTypes(rows).sort((a, b) => a - b) }; };
  let all = []; try { all = (await Promise.all(vsSel.map(load))).filter(Boolean); } catch (e) { return fail(); }
  if (!location.pathname.startsWith("/vs")) return;
  vsSel = all.map(x => ({ s: x.s, g: x.g, t: x.t })); history.replaceState(null, "", vsPath());
  all.forEach((x, i) => { x.col = VSC[i]; x.lab = cleanN(x.c.n); });
  const A = shiftM(meta.asof, -12), A2 = shiftM(meta.asof, -24), Q = shiftM(meta.asof, -3), Y3 = shiftM(meta.asof, -36);
  const met = all.map(x => { const ok = x.rows.filter(r => !r[4] && typeOf(r[1]) === x.t), y1 = ok.filter(r => r[0] >= A), last = ok[ok.length - 1], mx = ok.filter(r => r[0] >= Y3).reduce((a, r) => !a || r[3] > a[3] ? r : a, null);
    // 단지 화면과 같은 계산: 1년 전보다 = 최근 3개월 중간값 ÷ 1년 전 같은 기간 중간값, 전세가율 = 최근 6개월(적으면 1년) 전세 중간값 ÷ 매매 중간값
    const now = ok.filter(r => r[0] >= Q).map(r => r[3]), ago = ok.filter(r => r[0] >= shiftM(Q, -12) && r[0] < A).map(r => r[3]);
    const jsAll = x.rents.filter(r => !r[4] && typeOf(r[1]) === x.t), js = jsAll.filter(r => r[0] >= A).map(r => r[3]), sm = y1.length ? md(y1.map(r => r[3])) : null, jm = js.length ? md(js) : null;
    let jr = null; for (const k of [6, 12]) { const f = shiftM(meta.asof, -k), a = ok.filter(r => r[0] >= f).map(r => r[3]), b = jsAll.filter(r => r[0] >= f).map(r => r[3]); if (a.length >= 2 && b.length >= 2) { jr = Math.round(mdI(b) / mdI(a) * 100); break; } }
    return { last, mx, n1: y1.length, g: now.length && ago.length ? (Math.round((mdI(now) / mdI(ago) - 1) * 1000) / 10 || 0) : null, off: last && mx ? (last[3] / mx[3] - 1) * 100 : null,
      n1a: x.rows.filter(r => !r[4] && r[0] >= A).length, ppa: last ? Math.round(ppaOf(last[3], x.t)) : null /* 평당가: 단지 화면·지도와 같은 기준(최근 거래가 ÷ 전용면적 평) */, jm, jr, age: x.c.y ? nowYear() - +x.c.y : null }; });
  const best = (k, hi) => { const v = met.map(m => m[k]).filter(v => v != null); if (v.length < 2) return null; return hi ? Math.max(...v) : Math.min(...v); };
  const cell = (i, k, txt, hi) => { const b = best(k, hi), v = met[i][k]; return `<td class="${b != null && v === b ? "vsb" : ""}">${txt}</td>`; };
  const pct = v => v == null ? "-" : `<span class="${v > 0 ? "up" : v < 0 ? "dn" : ""}">${v > 0 ? "+" : ""}${v.toFixed(1)}%</span>`;
  const rows = [
    ["지역", i => `<td>${esc(byCode[all[i].g]?.name || "")} ${esc(all[i].c.d || "")}</td>`],
    ["평형", i => `<td>${all[i].types.length > 1 ? `<select class="vst" data-i="${i}">${all[i].types.map(t => `<option value="${t}" ${t === all[i].t ? "selected" : ""}>${sqp(t)}</option>`).join("")}</select>` : sqp(all[i].t)}</td>`],
    ["최근 거래가", i => { const l = met[i].last; return `<td><b>${l ? won(l[3]) : "-"}</b>${l ? `<small>${ymd(l[0])} · ${l[2]}층</small>` : ""}</td>`; }],
    ["1년 전보다", i => cell(i, "g", pct(met[i].g), 1)],
    ["3년 최고가", i => `<td>${met[i].mx ? won(met[i].mx[3]) : "-"}${met[i].mx ? `<small>${ymd(met[i].mx[0])}</small>` : ""}</td>`],
    ["최고가 대비", i => `<td>${pct(met[i].off)}</td>`],
    ["평당가 (전용)", i => cell(i, "ppa", met[i].ppa ? won(met[i].ppa) : "-", 0)],
    ["전세 (1년 중간값)", i => `<td>${met[i].jm ? won(met[i].jm) : "-"}</td>`],
    ["전세가율", i => cell(i, "jr", met[i].jr ? met[i].jr + "%" : "-", 1)],
    ["거래 (최근 1년)", i => { const b = best("n1", 1), m = met[i]; return `<td class="${b != null && m.n1 === b ? "vsb" : ""}">${sqp(all[i].t)} <b>${m.n1}건</b><small>단지 전체 ${m.n1a}건${m.n1a ? ` 중 ${Math.round(m.n1 / m.n1a * 100)}%` : ""}</small></td>`; }],
    ["세대수", i => cell(i, "hh", all[i].c.hh ? all[i].c.hh.toLocaleString() + "세대" : "-", 1)],
    ["준공", i => `<td>${all[i].c.y ? `${all[i].c.y}년<small>${met[i].age}년차</small>` : "-"}</td>`],
    ["동 · 최고층", i => `<td>${all[i].c.dn ? all[i].c.dn + "개동" : "-"}${all[i].c.fl ? ` · ${all[i].c.fl}층` : ""}</td>`],
    ["난방 · 복도", i => `<td>${[all[i].c.ht, all[i].c.hl].filter(Boolean).map(esc).join(" · ") || "-"}</td>`],
    ["시공사", i => `<td>${all[i].c.bc ? esc(all[i].c.bc.replace(/\(주\)|㈜|주식회사/g, "").trim()) : "-"}</td>`],
  ];
  met.forEach((m, i) => { m.hh = all[i].c.hh || null; });
  const R_ = rcx(), F = favs(), quick = [...F.map(f => ({ g: f.g, s: f.s, n: f.n })), ...R_].filter((x, i, a) => a.findIndex(y => y.s === x.s) === i && !vsSel.some(y => y.s === x.s)).slice(0, 6);
  show(`<div class="pg-h"><h1>단지 비교</h1><p class="sub">${VS_MAX}곳까지</p></div>
    <section class="card"><div class="cmpchips">${all.map((x, i) => `<span class="cmpc" style="--c:${x.col}"><i></i><a href="/c/${x.g}/${encodeURIComponent(x.s)}/${x.t}">${esc(x.lab)}</a><button type="button" data-x="${i}" aria-label="비교에서 빼기">×</button></span>`).join("")}
      ${all.length < VS_MAX ? `<button type="button" class="cmpadd" id="vsadd">+ 단지 추가</button>` : ""}</div>
      <div class="cmppick" id="vspick" ${all.length ? "hidden" : ""}><input id="vsq" placeholder="비교할 단지 이름 (예: 헬리오시티)" autocomplete="off"><div id="vsr"></div></div>
      ${quick.length && all.length < VS_MAX ? `<p class="cmpqk"><span>관심·최근 본 단지</span>${quick.map(x => `<button type="button" class="chip" data-s="${esc(x.s)}">${esc(cleanN(x.n))}</button>`).join("")}</p>` : ""}</section>
    ${all.length ? `
    <section class="card"><div class="card-h"><h2>가격 흐름</h2><div class="figctl"><div class="seg" id="vsm"><button data-m="won">금액</button><button data-m="pct">변화율</button></div><div class="seg" id="vsp"><button data-p="12">1년</button><button data-p="36">3년</button></div></div></div>
      ${figHTML("vsf", 240)}<p class="sub" id="vsn" style="margin:4px 0 0;font-size:12px"></p></section>
    ${all.some(x => x.rents.length) ? `<section class="card"><div class="card-h"><h2>전세 흐름</h2></div>${figHTML("vsj", 200)}<p class="sub" style="margin:4px 0 0;font-size:12px">고른 평형의 전세 보증금 · 3개월 평균</p></section>` : ""}
    <section class="card"><div class="card-h"><h2>한눈에 비교</h2><span class="sub m0">굵은 칸이 그 줄에서 가장 좋은 값</span></div>
      <div class="scroll"><table class="vst-t"><thead><tr><th></th>${all.map(x => `<th><span class="cmpdot" style="background:${x.col}"></span>${esc(x.lab)}</th>`).join("")}</tr></thead>
      <tbody>${rows.map(([h, f]) => `<tr><th>${h}</th>${all.map((_, i) => f(i)).join("")}</tr>`).join("")}</tbody></table></div>
      <p class="sub fn">1년 전보다 = 최근 3개월 중간값을 1년 전 같은 3개월과 비교 · 전세가율 = 최근 6개월(거래가 적으면 1년) 전세 중간값 ÷ 매매 중간값 · 평당가는 최근 거래가를 전용면적 평으로 나눈 값(단지 화면·지도와 같은 기준) · '가장 좋은 값'은 상승률·전세가율·거래·세대수는 높은 쪽, 평당가는 낮은 쪽이에요</p></section>`
    : `<div class="vs-empty"><p>비교할 단지를 위에서 골라 주세요.</p><p class="sub">단지 화면의 <b>다른 단지와 비교</b>에서 <b>자세히 비교 ›</b>를 눌러도 여기로 와요.</p></div>`}
    ${srcFoot(["rt", "bd", "ka"])}`);
  const add = s => { if (vsSel.length >= VS_MAX || vsSel.some(x => x.s === s)) return; vsSel.push({ s, g: codeOf[s] || s.split("-")[0], t: 0 }); nav("#" + vsPath(), 1); };
  pv.querySelectorAll("[data-x]").forEach(b => b.onclick = () => { vsSel.splice(+b.dataset.x, 1); nav("#" + vsPath(), 1); });
  pv.querySelectorAll(".cmpqk .chip").forEach(b => b.onclick = () => add(b.dataset.s));
  pv.querySelectorAll(".vst").forEach(s => s.onchange = () => { vsSel[+s.dataset.i].t = +s.value; nav("#" + vsPath(), 1); });
  const ab = $("#vsadd"); if (ab) ab.onclick = () => { const p = $("#vspick"); p.hidden = !p.hidden; if (!p.hidden) $("#vsq").focus(); };
  const q = $("#vsq"); if (q) q.oninput = async () => { const s = q.value.replace(/\s+/g, ""), out = $("#vsr"); if (s.length < 2) { out.innerHTML = ""; return; }
    let list = []; try { list = await loadSearch(); } catch (e) {}
    const hit = list.filter(it => it[0][0] !== "k" && !vsSel.some(x => x.s === it[0]) && it[1].replace(/\s+/g, "").includes(s)).sort((a, b) => (b[1].replace(/\s+/g, "").startsWith(s) - a[1].replace(/\s+/g, "").startsWith(s)) || (b[6] || 0) - (a[6] || 0)).slice(0, 8);
    out.innerHTML = hit.map(([sq, n, d, g, v, ar, hh]) => `<a href="javascript:void 0" data-s="${esc(sq)}" class="sx"><span class="sxl"><b>${esc(n)}</b><small>${esc(byCode[g]?.name || "")} ${esc(d)}${hh ? ` · ${hh.toLocaleString()}세대` : ""}</small></span>${v ? `<span class="sxr num"><b>${wonS(v)}</b><small>${ar}㎡</small></span>` : ""}</a>`).join("") || `<p class="sub" style="margin:8px 4px">찾는 단지가 없어요.</p>`;
    out.querySelectorAll("a").forEach(a => a.onclick = e => { e.preventDefault(); add(a.dataset.s); }); };
  if (!all.length) return;
  const lab = x => `${x.lab}${all.filter(y => y.lab === x.lab).length > 1 ? ` ${x.t}㎡` : ""}`;
  const draw = () => {
    $("#vsm").querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.m === vsSt.m)); $("#vsp").querySelectorAll("button").forEach(b => b.classList.toggle("on", +b.dataset.p === vsSt.p));
    $("#vsn").textContent = vsSt.m === "pct" ? `기간 첫 달을 0%로 놓고 각 단지가 얼마나 올랐는지 · 3개월 평균` : `고른 평형의 매매 거래가 · 3개월 평균`;
    cmpFig($("#vsf"), all.filter(x => x.t != null), lab, x => x.rows, { per: vsSt.p, mode: vsSt.m, what: vsSt.m === "pct" ? "기간 첫 달 대비" : "3개월 평균 거래가" });
    if ($("#vsj")) cmpFig($("#vsj"), all.filter(x => x.rents.length), lab, x => x.rents.filter(r => !r[4]).map(r => [r[0], r[1], r[2], r[3], 0]), { per: vsSt.p, what: "3개월 평균 전세" });
  };
  $("#vsm").querySelectorAll("button").forEach(b => b.onclick = () => { vsSt.m = b.dataset.m; draw(); });
  $("#vsp").querySelectorAll("button").forEach(b => b.onclick = () => { vsSt.p = +b.dataset.p; draw(); });
  draw();
}

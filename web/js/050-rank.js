/* 순위 탭: 기간별 상승률 (같은 단지·같은 평형끼리 비교) — 전체 › 시·도 › 시(경기) › 시·군·구 › 단지로 눌러 들어간다. 회차를 넘겨 지난 기록도 본다 */
const RK = [["w", "주간"], ["m", "월간"], ["q", "분기"], ["h", "반기"]];
const RKN = { w: "앞 4주", m: "앞달", q: "앞 분기", h: "앞 반기" }, RKS = { w: "최근 4주 동안", m: "한 달 동안", q: "3개월 동안", h: "6개월 동안" }, RKMIN = { w: 20, m: 20, q: 30, h: 40 };
let rankData = null, rkAll = false; const rkCx = {};
const rkD = d => `${+String(d).slice(4, 6)}.${+String(d).slice(6)}`;
const rkP = v => `${v > 0 ? "+" : ""}${Math.abs(v) < 0.005 ? "0" : v.toFixed(2)}%`;
const rkNm = r => { const ck = rkCity(r.code); return ck ? `${ck}시 ${rName(r)}` : rName(r); };
const rkCity = code => { const r = byCode[code]; if (!r || r.sido !== "경기") return ""; const g = cityGroups("경기").find(g => g.multi && g.rs.some(x => x.code === code)); return g ? g.k : ""; };
async function viewRank(kind, id, lv) {
  document.title = `${SCOPE} 아파트값 상승률 순위 · 집도장`;
  try { rankData = rankData || await getJSON("data/rank.json"); } catch (e) { return fail(); }
  if (!RK.some(r => r[0] === kind)) kind = "w";
  const lst = rankData[kind] || []; if (!lst.length) return show(`<div class="msg">아직 순위 자료가 없어요.</div>`);
  const i = Math.max(0, lst.findIndex(x => x.id === id)), it = lst[i], prev = lst[i + 1];
  lv = decodeURIComponent(lv || ""); const [lt, lk] = lv ? [lv.slice(0, 1), lv.slice(2)] : ["", ""];
  const R = code => byCode[code], rowOf = (x, code) => (x.rows || []).find(r => r[0] === code);
  // 지금 단계의 이름·값·아래 단계 목록 [{key, name, sub, v, n, go, prevV}]
  let crumbs = [["전체", ""]], title = SCOPE + " 전체", val = it.all, kids = [], kidLab = "시·도", cxCode = "";
  const prevRank = (key, getter) => { if (!prev) return null; const L = kids.map(k => [k.key, getter(prev, k)]).filter(x => x[1] != null).sort((a, b) => b[1] - a[1]); const p = L.findIndex(x => x[0] === key); return p < 0 ? undefined : p + 1; };
  const sdKids = x => SIDO.filter(sd => (x.sd || {})[sd]).map(sd => ({ key: sd, name: sd, v: x.sd[sd][0], n: x.sd[sd][1], go: `s:${sd}` }));
  if (!lt) kids = sdKids(it);
  if (lt === "s") { const sd = lk; crumbs.push([sd, `s:${sd}`]); title = sd; val = (it.sd || {})[sd]; kidLab = sd === "경기" ? "시·군" : "구·군";
    const seen = new Set();
    regions.filter(r => r.sido === sd).forEach(r => { const ck = rkCity(r.code);
      if (ck) { if (seen.has(ck)) return; seen.add(ck); const c = (it.cg || {})[ck]; if (c) kids.push({ key: "g" + ck, name: ck + "시", v: c[0], n: c[1], go: `g:${ck}`, pg: x => ((x.cg || {})[ck] || [])[0] }); return; }
      const w = rowOf(it, r.code); if (w) kids.push({ key: r.code, name: rName(r), v: w[1], n: w[2], go: `r:${r.code}`, pg: x => (rowOf(x, r.code) || [])[1] }); }); }
  if (lt === "g") { const ck = lk; crumbs.push(["경기", "s:경기"], [ck + "시", `g:${ck}`]); title = ck + "시"; val = (it.cg || {})[ck]; kidLab = "구";
    regions.filter(r => rkCity(r.code) === ck).forEach(r => { const w = rowOf(it, r.code); if (w) kids.push({ key: r.code, name: rName(r), v: w[1], n: w[2], go: `r:${r.code}`, pg: x => (rowOf(x, r.code) || [])[1] }); }); }
  if (lt === "r") { const r = R(lk); if (!r) { nav(`#/rank/${kind}/${it.id}`, 1); return; }
    const ck = rkCity(r.code); crumbs.push([r.sido, `s:${r.sido}`]); if (ck) crumbs.push([ck + "시", `g:${ck}`]); crumbs.push([rName(r), `r:${r.code}`]);
    title = rName(r); const w = rowOf(it, r.code); val = w ? [w[1], w[2]] : null; cxCode = r.code; kidLab = "단지"; }
  if (!lt) kids.forEach(k => { k.pg = x => ((x.sd || {})[k.key] || [])[0]; });
  kids.sort((a, b) => b.v - a.v); kids.forEach((k, j) => { k.rank = j + 1; const p = prevRank(k.key, (x, kk) => kk.pg ? kk.pg(x) : null); k.mv = p === null ? null : p === undefined ? "new" : p - k.rank; });
  const href = l => `#/rank/${kind}/${it.id}${l ? "/" + encodeURIComponent(l) : ""}`;
  const mx = Math.max(0.5, ...kids.map(k => Math.abs(k.v)));
  const bar = (v, m) => `<span class="dvb"><i class="${v >= 0 ? "p" : "n"}" style="width:${(Math.min(1, Math.abs(v) / m) * 50).toFixed(1)}%"></i></span>`;
  const mvTag = mv => mv == null ? "" : mv === "new" ? `<i class="nw">new</i>` : mv > 0 ? `<i>▲${mv}</i>` : mv < 0 ? `<i>▼${-mv}</i>` : `<i class="z">-</i>`;
  const kidRow = k => `<a class="dvr" href="${href(k.go)}"><span class="n num">${k.rank}</span><span class="nm"><b>${esc(k.name)}</b></span>${bar(k.v, mx)}<span class="mv num">${lt ? mvTag(k.mv) : ""}</span><b class="v num ${k.v > 0 ? "up" : k.v < 0 ? "dn" : ""}">${rkP(k.v)}</b><span class="go">›</span></a>`;
  const up = kids.filter(k => k.v > 0).length, dn = kids.filter(k => k.v < 0).length;
  const lvCodes = !lt ? regions.filter(r => SIDO.includes(r.sido)).map(r => r.code) : lt === "s" ? regions.filter(r => r.sido === lk).map(r => r.code) : lt === "g" ? regions.filter(r => rkCity(r.code) === lk).map(r => r.code) : [lk];
  show(`<div class="rk-top"><h1>아파트값 순위</h1></div>
    ${rkTop("r")}
    <div class="rk-ctl"><div class="seg" id="rkk">${RK.map(([k, l]) => `<button data-k="${k}" class="${k === kind ? "on" : ""}">${l}</button>`).join("")}</div>
      <div class="rk-is"><button class="rk-nav" data-i="${i + 1}" ${lst[i + 1] ? "" : "disabled"} aria-label="지난 회차">‹</button>
        <select id="rki" aria-label="회차">${lst.map((x, k) => `<option value="${x.id}" ${k === i ? "selected" : ""}>${x.lab}</option>`).join("")}</select>
        <button class="rk-nav" data-i="${i - 1}" ${i > 0 ? "" : "disabled"} aria-label="다음 회차">›</button></div></div>
    <p class="rk-rng">${rkD(it.a)}~${rkD(it.b)} 거래를 ${RKN[kind]}(${rkD(it.pa)}~${rkD(it.pb)})과 비교${it.pv ? ` <span class="prov" title="실거래 신고 기한(30일)이 안 지나 숫자가 조금 바뀔 수 있어요">집계 중</span>` : ""}</p>
    <nav class="rk-crumb" ${crumbs.length < 2 ? "hidden" : ""}>${crumbs.map(([n, l], j) => j === crumbs.length - 1 ? `<b>${esc(n)}</b>` : `<a href="${href(l)}">${esc(n)}</a>`).join("<span>›</span>")}</nav>
    <div class="rk-hero"><div><span>${esc(title)}</span><b class="num ${val && val[0] > 0 ? "up" : val && val[0] < 0 ? "dn" : ""}">${val ? rkP(val[0]) : "-"}</b>
        <p class="rk-say">${val ? rkSay(val[0], rkRef(lvCodes), `아파트값이 ${RKS[kind]}`) : "같은 단지끼리 비교할 거래가 적어서 값을 내지 않았어요"}</p>${val ? `<small>${val[1].toLocaleString()}개 단지·평형 거래로 계산</small>` : ""}</div>
      ${kids.length ? `<div class="rk-ud"><span>오른 ${kidLab}</span><b class="num up">${up}</b><span>내린 ${kidLab}</span><b class="num dn">${dn}</b></div>` : ""}</div>
    ${kids.length ? `<section class="card"><div class="card-h"><h2>${kidLab}별</h2><span class="sub m0">많이 오른 순 · 누르면 더 자세히</span></div>${kids.map(kidRow).join("")}</section>` : ""}
    ${!lt ? `<div id="rkg"></div>` : ""}
    ${cxCode ? `<div id="rkc">${SKEL}</div>` : ""}
    <details class="foot"><summary>계산 기준</summary>'84㎡ ○억짜리 집이면' 금액은 그 지역 84㎡ 최근 3개월 거래가 중간값에 상승률을 곱한 어림값이에요. 이번 기간과 ${RKN[kind]}에 모두 거래된 같은 단지·같은 평형마다 거래가 중간값이 얼마나 바뀌었는지 구하고, 지역 안에서 위아래 10%를 뺀 평균을 냈어요. 그래서 비싼 단지가 더 많이 팔렸다는 이유만으로 오른 것처럼 보이지 않아요. 비교할 단지·평형이 ${RKMIN[kind]}곳(시·도는 그 3배)이 안 되는 지역은 값을 내지 않았고, 40% 넘게 튀는 값도 뺐어요. 주간은 거래가 적어 최근 4주를 그 앞 4주와 비교해요. 실거래 신고 기한이 30일이라 <span class="prov">잠정</span> 회차는 값이 조금 바뀔 수 있고, 지난 회차도 늦게 신고된 거래를 반영해 매일 다시 계산해요. ▲▼는 바로 앞 회차보다 순위가 오르내린 칸 수예요. 단지 값은 거래가 몇 건뿐이라 층·향에 따라 크게 흔들릴 수 있어요.</details>${srcFoot(["rt"])}`);
  const go = (k, x, l) => { nav(`#/rank/${k}${x || l ? "/" + (x || "-") : ""}${l ? "/" + encodeURIComponent(l) : ""}`); };  // 회차 없이 단계만 있을 때는 '-'(최신 회차)
  rkModeBind(lv);
  pv.querySelectorAll("#rkk button").forEach(b => b.onclick = () => { rkAll = false; go(b.dataset.k, "", lv); });
  pv.querySelectorAll(".rk-nav").forEach(b => b.onclick = () => { const x = lst[+b.dataset.i]; if (x) go(kind, x.id, lv); });
  $("#rki").onchange = e => go(kind, e.target.value, lv);
  if (!lt) {  // 전체: 시·군·구 많이 오른/내린 TOP 10
    const rows = it.rows.filter(r => R(r[0])), u = rows.filter(r => r[1] > 0).slice(0, 10), d = rows.filter(r => r[1] < 0).reverse().slice(0, 10), m2 = Math.max(0.5, ...rows.map(r => Math.abs(r[1])));
    const rr = (r, k) => `<a class="dvr" href="${href("r:" + r[0])}"><span class="n num">${k + 1}</span><span class="nm"><b>${esc(rkNm(R(r[0])))}</b><small>${R(r[0]).sido}</small></span>${bar(r[1], m2)}<b class="v num ${r[1] > 0 ? "up" : "dn"}">${rkP(r[1])}</b><span class="go">›</span></a>`;
    $("#rkg").innerHTML = `<div class="rk2"><section class="card"><div class="card-h"><h2>많이 오른 시·군·구</h2></div>${u.map(rr).join("") || `<div class="msg">없어요.</div>`}</section>
      <section class="card"><div class="card-h"><h2>많이 내린 시·군·구</h2></div>${d.map(rr).join("") || `<div class="msg">없어요.</div>`}</section></div>`;
  }
  if (cxCode) {  // 시·군·구: 단지별(같은 단지·같은 평형) 앞 기간 → 이번 기간 중간값
    const sd = R(cxCode).sido, key = `${kind}_${it.id}_${sd}`;
    let d; try { d = rkCx[key] = rkCx[key] || await getJSON(`data/rank/${encodeURIComponent(key)}.json`); } catch (e) { $("#rkc").innerHTML = `<div class="msg">단지 자료를 불러오지 못했어요.</div>`; return; }
    if (!here().includes(encodeURIComponent(`r:${cxCode}`)) && !here().includes(`r:${cxCode}`)) return;
    const L = (d.c[cxCode] || []).map(x => ({ seq: x[0], t: x[1], a: x[2], b: x[3], na: x[4], nb: x[5], v: (x[3] / x[2] - 1) * 100, nm: d.n[x[0]] || x[0] })).sort((p, q) => q.v - p.v);
    const m3 = Math.max(1, ...L.map(x => Math.abs(x.v)).sort((p, q) => p - q).slice(0, Math.max(1, Math.floor(L.length * .95))));
    const cr = (x, k) => `<a class="dvr dvc" href="/c/${cxCode}/${encodeURIComponent(x.seq)}/${x.t}"><span class="n num">${k + 1}</span><span class="nm"><b>${esc(x.nm)}</b><small>${sqp(x.t)} · ${wonS(x.a)} → ${wonS(x.b)}</small></span>${bar(x.v, m3)}<b class="v num ${x.v > 0.05 ? "up" : x.v < -0.05 ? "dn" : ""}">${rkP(x.v)}</b><span class="go">›</span></a>`;
    const u = L.filter(x => x.v > 0.05), dd = L.filter(x => x.v < -0.05).reverse(), same = L.length - u.length - dd.length;
    $("#rkc").innerHTML = L.length ? `<div class="rk2"><section class="card"><div class="card-h"><h2>많이 오른 단지</h2><span class="sub m0">${u.length}곳</span></div>${u.slice(0, 10).map(cr).join("") || `<div class="msg">없어요.</div>`}</section>
      <section class="card"><div class="card-h"><h2>많이 내린 단지</h2><span class="sub m0">${dd.length}곳</span></div>${dd.slice(0, 10).map(cr).join("") || `<div class="msg">없어요.</div>`}</section></div>
      <section class="card"><div class="card-h"><h2>모든 단지 <small class="num" style="font-size:13px;color:var(--ink3)">${L.length}곳${same ? ` · 같은 값 ${same}곳` : ""}</small></h2></div><div id="rkcl">${(rkAll ? L : L.slice(0, 15)).map(cr).join("")}</div>${L.length > 15 ? `<button class="more" id="rkm">${rkAll ? "접기" : `${L.length - 15}곳 더 보기`}</button>` : ""}
      <p class="sub fn">왼쪽 값은 ${RKN[kind]} 거래가, 오른쪽 값은 이번 거래가(여러 건이면 가운데 값) · 같은 평형끼리 · 거래가 몇 건뿐이라 층에 따라 크게 달라질 수 있어요</p></section>`
      : `<div class="msg">이 기간에 앞뒤로 모두 거래된 단지가 없어요.</div>`;
    const m = $("#rkm"); if (m) m.onclick = () => { rkAll = !rkAll; $("#rkcl").innerHTML = (rkAll ? L : L.slice(0, 15)).map(cr).join(""); m.textContent = rkAll ? "접기" : `${L.length - 15}곳 더 보기`; };
  }
}
/* 순위 탭 › 상승·하락 거래: 같은 단지·같은 평형 직전 거래보다 1% 넘게 오르면 상승, 내리면 하락, 그 사이 보합 — 월별 비중 */
const UDW = [["강남3구", ["11680", "11650", "11710"]], ["한강벨트", ["11440", "11170", "11200", "11215", "11590", "11740"]], ["서남권", ["11560", "11470", "11500"]], ["금관구", ["11545", "11620", "11530"]], ["노도강", ["11350", "11320", "11305"]]];
const UDWS = { 강남3구: "강남·서초·송파", 한강벨트: "마포·용산·성동·광진·동작·강동", 서남권: "영등포·양천·강서", 금관구: "금천·관악·구로", 노도강: "노원·도봉·강북" };
/* 쉬운 말: %를 '84㎡ 한 채 값'으로 바꿔 보여준다 (그 지역 84㎡ 최근 3개월 중간값, 단지 수로 가중 평균) */
const rkRef = codes => { let w = 0, t = 0; codes.forEach(c => { const r = byCode[c]; if (r && r.m84 && r.n84) { w += r.n84; t += r.m84 * r.n84; } }); return w ? t / w : null; };
const rkWon = v => { const m = Math.round(Math.abs(v) / 10) * 10; return m >= 10000 ? wonS(m) : `${m.toLocaleString()}만 원`; };
const rkSay = (v, ref, per) => { if (v == null) return ""; const a = Math.abs(v) < 0.05 ? 0 : v;  // 순위 목록의 보합 기준(0.05%)과 같게
  return `${per} <b class="${a > 0 ? "up" : a < 0 ? "dn" : ""}">${a ? (a > 0 ? "올랐어요" : "내렸어요") : "거의 그대로예요"}</b>${ref && a ? `<br>84㎡ ${wonS(Math.round(ref / 100) * 100)}짜리 집이면 약 <b>${rkWon(ref * a / 100)}</b> ${a > 0 ? "오른" : "내린"} 셈이에요` : ""}`; };
const rkTop = cur => `<div class="seg rk-mode" id="rkmode"><button data-v="r" class="${cur === "r" ? "on" : ""}">얼마나 올랐나</button><button data-v="ud" class="${cur === "ud" ? "on" : ""}">오른 거래·내린 거래</button></div>`;
function rkModeBind(lv) { pv.querySelectorAll("#rkmode button").forEach(b => b.onclick = () => { if (b.dataset.v === "r" && lv.startsWith("w:")) lv = "s:서울"; nav(b.dataset.v === "ud" ? `#/rank/ud/-${lv ? "/" + encodeURIComponent(lv) : ""}` : `#/rank/w${lv ? "/-/" + encodeURIComponent(lv) : ""}`); }); }
async function viewUD(mid, lv) {
  document.title = `${SCOPE} 상승·하락 거래 비중 · 집도장`;
  try { rankData = rankData || await getJSON("data/rank.json"); } catch (e) { return fail(); }
  const U = rankData.ud; if (!U) return show(`<div class="msg">아직 자료가 없어요.</div>`);
  const M = U.m, last = M.length - 2, opts = []; for (let k = last; k >= 1; k--) opts.push(k);  // 진행 중인 이번 달은 뺀다
  let i = M.indexOf(+mid); if (i < 1 || i > last) i = last;
  lv = decodeURIComponent(lv || ""); const lt = lv.slice(0, 1), lk = lv.slice(2);
  const sum = (codes, k) => codes.reduce((a, c) => { const x = (U.r[c] || [])[k]; if (x) { a[0] += x[0]; a[1] += x[1]; a[2] += x[2]; } return a; }, [0, 0, 0]);
  const share = x => { const t = x[0] + x[1] + x[2]; return t ? [x[0] / t * 100, x[1] / t * 100, x[2] / t * 100, t] : null; };
  const inSd = sd => regions.filter(r => r.sido === sd).map(r => r.code), all = regions.filter(r => SIDO.includes(r.sido)).map(r => r.code);
  let crumbs = [["전체", ""]], title = SCOPE + " 전체", codes = all, kids = [], kidLab = "시·도", wcard = "";
  const kid = (key, name, cs, go, sub) => ({ key, name, cs, go, sub });
  if (!lt) kids = SIDO.filter(sd => inSd(sd).length).map(sd => kid(sd, sd, inSd(sd), `s:${sd}`));
  else if (lt === "s") { const sd = lk; crumbs.push([sd, `s:${sd}`]); title = sd; codes = inSd(sd); kidLab = sd === "경기" ? "시·군" : sd === "서울" ? "자치구" : "구·군"; const seen = new Set();
    regions.filter(r => r.sido === sd).forEach(r => { const ck = rkCity(r.code); if (ck) { if (!seen.has(ck)) { seen.add(ck); kids.push(kid("g" + ck, ck + "시", regions.filter(x => rkCity(x.code) === ck).map(x => x.code), `g:${ck}`)); } } else kids.push(kid(r.code, rName(r), [r.code], `r:${r.code}`)); });
    if (sd === "서울") wcard = "w"; }
  else if (lt === "g") { crumbs.push(["경기", "s:경기"], [lk + "시", lv]); title = lk + "시"; kidLab = "구"; const rs = regions.filter(r => rkCity(r.code) === lk); codes = rs.map(r => r.code); kids = rs.map(r => kid(r.code, rName(r), [r.code], `r:${r.code}`)); }
  else if (lt === "w") { const w = UDW.find(x => x[0] === lk); if (!w) { nav("#/rank/ud", 1); return; } crumbs.push(["서울", "s:서울"], [lk, lv]); title = lk; codes = w[1]; kidLab = "자치구"; kids = w[1].map(c => kid(c, rName(byCode[c]), [c], `r:${c}`)); }
  else if (lt === "r") { const r = byCode[lk]; if (!r) { nav("#/rank/ud", 1); return; } const ck = rkCity(r.code), w = UDW.find(x => x[1].includes(r.code));
    crumbs.push([r.sido, `s:${r.sido}`]); if (ck) crumbs.push([ck + "시", `g:${ck}`]); if (w) crumbs.push([w[0], `w:${w[0]}`]); crumbs.push([rName(r), lv]); title = rName(r); codes = [r.code]; }
  const href = l => `#/rank/ud/${M[i]}${l ? "/" + encodeURIComponent(l) : ""}`, MIN = 20;
  const S = share(sum(codes, i)), P = share(sum(codes, i - 1)), mo = m => `${m % 100}월`, f1 = v => v.toFixed(1);
  const stack = s => `<span class="udb"><i class="u" style="width:${s[0].toFixed(1)}%"></i><i class="f" style="width:${s[1].toFixed(1)}%"></i><i class="d" style="width:${s[2].toFixed(1)}%"></i></span>`;
  const rows = kids.map(k => ({ ...k, s: share(sum(k.cs, i)) })), ok = rows.filter(k => k.s && k.s[3] >= MIN).sort((a, b) => b.s[0] - a.s[0]), few = rows.filter(k => !k.s || k.s[3] < MIN);
  const kr = (k, j) => `<a class="udr" href="${href(k.go)}"><span class="n num">${j + 1}</span><span class="nm"><b>${esc(k.name)}</b>${k.sub ? `<small>${esc(k.sub)}</small>` : ""}</span>${stack(k.s)}<span class="v num"><b class="${k.s[0] >= 50 ? "up" : ""}">${Math.round(k.s[0])}%</b><small>내림 ${Math.round(k.s[2])}%</small></span><span class="go">›</span></a>`;
  const wrows = wcard ? UDW.map(([n, cs]) => ({ name: n, sub: UDWS[n], go: `w:${n}`, s: share(sum(cs, i)) })).filter(k => k.s && k.s[3] >= MIN).sort((a, b) => b.s[0] - a.s[0]) : [];
  // 최근 6개월 막대(100% 쌓기)
  const six = []; for (let k = Math.max(1, i - 5); k <= i; k++) six.push([M[k], share(sum(codes, k))]);
  const W = 420, H = 150, bw = 38, gap = (W - bw * six.length) / (six.length + 1), top = 22, bh = H - top - 20;
  const svg = `<svg viewBox="0 0 ${W} ${H}" class="ud6" role="img" aria-label="최근 6개월 상승·보합·하락 비중">${six.map(([m, s], k) => { const x = gap + k * (bw + gap); if (!s || s[3] < MIN) return `<text x="${x + bw / 2}" y="${H - 5}" text-anchor="middle" font-size="11" fill="var(--ink3)">${mo(m)}</text>`;
    const hu = bh * s[0] / 100, hf = bh * s[1] / 100, hd = bh * s[2] / 100, on = k === six.length - 1;
    return `<rect x="${x}" y="${top}" width="${bw}" height="${hu}" fill="var(--up)" opacity="${on ? 1 : .55}" rx="3"/><rect x="${x}" y="${top + hu}" width="${bw}" height="${hf}" fill="var(--flat)" opacity="${on ? 1 : .7}"/><rect x="${x}" y="${top + hu + hf}" width="${bw}" height="${hd}" fill="var(--down)" opacity="${on ? 1 : .55}" rx="3"/>
      <text x="${x + bw / 2}" y="${top - 7}" text-anchor="middle" font-size="12" font-weight="${on ? 800 : 600}" fill="${on ? "var(--up)" : "var(--ink2)"}">${Math.round(s[0])}%</text><text x="${x + bw / 2}" y="${H - 5}" text-anchor="middle" font-size="11" fill="${on ? "var(--ink)" : "var(--ink3)"}" font-weight="${on ? 700 : 400}">${mo(m)}</text>`; }).join("")}<line x1="0" x2="${W}" y1="${top + bh / 2}" y2="${top + bh / 2}" stroke="var(--ink)" stroke-dasharray="3 3" opacity=".35"/></svg>`;
  const pvM = i === last;  // 마지막 달은 신고 중(잠정)
  show(`<div class="rk-top"><h1>아파트값 순위</h1></div>
    ${rkTop("ud")}
    <div class="rk-ctl"><span class="rk-lab">같은 집의 지난 거래보다 비싸게 팔렸나, 싸게 팔렸나</span><div class="rk-is"><button class="rk-nav" data-i="${i - 1}" ${i > 1 ? "" : "disabled"} aria-label="지난달">‹</button>
      <select id="udm" aria-label="달">${opts.map(k => `<option value="${M[k]}" ${k === i ? "selected" : ""}>${Math.floor(M[k] / 100)}년 ${M[k] % 100}월</option>`).join("")}</select>
      <button class="rk-nav" data-i="${i + 1}" ${i < last ? "" : "disabled"} aria-label="다음 달">›</button></div></div>
    <p class="rk-rng">${Math.floor(M[i] / 100)}년 ${M[i] % 100}월 거래${pvM ? ` <span class="prov" title="실거래 신고 기한(30일)이 안 지나 숫자가 조금 바뀔 수 있어요">집계 중</span>` : ""}</p>
    <nav class="rk-crumb" ${crumbs.length < 2 ? "hidden" : ""}>${crumbs.map(([n, l], j) => j === crumbs.length - 1 ? `<b>${esc(n)}</b>` : `<a href="${href(l)}">${esc(n)}</a>`).join("<span>›</span>")}</nav>
    <div class="ud-hero"><div class="uh1"><span>${esc(title)} · 올라서 팔린 거래</span>${S && S[3] >= MIN ? `<b class="num ${S[0] >= 50 ? "up" : ""}">${f1(S[0])}%</b>
        <p class="rk-say">팔린 집 <b>100채 중 ${Math.round(S[0])}채</b>는 지난 거래보다 비싸게, <b>${Math.round(S[2])}채</b>는 싸게 팔렸어요.${P && P[3] >= MIN ? ` 전달(${f1(P[0])}%)보다 <em class="${S[0] - P[0] > 0 ? "up" : "dn"}">${Math.abs(S[0] - P[0]).toFixed(1)}%p ${S[0] - P[0] > 0 ? "늘었어요" : "줄었어요"}</em>.` : ""}</p>
        ${stack(S)}<div class="udl"><span><i class="u"></i>올라서 <b class="num">${Math.round(S[0])}%</b></span><span><i class="f"></i>비슷하게 <b class="num">${Math.round(S[1])}%</b></span><span><i class="d"></i>내려서 <b class="num">${Math.round(S[2])}%</b></span></div><small>${S[3].toLocaleString()}건 기준</small>`
        : `<b>-</b><p class="rk-say">이달 비교할 거래가 ${S ? S[3] : 0}건뿐이라 비율을 내지 않았어요</p>`}</div>
      <div class="uh2">${svg}<small>최근 6개월 · 위 숫자는 올라서 팔린 비율 · 점선이 절반(50%)</small></div></div>
    ${wrows.length ? `<section class="card"><div class="card-h"><h2>서울 권역별</h2><span class="sub m0">눌러서 들어가기</span></div>${wrows.map(kr).join("")}</section>` : ""}
    ${ok.length ? `<section class="card"><div class="card-h"><h2>${kidLab}별</h2><span class="sub m0">상승거래 비중 높은 순</span></div>${ok.map(kr).join("")}${few.length ? `<p class="sub fn">이달 비교 거래가 ${MIN}건 안 되는 곳: ${few.map(k => esc(k.name)).join(", ")}</p>` : ""}</section>` : ""}
    ${lt === "r" ? `<a class="hm-go" href="/map/r/${lk}">이 지역 단지 지도로 보기 ›</a>` : ""}
    <details class="foot"><summary>계산 기준</summary>'올라서 팔린 거래'는 뉴스에서 말하는 상승거래 비중이에요. 그달 계약된 거래마다 같은 단지·같은 평형의 바로 앞 정상 거래와 값을 비교해, 1% 넘게 비싸면 상승, 1% 넘게 싸면 하락, 그 사이는 보합으로 셌어요. 취소된 거래, 시세와 동떨어진 거래(가족 간 거래 등), 직거래는 뺐어요. 층·향 차이는 반영하지 않아요. 비교 거래가 ${MIN}건이 안 되는 지역·달은 비중을 내지 않았어요. 실거래 신고 기한이 30일이라 <span class="prov">잠정</span> 달은 건수가 더 늘면서 비중이 조금 바뀔 수 있어요. 직방 등 다른 곳의 '상승거래 비중'과 비슷한 방식이지만 세부 기준이 같지 않아 숫자가 조금 다를 수 있어요.</details>${srcFoot(["rt"])}`);
  rkModeBind(lv);
  pv.querySelectorAll(".rk-nav").forEach(b => b.onclick = () => { const k = +b.dataset.i; if (k >= 1 && k <= last) nav(`#/rank/ud/${M[k]}${lv ? "/" + encodeURIComponent(lv) : ""}`); });
  $("#udm").onchange = e => { nav(`#/rank/ud/${e.target.value}${lv ? "/" + encodeURIComponent(lv) : ""}`); };
}

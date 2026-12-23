/* 첫 화면 */
let homeSido = "서울", rankKey = "m84", recentHi = false, sumKey = "n";
const RANK = [["m84", "84㎡ 시세"], ["ppa", "평당가"], ["g", "1년 변동"], ["jr", "전세가율"], ["n", "거래량"]];
const SUMCOLS = [["name", "지역"], ["n", "거래"], ["avg", "평균가"], ["med", "중위가"], ["ppa", "평당가"], ["a84", "84㎡형"], ["g", "1년"], ["cx", "해제"]];
const rv = (r, k) => k === "name" ? r.name : k === "g" ? r.g : k === "m84" ? r.m84 : k === "jr" ? r.jr : (r.s12 || {})[k];
/* 분양 일정 (청약홈 공고) */
let applyData = null;
const loadApply = () => applyData ? Promise.resolve(applyData) : getJSON("data/apply.json").then(d => (applyData = d.items || [])).catch(() => (applyData = []));
/* 홈 첫 화면은 진행 중인 공고만 필요해서 작은 파일(apply-now.json)만 받는다. 전체를 이미 받았으면 그걸 쓴다 */
const loadApplyNow = () => applyData ? Promise.resolve(applyData.filter(x => x.st !== "분양 완료")) : getJSON("data/apply-now.json").then(d => d.items || []).catch(() => loadApply());
const stName = x => x.rent && x.st === "분양 완료" ? "모집 완료" : x.st;  // 임대는 '모집'
const AST = { "청약 중": "b-hi", "청약 예정": "b-new", "청약 마감": "b-ren", "계약 예정": "b-ren", "계약 중": "b-ren", "분양 완료": "b-cx" };
const YM = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 7).replace("-", "");
const md2 = d => d ? `${+d.slice(5, 7)}.${+d.slice(8, 10)}` : "";
/* 대표 평당 분양가: 84㎡형(없으면 세대가 가장 많은 주택형)의 최고 분양가 ÷ 공급면적(평) */
const pyPrice = m => { const L = (m || []).filter(t => t.p && t.sup); if (!L.length) return null;
  const t = L.filter(t => t.ex >= 84 && t.ex < 86).sort((a, b) => b.p - a.p)[0] || L.slice().sort((a, b) => (b.n || 0) - (a.n || 0))[0];
  return Math.round(t.p / (t.sup / 3.3058)); };
/* 청약 결과 판정 (청약홈 주택형별 일반공급·1·2순위 접수):
   1순위 마감 = 모든 주택형 1순위 접수 ≥ 일반공급 · 순위 내 마감 = 2순위까지 합쳐 모두 채움
   일부 미달 = 못 채운 주택형이 있지만 일반공급의 절반 넘게 채운 주택형 · 미달 = 못 채운 주택형의 일반공급이 절반 이상 */
const RES = { 1: ["1순위 마감", "r1"], R: ["순위 내 마감", "rr"], P: ["일부 미달", "rp"], U: ["미달", "ru"] };
function apResult(x) {
  const T = (x.m || []).filter(t => t.g > 0 && t.q1 != null); if (!T.length) return null;
  const G = T.reduce((a, t) => a + t.g, 0), Q1 = T.reduce((a, t) => a + (t.q1 || 0), 0);
  const short = T.filter(t => (t.q1 || 0) + (t.q2 || 0) < t.g), sg = short.reduce((a, t) => a + t.g, 0);
  const k = T.every(t => (t.q1 || 0) >= t.g) ? "1" : !short.length ? "R" : sg / G < 0.5 ? "P" : "U";
  return { k, cr: Q1 / G, g: G, short: short.map(t => `${Math.floor(t.ex)}${t.ty.replace(/^[\d.]+/, "")}`) };
}
const priceRange = m => { const ps = m.map(x => x.p).filter(Boolean); if (!ps.length) return ""; const a = Math.min(...ps), b = Math.max(...ps); const A = wonS(a), B = wonS(b); return A === B ? A : `${A}~${B}`; };
/* 청약 경쟁률 표기: 1순위 평균(일반공급), 미달이면 '1순위 미달' */
const crText = (c, lo = "1순위 미달") => c == null ? "" : c < 1 ? lo : `${c >= 100 ? Math.round(c) : c.toFixed(c >= 10 ? 1 : 2)} : 1`;
const rateTxt = r => !r || r === "-" ? "-" : /△/.test(r) ? `미달 ${r.replace(/[^\d]/g, "")}` : `${(+r) >= 100 ? Math.round(+r) : (+r).toFixed(2)} : 1`;
/* 한 단지를 공급 방식별로 나눠 낸 공고(공공분양+지분적립형, 국민+민영 등)는 grp로 묶여 온다 → 목록·지도에선 한 줄·한 표시로 */
const apGroup = x => x.grp ? (applyData || apPool).filter(y => y.grp === x.grp).sort((a, b) => (b.no === b.grp) - (a.no === a.grp) || b.pb.localeCompare(a.pb)) : [x];
const apSame = x => { const g = apGroup(x), b = g.find(isLead) || x; return g.filter(y => y.pb === b.pb); };  // 같은 날 낸 공고만(세대·분양가 합산용 — 사전청약·추가모집은 같은 집이라 더하면 안 됨)
const isLead = x => !x.grp || x.grp === x.no;
function groupRows(L) {
  const seen = new Set(), out = [];
  L.forEach(x => { if (!x.grp) return out.push(x); if (seen.has(x.grp)) return; seen.add(x.grp);
    const mem = L.filter(y => y.grp === x.grp), b = mem.find(isLead) || x, same = mem.filter(y => y.pb === b.pb);  // 날짜·상태는 대표 공고 기준
    out.push(mem.length < 2 ? x : { ...b, n: b.gn, hh: same.reduce((a, y) => a + (y.hh || 0), 0), m: same.flatMap(y => y.m || []), cr: same.length > 1 ? null : b.cr, gc: mem.length }); });
  return out;
}
/* 분양가 vs 주변 시세: 84㎡ 최고 분양가와 같은 시·군·구 최근 7년 안 준공 단지들의 84㎡ 최근 거래가 중간값 (build_site nv) */
const nvPct = x => x.nv ? (x.nv[0] / x.nv[1] - 1) * 100 : null;
function nvLine(x) {
  if (!x.nv || x.st === "분양 완료") return "";
  const d = nvPct(x), a = Math.abs(d).toFixed(0);
  return `<span class="nvl">주변 새 아파트보다 ${Math.abs(d) < 3 ? "<b>비슷</b>" : `<b class="${d < 0 ? "dn" : "up"}">${a}% ${d < 0 ? "낮음" : "높음"}</b>`} <small>84㎡ 분양가</small></span>`;
}
/* 청약 용어: 처음 보는 사람도 공고를 읽을 수 있게 */
const TERMS = [
  ["특별공급", "신혼부부·생애최초·다자녀·노부모 부양·신생아 가구처럼 정해진 조건을 갖춘 사람에게 따로 떼어 둔 물량이에요. 일반공급보다 먼저 접수해요."],
  ["1순위 · 2순위", "청약통장 가입 기간과 납입 횟수 등을 채우면 1순위예요. 1순위에서 다 차지 않으면 2순위 접수를 받아요. 조건은 지역과 주택 종류마다 달라요."],
  ["1순위 미달", "1순위 신청자가 공급 세대 수보다 적었다는 뜻이에요."],
  ["경쟁률", "신청한 사람 수를 공급 세대 수로 나눈 값이에요. 10:1이면 한 집에 10명이 신청한 거예요."],
  ["무순위 · 잔여세대", "계약 포기나 부적격 당첨으로 남은 집을 다시 모집하는 거예요. 보통 청약통장이 없어도 신청할 수 있지만 자격은 공고마다 확인해야 해요."],
  ["분양가상한제", "분양가를 정해진 기준 이하로만 매기게 한 제도예요. 대신 되팔지 못하는 기간(전매제한)이나 직접 살아야 하는 기간(실거주 의무)이 붙을 수 있어요."],
  ["당첨자 발표 · 계약", "당첨자 발표 뒤 정해진 날에 계약해요. 그 기간에 계약하지 않으면 당첨을 포기한 것으로 봐요."],
  ["주변 새 아파트보다 N%", "84㎡ 최고 분양가를, 같은 시·군·구에서 최근 7년 안에 지은 아파트들의 84㎡ 최근 실거래가 중간값과 비교한 거예요. 위치·브랜드·입주 시기가 달라 참고용이에요."],
];
const termsHtml = () => `<details class="terms"><summary>청약 용어 쉽게 보기</summary><dl>${TERMS.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl><p class="sub" style="margin:6px 0 0">자격과 일정은 공고문마다 달라요. 신청 전에는 꼭 모집공고문을 확인해 주세요.</p></details>`;
function applyRows(L, showRegion) {
  return groupRows(L).map(x => { const reg = byCode[x.g], when = x.st === "청약 예정" || x.st === "청약 중" ? `청약 ${md2(x.sp || x.rb)}~${md2(x.re)}`
      : x.st === "청약 마감" ? `청약 마감 · 계약 ${md2(x.cb)}~` : x.st === "계약 예정" || x.st === "계약 중" ? `계약 ${md2(x.cb)}~${md2(x.ce)}` : `공고 ${x.pb.slice(2, 4)}.${+x.pb.slice(5, 7)}`;
    return `<a class="li apl" href="/a/${x.no}"><span class="nm"><b>${esc(x.n)}</b>${x.gc ? `<i class="gcnt">공고 ${x.gc}개</i>` : ""}<span><i class="chb ${(CH[x.ch] || CH["청약홈"])[1]}">${x.ch === "민간참여" ? "공공" : x.ch}</i>${showRegion ? (reg ? esc(reg.name) : esc(x.sido)) + " · " : ""}${x.hh ? x.hh.toLocaleString() + "세대 · " : ""}${when}${x.cr != null ? ` <b class="crb ${x.cr < 1 ? "lo" : x.cr >= 10 ? "hi" : ""}">${x.cr < 1 ? "1순위 미달" : "경쟁률 " + crText(x.cr)}</b>` : ""}</span>${nvLine(x)}</span>
      <span class="pr num"><b>${priceRange(x.m)}</b>${pyPrice(x.m) ? `<small class="ppy">평당 ${pyPrice(x.m).toLocaleString()}만</small>` : ""}<span class="bdg ${AST[x.st]}">${x.st === "분양 완료" && x.mv && x.mv >= YM ? `입주 ${x.mv.slice(2, 4)}.${+x.mv.slice(4)} 예정` : stName(x)}</span></span></a>`; }).join("");
}
/* 청약 결과 목록: 결과 꼬리표 + 1순위 경쟁률을 크게 (접수 끝난 공고, 끝난 순) */
function resultRows(L) {
  return L.map(({ x, r }) => { const reg = byCode[x.g], [nm, cls] = RES[r.k], py = pyPrice(x.m), t84 = (x.m || []).filter(t => t.ex >= 84 && t.ex < 86 && t.p).sort((a, b) => b.p - a.p)[0];
    return `<a class="li res" href="/a/${x.no}"><span class="nm"><span class="rtop"><i class="rtag ${cls}">${nm}</i><small>접수 ${md2(x.re || x.rb)}${r.k === "P" && r.short.length <= 3 ? ` · ${r.short.join("·")} 미달` : ""}</small></span><b>${esc(x.n)}</b>
      <span>${reg ? esc(reg.name) : esc(x.sido)}${x.bc ? ` · ${esc(x.bc.split(/[,·]/)[0].replace(/주식회사|\(주\)|㈜/g, "").trim())}` : ""} · 일반 ${r.g.toLocaleString()}세대${x.hh ? `(총 ${x.hh.toLocaleString()})` : ""}</span>
      <span class="rpx">${t84 ? `84㎡ 최고 <b>${wonS(t84.p)}</b>` : priceRange(x.m) ? `분양가 <b>${priceRange(x.m)}</b>` : ""}${py ? ` · 평당 <b>${py.toLocaleString()}만</b>` : ""}</span></span>
      <span class="rcr num ${r.cr < 1 ? "lo" : r.cr >= 10 ? "hi" : ""}"><b>${r.cr >= 100 ? Math.round(r.cr) : r.cr.toFixed(r.cr >= 10 ? 1 : 2)}<small> : 1</small></b><small>1순위 경쟁률</small></span></a>`; }).join("");
}
let resPer = 3, resK = "";
/* 공고 링크: LH가 접수하는 공고는 LH 청약플러스를 앞에(x.lu = 그 공고 상세 주소, 없으면 첫 화면), 청약홈은 게재본으로.
   청약홈 자료의 "홈페이지"가 LH 첫 화면일 뿐이면 분양 홈페이지 버튼은 안 보임 */
const LH_HOME = "https://apply.lh.or.kr";
function apLinks(x) {
  const hp = x.hp && /^https?:/.test(x.hp) && !/^https?:\/\/(www\.)?apply\.lh\.or\.kr\/?$/i.test(x.hp) ? x.hp : "";
  return { lh: x.ch === "LH" ? (x.lu || LH_HOME) : "", lhT: x.lu ? "LH 청약플러스 공고 ↗" : "LH 청약플러스 ↗", hp };
}
/* 필요한 돈 미리 보기 (공고 화면): 주택형 하나를 고르면 계약금·중도금·잔금을 시기와 함께. 비율은 흔한 10·60·30(또는 20·60·20) 기준이고 실제는 공고문 */
let fundRate = 10;
function mountFund(x) {
  const box = $("#fund"); if (!box || x.rent) return;
  const T = []; (x.m || []).filter(t => t.p).forEach(t => { const k = `${Math.floor(t.ex)}${t.ty.replace(/^[\d.]+/, "")}`; if (!T.some(o => o.k === k)) T.push({ k, t }); });
  if (!T.length) return;
  let cur = (T.find(o => o.t.ex >= 84 && o.t.ex < 86) || T[0]).k;
  const mv = x.mv ? `${x.mv.slice(0, 4)}년 ${+x.mv.slice(4)}월` : "", cb = x.cb ? `${+x.cb.slice(5, 7)}월 ${+x.cb.slice(8)}일` : "";
  const draw = () => {
    const t = T.find(o => o.k === cur).t, P = t.p, r1 = fundRate / 100, a1 = Math.round(P * r1), a2 = Math.round(P * 0.6), a3 = P - a1 - a2;
    const row = (n, lab, when, v, note, me) => `<div class="fd-s"><span class="fd-n">${n}</span><div><b>${lab}</b><small>${when}</small>${note ? `<small class="fd-note">${note}</small>` : ""}</div><span class="num ${me ? "me" : ""}">${won(v)}</span></div>`;
    box.innerHTML = `<div class="card-h"><h2>필요한 돈 미리 보기</h2><span class="sub m0">분양가 기준 · 대략</span></div>
      <div class="chips fd-t">${T.map(o => `<button class="chip ${o.k === cur ? "on" : ""}" data-k="${o.k}">${o.k} <small>${wonS(o.t.p)}</small></button>`).join("")}</div>
      <div class="fd-r2"><span>계약금</span><div class="seg">${[10, 20].map(v => `<button data-r="${v}" class="${fundRate === v ? "on" : ""}">${v}%</button>`).join("")}</div></div>
      ${row(1, `계약금 ${fundRate}%`, cb ? `계약 때 (${cb}~)` : "계약 때", a1, "대출이 안 돼 내 돈으로 준비해야 해요", 1)}
      ${row(2, "중도금 60%", "공사 기간 동안 몇 번에 나눠서", a2, "보통 중도금 대출(집단대출)로 내요. 대출 가능 여부·이자 조건은 공고문 확인")}
      ${row(3, `잔금 ${100 - fundRate - 60}%`, mv ? `입주 때 (${mv} 예정)` : "입주 때", a3, "주택담보대출이나 전세 보증금으로 내는 경우가 많아요")}
      <div class="fd-sum"><span>지금 준비할 현금</span><b class="num">${won(a1)}</b></div>
      <p class="sub fn">${cur} 최고 분양가 ${won(P)} 기준이에요. 층·향에 따라 분양가가 더 낮을 수 있고, 발코니 확장·옵션 비용과 취득세(보통 분양가의 1~3%)는 따로예요. 납부 비율·시기는 단지마다 달라서 꼭 모집공고문을 확인해 주세요.</p>`;
    box.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { cur = b.dataset.k; draw(); });
    box.querySelectorAll("[data-r]").forEach(b => b.onclick = () => { fundRate = +b.dataset.r; draw(); });
  };
  box.hidden = false; draw();
}
/* 평면도 (청약 공고 화면): LH 분양 팸플릿에서 잘라 둔 주택형별 3D·2D 평면도 (scripts/extract_plans.py → /plan/index.json).
   공고 ↔ LH 공고ID는 x.lu(LH 청약플러스 상세 주소)의 panId. 주택형 "84.99A" ↔ 그림 "84A" */
let planIdx = null;
const planKey = m => `${Math.floor(m.ex)}${(m.ty || "").replace(/^[\d.]+/, "").replace(/[^A-Z]/g, "")}`;
async function mountPlans(x) {
  const el = $("#plc"), pans = [...new Set([...(x.lp || []), ...((x.lu || "").match(/panId=([0-9]+)/) || []).slice(1)])];
  if (!el || !pans.length) return;
  try { planIdx = planIdx || await getJSON("plan/index.json"); } catch (e) { return; }
  const pid = pans.find(p => planIdx[p] && Object.keys(planIdx[p]).length), pan = [0, pid], Q = pid && planIdx[pid]; if (!Q) return;
  const seen = new Set(), types = (x.m || []).filter(m => m.ex).sort((a, b) => a.ex - b.ex || planKey(a).localeCompare(planKey(b))).filter(m => { const k = planKey(m); if (seen.has(k)) return false; seen.add(k); return true; });
  if (types.length !== Object.keys(Q).length) return;  // 팸플릿 평면도 쪽 수와 주택형 수가 다르면 어느 그림이 어느 타입인지 확실치 않아 띄우지 않음
  const P = {}, file = {}; types.forEach((m, i) => { P[planKey(m)] = Q[String(i + 1)]; file[planKey(m)] = i + 1; });
  let cur = types[0], view = "3d";
  const draw = () => {
    const k = planKey(cur), p = P[k], has3 = p && p[0], has2 = p && p[1];
    if (view === "3d" && !has3 && has2) view = "2d"; if (view === "2d" && !has2 && has3) view = "3d";
    const src = p ? `/plan/${pan[1]}/${file[k]}${view === "2d" ? "-2d" : ""}.jpg` : "", rate = cur.sup ? Math.round(cur.ex / cur.sup * 100) : null;
    el.innerHTML = `<div class="card-h"><h2>평면도</h2>${has3 && has2 ? `<div class="seg" id="plv"><button data-v="3d" class="${view === "3d" ? "on" : ""}">3D</button><button data-v="2d" class="${view === "2d" ? "on" : ""}">평면</button></div>` : ""}</div>
      <div class="chips pl-t">${types.map(m => { const kk = planKey(m); return `<button class="chip ${kk === k ? "on" : ""}${P[kk] ? "" : " no"}" data-k="${kk}">${kk}${m.sup ? `<small>${Math.round(m.sup / 3.3058)}평</small>` : ""}</button>`; }).join("")}</div>
      <div class="pl-img">${src ? `<a href="${src}" target="_blank" rel="noopener" title="크게 보기"><img src="${src}" alt="${esc(x.n)} ${k} ${view === "2d" ? "평면도" : "3D 평면도"}" loading="lazy"></a>` : `<p class="msg">이 타입은 팸플릿에서 평면도를 찾지 못했어요.</p>`}</div>
      <dl class="pl-f">${cur.sup ? `<dt>공급 / 전용</dt><dd>${cur.sup.toFixed(2)} / ${cur.ex.toFixed(2)}㎡ <small>전용률 ${rate}%</small></dd>` : `<dt>전용</dt><dd>${cur.ex.toFixed(2)}㎡</dd>`}
        ${cur.n ? `<dt>공급 세대</dt><dd>${cur.n.toLocaleString()}세대</dd>` : ""}${cur.p ? `<dt>최고 분양가</dt><dd>${won(cur.p)}</dd>` : ""}</dl>
      <p class="sub pl-src">자료: LH 분양 팸플릿(공공데이터포털 「한국토지주택공사 분양임대공고별 상세정보」) · 그림은 이해를 돕기 위한 것으로 실제와 다를 수 있어요</p>`;
    const on = el.querySelector(".pl-t .on"); if (on) on.parentElement.scrollLeft = Math.max(0, on.offsetLeft - 24);
    el.querySelectorAll(".pl-t button").forEach(b => b.onclick = () => { cur = types.find(m => planKey(m) === b.dataset.k) || cur; draw(); });
    el.querySelectorAll("#plv button").forEach(b => b.onclick = () => { view = b.dataset.v; draw(); });
  };
  el.hidden = false; draw();
}

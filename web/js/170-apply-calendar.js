/* 청약 달력: 접수 기간엔 빨간 도장, 당첨자 발표·계약 시작은 점. 날짜를 누르면 그날 일정 */
const TODAY = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
let bunMonth = TODAY.slice(0, 7), bunDay = TODAY, bunMv = "";
const addDay = (d, n) => { const t = new Date(d + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
function calEvents(L) {
  const ev = {}, put = (d, k, x) => { if (!d) return; ((ev[d] ||= { r: [], z: [], c: [] })[k]).push(x); };
  groupRows(L).forEach(x => {
    const a = x.sp || x.rb, b = x.re || a;
    if (a) for (let d = a, i = 0; d <= b && i < 21; d = addDay(d, 1), i++) put(d, "r", x);  // 접수 기간 (특별공급 ~ 마지막 순위)
    put(x.pz, "z", x); put(x.cb, "c", x);
  });
  return ev;
}
function calHtml(L) {
  const ev = calEvents(L), [y, m] = bunMonth.split("-").map(Number), first = new Date(Date.UTC(y, m - 1, 1)), days = new Date(Date.UTC(y, m, 0)).getUTCDate(), pad = first.getUTCDay();
  let cells = "";
  for (let i = 0; i < pad; i++) cells += `<span></span>`;
  for (let d = 1; d <= days; d++) {
    const k = `${bunMonth}-${String(d).padStart(2, "0")}`, e = ev[k], nr = e ? e.r.length : 0;
    cells += `<button class="cd${k === TODAY ? " td" : ""}${k === bunDay ? " sel" : ""}${k < TODAY ? " past" : ""}" data-day="${k}" aria-label="${m}월 ${d}일${nr ? ` 청약 접수 ${nr}곳` : ""}">
      <b class="${nr ? "stp-d" : ""}">${d}</b><i>${nr ? `<em class="rc">${nr}</em>` : ""}${e && e.z.length ? `<em class="dz"></em>` : ""}${e && e.c.length ? `<em class="dc"></em>` : ""}</i></button>`;
  }
  const e = ev[bunDay] || { r: [], z: [], c: [] }, dd = new Date(bunDay + "T00:00:00Z"), wd = "일월화수목금토"[dd.getUTCDay()];
  const next = Object.keys(ev).filter(k => k > bunDay && ev[k].r.length).sort()[0];
  const sec = (t, A) => A.length ? `<h3 class="cal-h">${t} <span class="num">${A.length}</span></h3>${applyRows(A, true)}` : "";
  const list = sec("청약 접수", e.r) + sec("당첨자 발표", e.z) + sec("계약 시작", e.c);
  return `<div class="calwrap"><div class="cal">
    <div class="cal-top"><button class="ib" data-mo="-1" aria-label="이전 달">‹</button><b>${y}년 ${m}월</b><button class="ib" data-mo="1" aria-label="다음 달">›</button></div>
    <div class="cal-w">${[..."일월화수목금토"].map(w => `<span>${w}</span>`).join("")}</div>
    <div class="cal-g">${cells}</div>
    <div class="cal-lg"><span><b class="stp-d">7</b>청약 접수</span><span><em class="dz"></em>당첨자 발표</span><span><em class="dc"></em>계약 시작</span></div></div>
    <div class="cal-day"><h2>${+bunDay.slice(5, 7)}월 ${+bunDay.slice(8)}일 (${wd})${bunDay === TODAY ? " · 오늘" : ""}</h2>
    ${list || `<div class="msg">이날은 청약 일정이 없어요.</div>`}
    ${next ? `<button class="tomap ghost cal-nx" data-day="${next}">다음 청약 접수 ${+next.slice(5, 7)}.${+next.slice(8)} ›</button>` : ""}</div></div>`;
}

/* 분양권 실거래 vs 분양가 (build_site pq = [전용, 그 주택형 최고 분양가, 최근 거래 중간값, 건수, 기간 개월, 마지막 거래일]) */
const pqDiff = x => x.pq ? x.pq[2] - x.pq[1] : 0;
const pqShort = x => { if (!x.pq) return ""; const d = pqDiff(x), cls = d > 0 ? "up" : d < 0 ? "dn" : "";
  return `<small>분양권 ${Math.floor(x.pq[0])}㎡ ${wonS(x.pq[2])}</small><b class="${cls}">${d === 0 ? "분양가와 같음" : `분양가 ${d > 0 ? "+" : "−"}${won(Math.abs(d))}`}</b>`; };
const pqLine = x => { if (!x.pq) return ""; const [ex, p, v, n, mon, last] = x.pq, d = v - p, ls = String(last);
  return `<li>분양권 실거래 (전용 ${ex}㎡) 최근 ${mon}개월 ${n}건 중간값 <b>${won(v)}</b> — 이 주택형 최고 분양가 ${won(p)}보다 <b class="${d > 0 ? "up" : d < 0 ? "dn" : ""}">${d === 0 ? "같아요" : `${won(Math.abs(d))} ${d > 0 ? "높아요" : "낮아요"}`}</b> <small class="mv-n">마지막 거래 ${+ls.slice(4, 6)}.${+ls.slice(6)}</small></li>`; };
/* 입주 예정: 이번 달부터 3개월(이번 달 + 다음 2달) 안에 입주하는 단지. 한 줄씩, 누르면 동네 전세 흐름 */
/* 지역을 "충북 청주 흥덕구"·"경기 수원 장안구"처럼 (구만 쓰면 어느 도시인지 모름) */
const placeOf = r => { const n = rName(r); return `${r.sido} ${r.city ? r.city + " " : r.sido === "경기" && /구$/.test(n) && r.name.length > 2 ? r.name.slice(0, 2) + " " : ""}${n}`; };
function moveSoon(L) {  // 이번 달부터 모집공고에 적힌 입주 예정 달 전부
  const ym = TODAY.slice(0, 7).replace("-", "");
  return L.filter(x => x.mv && x.mv >= ym && !x.rm);
}
function moveHtml(L) {
  const G = groupRows(L);
  if (!G.length) return `<div class="msg">입주 예정 단지가 없어요.</div>`;
  const byM = {}; G.forEach(x => (byM[x.mv] ||= []).push(x));
  const regHH = {}; G.forEach(x => { const k = x.mv + "|" + x.g; regHH[k] = (regHH[k] || 0) + (x.hh || 0); });
  const jline = reg => { const J = (reg && reg.jm || []).filter(v => v[1] && String(v[0]) < YM); if (J.length < 2) return "";  // 이번 달은 아직 덜 모여 빼고
    const a = J[0], b = J[J.length - 1], ch = (b[1] / a[1] - 1) * 100;
    return `<li>${esc(rName(reg))} 84㎡ 전세 중간값 <b>${won(a[1])}</b>(${a[0] % 100}월) → <b>${won(b[1])}</b>(${b[0] % 100}월) <span class="${ch > 0.5 ? "up" : ch < -0.5 ? "dn" : ""}">${ch > 0 ? "+" : ""}${ch.toFixed(1)}%</span> <small class="mv-n">월 ${Math.min(...J.map(v => v[2]))}~${Math.max(...J.map(v => v[2]))}건 기준</small></li>
      <li class="mv-sp">${J.map(v => `<span title="${v[0] % 100}월 ${won(v[1])} · ${v[2]}건" style="height:${Math.max(8, Math.round(v[1] / Math.max(...J.map(q => q[1])) * 34))}px"></span>`).join("")}</li>`; };
  const Ms = Object.keys(byM).sort(); if (!Ms.includes(bunMv)) bunMv = Ms[0];
  const sumHH = A => A.reduce((s, x) => s + (x.hh || 0), 0);
  // 달 고르기: 연도 → 그해 12달(단지 수) → 고른 달 (‹ › 로 앞뒤 달)
  const Ys = [...new Set(Ms.map(m => m.slice(0, 4)))], cy = bunMv.slice(0, 4), i0 = Ms.indexOf(bunMv);
  const tabsM = `<div class="mvy"><div class="seg">${Ys.map(y => `<button class="${y === cy ? "on" : ""}" data-mvm="${Ms.find(m => m.startsWith(y))}">${y}</button>`).join("")}</div>
      <div class="mvg">${Array.from({ length: 12 }, (_, k) => { const ym = cy + String(k + 1).padStart(2, "0"), n = byM[ym] ? byM[ym].length : 0;
        return `<button class="${ym === bunMv ? "on" : ""}" ${n ? `data-mvm="${ym}"` : "disabled"}>${k + 1}월<small>${n ? n + "곳" : "-"}</small></button>`; }).join("")}</div></div>
    <div class="mvt"><button class="tomap ghost" ${i0 > 0 ? `data-mvm="${Ms[i0 - 1]}"` : "disabled"} aria-label="이전 달">‹</button>
      <b>${cy}년 ${+bunMv.slice(4)}월 입주 <span class="num">${byM[bunMv].length}곳 · ${sumHH(byM[bunMv]).toLocaleString()}세대</span></b>
      <button class="tomap ghost" ${i0 < Ms.length - 1 ? `data-mvm="${Ms[i0 + 1]}"` : "disabled"} aria-label="다음 달">›</button></div>`;
  return tabsM + [bunMv].map(ym => { const A = byM[ym].sort((a, b) => (b.hh || 0) - (a.hh || 0));
    return `<div class="mvh"><span>단지</span><span>분양가</span><span>분양권 실거래 · 분양가 대비</span><span>세대수</span><span></span></div><div class="mvl">${A.map(x => { const reg = byCode[x.g], same = regHH[x.mv + "|" + x.g] || 0;
      const pr = priceRange(x.m || []), q = pqShort(x);
      return `<details class="mv"><summary><span class="nm"><b>${esc(x.n)}</b><small>${reg ? esc(placeOf(reg)) : esc(x.sido)}</small></span><span class="mv-p num">${pr ? `<small>분양가</small>${pr}${pyPrice(x.m) ? `<i class="mv-py">평당 ${pyPrice(x.m).toLocaleString()}만</i>` : ""}` : ""}</span><span class="mv-q">${q}</span><span class="r num"><b>${(x.hh || 0).toLocaleString()}</b>세대</span></summary>
        <ul>${pqLine(x)}${reg && same > (x.hh || 0) ? `<li>같은 달 ${esc(rName(reg))} 입주 합계 <b>${same.toLocaleString()}세대</b></li>` : ""}${jline(reg)}</ul>
        <div class="mv-b"><a class="tomap ghost" href="/a/${x.no}">분양 정보 ›</a>${reg ? `<a class="tomap ghost" href="/m/${reg.code}">${esc(rName(reg))} 시세 흐름 ›</a>` : ""}</div></details>`; }).join("")}</div>`; }).join("");
}


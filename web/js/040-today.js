/* 날짜별 새 신고 기록(계속 쌓임): days.json = 날짜별 건수, day/날짜.json = 그날 신고분 전체 */
let DAYS = null; const dayCache = {};
const getDays = async () => { if (!DAYS) { try { DAYS = await getJSON("data/days.json"); } catch (e) { DAYS = {}; } } return DAYS; };
const getDay = async d => { if (!dayCache[d]) { try { dayCache[d] = (await getJSON(`data/day/${d}.json`)).items; } catch (e) { dayCache[d] = []; } } return dayCache[d]; };
/* 오늘 새로 신고된 거래: 날짜 고르기, 요약, 가장 비싼 거래·가장 크게 뛴 신고가 TOP 3, 신고가 많이 나온 곳, 공유 이미지 */
let todayDay = "";
const cleanN = n => n.replace(/\s*\([^)]*\)\s*$/, "").trim() || n;
/* 첫 화면·공유 카드에 내세울 신고가: 100세대 이상 단지이고 직전 최고가가 1년 안에 나온 것만.
   작은 단지나 몇 년 만의 거래는 오름폭이 크게 튀기 때문. 고른 지역에 하나도 없으면 전체에서 보여준다(ok=false). 전체는 신고가 목록에서. */
const isSolid = x => x.h && x.pv && (x.hh || 0) >= 100 && x.pd >= shiftM(x.dt, -12);
const pickSolid = L => { const S = L.filter(isSolid); return S.length ? [S, true] : [L, false]; };
function daySummary(items, day) {
  const T = items.filter(x => x.k === day), ok = T.filter(x => !x.x), H = ok.filter(x => x.h);
  const top = ok.slice().sort((a, b) => b.v - a.v).slice(0, 3);
  const [P, solid] = pickSolid(H.filter(x => x.pv && !(x.a < 40)));
  const jump = P.slice().sort((a, b) => b.v / b.pv - a.v / a.pv).slice(0, 3);  // 홈과 같게: 원룸·소형(40㎡ 미만)은 오름폭이 튀어 뺀다
  const by = {}; H.forEach(x => (by[x.g] = (by[x.g] || 0) + 1));
  const hot = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const sd = {}; ok.forEach(x => { const k = byCode[x.g]?.sido; if (k) sd[k] = (sd[k] || 0) + 1; });
  return { day, T, ok, H, top, jump, solid: solid && P.length > 0, hot, sd, cx: T.length - ok.length };
}
async function mountToday(items, scopeName) {
  const box = $("#today"); if (!box) return;
  const DD = await getDays(), sdK = SIDO.includes(scopeName) ? scopeName : "";
  const days = [...new Set([...Object.keys(DD), ...items.map(x => x.k)])].sort().reverse();
  if (!days.length) { box.remove(); return; }
  if (!days.includes(todayDay)) todayDay = days[0];
  const full = new Set(items.filter(x => !x.h).map(x => x.k));  // 첫 화면 자료에 하루치가 다 들어 있는 날
  if (!full.has(todayDay) && DD[todayDay]) {  // 지난 날짜는 그날 파일을 받아 온다
    const L = (await getDay(todayDay)).filter(x => !sdK || byCode[x.g]?.sido === sdK);
    items = items.filter(x => x.k !== todayDay).concat(L);
  }
  const S = daySummary(items, todayDay); if (!S.ok.length) { box.remove(); return; }
  const hiScope = SIDO.includes(scopeName) ? `/s/${scopeName}` : "";
  const md_ = d => `${+d.slice(5, 7)}월 ${+d.slice(8)}일`;
  const lnk = x => `#/c/${x.g}/${encodeURIComponent(x.s)}/${typeOf(x.a)}`, where = x => `${esc(byCode[x.g]?.name || "")} · ${sqp(typeOf(x.a))} · ${x.f}층`;
  const row = (x, i, right) => `<a class="trow" href="${lnk(x)}"><span class="rk">${i + 1}</span><span class="nm"><b title="${esc(x.n)}">${esc(cleanN(x.n))}</b><small>${where(x)}</small></span><span class="rt num">${right}</span></a>`;
  const mx = S.hot.length ? S.hot[0][1] : 1;
  box.innerHTML = `<div class="card-h"><h2>${esc(scopeName)} · 새로 신고된 거래</h2>
      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">${days.length > 1 ? dayPicker("tdays", days, todayDay) : `<span class="sub m0">${md_(todayDay)} 공개분</span>`}
        <button class="tshare" id="tshare">공유 이미지</button></div></div>
    <p class="dsum">새로 신고 <b class="num">${S.ok.length.toLocaleString()}건</b> · <a href="/hi/${todayDay}${hiScope}" style="text-decoration:underline;text-underline-offset:3px">신고가 <b class="num" style="color:var(--up)">${S.H.length}건</b></a>(${Math.round(S.H.length / S.ok.length * 100)}%)${S.cx ? ` · 취소 ${S.cx}건` : ""}${Object.keys(S.sd).length > 1 ? ` <span class="sub" style="display:inline;margin:0">— ${SIDO.filter(k => S.sd[k]).map(k => `${k} ${S.sd[k]}`).join(" · ")}</span>` : ""}</p>
    <div class="today3">
      <div><h3>많이 오른 신고가${S.solid ? " <small>100세대 이상</small>" : ""}</h3>${S.jump.map((x, i) => row(x, i, `<b style="color:var(--up)">+${((x.v / x.pv - 1) * 100).toFixed(1)}%</b><small>${won(x.pv)} → ${won(x.v)}</small>`)).join("") || `<div class="msg" style="padding:16px 0">신고가가 없어요</div>`}</div>
      <div><h3>가장 비싼 거래</h3>${S.top.map((x, i) => row(x, i, `<b>${won(x.v)}</b>${x.h ? `<small style="color:var(--up)">신고가</small>` : ""}`)).join("")}</div>
      <div><h3>신고가 많이 나온 곳</h3>${S.hot.map(([g, n]) => `<a class="hbar" href="/hi/${todayDay}/${g}"><span>${esc(byCode[g]?.name || g)}</span><i><em style="width:${(n / mx * 100).toFixed(0)}%"></em></i><b class="num">${n}건</b></a>`).join("") || `<div class="msg" style="padding:16px 0">신고가가 없어요</div>`}
        ${S.H.length ? `<a class="hiall" href="/hi/${todayDay}${hiScope}">신고가 ${S.H.length}건 지역별로 전체 보기 ›</a>` : ""}</div>
    </div>
    <p class="sub" style="margin:10px 0 0;font-size:12px">그날 공개된 신고 기준(계약일은 더 앞) · 신고가 % = 같은 평형 이전 최고가 대비</p>`;
  const cnt = {}; items.forEach(x => { if (!x.x && full.has(x.k)) cnt[x.k] = (cnt[x.k] || 0) + 1; });
  Object.entries(DD).forEach(([d, v]) => { cnt[d] = sdK ? (v.s[sdK] || [0])[0] : v.n; });
  wireDayPicker("tdays", days, todayDay, cnt, d => { todayDay = d; mountToday(items, scopeName); });
  $("#tshare").onclick = () => shareImage(() => makeDayCard(S, scopeName), `집도장_${scopeName}_${todayDay}_새로신고.png`, `${scopeName} ${md_(todayDay)} 새로 신고된 아파트 거래`, `${scopeName} ${md_(todayDay)} 새로 신고된 아파트 거래 · 집도장\n${location.href}`);
}
/* 신고가 전체: 시·도 → 시·군·구로 묶어, 신고가 많은 지역부터. 주소: #/hi/날짜[/시군구코드 | /s/시도] */
let hiSort = "pct";

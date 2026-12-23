/* 단지 화면 '비교해 보면': 위 숫자 줄(최근가·1년·최고가·평당·전세가율)에 없는 비교만 짧게 */
function brief(o) {
  const pc = v => `${Math.abs(v).toFixed(1)}%`, L = [], row = (k, v) => L.push(`<span class="bk">${k}</span><span>${v}</span>`);
  const d = String(o.last[0]), A = String(meta.asof);
  const months = (Number(A.slice(0, 4)) - +d.slice(0, 4)) * 12 + (Number(A.slice(4, 6)) - +d.slice(4, 6));
  if (months >= 6) row("주의", `마지막 거래가 <b>${months}개월 전</b>, 지금 시세와 다를 수 있음`);
  if (o.ahE && o.ahE[2] && o.vsSale != null) {
    const de = String(o.ahDe), v = o.vsSale;
    row(o.isS ? "분양가 대비" : "분양 때보다", `${de.slice(2, 4)}.${+de.slice(4, 6)} 분양 최고 ${won(o.ahE[2])} → <b class="${v > 0 ? "up" : "dn"}">${v > 0 ? "+" : "−"}${pc(v)}</b>`);
  }
  if (o.vsReg != null && o.myPPA) {
    const v = o.vsReg;
    row("평당가", Math.abs(v) < 3 ? `${esc(o.cmpName)} 같은 면적대 평균과 비슷` : `${esc(o.cmpName)} 같은 면적대 평균보다 <b class="${v > 0 ? "up" : "dn"}">${pc(v)} ${v > 0 ? "높음" : "낮음"}</b>`);
  }
  if (o.jr && o.reg.jr) {
    const v = o.jr - o.reg.jr;
    row("전세가율", `${esc(o.reg.name)} 평균 ${o.reg.jr}%${Math.abs(v) < 3 ? "와 비슷" : v < 0 ? "보다 낮음 (매매·전세 차이 큼)" : "보다 높음 (매매·전세 차이 작음)"}`);
  }
  row("거래량", `${o.pl} <b>${o.okP.length}건</b>`);
  if (o.excl.length) row("제외", `<span class="exl">시세와 크게 다른 거래 <b>${o.excl.length}건</b>(직거래·가족 간 등)은 평균·최고가 계산에서 뺌(목록·그래프에는 표시)</span>`);
  return `<h3>지역과 비교</h3><ul class="bl">${L.map(x => `<li>${x}</li>`).join("")}</ul>`;
}
/* 신고가: 이전 최고가와 날짜, 얼마나 뛰었는지 */
const CROWN = `<svg class="crown" viewBox="0 0 24 24" aria-label="대장 단지"><path d="M3 8l4.5 3.5L12 5l4.5 6.5L21 8l-2 10H5z" fill="#E3A008" stroke="#B57F00" stroke-width="1.2" stroke-linejoin="round"/></svg>`;  // 동 대장 단지 표시
const hiNote = (pv, pd, v) => pv ? `<span class="hin">+${((v / pv - 1) * 100).toFixed(1)}% <s>이전 ${won(pv)}(${String(pd).slice(2, 4)}.${String(pd).slice(4, 6)})</s></span>` : "";
const FEW_TIP = "비교할 수 있는 단지·거래가 적어 몇 건에 크게 흔들릴 수 있어요";
const few = on => on ? `<span class="few" title="${FEW_TIP}">거래 적음</span>` : "";
/* 날짜 고르기 달력 (11/30): 기록이 있는 날만 누를 수 있다. days = ["2026-11-30", …], counts = {날짜: 건수} */
const DOW = ["일", "월", "화", "수", "목", "금", "토"];
function dayPicker(id, days, cur, counts) {
  const d = new Date(cur + "T00:00:00");
  return `<div class="dpk" id="${id}"><button type="button" aria-haspopup="dialog" aria-expanded="false"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})<i>▾</i></button></div>`;
}
function wireDayPicker(id, days, cur, counts, onPick, what) {
  const box = document.getElementById(id); if (!box) return;
  const btn = box.querySelector("button"), have = new Set(days);
  const months = [...new Set(days.map(x => x.slice(0, 7)))].sort();
  let ym = cur.slice(0, 7), pop = null;
  const close = () => { if (pop) { pop.remove(); pop = null; btn.setAttribute("aria-expanded", "false"); document.removeEventListener("click", outside, true); document.removeEventListener("keydown", esc_); } };
  const outside = e => { if (!box.contains(e.target)) close(); };
  const esc_ = e => { if (e.key === "Escape") { close(); btn.focus(); } };
  const draw = () => {
    const [y, m] = ym.split("-").map(Number), first = new Date(y, m - 1, 1).getDay(), last = new Date(y, m, 0).getDate();
    const i = months.indexOf(ym), pad = n => String(n).padStart(2, "0");
    let cells = DOW.map(w => `<span>${w}</span>`).join("") + "<b></b>".repeat(first);
    for (let n = 1; n <= last; n++) {
      const k = `${y}-${pad(m)}-${pad(n)}`;
      cells += have.has(k) ? `<button type="button" data-d="${k}" class="${k === cur ? "on" : ""}" aria-label="${m}월 ${n}일${counts[k] ? " · " + counts[k] + "건" : ""}">${n}${counts[k] ? `<small>${counts[k]}건</small>` : ""}</button>` : `<b>${n}</b>`;
    }
    pop.innerHTML = `<div class="dpk-hd"><button type="button" data-mv="-1" aria-label="이전 달" ${i <= 0 ? "disabled" : ""}>‹</button><span>${y}년 ${m}월</span><button type="button" data-mv="1" aria-label="다음 달" ${i >= months.length - 1 ? "disabled" : ""}>›</button></div>
      <div class="dpk-g">${cells}</div><p class="dpk-ft">진한 날짜에 기록이 있어요 (${days.length}일). 숫자는 그날 ${what || "새로 신고된"} 건수예요.</p>`;
    pop.querySelectorAll("[data-mv]").forEach(b => b.onclick = e => { e.stopPropagation(); const j = months.indexOf(ym) + +b.dataset.mv; if (months[j]) { ym = months[j]; draw(); } });
    pop.querySelectorAll("[data-d]").forEach(b => b.onclick = () => { const k = b.dataset.d; close(); if (k !== cur) onPick(k); });
  };
  btn.onclick = () => {
    if (pop) return close();
    pop = document.createElement("div"); pop.className = "dpk-pop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "날짜 고르기");
    box.appendChild(pop); btn.setAttribute("aria-expanded", "true"); draw();
    const r = pop.getBoundingClientRect(), bx = box.getBoundingClientRect();               // 화면 밖으로 나가면 안쪽으로 당김 (휴대폰)
    if (r.left < 8) { pop.style.right = "auto"; pop.style.left = (8 - bx.left) + "px"; }
    document.addEventListener("keydown", esc_);
    setTimeout(() => document.addEventListener("click", outside, true));
    (pop.querySelector("button.on") || pop.querySelector("[data-d]"))?.focus();
  };
}

/* 단지 화면 */
const band = a => a <= 60 ? 0 : a <= 85 ? 1 : a <= 135 ? 2 : 3;
const BAND = ["60㎡ 이하", "60~85㎡", "85~135㎡", "135㎡ 초과"];
const ppa = r => r[3] / (r[1] / 3.3058);
let cmpBy = "dong", period = 12, listKind = "sale";
/* 단지 면적 정보: 타입별 공급·전용·세대수(건축물대장) + 그 평형 최근 실거래 */
/* 단지 정보 탭: 개요 (값이 있는 것만) */
function infoCard(c) {
  const R = [["세대수", c.hh ? `${c.hh.toLocaleString()}세대` : ""], ["동 수", c.dn ? `${c.dn}개동` : ""], ["최고층", c.fl ? `${c.fl}층` : ""], ["준공", c.y ? `${c.y}년` : ""],
    ["시공", c.bc ? esc(c.bc) : ""], ["난방", c.ht ? esc(c.ht) : ""], ["복도", c.hl ? esc(c.hl) : ""], ["주소", esc([c.d, /^\d/.test(c.j) ? c.j : "", c.r ? "· " + c.r : ""].filter(Boolean).join(" "))],
    ["분양 공고", c.ah ? `<a href="${esc(c.ah.url)}" target="_blank" rel="noopener">${String(c.ah.de).slice(0, 4)}.${String(c.ah.de).slice(4, 6)} 공고 ↗</a>` : ""]].filter(r => r[1]);
  return `<section class="card"><div class="card-h"><h2>단지 개요</h2></div><dl class="info">${R.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>${srcIn("bd", "ka")}</section>`;
}
/* 단지 정보 › 면적 정보 (네이버처럼 타입 버튼 → 그 타입 정보): 건축물대장 타입별 공급·전용·세대수 + K-apt 현관구조·난방 + 그 타입 최근 실거래 */
function areaCard(c, rows, code, base) {
  const L = c.ar.map(([ex, sup, n]) => ({ ex, sup, n, t: Math.floor(ex) }));
  const byT = {}; L.forEach(x => { const k = x.sup ? "p" + Math.round(x.sup / 3.3058) : "t" + x.t; (byT[k] = byT[k] || []).push(x); });  // 같은 평형이 여럿이면 A·B
  Object.values(byT).forEach(g => { if (g.length > 1) g.slice().sort((a, b) => (a.sup || 0) - (b.sup || 0)).forEach((x, i) => { x.k = "ABCDEFGH"[i] || ""; }); });
  const near = a => L.reduce((b, x) => Math.abs(x.ex - a) < Math.abs(b.ex - a) ? x : b, L[0]);  // 거래 면적에 가장 가까운 타입
  const lastOf = new Map(); rows.forEach(q => { if (q[4]) return; const x = near(q[1]); if (Math.abs(x.ex - q[1]) > 1.5) return; const r = lastOf.get(x); if (!r || q[0] > r[0]) lastOf.set(x, q); });
  const full = L.every(x => x.n != null), tot = L.reduce((a, x) => a + (x.n || 0), 0);
  const lab = x => `${x.sup ? Math.round(x.sup / 3.3058) + "평" : x.t + "㎡"}${x.k ? " " + x.k : ""}`;
  const def = L.indexOf(L.reduce((b, x) => (lastOf.has(x) && !lastOf.has(b)) || (Math.abs(x.ex - 84.5) < Math.abs(b.ex - 84.5) && lastOf.has(x) === lastOf.has(b)) ? x : b, L[0]));
  return `<section class="card arc"><div class="card-h"><h2>면적 정보</h2><span class="sub m0">건축물대장${full ? ` · ${tot.toLocaleString()}세대` : ""}</span></div>
    <div class="chips ar-t">${L.map((x, i) => `<button class="chip ${i === def ? "on" : ""}" onclick="arSel(this,${i})">${lab(x)}<small>${x.ex.toFixed(0)}㎡</small></button>`).join("")}</div>
    ${L.map((x, i) => { const r = lastOf.get(x), d = r ? String(r[0]) : "";
      return `<dl class="ar-p" data-i="${i}" ${i === def ? "" : "hidden"}>
        <dt>공급 / 전용</dt><dd>${x.sup ? `${x.sup.toFixed(2)} / ` : ""}${x.ex.toFixed(2)}㎡${x.sup ? ` <small>전용률 ${Math.round(x.ex / x.sup * 100)}%</small>` : ""}</dd>
        <dt>해당 면적 세대수</dt><dd>${x.n != null ? `${x.n.toLocaleString()}세대` : "-"}</dd>
        <dt>최근 실거래</dt><dd>${r ? `${won(r[3])} <small>${d.slice(2, 4)}.${+d.slice(4, 6)}.${+d.slice(6)} · ${r[2]}층</small>` : "최근 3년 거래 없음"}</dd>
        <dd class="ar-go"><a class="tomap ghost" href="#" onclick="window.cTab='p';nav('#/${base}/${code}/${encodeURIComponent(c.s)}/${x.t}');return false">이 평형 시세 보기 ›</a></dd></dl>`; }).join("")}
    <p class="sub fn">공급면적 = 전용 + 주거공용(건축물대장 기준, 분양 공고와 조금 다를 수 있음)${full ? "" : " · 큰 단지라 타입별 세대수는 아직 비움"} · 평면도는 LH 분양 단지 청약 화면에서 볼 수 있어요</p></section>`;
}
window.arSel = (b, i) => { const box = b.closest(".arc"); box.querySelectorAll(".ar-t .chip").forEach((x, k) => x.classList.toggle("on", k === i)); box.querySelectorAll(".ar-p").forEach(x => x.hidden = +x.dataset.i !== i); };
window.cTab = "p";  // 단지 화면에서 고른 탭 (면적표 줄을 누르면 인라인 onclick에서 "p"로)

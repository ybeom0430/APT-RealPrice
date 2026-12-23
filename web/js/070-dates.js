const chg = g => g == null ? "" : `<span class="chg ${g > 0.05 ? "u" : g < -0.05 ? "d" : "z"} num">${g > 0.05 ? "▲" : g < -0.05 ? "▼" : ""}${Math.abs(g).toFixed(1)}%</span>`;
const ymI = n => { const s = String(n); return +s.slice(0, 4) * 12 + (+s.slice(4, 6) - 1) + ((+s.slice(6) || 15) - 1) / 31; };
const shiftM = (n, k) => { const s = String(n); const d = new Date(+s.slice(0, 4), +s.slice(4, 6) - 1 + k, +s.slice(6)); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
const niceStep = raw => { const p = Math.pow(10, Math.floor(Math.log10(raw || 1))); const n = raw / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; };
const snap0 = v => Math.abs(v) < 0.001 ? 0 : v;  // 자기 단지뿐인 지역: 소수점 오차로 "+0%"가 되지 않게
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const mdI = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : Math.floor((s[m - 1] + s[m]) / 2)) : null; };  // 자료 만들 때(파이썬)와 똑같은 정수 중간값 — 목록·지도와 숫자를 맞춘다
const md = a => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };

let regions = [], meta = {}; const byCode = {};
const observers = [];
const clearObs = () => { while (observers.length) observers.pop().disconnect(); };

/* 모바일 시트: 살짝(96px) / 반 / 전체 */
const SNAP = { peek: () => panel.clientHeight - 96, half: () => panel.clientHeight * 0.5, full: () => 0 };
let snap = "half";
function setSnap(s) { snap = s; panel.style.setProperty("--sheet-y", SNAP[s]() + "px"); }
{
  const g = $("#grab"); let y0 = 0, t0 = 0, dragging = false;
  g.addEventListener("pointerdown", e => { dragging = true; y0 = e.clientY; t0 = SNAP[snap](); panel.classList.add("drag"); g.setPointerCapture(e.pointerId); });
  g.addEventListener("pointermove", e => { if (dragging) panel.style.setProperty("--sheet-y", Math.max(0, Math.min(SNAP.peek(), t0 + e.clientY - y0)) + "px"); });
  g.addEventListener("pointerup", e => {
    if (!dragging) return; dragging = false; panel.classList.remove("drag");
    if (Math.abs(e.clientY - y0) < 6) return setSnap(snap === "full" ? "half" : "full");
    const y = t0 + e.clientY - y0;
    setSnap(["full", "half", "peek"].map(k => [k, Math.abs(SNAP[k]() - y)]).sort((a, b) => a[1] - b[1])[0][0]);
  });
  g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSnap(snap === "full" ? "half" : "full"); } });
  addEventListener("resize", () => { if (mobile()) setSnap(snap); });
}


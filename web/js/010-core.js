const KAKAO_KEY = "6e49006244497ee32a695633cfa8030f";
const $ = (s, el = document) => el.querySelector(s);
const pv = $("#pv"), panel = $("#panel");
const cache = {};
/* 시·도 목록: 자료(regions.json)에 있는 시·도만, 이 순서로. 전체 범위 이름(SCOPE)도 여기서 정한다 */
const SIDO_ORDER = ["서울", "경기", "인천", "부산", "대구", "광주", "대전", "울산", "세종", "강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주"];
const SIDO = [];
let SCOPE = "수도권";
function setSidos(regions) {
  const have = new Set(regions.map(r => r.sido));
  SIDO.splice(0, SIDO.length, ...SIDO_ORDER.filter(s => have.has(s)), ...[...have].filter(s => !SIDO_ORDER.includes(s)));
  SCOPE = SIDO.length > 9 ? "전국" : SIDO.length > 3 ? "수도권·광역시" : "수도권";
  // 시장 흐름 그래프·순위는 묶음(수도권 / 광역시 / 도)별로 — 한 그래프에 선이 너무 많아지지 않게
  GROUPS.splice(0, GROUPS.length, ...[["cap", "수도권", ["서울", "경기", "인천"]], ["met", "광역시", ["부산", "대구", "광주", "대전", "울산", "세종"]],
    ["do", "도", ["강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주"]]].map(([k, l, L]) => [k, l, L.filter(x => have.has(x))]).filter(g => g[2].length));
  GROUPS.forEach(([, , L]) => L.forEach((sd, i) => { SC[sd] = PAL[i % PAL.length]; }));
}
const GROUPS = [], PAL = ["#0E7C86", "var(--ink)", "#D08A1E", "#7B5EA7", "#E5383B", "#3B82C4", "#6B8E23", "#B5651D"];
let trGroup = "cap";
const sameGroup = sd => (GROUPS.find(g => g[2].includes(sd)) || [, , SIDO])[2];  // 그 시·도가 속한 묶음(수도권·광역시·도)
const grpSidos = () => (GROUPS.find(g => g[0] === trGroup) || GROUPS[0] || [, , SIDO])[2];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const mobile = () => matchMedia("(max-width:1023px)").matches;

const inflight = {};  // 같은 파일을 동시에 여러 곳에서 부르면 한 번만 받는다 (비교 화면: 같은 동네 3곳 → 3번 받던 것)
function getJSON(path) {
  if (cache[path]) return Promise.resolve(cache[path]);
  return inflight[path] ||= loadJSON(path).finally(() => { delete inflight[path]; });
}
async function loadJSON(path) {
  let err;
  for (let i = 0; i < 3; i++) {
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
      const res = await fetch(path, { signal: ctl.signal }); clearTimeout(t);
      if (!res.ok) throw new Error(res.status);
      return (cache[path] = await res.json());
    } catch (e) { err = e; await new Promise(r => setTimeout(r, 600 * (i + 1))); }
  }
  throw err;
}
/* 단지 하나의 [매매, 전월세]: 지역 전체가 아니라 그 단지가 든 작은 조각만 받는다 (build_site.shard_complexes 와 같은 규칙) */
async function loadCx(g, s) {
  const n = byCode[g]?.nx || 1, k = +String(s).split("-")[1] % n;
  if (!Number.isInteger(k)) return null;
  return (await getJSON(`data/x/${g}-${k}.json`))[s] || null;
}
const SKEL = `<div class="skel" role="status" aria-label="불러오는 중"><i style="width:34%;height:14px"></i><i style="width:72%;height:30px"></i><i class="b"></i><i class="b"></i><i style="width:58%"></i><i style="width:46%"></i></div>`;
let showN = 0;
$("#thm").onclick = () => { const d = document.documentElement.dataset.theme !== "dark"; if (d) document.documentElement.dataset.theme = "dark"; else delete document.documentElement.dataset.theme;
  try { localStorage.setItem("theme", d ? "dark" : "light"); } catch (e) {} if (typeof route === "function") route(); };  // 그래프를 새 색으로 다시 그림
const show = html => { showN++; pv.innerHTML = `<div class="pv">${html}</div>`; pv.scrollTop = 0; panel.scrollTop = 0; };
const fail = () => show(`<div class="msg">${navigator.onLine ? "자료를 불러오지 못했습니다. 잠시 후 새로고침해 주세요." : "인터넷 연결을 확인한 뒤 다시 시도해 주세요."}</div>`);

const won = v => { const e = Math.floor(v / 10000), m = v % 10000; return !e ? `${m.toLocaleString()}만` : m ? `${e}억 ${m.toLocaleString()}` : `${e}억`; };
const wonS = v => !v ? "0" : v < 10000 ? `${(v / 1000).toFixed(1).replace(/\.0$/, "")}천` : `${(v / 10000).toFixed(2).replace(/0$/, "").replace(/\.0$/, "")}억`;
const ymd = n => { const s = String(n); return `${s.slice(0, 4)}.${s.slice(4, 6)}.${s.slice(6)}`; };
const typeOf = a => Math.floor(a);
const pyeong = a => Math.round(a / 3.3058 * 1.33);
const sqp = t => `${t}\u2060㎡\u2060(\u2060${pyeong(t)}\u2060평)`;  // 목록용: 전용면적 + 어림 평형

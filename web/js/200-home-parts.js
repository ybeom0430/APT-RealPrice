/* 출처: 화면마다 맨 아래에 어떤 자료를 썼는지 표시 */
const SRC = {
  rt: ["국토교통부 실거래가 공개시스템", "https://rt.molit.go.kr"],
  ap: ["한국부동산원 청약홈", "https://www.applyhome.co.kr"],
  ka: ["공동주택관리정보시스템(K-apt)", "https://www.k-apt.go.kr"],
  bd: ["국토교통부 건축HUB 건축물대장", "https://www.data.go.kr/data/15134735/openapi.do"],
  ad: ["행정안전부 도로명주소", "https://www.juso.go.kr"],
};
const srcLink = k => `<a href="${SRC[k][1]}" target="_blank" rel="noopener">${SRC[k][0]}</a>`;
const srcFoot = (keys, note) => `<p class="srcs"><b>출처</b>${keys.map(srcLink).join('<span class="sep">·</span>')}<span class="sep">·</span>공공데이터포털(data.go.kr) 제공 자료${keys.includes("rt") && meta && meta.asof ? `<br>실거래 ${ymd(meta.asof)} 계약분까지 · 매일 아침 갱신` : ""}${note ? `<br>${note}` : ""}</p><p class="disc">공공데이터를 가공해 보여주는 정보예요. 신고 지연·정정·해제로 실제와 다를 수 있고, 투자를 권하거나 자문하지 않아요. 중요한 결정 전에는 국토교통부 실거래가 공개시스템과 청약홈에서 꼭 다시 확인해 주세요.</p>`;
const srcIn = (...keys) => `<p class="src">출처 ${keys.map(srcLink).join(" · ")}</p>`;

/* 홈: 꼭 필요한 것만 — 검색, 오늘 숫자 3개, 오늘의 신고가, 다가오는 청약, 더 보기 바로가기 */
/* 홈 숫자 칸 아래 줄: 수도권은 시·도마다, 광역시·도는 묶어서 한 칸 (누르면 시장 흐름의 그 묶음) */
const kpiSplit = (val, href, pend) => GROUPS.map(([k, l, L]) => { const P = pend && L.every(pend), n = L.reduce((a, sd) => a + val(sd), 0);
  return `<a href="${L.length === 1 ? href(L[0]) : `/trend/${k}`}">${L.length === 1 ? L[0] : l} ${P ? `<span class="pend">내일부터</span>` : `<b class="num">${n.toLocaleString()}</b>`}</a>`; }).join("");
/* 새로 넣은 지역: 비교할 전날 자료가 없어 그날 '새로 신고'를 셀 수 없다 → 0 대신 '내일부터' */
const pendOn = day => sd => !!day && !(meta.ds && meta.ds[sd] && meta.ds[sd] <= day);
/* 지역 값: "" 전국 | "s:경기" 시·도 | "g:41461,41463,41465" 구가 여럿인 시 전체 | "41463" 시·군·구 하나 */
const regHas = (v, g) => !v || (v.startsWith("s:") ? byCode[g]?.sido === v.slice(2) : v.startsWith("g:") ? v.slice(2).split(",").includes(g) : g === v);
const regSido = v => v.startsWith("s:") ? v.slice(2) : v.startsWith("g:") ? byCode[v.slice(2).split(",")[0]]?.sido || "" : v ? byCode[v]?.sido || "" : "";
const grpOf = r => cityGroups(r.sido).find(g => g.rs.includes(r));
function regLabel(v) {
  if (!v) return "";
  if (v.startsWith("s:")) return SIDO.includes(v.slice(2)) ? v.slice(2) : "";
  if (v.startsWith("g:")) { const r = byCode[v.slice(2).split(",")[0]], g = r && grpOf(r); return g ? gName(g) : ""; }
  const r = byCode[v]; if (!r) return "";
  const g = grpOf(r); return g && g.multi ? `${gName(g)} ${rName(r)}` : rName(r);
}
function openRegPick(cur, regOf, items, done, pend) {
  const cnt = {}; items.forEach(x => { const r = regOf(x); if (r) cnt[r.code] = (cnt[r.code] || 0) + 1; });
  const sum = codes => codes.reduce((a, c) => a + (cnt[c] || 0), 0);
  const isP = v => pend && (v.startsWith("sd:") || v.startsWith("s:") ? pend(v.replace(/^sd?:/, "")) : v.startsWith("c:") ? pend(v.slice(2).split("|")[0]) : v && pend(regSido(v)));
  const cn = (v, n) => isP(v) ? `<i class="pend">내일부터</i>` : `<i class="num">${n.toLocaleString()}</i>`;
  const chip = (v, label, n) => `<button class="chip ${v === cur ? "on" : ""} ${n ? "" : "z"}" data-v="${esc(v)}">${esc(label)}${cn(v, n)}</button>`;
  const more = (k, label, n) => `<button class="chip ${n ? "" : "z"}" data-go="${esc(k)}">${esc(label)}${cn(k, n)}<span class="rpk-ar">›</span></button>`;
  const bg = document.createElement("div"); bg.className = "rpk-bg";
  const box = document.createElement("div"); box.className = "rpk"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "지역 고르기");
  const close = () => { bg.remove(); box.remove(); document.removeEventListener("keydown", onKey); };
  const place = () => { if (innerWidth < 761 || !box.isConnected) return;  // 단계마다 창 높이가 달라지므로 그때그때 화면 안으로
    const rc = $("#hmr").getBoundingClientRect(); box.style.left = Math.max(12, Math.min(rc.left, innerWidth - box.offsetWidth - 12)) + "px"; box.style.top = Math.max(12, Math.min(rc.bottom + 6, innerHeight - box.offsetHeight - 12)) + "px"; };
  const onKey = e => { if (e.key === "Escape") close(); };
  const head = (title, back) => `<div class="rpk-h">${back != null ? `<button class="rpk-bk" data-go="${esc(back)}" aria-label="뒤로">‹</button>` : ""}<b>${esc(title)}</b><button class="rpk-x" aria-label="닫기">✕</button></div><p class="rpk-n">옆 숫자는 이날 새로 신고된 거래 수예요</p>`;
  const draw = step => {  // step: "" 시·도 | "sd:경기" | "c:경기|용인"
    let h;
    if (!step) {
      // 관심 단지가 있는 지역은 맨 위에서 한 번에 (같은 지역은 하나로, 관심 단지 많은 순)
      const fc = {}; favs().forEach(f => { if (byCode[f.g]) fc[f.g] = (fc[f.g] || 0) + 1; });
      const favR = Object.keys(fc).sort((a, b) => fc[b] - fc[a]);
      h = head("지역 고르기") + (favR.length ? `<div class="rpk-l">★ 내 관심 단지 지역</div><div class="rpk-c">${favR.map(g => chip(g, regLabel(g) || byCode[g].name, cnt[g] || 0)).join("")}</div><div class="rpk-l">전체</div>` : "") + `<div class="rpk-c">${chip("", "전국", items.length)}</div>` +
        GROUPS.map(([, l, L]) => `<div class="rpk-l">${l}</div><div class="rpk-c">${L.map(sd => { const codes = regions.filter(r => r.sido === sd).map(r => r.code);
          return codes.length > 1 ? more("sd:" + sd, sd, sum(codes)) : chip("s:" + sd, sd, sum(codes)); }).join("")}</div>`).join("");
    } else if (step.startsWith("sd:")) {
      const sd = step.slice(3), gs = cityGroups(sd);
      h = head(sd, "") + `<div class="rpk-c">${chip("s:" + sd, sd + " 전체", sum(regions.filter(r => r.sido === sd).map(r => r.code)))}</div><div class="rpk-l">시·군·구</div><div class="rpk-c">` +
        gs.map(g => g.multi ? more(`c:${sd}|${g.k}`, gName(g), sum(g.rs.map(r => r.code))) : chip(g.rs[0].code, rName(g.rs[0]), cnt[g.rs[0].code] || 0)).join("") + `</div>`;
    } else {
      const [sd, k] = step.slice(2).split("|"), g = cityGroups(sd).find(x => x.k === k);
      h = head(gName(g), "sd:" + sd) + `<div class="rpk-c">${chip("g:" + g.rs.map(r => r.code).join(","), gName(g) + " 전체", sum(g.rs.map(r => r.code)))}</div><div class="rpk-l">구</div><div class="rpk-c">` +
        g.rs.map(r => chip(r.code, rName(r), cnt[r.code] || 0)).join("") + `</div>`;
    }
    box.innerHTML = h; box.scrollTop = 0; place();
    box.querySelector(".rpk-x").onclick = close;
    box.querySelectorAll("[data-go]").forEach(b => b.onclick = () => draw(b.dataset.go));
    box.querySelectorAll("[data-v]").forEach(b => b.onclick = () => { close(); done(b.dataset.v); });
  };
  const start = !cur || favs().some(f => f.g === cur) ? "" : cur.startsWith("s:") ? "" : (() => { const sd = regSido(cur), r = byCode[cur.startsWith("g:") ? cur.slice(2).split(",")[0] : cur], g = r && grpOf(r);
    return cur.startsWith("g:") || !(g && g.multi) ? "sd:" + sd : `c:${sd}|${g.k}`; })();
  draw(start);
  bg.onclick = close; document.addEventListener("keydown", onKey);
  document.body.append(bg, box);
  place();
}
let homeSmall = (() => { try { return localStorage.getItem("hmSmall") === "1"; } catch (e) { return false; } })();
let homeTop = "jump", homeBand = "", homeReg = (() => { try { return localStorage.getItem("hmReg") || ""; } catch (e) { return ""; } })();  // 지역: "" | "s:서울" | 시군구 코드
/* 가격대: 20~30대가 많이 보는 기준 — 6억(보금자리론 등 대출 기준선), 12억 */
const BANDS = [["", "전체"], ["a", "6억 이하"], ["b", "6~12억"], ["c", "12억 초과"]];
const inBand = (v, b) => !b || (b === "a" ? v <= 60000 : b === "b" ? v > 60000 && v <= 120000 : v > 120000);

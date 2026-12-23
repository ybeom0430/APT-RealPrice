/* 관심 단지: 로그인 없이 이 기기(브라우저)에만 저장 — [{g: 시군구코드, s: 단지번호, n: 이름, seen: 마지막으로 본 신고 공개일}]
   최대 5개. 마지막으로 그 단지를 본 뒤 새로 신고된 거래·신고가가 있으면 홈에서 표시한다. */
const FAV_MAX = 5;
const STAR = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1.1 6.2L12 17.4l-5.6 2.9 1.1-6.2L3 9.7l6.2-.9z"/></svg>`;
const favs = () => { try { return JSON.parse(localStorage.getItem("favs") || "[]").slice(0, FAV_MAX); } catch (e) { return []; } };
const saveFavs = L => { try { localStorage.setItem("favs", JSON.stringify(L)); } catch (e) {} };
const lastDay = async () => { const d = Object.keys(await getDays()).sort(); return d[d.length - 1] || ""; };
async function seeFav(g, s) {  // 단지 화면을 열면 '봤음' → 홈의 새 거래 표시가 꺼진다
  const day = await lastDay(), L = favs(), f = L.find(x => x.g === g && x.s === s); if (!f || !day) return;
  f.seen = day; saveFavs(L); favNews().then(favDot);
}
const isFav = (g, s) => favs().some(f => f.g === g && f.s === s);
/* 관심 청약: 공고 번호로 이 기기에 저장 (최대 5곳) */
const favAps = () => { try { return JSON.parse(localStorage.getItem("favAp") || "[]").slice(0, FAV_MAX); } catch (e) { return []; } };
const isFavAp = no => favAps().some(f => f.no === no);
function toggleFavAp(no, n) {
  let L = favAps(); const on = !L.some(f => f.no === no);
  if (on && L.length >= FAV_MAX) return null;
  L = on ? [{ no, n }, ...L] : L.filter(f => f.no !== no);
  try { localStorage.setItem("favAp", JSON.stringify(L)); } catch (e) {}
  return on;
}
/* 다음 일정: 오늘 이후 가장 가까운 단계 (특별공급 → 1·2순위 접수 → 당첨자 발표 → 계약) */
function nextStep(x) {
  const S = [["특별공급", x.sp, x.sp], ["청약 접수", x.rb || x.sp, x.re || x.rb], ["당첨자 발표", x.pz, x.pz], ["계약", x.cb, x.ce || x.cb]].filter(z => z[1]);
  const z = S.find(z => (z[2] || z[1]) >= TODAY); if (!z) return null;
  const dd = Math.round((new Date(z[1] + "T00:00:00Z") - new Date(TODAY + "T00:00:00Z")) / 864e5);
  return { k: z[0], a: z[1], b: z[2], on: z[1] <= TODAY, dd };
}
function toggleFav(g, s, n) {  // 담으면 true, 빼면 false, 5개가 꽉 차서 못 담으면 null
  let L = favs(); const on = !L.some(f => f.g === g && f.s === s);
  if (on && L.length >= FAV_MAX) return null;
  L = on ? [{ g, s, n, seen: "" }, ...L] : L.filter(f => !(f.g === g && f.s === s));
  saveFavs(L); if (on) seeFav(g, s);
  return on;
}
/* 관심 단지 새 거래: 단지를 마지막으로 연 뒤 새로 신고된 거래 (data/n/시군구.json = 최근 30일치) */
async function favNews() {
  const L = favs(), by = {};
  await Promise.all([...new Set(L.map(f => f.g))].map(async g => { try { by[g] = await getJSON(`data/n/${g}.json`); } catch (e) { by[g] = {}; } }));
  return L.map(f => ({ ...f, nw: ((by[f.g] || {})[f.s] || []).filter(r => r[0] > (f.seen || "")) }));
}
function favDot(L) {  // 아래 메뉴 '관심'에 새 거래 수
  const a = $('#bnav a[data-t="fav"]'); if (!a) return; const n = L.reduce((t, f) => t + f.nw.length, 0);
  a.querySelector(".nv-n")?.remove(); if (n) a.insertAdjacentHTML("beforeend", `<i class="nv-n" aria-label="새 거래 ${n}건">${n > 99 ? "99+" : n}</i>`);
}
async function seeAllFavs() { const day = await lastDay(); if (!day) return; saveFavs(favs().map(f => ({ ...f, seen: day }))); redrawFavs(); }
const redrawFavs = () => { const E = document.querySelectorAll(".hmf"); E.forEach(x => mountFavs(x)); if (!E.length || !favs().length) favNews().then(favDot); };
const favLine = r => `<span><em>${+String(r[1]).slice(4, 6)}.${+String(r[1]).slice(6)} 계약 · ${typeOf(r[2])}㎡ ${r[3]}층${r[7] ? " · 직거래" : ""}</em><span class="r"><b class="num">${won(r[4])}</b>${r[5] ? `<i class="up">${r[6] ? `최고가 +${((r[4] / r[6] - 1) * 100).toFixed(1)}%` : "신고가"}</i>` : ""}</span></span>`;
function toast(msg) { let t = $("#toast"); if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), 2200); }
async function mountFavs(el) {  // 관심 단지 최근 거래가 + 마지막으로 본 뒤 새로 신고된 거래·신고가
  document.querySelectorAll(".favn").forEach(x => x.textContent = favAps().length ? `단지 ${favs().length} · 청약 ${favAps().length}` : `${favs().length}/${FAV_MAX}`);
  const part = el.dataset.part || "";  // 관심 화면: "c" 단지만 / "a" 청약만, 홈: 둘 다
  let L = part === "a" ? [] : favs(), A = part === "c" ? [] : favAps(), apHtml = "";
  if (part && !L.length && !A.length) { el.innerHTML = `<div class="msg">${part === "a" ? "청약 공고 화면에서 <b>관심</b>을 누르면 접수·발표·계약 일정을 여기서 챙겨 드려요." : "단지 화면에서 <b>관심</b>을 누르면 새 거래가 신고될 때 표시해 드려요."}</div>`; return; }
  if (!L.length && !A.length) { el.innerHTML = `<div class="fav-empty">${STAR}<p>단지 화면이나 청약 공고에서 <b>관심</b>을 누르면 여기에 모여요(각각 최대 ${FAV_MAX}곳). 새 거래와 다가오는 청약 일정을 표시해 드려요.</p></div>`; return; }
  if (A.length) { const ap = await loadApply();
    apHtml = (part ? "" : `<p class="fav-sub">관심 청약</p>`) + A.map(f => { const x = ap.find(y => y.no === f.no), st = x && nextStep(x);
      const when = !x ? "공고 정보가 없어요" : st ? `${st.k} ${md2(st.a)}${st.b && st.b !== st.a ? "~" + md2(st.b) : ""}` : stName(x);
      const dd = st ? (st.on ? `<i class="fav-new hi">${st.k === "청약 접수" ? "접수 중" : "진행 중"}</i>` : st.dd <= 7 ? `<i class="fav-new ${st.dd <= 3 ? "hi" : ""}">D-${st.dd}</i>` : "") : "";
      return `<div class="fav-row${dd ? " has-new" : ""}"><a class="trow" href="/a/${f.no}"><span class="nm"><b>${esc(f.n)}</b><small>${dd}${x ? esc(byCode[x.g]?.name || x.sido) + " · " : ""}${when}</small></span>
        <span class="rt num">${x ? `<b>${priceRange(x.m || []) || ""}</b><small>${x.nv ? (() => { const d = nvPct(x); return Math.abs(d) < 3 ? "주변 시세와 비슷" : `주변보다 <span style="color:var(${d < 0 ? "--down" : "--up"})">${Math.abs(d).toFixed(0)}% ${d < 0 ? "낮음" : "높음"}</span>`; })() : esc(stName(x))}</small>` : ""}</span></a>
        <button class="fav-x" data-no="${esc(f.no)}" aria-label="관심 청약에서 빼기">×</button></div>`; }).join(""); }
  if (!L.length) { el.innerHTML = apHtml; el.querySelectorAll(".fav-x[data-no]").forEach(b => b.onclick = () => { toggleFavAp(b.dataset.no); redrawFavs(); }); return; }
  L = await favNews(); favDot(L);
  L.sort((a, b) => (b.nw.some(r => r[5]) - a.nw.some(r => r[5])) || (b.nw.length > 0) - (a.nw.length > 0));  // 새 소식 있는 단지 위로
  const lists = {}; await Promise.all([...new Set(L.map(f => f.g))].map(async g => { try { lists[g] = await getJSON(`data/c/${g}.json`); } catch (e) { lists[g] = []; } }));
  el.innerHTML = L.map(f => { const c = (lists[f.g] || []).find(x => x.s === f.s), p = c && c.p, g = c && c.g;
    const nh = f.nw.filter(r => r[5]).length, mx = part ? 5 : 2, bdg = f.nw.length ? `<i class="fav-new ${nh ? "hi" : ""}">${nh ? `신고가${nh > 1 ? " " + nh : ""}` : `새 거래 ${f.nw.length}`}</i>` : "";
    const nws = f.nw.length ? `<span class="fav-nw">${f.nw.slice(0, mx).map(favLine).join("")}${f.nw.length > mx ? `<small>외 ${f.nw.length - mx}건 더 보기 ›</small>` : ""}</span>` : "";
    return `<div class="fav-row${f.nw.length ? " has-new" : ""}"><a class="trow" href="/c/${f.g}/${encodeURIComponent(f.s)}"><span class="nm"><b>${esc(cleanN(c ? c.n : f.n))}</b><small>${bdg}${esc(byCode[f.g]?.name || "")}${c && c.d ? " " + esc(c.d) : ""}${p ? ` · ${sqp(typeOf(p.a))}` : ""}</small></span>
      <span class="rt num">${p ? `<b>${won(p.v)}</b><small>${String(p.dt).slice(2, 4)}.${+String(p.dt).slice(4, 6)}.${+String(p.dt).slice(6)}${g != null && Math.abs(g) >= 0.5 ? ` · 1년 <span style="color:var(${g > 0 ? "--up" : "--down"})">${g > 0 ? "▲" : "▼"}${Math.abs(g).toFixed(1)}%</span>` : ""}</small>` : `<small>최근 거래 없음</small>`}</span>${nws}</a>
      <button class="fav-x" data-g="${f.g}" data-s="${esc(f.s)}" aria-label="관심 단지에서 빼기">×</button></div>`; }).join("");
  const tot = L.reduce((t, f) => t + f.nw.length, 0), toth = L.reduce((t, f) => t + f.nw.filter(r => r[5]).length, 0);
  const sum = tot ? `<div class="fav-sum"><span>마지막으로 본 뒤 <b>새 거래 ${tot}건</b>${toth ? ` · <b class="up">신고가 ${toth}건</b>` : ""}</span><button type="button" class="fav-ok">모두 확인</button></div>` : "";
  el.innerHTML = sum + (apHtml ? `<p class="fav-sub">관심 단지</p>` : "") + el.innerHTML + apHtml;
  const ok = el.querySelector(".fav-ok"); if (ok) ok.onclick = seeAllFavs;
  if (part) el.querySelectorAll(".fav-sub").forEach(x => x.remove());
  el.querySelectorAll(".fav-x[data-s]").forEach(b => b.onclick = () => { toggleFav(b.dataset.g, b.dataset.s); redrawFavs(); });
  el.querySelectorAll(".fav-x[data-no]").forEach(b => b.onclick = () => { toggleFavAp(b.dataset.no); redrawFavs(); });
}


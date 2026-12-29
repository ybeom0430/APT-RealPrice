/* 임대 단지(매매 거래 없음): K-apt 기본정보 */
async function viewRental(code, type) {
  show(`${SKEL}`);
  await fullRentals();
  const k = rentals.find(r => r[0] === code);
  if (!k) { noIndex(); show(`<div class="msg">단지 정보를 찾을 수 없어요. <a href="/map">지도로</a></div>`); return; }
  const low = k[7] > 0 && k[7] <= 4;  // 4층 이하는 법적으로 연립주택이라 아파트 실거래 자료에 나오지 않는다
  const reg = byCode[k[2]], ym = k[8], rk = isRentK(k), soon = ym && +ym > +String(meta.asof).slice(0, 6);
  if (mode === "bun" || (!rk && mode === "rent")) setMode("deal");  // 보던 탭(실거래/임대)은 그대로
  if (k[14]) return viewComplex(k[2], code, type, "h");  // 연립주택인데 거래가 있는 단지는 아파트와 같은 화면으로
  document.title = `${k[1]} · ${rk ? "임대 단지" : "단지 정보"} · 집도장`;
  rentFocus = code; focusSeq = "";
  mapReady.then(() => { map.setLevel(4); map.panTo(new kakao.maps.LatLng(k[3], k[4])); drawMap(); });
  const row = (l, v) => v ? `<tr><th style="text-align:left;font-weight:600;color:var(--ink3);width:38%">${l}</th><td>${v}</td></tr>` : "";
  show(`<div class="crumb">${backBtn(`#/map/r/${k[2]}`)}<a href="/map">지도</a><span>›</span>${reg ? `<a href="/map/r/${k[2]}">${esc(reg.name)}</a><span>›</span>` : ""}<span>${rk ? "임대 단지" : "단지 정보"}</span></div>
    <h1>${esc(k[1])}</h1><p class="sub">${esc(k[13])}</p>
    <p class="facts">${rk ? `<span class="bdg c-rent">${k[12] === "혼합" ? "임대·분양 혼합" : "임대"}</span>` : `<span class="bdg" style="background:var(--grid);color:var(--ink2)">${low ? "연립주택(4층 이하)" : "최근 3년 매매 거래 없음"}</span>`}${k[5] ? ` <b>${k[5].toLocaleString()}</b>세대` : ""}${ym ? ` · ${ym.slice(0, 4)}.${+ym.slice(4, 6)} ${soon ? "준공 예정" : "준공"}` : ""}</p>
    <section class="card"><div class="card-h"><h2>단지 정보</h2><span class="sub m0">공동주택관리정보시스템(K-apt)</span></div>
      <table style="width:100%">${row("세대수", k[5] ? k[5].toLocaleString() + "세대" : "")}${row("동수", k[6] ? k[6] + "개 동" : "")}${row("최고층", k[7] ? k[7] + "층" : "")}${row("사용승인", ym ? `${ym.slice(0, 4)}년 ${+ym.slice(4, 6)}월` : "")}${row("시공사", esc(k[9]))}${row("난방", esc(k[10]))}${row("복도", esc(k[11]))}${row("분양·임대 구분", k[12])}</table></section>
    <section class="card"><p class="sub m0">${rk ? "매매 실거래가 없는 임대 단지라 가격 대신 단지 정보만 보여드려요. 임대 조건(보증금·월세·자격)은 단지 임대관리센터나 공고문에서 확인하세요. K-apt는 공공임대와 민간임대를 따로 구분하지 않아요." : low ? `4층 이하라 법적으로 연립주택이에요. 최근 3년 안에 이 단지로 확인된 거래를 찾지 못했어요. 이름이 다르게 신고됐을 수 있으니 <a href="https://rt.molit.go.kr" target="_blank" rel="noopener">국토부 실거래가</a>의 연립/다세대도 확인해 보세요.` : "최근 3년 동안 국토부에 신고된 매매 거래가 없어 가격 대신 단지 정보만 보여드려요. 새로 입주한 단지라면 분양권 거래는 따로 있을 수 있어요."}</p>
      <p style="margin:10px 0 0"><a href="/map/r/${k[2]}" style="color:var(--teal-dk);font-weight:700">${reg ? esc(reg.name) : "이 지역"} 실거래 단지 비교 ›</a></p></section>${srcFoot(["ka", "bd", "ad"])}`);
}

/* 검색한 장소(역·학교·주소) 주변 */
async function viewPlace(la, lo, name) {
  document.title = `${name} 주변 · 집도장`;
  const up = mode === "bun" ? "#/map/bun" : "#/map";
  show(`<div class="crumb">${backBtn(up)}<a href="${up}">${SCOPE}</a><span>›</span><span>검색</span></div><h1>${esc(name)} 주변</h1>${SKEL}`);
  await mapReady; await loadApply();
  placePin = [la, lo, name]; apFocus = ""; focusSeq = "";
  map.setLevel(5); map.setCenter(new kakao.maps.LatLng(la, lo)); drawMap();
  await needMc(mcIn(la - .01, lo - .013, la + .01, lo + .013));  // 반경 1km에 걸치는 시·군·구
  const cx = mapData.cx.map(c => [km(la, lo, c[0], c[1]), c]).filter(([d]) => d <= 1).sort((a, b) => a[0] - b[0]);
  // 분양: 가까운 시·군·구의 단지만 위치를 찾아 2km 안을 보여준다
  const cand = applyData.filter(x => apLive(x) && mapData.rg[x.g] && km(la, lo, ...mapData.rg[x.g].slice(0, 2)) < 15);
  const locs = (await Promise.all(cand.map(apLocate))).filter(Boolean).map(m => [km(la, lo, m.la, m.lo), m.x]).filter(([d]) => d <= 2).sort((a, b) => a[0] - b[0]);
  if (!here().startsWith("#/p/")) return;  // 그 사이 다른 화면으로 이동
  drawMap();
  const dist = d => d < 1 ? Math.round(d * 100) * 10 + "m" : d.toFixed(1) + "km";
  const short = v => v >= 10000 ? (v / 10000).toFixed(1).replace(/\.0$/, "") + "억" : Math.round(v / 1000) / 10 + "천";
  const secA = `<section class="card"><div class="card-h"><h2>실거래 단지</h2><span class="sub m0">반경 1km · ${cx.length}곳</span></div>
    <div class="plist">${cx.length ? cx.slice(0, 60).map(([d, c]) => `<a href="/c/${c[3]}/${encodeURIComponent(c[4])}"><span><b>${esc(c[2])}</b><small>${esc(byCode[c[3]]?.name || "")} ${esc(c[9] || "")}${c[8] ? ` · ${c[8].toLocaleString()}세대` : ""} · ${dist(d)}</small></span><span class="r num"><b>${short(c[5])}</b><small>최근 ${sqp(c[6])}</small></span></a>`).join("") : `<div class="msg">1km 안에 거래된 아파트가 없어요.</div>`}</div></section>`;
  const secB = `<section class="card"><div class="card-h"><h2>분양·입주 예정</h2><span class="sub m0">반경 2km · ${locs.length}곳</span></div>
    ${locs.length ? applyRows(locs.map(([, x]) => x), true) : `<div class="msg">2km 안에 분양 중이거나 입주 예정인 단지가 없어요.</div>`}</section>`;
  show(`<div class="crumb">${backBtn(up)}<a href="${up}">${SCOPE}</a><span>›</span><span>검색</span></div>
    <h1>${esc(name)} 주변</h1><p class="sub">지도에 검은 표시가 검색한 곳이에요. 거리는 직선거리예요.</p>
    ${mode === "bun" ? secB + secA : secA + secB}`);
}


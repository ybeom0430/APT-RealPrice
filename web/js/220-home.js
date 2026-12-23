async function viewFav() {
  document.title = "관심 단지·청약 · 집도장";
  show(`<div class="pg-h"><h1>관심</h1><p class="sub">각각 ${FAV_MAX}곳까지, 이 기기에만 저장 · 새 거래는 최근 30일 신고분</p></div>
    <div class="fav2"><section class="card"><div class="card-h"><h2>관심 단지 <small class="lnk-s">${favs().length}/${FAV_MAX}</small></h2></div><div class="hmf" data-part="c"></div></section>
    <section class="card"><div class="card-h"><h2>관심 청약 <small class="lnk-s">${favAps().length}/${FAV_MAX}</small></h2><a class="lnk" href="/bunyang">청약 달력 ›</a></div><div class="hmf" data-part="a"></div></section></div>`);
  redrawFavs();
}
async function viewHome() {
  document.title = `집도장 · ${SCOPE} 아파트 실거래가`;
  let recent; try { recent = await getJSON("data/recent.json"); } catch (e) { return fail(); }
  const ap = await loadApplyNow(), DD = await getDays();
  const days = [...new Set([...Object.keys(DD), ...recent.items.map(x => x.k)])].sort().reverse();
  const day = recent.mode === "new" ? days[0] : "", S = day ? daySummary(recent.items, day) : null, has = S && S.ok.length;
  const soon = groupRows(ap.filter(x => ["청약 예정", "청약 중"].includes(x.st)).sort((a, b) => (a.rb || a.sp || "").localeCompare(b.rb || b.sp || "")));
  const live = soon.filter(x => x.st === "청약 중").length;
  const md_ = d => `${+d.slice(5, 7)}월 ${+d.slice(8)}일`;
  const lnk = x => `#/c/${x.g}/${encodeURIComponent(x.s)}/${typeOf(x.a)}`, where = x => `${esc(byCode[x.g]?.name || "")} · ${sqp(typeOf(x.a))} · ${x.f}층`;
  const favHead = `<div class="card-h"><h2>관심 <small class="lnk-s favn"></small></h2><span class="lnk-s">이 기기에 저장</span></div>`;
  show(`<div class="home-wrap"><div class="home">
    <div class="hm-top">
      <span class="dt">${has ? `${md_(day)} 업데이트` : `${ymd(meta.asof)} 계약분까지`}</span>
      <h1>${has ? `${SCOPE} 아파트 거래 <span class="num">${S.ok.length.toLocaleString()}건</span>이<br>새로 신고됐어요` : `지난 7일, ${SCOPE} 아파트<br><span class="num">${meta.n7.toLocaleString()}건</span>이 거래됐어요`}</h1>
      <section class="card hm-favin">${favHead}<div class="hmf"></div></section>
      ${has ? `<div class="stp-h"><b>오늘 도장 찍힌 신고가</b><span id="stpn"></span></div><div class="stp-w"><div class="stp" id="stp"></div><button type="button" class="stp-a l" aria-label="이전 카드">‹</button><button type="button" class="stp-a r" aria-label="다음 카드">›</button></div>` : ""}
      <div class="hm-k">
        <div><a class="hk-main" href="${has ? `#/hi/${day}` : "#/trend"}"><span>${has ? "새 신고가" : "지난 7일 신고가"}</span><b class="num" style="color:var(--up)">${(has ? S.H.length : meta.h7).toLocaleString()}</b><small>건</small></a>
          <p class="hk-sd">${kpiSplit(sd => has ? S.ok.filter(x => x.h && byCode[x.g]?.sido === sd).length : (meta.n7s?.[sd] || [0, 0])[1], sd => has ? `#/hi/${day}/s/${encodeURIComponent(sd)}` : `#/m/s/${sd}`, has ? pendOn(day) : null)}</p></div>
        <div><a class="hk-main" href="/trend"><span>지난 7일 계약</span><b class="num">${meta.n7.toLocaleString()}</b><small>건</small></a>
          <p class="hk-sd">${kpiSplit(sd => (meta.n7s?.[sd] || [0])[0], sd => `#/m/s/${sd}`)}</p></div>
        <div><a class="hk-main" href="/bunyang"><span>청약 예정·진행</span><b class="num" style="color:#F06A00">${soon.length}</b><small>곳</small></a>
          <p class="hk-sd"><a href="/bunyang">${live ? `지금 접수 <b class="num">${live}</b>` : "접수 예정"} ›</a></p></div>
      </div>
    </div>
    <div class="hm-2">
      ${has ? `<section class="card"><div class="card-h"><h2 class="hm-h">오늘의 거래<button id="hmr" class="hm-reg" type="button" aria-haspopup="dialog"></button></h2><div class="seg"><button data-ht="jump" class="${homeTop === "jump" ? "on" : ""}">많이 오른 신고가</button><button data-ht="busy" class="${homeTop === "busy" ? "on" : ""}">거래 몰린 단지</button></div></div>
        <div class="chips hm-band">${BANDS.map(([k, l]) => `<button class="chip ${k === homeBand ? "on" : ""}" data-hb="${k}">${l}</button>`).join("")}<button class="chip sm-tg ${homeSmall ? "on" : ""}" id="hms" title="원룸·소형(전용 40㎡ 미만)은 금액이 작아 오름폭이 크게 튀어서 기본으로 뺐어요">소형 포함</button></div>
        <div id="hmt"></div><a class="more" id="hml" href="/hi/${day}" style="display:flex;align-items:center;justify-content:center"></a></section>` : ""}
      <section class="card"><div class="card-h"><h2>다가오는 청약 <small style="font-size:13px;color:var(--ink3);font-weight:600">전국</small></h2><a href="/bunyang" class="lnk">전체 ›</a></div>${(() => { const R = groupRows(ap.filter(x => ["청약 마감", "계약 예정", "계약 중"].includes(x.st) && !x.rent)).map(apResult).filter(Boolean); if (!R.length) return "";
        const c = k => R.filter(r => r.k === k).length;
        return `<a class="hm-res" href="/bunyang?t=res"><span>최근 청약 결과</span><span><b class="r1">1순위 마감 ${c("1")}</b> · 순위 내 ${c("R")} · 일부 미달 ${c("P")} · <b class="ru">미달 ${c("U")}</b> ›</span></a>`; })()}
        ${applyRows(soon.slice(0, innerWidth < 761 ? 3 : 4), true) || `<div class="msg">예정된 청약이 없어요.</div>`}</section>
    </div>
    <div class="hm-go">
      <a href="/trend"><b>시장 흐름 ›</b><span>가격·거래량 그래프, 지역 순위</span></a>
      <a href="/map"><b>지도에서 찾기 ›</b><span>동네별 단지와 최근 거래가</span></a>
      <a href="/rank"><b>지역 순위 ›</b><span>이번 주 많이 오른 시·도와 단지</span></a>
    </div>
    ${srcFoot(["rt", "ap"], "신고 기한이 계약 후 30일이라 최근 거래는 며칠에 걸쳐 늘어나요.")}
  </div><aside class="hm-rail"><section class="card">${favHead}<div class="hmf"></div></section></aside></div>`);
  redrawFavs();  // 넓은 화면은 오른쪽 빈 곳(hm-rail), 좁은 화면은 본문 안(hm-favin)
  const yymm = d => `${String(d).slice(2, 4)}.${+String(d).slice(4, 6)}`;
  // 오늘의 도장: 그날 신고가를 많이 오른 순으로 옆으로 넘겨 보는 카드 (고른 지역 기준, 원룸·소형 제외) — 집도장만의 첫 화면
  const drawStamps = () => {
    const el = $("#stp"); if (!el) return;
    const g = new Map();
    const [P, solid] = pickSolid(S.ok.filter(x => x.h && x.pv && !(x.a < 40) && regHas(homeReg, x.g)));
    P.forEach(x => { const k = x.s + "|" + typeOf(x.a), o = g.get(k); if (!o || x.v / x.pv > o.v / o.pv) g.set(k, x); });
    const L = [...g.values()].sort((a, b) => b.v / b.pv - a.v / a.pv), rn = regLabel(homeReg);
    $("#stpn").textContent = `${rn || SCOPE} · ${solid && P.length ? "100세대 이상 단지" : "많이 오른 순"}`;
    const nH = S.ok.filter(x => x.h && regHas(homeReg, x.g)).length;
    el.innerHTML = L.slice(0, 10).map((x, i) => `<a class="stc" href="${lnk(x)}"><span class="stamp-l">신고가</span><span class="stc-p num">+${((x.v / x.pv - 1) * 100).toFixed(1)}%</span>
      <b>${esc(cleanN(x.n))}</b><small>${esc(regLabel(x.g) || byCode[x.g]?.name || "")} · ${typeOf(x.a)}㎡(${pyeong(typeOf(x.a))}평)</small><span class="stc-v num">${won(x.pv)} → <b>${won(x.v)}</b></span><i class="stc-r">${i + 1}</i></a>`).join("")
      + (L.length ? `<div class="stc end"><a href="${$("#hml") ? $("#hml").getAttribute("href") : `#/hi/${day}`}"><b>신고가 ${nH}건<br>모두 보기 ›</b></a><button type="button" id="stsh">공유 이미지</button></div>` : `<div class="stc end"><b>${pendOn(day)(regSido(homeReg)) ? "새로 넣은 지역이라<br>내일부터 보여드려요" : "이 지역은 오늘<br>신고가가 없어요"}</b></div>`);
    el.scrollLeft = 0;
    // PC(마우스): 양옆 화살표로 넘기기 — 끝에 닿으면 그쪽 화살표는 숨김
    const w = el.parentElement, aL = w.querySelector(".stp-a.l"), aR = w.querySelector(".stp-a.r");
    const upd = () => { aL.hidden = el.scrollLeft < 8; aR.hidden = el.scrollLeft + el.clientWidth > el.scrollWidth - 8; };
    aL.onclick = () => el.scrollBy({ left: -Math.max(220, el.clientWidth * .8), behavior: "smooth" });
    aR.onclick = () => el.scrollBy({ left: Math.max(220, el.clientWidth * .8), behavior: "smooth" });
    el.onscroll = upd; requestAnimationFrame(upd);
    // 공유 이미지: 지역을 골라 두었으면 그 지역 기준, 아니면 전국
    const sh = $("#stsh"); if (sh) sh.onclick = () => { const nm = rn || SCOPE, S2 = homeReg ? daySummary(recent.items.filter(x => regHas(homeReg, x.g)), day) : S;
      shareImage(() => makeDayCard(S2, nm), `집도장_${nm}_${day}_새로신고.png`, `${nm} ${md_(day)} 새로 신고된 아파트 거래`, `${nm} ${md_(day)} 새로 신고된 아파트 거래 · 집도장\n${location.origin}`); };
  };
  const drawTop = () => {
    if (!has) return;
    const inReg = x => regHas(homeReg, x.g);
    const L = S.ok.filter(x => inBand(x.v, homeBand) && inReg(x) && (homeSmall || !(x.a < 40)));  // 기본: 전용 40㎡ 미만(원룸·소형) 빼기
    const nH = S.ok.filter(x => x.h && inReg(x)).length, rn = regLabel(homeReg), sdR = regSido(homeReg);
    $("#hml").href = `#/hi/${day}${homeReg.startsWith("s:") || homeReg.startsWith("g:") ? `/s/${encodeURIComponent(sdR)}` : homeReg ? `/${homeReg}` : ""}`;
    $("#hml").textContent = `${rn ? rn + " " : ""}신고가 ${nH}건 ${homeReg ? "전체" : "지역별로"} 보기`;
    $("#hml").style.display = homeReg && pendOn(day)(regSido(homeReg)) ? "none" : "flex";
    let html = "";
    if (homeTop === "jump") {  // 같은 단지·같은 평형은 한 줄로(가장 많이 오른 거래 + 건수)
      const g = new Map();
      const [P, solid] = pickSolid(L.filter(x => x.h && x.pv));
      P.forEach(x => { const k = x.s + "|" + typeOf(x.a), o = g.get(k);
        if (!o) g.set(k, { x, n: 1 }); else { o.n++; if (x.v / x.pv > o.x.v / o.x.pv) o.x = x; } });
      html = [...g.values()].sort((a, b) => b.x.v / b.x.pv - a.x.v / a.x.pv).slice(0, 5).map(({ x, n }, i) =>
        `<a class="trow" href="${lnk(x)}"><span class="rk">${i + 1}</span><span class="nm"><b title="${esc(x.n)}">${esc(cleanN(x.n))}${n > 1 ? ` <i class="gcnt">${n}건</i>` : ""}</b><small>${where(x)}</small></span>
        <span class="rt num"><b style="color:var(--up)">+${((x.v / x.pv - 1) * 100).toFixed(1)}%</b><small>${won(x.pv)}<span class="pdt" style="color:var(--ink3)">(${yymm(x.pd)})</span> → ${won(x.v)}</small></span></a>`).join("") + (P.length ? `<p class="sub fn">${solid ? "100세대 이상, 이전 최고가가 1년 안에 나온 것만" : "100세대 미만 포함. 작은 단지는 오름폭이 크게 튈 수 있음"}</p>` : "");
    } else {  // 그날 신고가 많이 몰린 단지
      const g = new Map();
      L.forEach(x => { const o = g.get(x.s) || { x, n: 0, h: 0, lo: x.v, hi: x.v, dt: {} }; o.n++; o.h += x.h ? 1 : 0; o.lo = Math.min(o.lo, x.v); o.hi = Math.max(o.hi, x.v); o.dt[x.dt] = (o.dt[x.dt] || 0) + 1; g.set(x.s, o); });
      // 같은 계약일에 5건 넘게 몰린 단지는 일괄 매매(법인·임대사업자 등)로 보고 뺀다 — 관심이 몰린 곳을 보여주려는 목록
      html = [...g.values()].filter(o => o.n >= 2 && Math.max(...Object.values(o.dt)) < 5).sort((a, b) => b.n - a.n || b.h - a.h).slice(0, 5).map((o, i) =>
        `<a class="trow" href="${lnk(o.x)}"><span class="rk">${i + 1}</span><span class="nm"><b title="${esc(o.x.n)}">${esc(cleanN(o.x.n))}</b><small>${esc(byCode[o.x.g]?.name || "")}${o.h ? ` · <span style="color:var(--up)">신고가 ${o.h}건</span>` : ""}</small></span>
        <span class="rt num"><b>${o.n}건</b><small>${o.lo === o.hi ? won(o.lo) : `${wonS(o.lo)}~${wonS(o.hi)}`}</small></span></a>`).join("");
    }
    $("#hmt").innerHTML = html || (homeReg && pendOn(day)(regSido(homeReg)) ? `<div class="msg">새로 넣은 지역이라 내일 업데이트부터 '새로 신고된 거래'를 보여드려요.<br><a href="/m/${homeReg.startsWith("s:") || homeReg.startsWith("g:") ? "s/" + encodeURIComponent(sdR) : homeReg}" style="color:var(--teal-dk);font-weight:700">지금은 시장 흐름에서 최근 거래 보기 ›</a></div>` : homeTop === "busy" ? `<div class="msg">오늘 ${homeReg ? "이 지역" : ""}${homeReg && homeBand ? "·" : ""}${homeBand ? "이 가격대" : ""}에서 2건 이상 몰린 단지는 없어요.<br><button type="button" class="lnk-b" id="hmsw">많이 오른 신고가 보기 ›</button></div>` : `<div class="msg">${homeReg ? "이 지역·" : "이 "}가격대에는 해당 거래가 없어요.</div>`);
    const sw = $("#hmsw"); if (sw) sw.onclick = () => pv.querySelector('[data-ht="jump"]').click();
    drawStamps();
  };
  pv.querySelectorAll("[data-ht]").forEach(b => b.onclick = () => { homeTop = b.dataset.ht; pv.querySelectorAll("[data-ht]").forEach(x => x.classList.toggle("on", x === b)); drawTop(); });
  // 지역 고르기: 단추를 누르면 시·도 → 시·군 → 구 순서로 좁혀 가는 창 (옆 숫자 = 그날 신고된 거래 수)
  const btn = $("#hmr");
  if (btn) {
    if (homeReg && !regLabel(homeReg)) homeReg = "";
    const setBtn = () => { btn.textContent = regLabel(homeReg) || "전국"; };
    setBtn();
    btn.onclick = () => openRegPick(homeReg, x => byCode[x.g], S.ok, v => { homeReg = v; setBtn(); save(); }, pendOn(day));
  }
  const save = () => { try { localStorage.setItem("hmReg", homeReg); } catch (e) {} drawTop(); };
  const sm = $("#hms"); if (sm) sm.onclick = () => { homeSmall = !homeSmall; sm.classList.toggle("on", homeSmall); try { localStorage.setItem("hmSmall", homeSmall ? "1" : ""); } catch (e) {} drawTop(); };
  pv.querySelectorAll("[data-hb]").forEach(b => b.onclick = () => { homeBand = b.dataset.hb; pv.querySelectorAll("[data-hb]").forEach(x => x.classList.toggle("on", x === b)); drawTop(); });
  drawTop();
}


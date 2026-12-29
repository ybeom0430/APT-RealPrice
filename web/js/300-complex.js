/* kind: 없음 = 아파트, "s" = 분양권·입주권, "h" = 연립주택(4층 이하 단지, 주소는 /k/번호) */
async function viewComplex(code, seq, wantType, kind) {
  const reg = byCode[code], isS = kind === "s", isH = kind === "h", noRent = isS || isH;
  show(`${SKEL}`);
  let list, one, sdata, ra;
  try { [list, one, sdata, ra] = await Promise.all([getJSON(`data/c/${code}.json`), noRent ? null : loadCx(code, seq), noRent ? getJSON(`data/${kind}/${code}.json`) : null, getJSON(`data/ra/${code}.json`)]); } catch (e) { return fail(); }
  const rents = (one && one[1]) || [];
  const c = noRent ? sdata.list.find(x => x.s === seq) : list.find(x => x.s === seq);
  const rows = noRent ? sdata.rows[seq] : one && one[0];
  if (!c || !rows) return noIndex(), show(`<div class="msg">단지를 찾지 못했습니다. <a href="/" style="color:var(--teal-dk);font-weight:700">처음으로</a></div>`);
  document.title = `${c.n} 실거래가 · ${reg.name} · 집도장`;
  if (!noRent) rcxAdd({ g: code, s: seq, n: cleanN(c.n), d: c.d || "", v: c.p ? c.p.v : 0, a: c.p ? c.p.a : 0 });
  const types = c.t.length ? c.t : [...new Set(rows.map(r => typeOf(r[1])))].sort((a, b) => a - b);
  let type = +wantType; if (!types.includes(type)) type = c.p ? c.p.a : types[0];
  let sub = null;  // 같은 평형 안의 타입(전용면적 소수점까지). null = 전체
  let focused = false;
  const base = isS ? "s" : "c", typeURL = t => isH ? `/k/${seq}/${t}` : `/${base}/${code}/${encodeURIComponent(seq)}/${t}`;
  show(`
    <div class="crumb">${backBtn(`#/map/r/${code}/${encodeURIComponent(c.d)}`)}<a href="/map">지도</a><span>›</span><a href="/map/r/${code}">${esc(reg.name)}</a><span>›</span><a href="/map/r/${code}/${encodeURIComponent(c.d)}">${esc(c.d)}</a></div>
    <div class="h1row"><h1>${c.dj ? CROWN : ""}${esc(c.n)}</h1>${noRent ? "" : `<span class="h1btns"><button class="sharebtn favbtn ${isFav(code, seq) ? "on" : ""}" id="favBtn" aria-pressed="${isFav(code, seq)}">${STAR}<span>${isFav(code, seq) ? "관심 단지" : "관심"}</span></button><button class="sharebtn" id="shareBtn" aria-label="공유 카드 만들기"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/><path d="M12 3v12"/><path d="m7 8 5-5 5 5"/></svg>공유</button></span>`}</div>
    <p class="sub">${esc(c.d)} ${/^\d/.test(c.j) ? esc(c.j) : ""}${c.r ? ` · ${esc(c.r)}` : ""}${isS ? ` <span class="bdg b-own">분양권·입주권</span>` : isH ? ` <span class="bdg b-own">연립주택</span>` : ""}${c.dj ? ` <span class="bdg djb" title="최근 1년 전용 84㎡ 거래가 중간값이 이 동에서 가장 높은 단지 (84㎡ 거래 3건 이상·100세대 이상)">${CROWN}${esc(c.d)} 대장</span>` : ""}</p>
    ${c.sl ? `<details class="mixnote"><summary><span class="bdg c-rent">${c.sl === "혼합" ? "분양·임대 혼합 단지" : "임대 단지"}</span><span class="mxs">무슨 뜻인가요?</span></summary><p>${c.sl === "혼합" ? "한 단지 안에 분양 세대와 임대 세대(행복주택 등)가 함께 있어요. 아래 가격은 국토부에 신고된 매매·전월세 거래예요. 임대 세대 수·임대 조건은 아직 따로 나눠 보여드리지 못해요." : "공동주택관리정보시스템에는 임대 단지로 등록돼 있지만 국토부 실거래 신고가 있어 함께 보여드려요."}${c.hh ? "" : " 세대수는 관리정보시스템에 0으로 올라 있어 표시하지 않았어요."}</p></details>` : ""}
    ${c.hh || c.y ? `<p class="facts">${[c.hh ? `<b class="num">${c.hh.toLocaleString()}</b>세대` : "", c.dn ? `<b class="num">${c.dn}</b>개동` : "", c.fl ? `최고 <b class="num">${c.fl}</b>층` : "", c.y ? `<b class="num">${c.y}</b>년 준공` : "", (() => { const n = rows.filter(r => !r[4] && r[0] >= shiftM(meta.asof, -12)).length; return n ? `1년 거래 <b class="num">${n}</b>건` : ""; })()].filter(Boolean).map(x => `<span>${x}</span>`).join('<i></i>')}</p>` : ""}
    ${isS && (c.bc || c.ht || c.hl || c.ah) ? `<p class="facts sm">${[c.ah ? `<a href="${esc(c.ah.url)}" target="_blank" rel="noopener">${String(c.ah.de).slice(0, 4)}.${String(c.ah.de).slice(4, 6)} 분양 공고 ↗</a>` : "", c.bc ? `시공 ${esc(c.bc)}` : "", c.ht ? esc(c.ht) : "", c.hl ? esc(c.hl) : ""].filter(Boolean).map(x => `<span>${x}</span>`).join('<i></i>')}</p>` : ""}
    <div class="chips" id="tp" style="margin-top:12px"></div><div class="chips subt" id="sp"></div>
    <div class="hero" id="hero"></div>
    <div class="seg ctabbar" id="ctb"><button data-t="p">시세</button><button data-t="t">거래 내역</button>${!isS ? `<button data-t="i">단지 정보</button>` : ""}</div>
    <div id="ctabs" class="ctab-${window.cTab === "i" && isS ? "p" : window.cTab}">
    <div data-tab="p">
    <div class="brief" id="brief"></div>
    <div class="ctl"><div class="seg" id="pd"><button data-p="12">최근 1년</button><button data-p="36">3년</button></div>
      <div class="seg" id="cb"><button data-c="dong">같은 동 비교</button><button data-c="sgg">${esc(reg.name)} 비교</button></div></div>
    <div class="st2" id="sts"></div>
    <section class="card"><div class="card-h"><h2>시세 흐름</h2><span class="sub m0">3년 · 점${matchMedia("(hover:none)").matches ? "을 누르면" : "에 손을 올리면"} 상세</span></div>${figHTML("cf", 210)}
      <div class="legend"><span><i style="background:#0E7C86;opacity:.4"></i>매매</span><span><i style="background:#0A6A73;height:3px;vertical-align:3px"></i>매매 월 중간값</span><span><i style="background:#E5383B"></i>신고가(3년 최고)</span><span><i style="background:var(--card);border:1.5px solid var(--up);box-sizing:border-box;opacity:.8"></i>당시 최고(이후 경신)</span>${rows.some(r => r[4] === 2) ? `<span><i style="background:var(--card);border:1.5px dashed #6B7280;box-sizing:border-box"></i>시세 제외</span>` : ""}${rents.length ? `<span><i style="background:${JC};height:3px;vertical-align:3px"></i><span class="jleg">전세</span> 월 중간값</span>` : ""}</div></section>
    ${!isS ? `<section class="card" id="cmpc"></section>` : ""}
    ${rents.length ? `<section class="card"><div class="card-h"><h2>전월세</h2><div class="seg" id="jmd" role="group" aria-label="전세 계약 구분"><button data-j="all">전체</button><button data-j="new">신규</button><button data-j="ren">갱신</button></div></div><p class="sub m0" id="rpl" style="margin:-2px 0 0;padding-left:14px"></p><div class="st2" id="rst" style="margin:0"></div></section>` : ""}
    ${SHOW_JSAFE && rents.length && !isS ? `<section class="card jsc" id="jsc"></section>` : ""}
    <section class="card"><div class="card-h"><h2>평당가 지역 비교</h2></div><p class="sub" id="cmpdesc" style="margin:-6px 0 6px"></p>${figHTML("pf", 190)}
      <div class="legend"><span><i style="background:#E8590C;height:3px;vertical-align:3px"></i>이 단지</span><span><i style="background:#8B919A;height:3px;vertical-align:3px"></i>지역 평균</span></div></section>
    </div><div data-tab="t">
    <section class="card"><div class="card-h"><h2>거래 내역</h2>${rents.length ? `<div class="seg" id="lk"><button data-k="sale">매매</button><button data-k="rent">전월세</button></div>` : `<span class="sub m0">취소 거래 포함</span>`}</div><div id="tb"></div><button class="more" id="tm">더 보기</button></section>
    <details class="card"><summary><h2>면적별 요약</h2></summary><div class="in"><p class="sub" id="adesc" style="margin:0 0 6px"></p>
      <div class="scroll"><table><thead><tr><th>면적</th><th class="r">건수</th><th class="r">평균가</th><th class="r">최고가</th><th class="r">최저가</th><th class="r">최근</th></tr></thead><tbody id="at"></tbody></table></div></div></details>
    <details class="card"><summary><h2>월별 추이</h2></summary><div class="in"><p class="sub" id="mdesc" style="margin:0 0 6px"></p>
      <div class="scroll"><table><thead><tr><th>월</th><th class="r">건수</th><th class="r">평균가</th><th class="r">최고</th><th class="r">최저</th><th class="r">평당가</th><th class="r">지역</th><th class="r">대비</th></tr></thead><tbody id="mt"></tbody></table></div></div></details>
    </div>${!isS ? `<div data-tab="i">${infoCard(c)}${c.ar ? areaCard(c, rows, code, base) : ""}</div>` : ""}
    </div>
    ${isH ? `<p class="sub">4층 이하라 법적으로 연립주택이에요. 거래가 드물어 아파트 신고가·순위에는 넣지 않았고, 지역 비교는 아파트 평당가 기준이에요.</p>` : ""}
    <details class="foot"><summary>계산 기준</summary>면적은 실거래 신고서의 <b>전용면적</b> 기준입니다. 평형은 전용면적으로 어림한 관례 표기(84㎡ ≒ 34평형)라 분양 공고의 공급면적 평수와 1평 안팎 다를 수 있습니다. 같은 평형 안에 전용면적이 다른 타입이 있으면 '타입'에서 따로 볼 수 있습니다.<br>시세 제외: 같은 평형의 앞뒤 3개월 거래 중간값보다 30% 넘게 싸거나 45% 넘게 비싼 거래, 또는 15% 넘게 싼 직거래는 가족 간 거래 등일 수 있어 평균·최고가·그래프 계산에서 뺍니다. 거래 목록에는 그대로 보입니다.<br>가격 단위 만원. 평당가 = 거래금액 ÷ 전용면적(평). 지역 평균은 같은 면적대(${BAND.join(" / ")})의 아파트 거래끼리 비교합니다. 최고가·최저가에 손을 올리면 계약일이 보입니다.${rents.length ? " 전월세 칸에서 전세를 <b>전체·신규·갱신</b> 중 골라 볼 수 있어요(최근 전세·중간값·1년 변동·전세가율·그래프·거래 내역이 같이 바뀜). 갱신 계약은 계약갱신청구권으로 5% 안에서 올린 경우가 많아 신규보다 낮게 나와요. 구분이 안 적힌 계약은 신규로 봐요. 전세가율 = 같은 면적 전세 중간값 ÷ 매매 중간값(최근 6개월, 거래가 적으면 1년). 갱신 인상률은 신고서의 종전 보증금과 비교한 값입니다." : ""}</details>${srcFoot(["rt", "bd", "ka", "ad"])}`);
  // 지역 평균 평당가: 미리 더해 둔 월별 [합, 건수]에서 고른다 (build_site.region_ppa)
  const regionPPA = b => {
    const dg = cmpBy === "dong", src = (dg ? ra.d[c.d || ""] : ra.s) || {}, all = src[b] || {}; if (period !== 12) return all;
    const cut = Math.floor(ra.c12 / 100), part = ((dg ? ra.pd[c.d || ""] : ra.ps) || {})[b];
    return Object.fromEntries([...Object.entries(all).filter(([m]) => +m > cut), ...(part ? [[cut, part]] : [])]);
  };
  const draw = () => {
    clearObs();
    const from = shiftM(meta.asof, -period), pl = period === 12 ? "최근 1년" : "3년";
    const inT = r => typeOf(r[1]) === type && (!sub || r[1] === sub);
    const tr = rows.filter(inT), ok = tr.filter(r => !r[4]), okP = ok.filter(r => r[0] >= from);
    const hiSet = new Set(); let mx = -1; ok.forEach((r, i) => { if (i > 0 && r[3] > mx) hiSet.add(r); mx = Math.max(mx, r[3]); });
    hiSet.top = [...hiSet].pop();  // 지금까지 깨지지 않은 신고가 1건. 나머지는 '당시 최고'(그 뒤에 다시 경신됨)
    const last = ok[ok.length - 1], c3 = shiftM(meta.asof, -3);
    const now = ok.filter(r => r[0] >= c3).map(r => r[3]), ago = ok.filter(r => r[0] >= shiftM(c3, -12) && r[0] < shiftM(meta.asof, -12)).map(r => r[3]);
    const g = now.length && ago.length ? (Math.round((mdI(now) / mdI(ago) - 1) * 1000) / 10 || 0) : null;
    const maxR = ok.length ? ok.reduce((a, b) => b[3] > a[3] ? b : a) : null;
    const offHigh = last && maxR ? (last[3] / maxR[3] - 1) * 100 : null;
    // 전세는 전체·신규·갱신을 골라 본다 (갱신은 계약갱신청구권으로 5% 안에서 올린 값이 많아 신규보다 낮게 나옴)
    const rtAll = rents.filter(inT), rt = rtAll.filter(jOk), jsAll = rt.filter(r => !r[4]), jsRen = rtAll.filter(r => !r[4] && r[5] === 2), jsP = jsAll.filter(r => r[0] >= from), wsP = rt.filter(r => r[4] && r[0] >= from), JL = JMODE[jMode];
    let jr = null;
    for (const k of [6, 12]) { const f = shiftM(meta.asof, -k), a = ok.filter(r => r[0] >= f).map(r => r[3]), b = jsAll.filter(r => r[0] >= f).map(r => r[3]); if (a.length >= 2 && b.length >= 2) { jr = Math.round(mdI(b) / mdI(a) * 100); break; } }
    const rp = regionPPA(band(type)), rpS = Object.values(rp).reduce((o, v) => [o[0] + v[0], o[1] + v[1]], [0, 0]), regPPA = rpS[1] ? rpS[0] / rpS[1] : null, myPPA = avg(okP.map(ppa));
    const vsReg = myPPA && regPPA ? snap0((myPPA / regPPA - 1) * 100) : null;
    const cmpName = cmpBy === "dong" ? c.d : `${reg.name} 전체`;
    pv.querySelectorAll("#pd button").forEach(b => b.classList.toggle("on", +b.dataset.p === period));
    pv.querySelectorAll("#cb button").forEach(b => b.classList.toggle("on", b.dataset.c === cmpBy));
    $("#tp").innerHTML = types.map(t => `<button class="chip ${t === type ? "on" : ""}" data-t="${t}">${t}㎡ · ${isH ? `전용 ${Math.round(t / 3.3058)}평` : `${pyeong(t)}평형`}</button>`).join("");
    $("#tp").querySelectorAll("[data-t]").forEach(b => b.onclick = () => { type = +b.dataset.t; sub = null; history.replaceState(null, "", typeURL(type)); draw(); });
    const subs = {}; rows.forEach(r => { if (typeOf(r[1]) === type && !r[4]) subs[r[1]] = (subs[r[1]] || 0) + 1; });
    const subK = Object.keys(subs).map(Number).sort((a, b) => a - b);
    $("#sp").innerHTML = subK.length > 1 ? `<span class="lbl">타입</span><button class="chip ${!sub ? "on" : ""}" data-s="">전체</button>` + subK.map(a => `<button class="chip ${a === sub ? "on" : ""}" data-s="${a}">${a.toFixed(2)}㎡ <small>${subs[a]}건</small></button>`).join("") : "";
    $("#sp").querySelectorAll("[data-s]").forEach(b => b.onclick = () => { sub = b.dataset.s ? +b.dataset.s : null; draw(); });
    const ahList = (c.ah && c.ah.m) || [], near = a => ahList.filter(e => Math.abs(e[0] - a) < 0.05).sort((p, q) => Math.abs(p[0] - a) - Math.abs(q[0] - a))[0];
    const ahE = last && !(isS && last[6] === "입") ? near(sub || last[1]) : null, vsSale = ahE && ahE[2] ? (last[3] / ahE[2] - 1) * 100 : null;
    const lastJ0 = jsAll[jsAll.length - 1], jView = pk === "j" && !noRent;  // 지도에서 '전세'를 고른 상태면 전세를 크게
    const pkSeg = noRent ? "" : `<div class="hpk" role="group" aria-label="가격 종류"><button data-pk="s" class="${jView ? "" : "on"}">매매</button><button data-pk="j" class="${jView ? "on" : ""}">전세</button></div>`;
    if (jView) $("#hero").innerHTML = pkSeg + (lastJ0 && lastJ0[0] >= jCut() ? `<span class="lbl">전용 ${sub ? sub.toFixed(2) : type}㎡ 최근 ${JL}</span>
      <div class="price num">${won(lastJ0[3])}</div><div class="meta">${ymd(lastJ0[0])} 계약 · ${lastJ0[2]}층${lastJ0[5] === 2 ? " · 갱신" : lastJ0[5] === 1 ? " · 신규" : ""}</div>`
      : `<span class="lbl">전용 ${sub ? sub.toFixed(2) : type}㎡ · 최근 1년 ${JL} 거래가 없어요${lastJ0 ? ` (마지막 ${ymd(lastJ0[0])} ${won(lastJ0[3])})` : ""}</span>`)
      + `<div class="pills">${last ? `<span class="pill">매매 최근 <b class="num">${won(last[3])}</b></span>` : ""}${jr ? `<span class="pill">전세가율 <b class="num">${jr}%</b></span>` : ""}${jsP.length ? `<span class="pill">${JL} ${pl} <b class="num">${jsP.length}건</b></span>` : ""}</div>`;
    else $("#hero").innerHTML = pkSeg + (last ? `<span class="lbl">전용 ${sub ? sub.toFixed(2) : type}㎡${ahE ? ` · 공급 ${ahE[1].toFixed(2)}㎡(${Math.round(ahE[1] / 3.3058)}평)` : ""} 최근 실거래</span>
      <div class="price num">${won(last[3])}</div><div class="meta">${ymd(last[0])} 계약 · ${last[2]}층${last[5] ? " · 직거래" : ""}</div>
      <div class="pills"><span class="pill">1년 전보다 ${g == null ? "<b>-</b>" : chg(g)}</span><span class="pill">최고가 대비 ${offHigh == null ? "<b>-</b>" : offHigh > -0.05 ? `<b style="color:var(--up)">최고가</b>` : chg(offHigh)}</span>
      ${vsSale != null ? `<span class="pill">${isS ? `최고 분양가 대비 <b class="num">${last[3] - ahE[2] >= 0 ? "+" : "−"}${won(Math.abs(last[3] - ahE[2]))}</b>` : "분양가 대비"} ${chg(vsSale)}</span>` : ""}<span class="pill" title="위 최근 실거래가 ÷ 전용면적(평) — 지도·목록의 평당가와 같은 기준">평당 <b class="num">${last && +type ? ppaS(ppaOf(last[3], +type)) : "-"}</b></span>${jr ? `<span class="pill">전세가율 <b class="num">${jr}%</b></span>` : ""}</div>`
      : `<span class="lbl">이 면적은 최근 3년간 정상 거래가 없습니다.</span>`);
    $("#hero").querySelectorAll("[data-pk]").forEach(b => b.onclick = () => { if (b.dataset.pk !== pk) { setPk(b.dataset.pk); listKind = pk === "j" ? "rent" : "sale"; draw(); } });  // 위에서 고르면 거래 내역도 같이
    const fpx = { seq, a: type, s: last ? last[3] : null, g, h: last && last === hiSet.top && last[0] >= shiftM(meta.asof, -3) ? 1 : 0, j: lastJ0 && lastJ0[0] >= jCut() ? lastJ0[3] : null, jr };
    if (isH) focusPx = null; else if (!focusPx || JSON.stringify(focusPx) !== JSON.stringify(fpx)) { focusPx = fpx; if (focused && map && mapData) drawMap(); }
    if (c.la && !focused) { focused = true; if (isH) rentFocus = seq; focusMap(c.la, c.lo, isH ? "" : seq); }
    shareState = last ? { c, reg, type, sub, last, ahE, vsSale, g, offHigh, jr, ok, js: jsAll, myPPA } : null;
    const shq = new URLSearchParams(location.search).get("share");  // 신고가 목록에서 '공유'로 들어오면 그 거래로 카드를 바로 띄움
    if (shq && shareState) { const [d, v, f] = shq.split("-").map(Number); history.replaceState(null, "", location.pathname);
      setTimeout(() => openShare(ok.find(r => r[0] === d && r[3] === v && r[2] === f) || undefined), 300); }
    $("#brief").innerHTML = last ? brief({ type: sub ? sub.toFixed(2) : type, last, ahE, ahDe: c.ah && c.ah.de, vsSale, isS, g, offHigh, maxR, myPPA, vsReg, cmpName, jr, reg, okP, pl,
      excl: tr.filter(r => r[4] === 2).map(r => {
        const D = r[0], nb = ok.filter(x => Math.abs(ymI(x[0]) - ymI(D)) <= 3).map(x => x[3]);
        return { r, ref: nb.length ? md(nb) : null };
      }) }) : "";
    const prices = okP.map(r => r[3]);
    $("#sts").innerHTML = okP.length ? `
      <div class="st"><span>평균 거래가 · ${pl}</span><b class="num">${won(Math.round(avg(prices)))}</b><small>${wonS(Math.min(...prices))} ~ ${wonS(Math.max(...prices))}</small></div>
      <div class="st"><span>평당가 · ${esc(cmpName)} 대비</span><b class="num ${vsReg > 0.05 ? "up" : vsReg < -0.05 ? "dn" : ""}">${vsReg == null ? "-" : (vsReg > 0 ? "+" : "") + vsReg.toFixed(1) + "%"}</b><small>지역 평균 ${regPPA ? Math.round(regPPA).toLocaleString() + "만" : "-"}</small></div>
      <div class="st"><span>거래 · ${pl}</span><b class="num">${okP.length}건</b><small>${(() => { const a = tr.filter(r => r[4] === 1 && r[0] >= from).length, b = tr.filter(r => r[4] === 2 && r[0] >= from).length; return `단지 전체 ${rows.filter(r => !r[4] && r[0] >= from).length}건 · 취소 ${a}건${b ? ` · 시세 제외 ${b}건` : ""} 별도`; })()}</small></div>
      <div class="st"><span>3년 최고가</span><b class="num">${won(maxR[3])}</b><small>${ymd(maxR[0])} · ${maxR[2]}층</small></div>`
      : `<div class="st" style="grid-column:1/-1"><span>${pl} 동안 이 면적의 정상 거래가 없습니다. 3년으로 바꿔 보세요.</span></div>`;
    if (ok.length || jsAll.length) tradeFig($("#cf"), ok, hiSet, jsAll, tr.filter(r => r[4] === 2)); else $("#cf svg").innerHTML = "";
    if (!isS) mountCmp({ g: code, s: seq, n: c.n, c, d: c.d, type, rows, list });
    if (rents.length) {
      const lastJ = jsAll[jsAll.length - 1], renP = jsRen.filter(r => r[0] >= from), ren = renP.filter(r => r[6] > 0).map(r => (r[3] / r[6] - 1) * 100), wm = wsP.map(r => r[4]);
      // 신규 전세 1년 변동: 최근 6개월 신규 중간값 vs 1년 전 같은 6개월 (각 2건 이상일 때만)
      const c6 = shiftM(meta.asof, -6), c12 = shiftM(meta.asof, -12), c18 = shiftM(meta.asof, -18);
      const jNow = jsAll.filter(r => r[0] >= c6).map(r => r[3]), jAgo = jsAll.filter(r => r[0] >= c18 && r[0] < c12).map(r => r[3]);
      const jg = jNow.length >= 2 && jAgo.length >= 2 ? (mdI(jNow) / mdI(jAgo) - 1) * 100 : null;
      pv.querySelectorAll("#jmd button").forEach(b => b.classList.toggle("on", b.dataset.j === jMode));
      pv.querySelectorAll(".jleg").forEach(e => e.textContent = JL);
      $("#rpl").textContent = `${type}㎡ · ${pl}${wsP.length ? ` · 월세 ${wsP.length}건(중간값 ${Math.round(md(wm)).toLocaleString()}만)` : ""}`;
      $("#rst").innerHTML = `
        <div class="st"><span>${JL} 최근</span><b class="num">${lastJ ? won(lastJ[3]) : "-"}</b><small>${lastJ ? `${ymd(lastJ[0])} · ${lastJ[2]}층` : `${JL} 거래 없음`}</small></div>
        <div class="st"><span>${JL} 중간값</span><b class="num">${jsP.length ? won(mdI(jsP.map(r => r[3]))) : "-"}</b><small>${jsP.length}건${jr ? ` · 전세가율 ${jr}%` : ""}</small></div>
        <div class="st"><span>${JL} 1년 변동</span><b class="num ${jg > 0.05 ? "up" : jg < -0.05 ? "dn" : ""}">${jg == null ? "-" : (jg > 0 ? "+" : "") + jg.toFixed(1) + "%"}</b><small>${jg == null ? "비교할 신규 거래가 적어요" : `최근 6개월 vs 1년 전`}</small></div>
        <div class="st"><span>갱신 인상률</span><b class="num ${md(ren) > 0.05 ? "up" : md(ren) < -0.05 ? "dn" : ""}">${ren.length ? (md(ren) > 0 ? "+" : "") + md(ren).toFixed(1) + "%" : "-"}</b><small>${renP.length ? `종전 보증금 대비 · ${renP.length}건` : "갱신 거래 없음"}</small></div>`;
      pv.querySelectorAll("#lk button").forEach(b => b.classList.toggle("on", b.dataset.k === listKind));
    }
    if (rents.length && !isS && $("#jsc")) mountJeonse($("#jsc"), tr.filter(r => !r[4]), rents.filter(r => typeOf(r[1]) === type && !r[4]), type);
    const months = meta.months.slice(-period);
    const mine = {}; okP.forEach(r => { const k = Math.floor(r[0] / 100); (mine[k] = mine[k] || []).push(ppa(r)); });
    $("#cmpdesc").textContent = `${pl} · 만원/평 · 지역 = ${cmpName} 아파트 ${BAND[band(type)]}`;
    lineFig($("#pf"), months, [months.map(m => mine[m] ? avg(mine[m]) : null), months.map(m => rp[m] ? rp[m][0] / rp[m][1] : null)], ["#E8590C", "#8B919A"], ["이 단지", "지역 평균"]);
    $("#adesc").textContent = `${pl} · 취소 제외 · 줄을 누르면 그 면적으로 바뀝니다`;
    $("#at").innerHTML = types.map(t => {
      const a = rows.filter(r => typeOf(r[1]) === t && !r[4] && r[0] >= from);
      if (!a.length) return `<tr class="${t === type ? "sel" : ""}" data-t="${t}"><td>${t}㎡</td><td class="r num">0</td><td class="r" colspan="4" style="color:var(--ink3)">거래 없음</td></tr>`;
      const hi = a.reduce((x, y) => y[3] > x[3] ? y : x), lo = a.reduce((x, y) => y[3] < x[3] ? y : x), la = a[a.length - 1];
      return `<tr class="${t === type ? "sel" : ""}" data-t="${t}"><td><b>${t}㎡</b></td><td class="r num">${a.length}</td><td class="r num">${wonS(Math.round(avg(a.map(r => r[3]))))}</td>
        <td class="r num" style="color:var(--up)" title="${ymd(hi[0])}">${wonS(hi[3])}</td><td class="r num" style="color:var(--down)" title="${ymd(lo[0])}">${wonS(lo[3])}</td><td class="r num">${wonS(la[3])}</td></tr>`;
    }).join("");
    $("#at").querySelectorAll("tr[data-t]").forEach(x => x.onclick = () => { type = +x.dataset.t; draw(); });
    $("#mdesc").textContent = `${type}㎡ · ${pl} · 지역 = ${cmpName} ${BAND[band(type)]} 평당가`;
    $("#mt").innerHTML = [...months].reverse().map(m => {
      const a = okP.filter(r => Math.floor(r[0] / 100) === m), myp = a.length ? avg(a.map(ppa)) : null, rg = rp[m] ? rp[m][0] / rp[m][1] : null, vs = myp && rg ? snap0((myp / rg - 1) * 100) : null;
      return `<tr><td class="num">${String(Math.floor(m / 100)).slice(2)}.${String(m % 100).padStart(2, "0")}</td><td class="r num">${a.length || "-"}</td>
        <td class="r num">${a.length ? wonS(Math.round(avg(a.map(r => r[3])))) : "-"}</td><td class="r num">${a.length ? wonS(Math.max(...a.map(r => r[3]))) : "-"}</td><td class="r num">${a.length ? wonS(Math.min(...a.map(r => r[3]))) : "-"}</td>
        <td class="r num">${myp ? Math.round(myp).toLocaleString() : "-"}</td><td class="r num">${rg ? Math.round(rg).toLocaleString() : "-"}</td><td class="r num">${vs == null ? "-" : `<span class="${vs > 0.05 ? "up" : vs < -0.05 ? "dn" : ""}">${vs > 0 ? "+" : ""}${vs.toFixed(0)}%</span>`}</td></tr>`;
    }).join("");
    const isRent = rents.length && listKind === "rent";
    const desc = [...(isRent ? rt : tr)].reverse(); let shown = 12;
    const rentLi = r => { const d = String(r[0]), up = r[5] === 2 && r[6] > 0 ? (r[3] / r[6] - 1) * 100 : null;
      return `<div class="li"><span class="dt num"><b>${+d.slice(6)}</b>${d.slice(2, 4)}.${+d.slice(4, 6)}월</span>
        <span class="nm"><b class="num" style="font-weight:600">${r[2]}층</b><span class="num">${r[1]}㎡${up != null ? ` · 종전 ${wonS(r[6])} ${chg(up)}` : ""}</span></span>
        <span class="pr num"><b>${r[4] ? `${won(r[3])} / ${r[4]}만` : won(r[3])}</b><span class="bdg ${r[4] ? "b-dr" : "b-own"}">${r[4] ? "월세" : "전세"}</span>${r[5] === 1 ? '<span class="bdg b-new">신규</span>' : r[5] === 2 ? '<span class="bdg b-ren">갱신</span>' : ""}</span></div>`; };
    const renderT = () => {
      $("#tb").innerHTML = desc.slice(0, shown).map((r, ri) => isRent ? rentLi(r) : (() => { const d = String(r[0]); return `<div class="li"><span class="dt num"><b>${+d.slice(6)}</b>${d.slice(2, 4)}.${+d.slice(4, 6)}월</span>
        <span class="nm"><b class="num" style="font-weight:600">${r[2]}층${isS ? "" : r[6] ? ` · ${esc(r[6])}${/동$/.test(r[6]) ? "" : "동"}` : ""}</b><span class="num">${r[1]}㎡${isS ? ` · ${r[6] === "입" ? "입주권" : "분양권"}` : r[5] ? " · 직거래" : ""}</span></span>
        <span class="pr num"><b class="${r[4] ? "cx" : ""}">${won(r[3])}</b>${r[4] ? `<span class="bdg b-cx" ${r[4] === 2 ? 'title="같은 평형 앞뒤 3개월 시세에서 크게 벗어나 시세 계산에서 뺀 거래"' : ""}>${r[4] === 2 ? "시세 제외" : "취소"}</span>` : r === hiSet.top && isH ? `<span class="bdg b-hi">3년 최고</span>` : r === hiSet.top ? `<button type="button" class="bdg b-hi stamp shr" data-i="${ri}" title="이 신고가 거래로 공유 이미지 만들기">신고가 ↗</button>` : hiSet.has(r) ? '<span class="bdg b-was" title="당시에는 최고가였지만 이후 더 높은 거래가 나옴">당시 최고</span>' : ""}${r[5] ? '<span class="bdg b-dr">직거래</span>' : ""}</span></div>`; })()).join("") || `<div class="msg">거래가 없습니다.</div>`;
      $("#tm").style.display = shown < desc.length ? "block" : "none";
      $("#tb").querySelectorAll(".shr").forEach(b => b.onclick = () => openShare(desc[+b.dataset.i]));
    };
    $("#tm").onclick = () => { shown += 20; renderT(); };
    renderT();
  };
  pv.querySelectorAll("#pd button").forEach(b => b.onclick = () => { period = +b.dataset.p; draw(); });
  pv.querySelectorAll("#cb button").forEach(b => b.onclick = () => { cmpBy = b.dataset.c; draw(); });
  if ($("#shareBtn")) $("#shareBtn").onclick = () => openShare();
  if (isFav(code, seq)) seeFav(code, seq);
  // 단지 화면 탭: 시세 / 거래 내역 / 단지 정보 (고른 탭은 다른 단지로 가도 유지)
  const setCTab = t => { window.cTab = t; $("#ctabs").className = "ctab-" + t; $("#ctb").querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.t === t)); };
  $("#ctb").querySelectorAll("button").forEach(b => b.onclick = () => setCTab(b.dataset.t));
  setCTab($("#ctb").querySelector(`[data-t="${window.cTab}"]`) ? window.cTab : "p");
  if ($("#favBtn")) $("#favBtn").onclick = e => { const on = toggleFav(code, seq, c.n), b = e.currentTarget;
    if (on === null) return toast(`관심 단지는 ${FAV_MAX}곳까지 담을 수 있어요. 홈에서 하나를 빼고 다시 눌러 주세요.`);
    b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); b.querySelector("span").textContent = on ? "관심 단지" : "관심"; toast(on ? "관심 단지에 담았어요" : "관심 단지에서 뺐어요."); };
  pv.querySelectorAll("#jmd button").forEach(b => b.onclick = () => { jMode = b.dataset.j; draw(); });
  pv.querySelectorAll("#lk button").forEach(b => b.onclick = () => { listKind = b.dataset.k; setPk(listKind === "rent" ? "j" : "s"); draw(); });  // 거래 내역에서 고르면 위 가격도 같이
  listKind = pk === "j" ? "rent" : "sale";
  draw();
}


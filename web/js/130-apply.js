async function viewApply(no) {
  show(`${SKEL}`);
  const ap = await loadApply(), x = ap.find(a => a.no === no);
  if (!x) { show(`<div class="msg">공고를 찾을 수 없어요. <a href="/">처음으로</a></div>`); return; }
  const reg = byCode[x.g];
  // 같은 시·군·구 최근 1년 분양 평당가(대표 주택형 기준, 같은 단지는 한 번, 무순위·임대 제외) — 이 공고와 비교
  const pyNear = (() => { const me = pyPrice(x.m); if (!me || x.rent) return null; const since = addDay(x.pb, -365), seen = new Set([(x.grp || x.n.replace(/\(.*$/, "")).replace(/\s+/g, "")]), v = [];  // 이 단지 자신은 빼고
    ap.forEach(y => { if (y.g !== x.g || y.rent || y.ch === "무순위" || y.pb < since || y.pb > x.pb) return; const k = (y.grp || y.n.replace(/\(.*$/, "")).replace(/\s+/g, ""); if (seen.has(k)) return; seen.add(k); const p = pyPrice(y.m); if (p) v.push(p); });
    return v.length >= 3 ? { me, m: Math.round(md(v)), n: v.length } : null; })();
  const lead0 = x.grp ? ap.find(a => a.no === x.grp) : null, oldAp = lead0 && lead0.pb > x.pb ? lead0 : null;  // 사전청약처럼 예전 공고를 보는 중
  document.title = `${x.grp ? x.gn : x.n} 분양가·청약 일정 · 집도장`;
  focusApply(x);
  const L = apLinks(x);
  const steps = x.rent ? [["청약 접수", x.rb && `${x.rb}${x.re && x.re !== x.rb ? " ~ " + x.re : ""}`], ["당첨자 발표", x.pz], ["계약", x.cb && `${x.cb}${x.ce && x.ce !== x.cb ? " ~ " + x.ce : ""}`]].filter(z => z[1]) : [["특별공급", x.sp], ["1·2순위 청약", x.rb && `${x.rb}${x.re && x.re !== x.rb ? " ~ " + x.re : ""}`], ["당첨자 발표", x.pz], ["계약", x.cb && `${x.cb}${x.ce && x.ce !== x.cb ? " ~ " + x.ce : ""}`]].filter(z => z[1]);
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const m84 = x.m.filter(m => Math.floor(m.ex) === 84 && m.p), p84 = m84.length ? Math.max(...m84.map(m => m.p)) : null;
  // 비교 대상: 같은 지역에서 최근 7년 안에 준공한 단지들의 84㎡ 최근 거래가 중간값 (새 아파트끼리 비교)
  let near = null;
  if (p84 && reg) { try { const cl = await getJSON(`data/c/${reg.code}.json`), y0 = Number(String(meta.asof).slice(0, 4)) - 7;
    const v = cl.filter(c => +c.y >= y0 && c.p && c.p.a >= 84 && c.p.a < 86).map(c => c.p.v);
    if (v.length >= 3) near = { v: md(v), n: v.length, y0 }; } catch (e) {} }
  show(`
    <div class="crumb">${backBtn("#/bunyang")}<a href="/bunyang">청약</a><span>›</span>${reg ? `<a href="/m/${reg.code}">${esc(reg.name)}</a>` : `<span>${esc(x.sido)}</span>`}</div>
    <div class="h1row"><h1>${esc(x.grp ? x.gn : x.n)}</h1><span class="h1btns"><button class="sharebtn favbtn ${isFavAp(x.no) ? "on" : ""}" id="apFav" aria-pressed="${isFavAp(x.no)}">${STAR}<span>${isFavAp(x.no) ? "관심 청약" : "관심"}</span></button></span></div>
    ${x.grp ? `<div class="seg aptab">${apGroup(x).map(y => `<a href="/a/${y.no}" class="${y.no === x.no ? "on" : ""}">${esc(y.lab)}<small>${y.hh ? y.hh.toLocaleString() + "세대" : ""}</small></a>`).join("")}</div>
    <p class="sub" style="margin-top:4px">${oldAp ? `<b style="color:#B25E00">지금 보는 건 예전 공고예요.</b> 최신 내용은 '${esc(oldAp.lab)}' 탭에서 보세요.` : apSame(x).length === apGroup(x).length ? "공급 방식별로 따로 낸 공고예요." : "같은 단지의 공고 모음이에요."}</p>` : ""}
    <p class="sub">${esc(x.a)}</p><p class="sub" id="apx" style="color:#B25E00;margin-top:-4px"></p>
    <p class="facts">${[x.hh ? `<b class="num">${x.hh.toLocaleString()}</b>세대 공급` : "", x.mv ? `입주 <b class="num">${x.mv.slice(0, 4)}.${x.mv.slice(4)}</b> 예정` : "", x.kind ? esc(x.kind) : "", x.cap ? "분양가상한제" : ""].filter(Boolean).map(v => `<span>${v}</span>`).join("<i></i>")}</p>
    <p class="facts sm">${[x.bc ? `시공 ${esc(x.bc)}` : "", x.by ? `시행 ${esc(x.by)}` : "", ...(L.lh ? [`<a href="${esc(L.lh)}" target="_blank" rel="noopener">${L.lhT}</a>`, `<a href="${esc(x.url)}" target="_blank" rel="noopener">청약홈 게재본 ↗</a>`] : [`<a href="${esc(x.url)}" target="_blank" rel="noopener">청약홈 공고 ↗</a>`]), L.hp ? `<a href="${esc(L.hp)}" target="_blank" rel="noopener">분양 홈페이지 ↗</a>` : ""].filter(Boolean).map(v => `<span>${v}</span>`).join("<i></i>")}</p>
    <div class="hero"><span class="lbl">신청 <b style="color:var(--ink)">${(CH[x.ch] || CH["청약홈"])[0]}</b>${L.lh ? ` <a href="${esc(L.lh)}" target="_blank" rel="noopener" style="color:var(--teal-dk)">${x.lu ? "이 공고 신청하러 가기" : "신청하러 가기"} ↗</a>` : x.ch === "청약홈" || x.ch === "민간임대" ? ` <a href="https://www.applyhome.co.kr" target="_blank" rel="noopener" style="color:var(--teal-dk)">applyhome.co.kr ↗</a>` : " (공고문에서 신청처 확인)"}</span><div class="price" style="font-size:28px">${stName(x)}</div>
      <div class="tl">${steps.map(([k, v]) => { const d = v.slice(0, 10), past = d < today; return `<div class="${past ? "past" : ""}"><span>${k}</span><b class="num">${v.replace(/-/g, ".")}</b></div>`; }).join("")}</div></div>
    ${p84 && near && !x.rent && !oldAp ? `<div class="brief"><h3>주변 새 아파트와 비교</h3><ul><li>이 단지 84㎡ 최고 분양가는 <b>${won(p84)}</b>이에요. ${esc(reg.name)}에서 ${near.y0}년 이후 준공한 아파트 ${near.n}곳의 84㎡ 최근 거래가 중간값은 <b>${won(Math.round(near.v))}</b>로, 분양가가 <b class="${p84 > near.v ? "up" : "dn"}">${Math.abs((p84 / near.v - 1) * 100).toFixed(0)}% ${p84 > near.v ? "높아요" : "낮아요"}</b>.</li>${pqLine(x)}<li>입지·브랜드·입주 시기 차이는 반영하지 않음. <a href="/r/${reg.code}">${esc(reg.name)} 시세 ›</a></li></ul></div>` : ""}
    ${(() => { const ms = x.m.filter(m => m.g || m.s), G = ms.reduce((a, m) => a + (m.g || 0), 0), Q1 = ms.reduce((a, m) => a + (m.q1 || 0), 0), Q2 = ms.reduce((a, m) => a + (m.q2 || 0), 0),
        S = ms.reduce((a, m) => a + (m.s || 0), 0), SQ = ms.reduce((a, m) => a + (m.sq || 0), 0), hasG = ms.some(m => m.q1 != null);
      if (!ms.length) return `<section class="card"><div class="card-h"><h2>청약 경쟁률</h2></div><p class="sub m0">${x.st === "청약 예정" ? "청약 접수가 끝나면 경쟁률이 나와요." : "청약홈 경쟁률 자료에 이 공고가 아직 없어요."}</p></section>`;
      return `<section class="card"><div class="card-h"><h2>청약 경쟁률</h2><span class="sub m0">청약홈 접수 결과</span></div>
        <div class="crsum">
          ${hasG ? `<div><span>${x.rent ? "일반공급" : "일반공급 1순위"}</span><b class="num" style="color:${x.cr < 1 ? "var(--down)" : "var(--up)"}">${crText(x.cr, x.rent ? "미달" : "1순위 미달")}</b><small>${G.toLocaleString()}세대에 ${Q1.toLocaleString()}건${Q2 ? ` · 2순위 ${Q2.toLocaleString()}건` : ""}</small></div>` : `<div><span>일반공급</span><b style="font-size:16px">접수 전·집계 중</b><small>1순위 접수가 끝나면 나와요</small></div>`}
          ${S ? `<div><span>특별공급 신청</span><b class="num" style="color:${SQ < S ? "var(--down)" : "var(--ink)"}">${crText(SQ / S, "미달")}</b><small>${S.toLocaleString()}세대에 ${SQ.toLocaleString()}건</small></div>` : ""}
        </div>
        ${x.rent ? `<div class="scroll"><table><thead><tr><th>타입</th><th class="r">일반공급</th><th class="r">접수</th><th class="r">경쟁률</th></tr></thead><tbody>
        ${ms.map(m => `<tr><td class="num"><b>${m.ex ? Math.floor(m.ex) + esc(m.ty.replace(/^[\d.]+/, "")) : esc(m.ty)}</b>${m.ex ? ` <span style="color:var(--ink3);font-size:12px">${m.ex.toFixed(2)}㎡</span>` : ""}</td><td class="r num">${m.g || "-"}</td><td class="r num">${m.q1 != null ? m.q1.toLocaleString() : "-"}</td><td class="r num ${m.g && m.q1 < m.g ? "dn" : ""}">${m.g ? crText(m.q1 / m.g, `미달 ${m.g - m.q1}`) : "-"}</td></tr>`).join("")}
        </tbody></table></div>` : `<div class="scroll"><table><thead><tr><th>타입(전용)</th><th class="r">일반공급</th><th class="r">1순위 접수</th><th class="r">해당지역</th><th class="r">기타지역</th><th class="r">특별공급 신청</th></tr></thead><tbody>
        ${ms.map(m => `<tr><td class="num"><b>${m.ex ? Math.floor(m.ex) + esc(m.ty.replace(/^[\d.]+/, "")) : esc(m.ty)}</b>${m.ex ? ` <span style="color:var(--ink3);font-size:12px">${m.ex.toFixed(2)}㎡</span>` : ""}</td><td class="r num">${m.g ? m.g.toLocaleString() : "-"}</td><td class="r num">${m.q1 != null ? m.q1.toLocaleString() : "-"}</td>
          <td class="r num ${/△/.test(m.rh || "") ? "dn" : ""}">${rateTxt(m.rh)}</td><td class="r num ${/△/.test(m.ro || "") ? "dn" : ""}">${rateTxt(m.ro)}</td><td class="r num">${m.s ? `${(m.sq || 0).toLocaleString()} / ${m.s}` : "-"}</td></tr>`).join("")}
        </tbody></table></div>`}
        <p class="sub fn">${x.rent ? "경쟁률 = 일반공급 접수 ÷ 일반공급 세대(특별공급 제외)." : "1순위 경쟁률 = 1순위 접수(해당+기타지역) ÷ 일반공급 세대. 해당지역에서 미달이면 남은 세대를 기타지역에 배정해 따로 셉니다."} 은행 전산 사정으로 청약홈 최종 정보와 조금 다를 수 있어요.</p></section>`; })()}
    <section class="card plc" id="plc" hidden></section>
    <section class="card"><div class="card-h"><h2>${x.rent ? "주택형별 공급금액" : "주택형별 분양가"}</h2><span class="sub m0">${x.rent ? "청약홈 공급금액(최고) · 만원" : "최고 분양가 · 만원"}</span></div>
      <div class="scroll"><table><thead><tr><th>타입(전용)</th><th class="r">공급(평)</th><th class="r">공급세대</th><th class="r">${x.rent ? "공급금액" : "최고 분양가"}</th><th class="r">평당</th></tr></thead><tbody>
      ${x.m.map(m => `<tr><td class="num"><b>${Math.floor(m.ex)}${esc(m.ty.replace(/^[\d.]+/, ""))}</b> <span style="color:var(--ink3);font-size:12px">${m.ex.toFixed(2)}㎡</span></td><td class="r num">${m.sup ? `${m.sup.toFixed(2)}㎡(${Math.round(m.sup / 3.3058)})` : "-"}</td><td class="r num">${m.n ? m.n.toLocaleString() : "-"}</td><td class="r num"><b>${m.p ? won(m.p) : "-"}</b></td><td class="r num">${m.p && m.sup ? Math.round(m.p / (m.sup / 3.3058)).toLocaleString() + "만" : "-"}</td></tr>`).join("")}
      </tbody></table></div>
      ${pyNear ? (() => { const d = (pyNear.me / pyNear.m - 1) * 100; return `<p class="pyn">대표 평당가 <b>${pyNear.me.toLocaleString()}만</b> · ${esc(reg ? reg.name : x.sido)}에서 최근 1년 분양한 ${pyNear.n}곳 중간값 ${pyNear.m.toLocaleString()}만보다 <b class="${Math.abs(d) < 3 ? "" : d > 0 ? "up" : "dn"}">${Math.abs(d) < 3 ? "비슷" : `${Math.abs(d).toFixed(0)}% ${d > 0 ? "높음" : "낮음"}`}</b></p>`; })() : ""}
      ${(() => { const u = unsoldOf(reg); return u ? `<p class="pyn">이 지역 미분양 <b>${u.now.toLocaleString()}호</b> · ${esc(u.lab)}, ${u.when} 기준${u.yago != null ? ` · 1년 전 ${u.yago.toLocaleString()}호` : ""} <a href="/m/${reg.code}" style="color:var(--teal-dk);font-weight:700">지역 보기</a></p>` : ""; })()}
      <div class="planbox"><b>평면도</b><span>분양 홈페이지·모집공고에서 확인</span>
        <div>${L.lh ? `<a class="tomap" href="${esc(L.lh)}" target="_blank" rel="noopener">${L.lhT}</a>` : ""}${L.hp ? `<a class="tomap${L.lh ? " ghost" : ""}" href="${esc(L.hp)}" target="_blank" rel="noopener">분양 홈페이지 ↗</a>` : ""}<a class="tomap ghost" href="${esc(x.url)}" target="_blank" rel="noopener">${L.lh ? "청약홈 게재본 ↗" : "청약홈 모집공고 ↗"}</a></div></div></section>
    <section class="card fund" id="fund" hidden></section>
    <p class="foot">${x.rent ? "자료: 한국부동산원 청약홈 공공지원민간임대 공고. 공급금액은 청약홈에 적힌 주택형별 최고 금액(만원, 부가세 포함)으로, 임대보증금·월임대료 구성과 층별 금액은 사업주체의 입주자모집공고문에서 확인하세요. 공공지원민간임대는 무주택 등 자격 요건이 있습니다." : `자료: 한국부동산원 청약홈 분양정보. 분양가는 주택형별 최고 금액(보통 고층)이며 층·향에 따라 낮을 수 있습니다. 평당 분양가는 공급면적 기준입니다. 공급세대는 일반공급과 특별공급을 더한 수로, 조합원 몫은 빠져 있습니다. 정확한 내용은 청약홈 공고문을 확인하세요.`}</p>${srcFoot(["ap"])}`);
  mountPlans(x); mountFund(x);
  if ($("#apFav")) $("#apFav").onclick = ev => { const on = toggleFavAp(x.no, x.grp ? x.gn : x.n), b = ev.currentTarget;
    if (on === null) return toast(`관심 청약은 ${FAV_MAX}곳까지 담을 수 있어요. 관심 화면에서 하나를 빼고 다시 눌러 주세요.`);
    b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); b.querySelector("span").textContent = on ? "관심 청약" : "관심"; toast(on ? "관심 청약에 담았어요" : "관심 청약에서 뺐어요."); };
}

const CH = { "무순위": ["무순위·잔여세대", "c-rm"], "청약홈": ["청약홈", "c-ah"], LH: ["LH 청약플러스", "c-lh"], SH: ["SH 공공분양", "c-pub"], GH: ["GH 공공분양", "c-pub"], iH: ["iH 공공분양", "c-pub"], "민간참여": ["공공분양(민간참여)", "c-pub"], "민간임대": ["청약홈(공공지원민간임대)", "c-rent"] };
let bunCh = "", bunTab = "cal", bunSido = "전체";
/* 분양 시도 칩: 수도권 먼저, 그다음 공고 많은 순 */
const apSidos = ap => Object.entries(ap.reduce((o, x) => (x.sido && (o[x.sido] = (o[x.sido] || 0) + 1), o), {})).sort((a, b) => b[1] - a[1]).map(([k]) => k);
async function viewBunyang() {
  document.title = "청약 달력·일정 · 집도장";
  { const t = new URLSearchParams(location.search).get("t"); if (["cal", "sub", "ctr", "res"].includes(t)) bunTab = t; }  // 홈 '최근 청약 결과'에서 바로 결과 탭으로
  show(`${SKEL}`);
  const ap = await loadApply();
  const draw = () => {
    const base = ap.filter(x => (!bunCh || (bunCh === "pub" ? !["청약홈", "LH", "민간임대", "무순위"].includes(x.ch) : x.ch === bunCh)) && (bunSido === "전체" || x.sido === bunSido));
    // 청약 결과: 접수가 끝난 공고 중 청약홈 경쟁률이 있는 것 (끝난 순), 기간·결과로 거르기
    const ended = groupRows(base.filter(x => ["청약 마감", "계약 예정", "계약 중", "분양 완료"].includes(x.st) && !x.rent)).sort((a, b) => (b.re || b.rb || "").localeCompare(a.re || a.rb || ""));
    const since = addDay(TODAY, -Math.round(resPer * 30.4)), inPer = ended.filter(x => (x.re || x.rb || x.pb) >= since);
    const withR = inPer.map(x => ({ x, r: apResult(x) })).filter(o => o.r), noR = inPer.filter(x => !apResult(x));
    const rc = k => withR.filter(o => o.r.k === k).length;
    const sub = base.filter(x => ["청약 예정", "청약 중", "청약 마감"].includes(x.st)), ctr = base.filter(x => ["계약 예정", "계약 중"].includes(x.st));  // 청약(접수~발표 전) / 분양(계약) 따로
    const cnt = k => groupRows(ap.filter(x => x.st !== "분양 완료" && (k === "" || (k === "pub" ? !["청약홈", "LH", "민간임대", "무순위"].includes(x.ch) : x.ch === k)))).length;
    const tabs = [["cal", "달력", ""], ["sub", "청약", groupRows(sub).length], ["ctr", "계약", groupRows(ctr).length], ["res", "청약 결과", withR.length]];
    const tip = { sub: "청약 예정·접수 중·당첨자 발표 전", ctr: "당첨자 발표 뒤 계약 예정·계약 중" };
    if (bunTab === "on" || bunTab === "mv" || bunTab === "done") bunTab = bunTab === "done" ? "res" : "sub";
    const resL = withR.filter(o => !resK || o.r.k === resK);
    const body = bunTab === "cal" ? calHtml(base) : bunTab === "res" ? `<div class="resf"><div class="seg" id="rper">${[[1, "1개월"], [3, "3개월"], [6, "6개월"], [12, "1년"]].map(([v, l]) => `<button data-v="${v}" class="${resPer === v ? "on" : ""}">${l}</button>`).join("")}</div>
        <div class="chips" id="rk"><button class="chip ${resK ? "" : "on"}" data-k="">전체 <small>${withR.length}</small></button>${Object.entries(RES).map(([k, [l]]) => `<button class="chip ${resK === k ? "on" : ""}" data-k="${k}">${l} <small>${rc(k)}</small></button>`).join("")}</div></div>
        ${resultRows(resL) || `<div class="msg">이 기간에 해당하는 청약 결과가 없어요.</div>`}
        ${noR.length ? `<details class="foot rno"><summary>경쟁률이 없는 공고 ${noR.length}곳 (LH·무순위 등)</summary>${applyRows(noR, true)}</details>` : ""}
        <details class="foot"><summary>결과 보는 법</summary>1순위 경쟁률 = 1순위 접수(해당+기타지역) ÷ 일반공급 세대(특별공급 제외). <b>1순위 마감</b>: 모든 주택형이 1순위에서 일반공급을 채움 · <b>순위 내 마감</b>: 2순위까지 합쳐 모두 채움 · <b>일부 미달</b>: 몇몇 주택형만 못 채움(일반공급의 절반 넘게는 채움) · <b>미달</b>: 못 채운 주택형이 일반공급의 절반 이상. 당첨자의 계약 포기는 반영되지 않아요. 청약홈 접수 결과 기준이라 실제 계약률과는 달라요.</details>`
      : applyRows({ sub, ctr }[bunTab] || sub, true) || `<div class="msg">${bunTab === "sub" ? "지금 청약을 받거나 앞둔 곳이 없어요." : "해당하는 분양이 없어요."}</div>`;
    show(`
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h1 style="margin:0">청약 달력·일정</h1><div style="display:flex;gap:6px;align-items:center"><button class="tshare" id="bshare">공유 이미지</button><a class="tomap" href="/map/bun">지도로 보기 ›</a></div></div>
      <p class="sub">전국 청약 접수·당첨자 발표·계약 일정</p>
      <div class="chips" style="margin-top:12px" id="bch">${[["", "전체"], ["청약홈", "청약홈"], ["LH", "LH 청약플러스"], ["pub", "SH·GH·iH 등"], ["무순위", "무순위·잔여"], ["민간임대", "민간임대"]].map(([k, l]) => `<button class="chip ${k === bunCh ? "on" : ""}" data-k="${k}">${l} <small>${cnt(k)}</small></button>`).join("")}</div>
      <div class="chips" style="margin-top:6px" id="bsd">${["전체", ...SIDO, ...apSidos(ap).filter(s => !SIDO.includes(s))].map(s => `<button class="chip ${s === bunSido ? "on" : ""}" data-s="${s}">${s === "전체" ? "전국" : s}</button>`).join("")}</div>
      <section class="card"><div class="card-h"><div class="seg bseg" id="btab">${tabs.map(([k, l, c]) => `<button data-k="${k}" class="${bunTab === k ? "on" : ""}"${tip[k] ? ` title="${tip[k]}"` : ""}>${l}${c !== "" ? ` <span class="num">${c}</span>` : ""}</button>`).join("")}</div></div>
        <div id="bl">${body}</div></section>
      <p class="foot">신청처 — 민간: 청약홈 · LH 공공분양·신혼희망타운: LH 청약플러스 · 공사 공공분양: SH·GH·iH (공고문에서 꼭 확인)</p>${termsHtml()}${srcFoot(["ap", "rt"])}`);
    $("#bshare").onclick = () => { const nm = bunSido === "전체" ? "전국" : bunSido;
      if (bunTab === "res") return shareImage(() => makeResultCard(resL, nm, resPer, resK), `집도장_${nm}_청약결과_${TODAY}.png`, `${nm} 청약 결과`, `${nm} 최근 청약 결과 · 집도장\n${location.origin}/bunyang?t=res`);
      shareImage(() => makeApplyCard(sub, nm), `집도장_${nm}_청약일정_${TODAY}.png`, `${nm} 청약 일정`, `${nm} 앞으로 2주 청약 일정 · 집도장\n${location.origin}/bunyang`); };
    $("#bch").querySelectorAll("button").forEach(b => b.onclick = () => { bunCh = b.dataset.k; draw(); });
    $("#bsd").querySelectorAll("button").forEach(b => b.onclick = () => { bunSido = b.dataset.s; draw(); });
    $("#btab").querySelectorAll("button").forEach(b => b.onclick = () => { bunTab = b.dataset.k; draw(); });
    if ($("#rper")) $("#rper").querySelectorAll("button").forEach(b => b.onclick = () => { resPer = +b.dataset.v; draw(); });
    if ($("#rk")) $("#rk").querySelectorAll("button").forEach(b => b.onclick = () => { resK = b.dataset.k; draw(); });
    $("#bl").querySelectorAll("[data-mo]").forEach(b => b.onclick = () => { const d = new Date(bunMonth + "-01T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + +b.dataset.mo); bunMonth = d.toISOString().slice(0, 7); draw(); });
    $("#bl").querySelectorAll("[data-day]").forEach(b => b.onclick = () => { bunDay = b.dataset.day; if (bunDay.slice(0, 7) !== bunMonth) bunMonth = bunDay.slice(0, 7); draw(); });
  };
  draw();
}


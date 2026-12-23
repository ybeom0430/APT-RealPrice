async function viewHighs(day, code, sd) {
  let recent; try { recent = await getJSON("data/recent.json"); } catch (e) { return fail(); }
  const DD = await getDays();
  const days = [...new Set([...Object.keys(DD), ...recent.items.map(x => x.k)])].sort().reverse();
  if (!days.includes(day)) day = days[0] || "";
  if (DD[day]) recent = { items: (await getDay(day)).concat(recent.items.filter(x => x.k !== day)) };  // 그날 신고분 전체로
  const md_ = d => `${+d.slice(5, 7)}월 ${+d.slice(8)}일`, reg = byCode[code];
  const all = recent.items.filter(x => x.k === day && x.h && !x.x && byCode[x.g]);
  const L = all.filter(x => (!code || x.g === code) && (!sd || byCode[x.g].sido === sd));
  const title = reg ? reg.name : sd || SCOPE;
  document.title = `${title} 신고가 ${md_(day)} · 집도장`;
  const pct = x => x.pv ? (x.v / x.pv - 1) * 100 : null;
  const sorter = hiSort === "price" ? (a, b) => b.v - a.v : hiSort === "date" ? (a, b) => b.dt - a.dt : (a, b) => (pct(b) ?? -1) - (pct(a) ?? -1);
  const groups = {}; L.forEach(x => (groups[x.g] = groups[x.g] || []).push(x));
  const order = Object.keys(groups).sort((a, b) => groups[b].length - groups[a].length || byCode[a].name.localeCompare(byCode[b].name));
  const row = x => { const d = String(x.dt), p = pct(x);
    return `<a class="hirow" href="/c/${x.g}/${encodeURIComponent(x.s)}/${typeOf(x.a)}"><span><b title="${esc(x.n)}">${esc(cleanN(x.n))}</b><small>${sqp(typeOf(x.a))} · ${x.f}층 · ${+d.slice(4, 6)}월 ${+d.slice(6)}일 계약${x.d ? ` · <span class="dr">직거래</span>` : ""}${x.pd ? ` · 이전 기록 ${String(x.pd).slice(2, 4)}.${String(x.pd).slice(4, 6)}` : ""}</small></span>
      <span class="r"><b class="num">${won(x.v)}</b>${p != null ? `<small><span class="p">+${p.toFixed(1)}%</span> · 이전 ${won(x.pv)}</small>` : `<small>첫 기록 대비 비교 없음</small>`}</span>
      <span class="hish" role="button" tabindex="0" aria-label="이 거래 공유 이미지" data-sh="/c/${x.g}/${encodeURIComponent(x.s)}/${typeOf(x.a)}?share=${x.dt}-${x.v}-${x.f}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/><path d="M12 3v12"/><path d="m7 8 5-5 5 5"/></svg></span></a>`; };
  const grp = g => `<div class="hig"><h3><a href="/m/${g}">${esc(byCode[g].name)} ›</a><small>신고가 ${groups[g].length}건</small></h3>${groups[g].slice().sort(sorter).map(row).join("")}</div>`;
  const bySd = SIDO.map(k => [k, order.filter(g => byCode[g].sido === k)]).filter(([, gs]) => gs.length);
  show(`<div class="crumb">${backBtn(reg ? `#/m/${code}` : sd ? `#/m/s/${sd}` : "#/trend")}<a href="/trend">시장 흐름</a><span>›</span>${reg ? `<a href="/hi/${day}/s/${reg.sido}">${reg.sido}</a><span>›</span>` : ""}<span>신고가 전체</span></div>
    <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:10px;flex-wrap:wrap">
      <div><h1 style="margin:0">${esc(title)} 신고가 <span class="num" style="color:var(--up)">${L.length}건</span></h1>
        <p class="sub">${md_(day)} 새로 신고된 거래 중 같은 평형 이전 최고가를 넘은 거래 · ${order.length}개 시·군·구</p></div>
      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">${days.length > 1 ? dayPicker("hdays", days, day) : ""}${L.length ? `<button class="tshare" id="hshare">공유 이미지</button>` : ""}</div>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:14px">
      <div class="chips" style="margin:0">${[["", SCOPE], ...SIDO.map(k => [k, k])].map(([k, l]) => `<a class="chip ${!code && sd === k ? "on" : ""}" href="/hi/${day}${k ? "/s/" + k : ""}">${l} <small>${k ? all.filter(x => byCode[x.g].sido === k).length : all.length}</small></a>`).join("")}${reg ? `<span class="chip on">${esc(reg.name)}</span>` : ""}</div>
      <select id="hsort" aria-label="정렬"><option value="pct">상승률 높은 순</option><option value="price">가격 높은 순</option><option value="date">계약일 최근 순</option></select>
    </div>
    ${!code && order.length > 1 ? `<div class="gochips${order.length > 14 ? " fold" : ""}" id="gch" style="margin-top:12px">${order.map(g => `<a href="/hi/${day}/${g}">${esc(byCode[g].name)} <small style="color:var(--up);font-weight:700">${groups[g].length}</small></a>`).join("")}</div>${order.length > 14 ? `<button class="gmore" onclick="this.previousElementSibling.classList.remove('fold');this.remove()">시·군·구 ${order.length}곳 모두 보기</button>` : ""}` : ""}
    <section class="card">${L.length ? bySd.map(([k, gs]) => `${!code && !sd ? `<div class="sdhead">${k} · ${gs.reduce((a, g) => a + groups[g].length, 0)}건</div>` : ""}${gs.map(grp).join("")}`).join("") : `<div class="msg">이 날 신고가가 없어요.</div>`}</section>
    <p class="foot">신고가: 최근 3년 안에서 같은 평형의 이전 최고가를 넘은 거래(취소·시세 제외 거래는 비교에서 뺌)</p>${srcFoot(["rt"])}`);
  $("#hsort").value = hiSort; $("#hsort").onchange = e => { hiSort = e.target.value; viewHighs(day, code, sd); };
  document.querySelectorAll(".hish").forEach(b => b.onclick = e => { e.preventDefault(); e.stopPropagation(); nav(b.dataset.sh); });
  if ($("#hshare")) $("#hshare").onclick = () => shareImage(() => makeHighCard(L.slice().sort(sorter), title, day, !code),
    `집도장_${title}_${day}_신고가.png`, `${title} ${md_(day)} 아파트 신고가`, `${title} ${md_(day)} 아파트 신고가 ${L.length}건 · 집도장\n${location.href}`);
  const hcnt = {}; recent.items.forEach(x => { if (x.h && !x.x && byCode[x.g] && (!code || x.g === code) && (!sd || byCode[x.g].sido === sd)) hcnt[x.k] = (hcnt[x.k] || 0) + 1; });
  if (!code) Object.entries(DD).forEach(([d, v]) => { hcnt[d] = sd ? (v.s[sd] || [0, 0])[1] : v.h; });
  wireDayPicker("hdays", days, day, hcnt, d => { nav(`#/hi/${d}${code ? "/" + code : sd ? "/s/" + sd : ""}`); }, "신고가");
}
async function makeDayCard(S, scopeName) {
  try { await document.fonts.ready; } catch (e) {}
  const F = '"Pretendard Variable",Pretendard,"Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  const W = 1080, H = 1350, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const x = cv.getContext("2d"), P = 72, font = (w, z) => x.font = `${w} ${z}px ${F}`;
  const fit = (t, w) => { if (x.measureText(t).width <= w) return t; while (t.length > 1 && x.measureText(t + "…").width > w) t = t.slice(0, -1); return t + "…"; };
  x.fillStyle = "#F5F6F8"; x.fillRect(0, 0, W, H); x.fillStyle = "#fff"; rr(x, 32, 32, W - 64, H - 64, 40); x.fill();
  let y = 104;
  cardLogo(x, P, y, font);
  font(500, 24); x.fillStyle = "#666D76"; x.textAlign = "right"; x.fillText(`${+S.day.slice(5, 7)}월 ${+S.day.slice(8)}일 업데이트`, W - P, y); x.textAlign = "left";
  y = 200; font(700, 30); x.fillStyle = "#0A6A73"; x.fillText(`${scopeName} 아파트 · 새로 신고된 거래`, P, y);
  y = 290; font(800, 80); x.fillStyle = "#22252A"; const a1 = `${S.ok.length.toLocaleString()}건`; x.fillText(a1, P, y);
  let ax = P + x.measureText(a1).width + 36; font(600, 34); x.fillStyle = "#5B616B"; x.fillText("신고가", ax, y - 6); ax += x.measureText("신고가 ").width + 6;
  font(800, 56); x.fillStyle = "#E5383B"; x.fillText(`${S.H.length}건`, ax, y);
  const sec = (t, yy) => { font(700, 30); x.fillStyle = "#22252A"; x.fillText(t, P, yy); x.strokeStyle = "#EEF0F2"; x.lineWidth = 2; x.beginPath(); x.moveTo(P, yy + 22); x.lineTo(W - P, yy + 22); x.stroke(); };
  const line = (i, name, sub, right, rsub, yy, col) => {
    font(800, 28); x.fillStyle = "#B9BFC7"; x.fillText(String(i + 1), P, yy);
    font(700, 32); x.fillStyle = "#22252A"; x.fillText(fit(name, 520), P + 44, yy);
    font(500, 24); x.fillStyle = "#666D76"; x.fillText(fit(sub, 520), P + 44, yy + 36);
    x.textAlign = "right"; font(800, 36); x.fillStyle = col || "#22252A"; x.fillText(right, W - P, yy + 2);
    font(500, 24); x.fillStyle = "#666D76"; x.fillText(rsub, W - P, yy + 36); x.textAlign = "left"; };
  const where = t => `${regLabel(t.g) || byCode[t.g]?.name || ""} · ${sqp(typeOf(t.a))} · ${t.f}층`;
  y = 400; sec(`많이 오른 신고가${S.solid ? " · 100세대 이상 단지" : ""}`, y); y += 80;
  if (S.jump.length) S.jump.forEach((t, i) => { line(i, cleanN(t.n), where(t), `+${((t.v / t.pv - 1) * 100).toFixed(1)}%`, `${won(t.pv)} → ${won(t.v)}`, y, "#E5383B"); y += 96; });
  else { font(500, 26); x.fillStyle = "#666D76"; x.fillText("신고가가 없어요", P, y); y += 96; }
  y += 30; sec("가장 비싼 거래", y); y += 80;
  S.top.forEach((t, i) => { line(i, cleanN(t.n), where(t), won(t.v), t.h ? "신고가" : "", y); y += 96; });
  if (S.hot.length && y < H - 260) { y += 30; font(700, 26); x.fillStyle = "#5B616B";
    x.fillText(fit("신고가 많은 곳  " + S.hot.slice(0, 4).map(([g, n]) => `${byCode[g]?.name || g} ${n}`).join(" · "), W - P * 2), P, y); }
  x.strokeStyle = "#EEF0F2"; x.lineWidth = 2; x.beginPath(); x.moveTo(P, H - 124); x.lineTo(W - P, H - 124); x.stroke();
  font(500, 24); x.fillStyle = "#666D76"; x.fillText("국토교통부 실거래가 · 신고가 % = 같은 평형 이전 최고가 대비", P, H - 76);
  font(700, 26); x.fillStyle = "#22252A"; x.textAlign = "right"; x.fillText("jipdojang.pages.dev", W - P, H - 76); x.textAlign = "left";
  return new Promise(res => cv.toBlob(res, "image/png"));
}
/* 신고가 화면 공유 카드: 고른 지역·날짜의 신고가를 지금 정렬 순서대로 (한 장에 8건, 넘으면 '외 N건') */
async function makeHighCard(L, title, day, showReg) {
  try { await document.fonts.ready; } catch (e) {}
  const F = '"Pretendard Variable",Pretendard,"Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  const N = L.length > 8 ? 7 : 8, rows = L.slice(0, N), RH = 104;
  const W = 1080, H = Math.min(1350, Math.max(1080, 590 + Math.min(L.length, 8) * RH)), cv = document.createElement("canvas"); cv.width = W; cv.height = H;  // 적으면 정사각형, 많으면 4:5
  const x = cv.getContext("2d"), P = 72, font = (w, z) => x.font = `${w} ${z}px ${F}`;
  const fit = (t, w) => { if (x.measureText(t).width <= w) return t; while (t.length > 1 && x.measureText(t + "…").width > w) t = t.slice(0, -1); return t + "…"; };
  const plain = t => String(t).replace(/\u2060/g, "");
  x.fillStyle = "#F5F6F8"; x.fillRect(0, 0, W, H); x.fillStyle = "#fff"; rr(x, 32, 32, W - 64, H - 64, 40); x.fill();
  let y = 104; cardLogo(x, P, y, font);
  font(500, 24); x.fillStyle = "#666D76"; x.textAlign = "right"; x.fillText(`${+day.slice(5, 7)}월 ${+day.slice(8)}일 새로 신고된 거래`, W - P, y); x.textAlign = "left";
  y = 236; font(800, 64); x.fillStyle = "#22252A"; const t1 = fit(title, 560); x.fillText(t1, P, y);
  const sx = P + x.measureText(t1).width + 24; cardStamp(x, sx, y - 22, "신고가", font);
  font(800, 64); x.fillStyle = "#E5383B"; x.textAlign = "right"; x.fillText(`${L.length}건`, W - P, y); x.textAlign = "left";
  font(500, 26); x.fillStyle = "#666D76"; x.fillText("같은 평형의 이전 최고가(최근 3년)를 넘은 거래", P, y + 50);
  y += 92; x.strokeStyle = "#22252A"; x.lineWidth = 3; x.beginPath(); x.moveTo(P, y); x.lineTo(W - P, y); x.stroke();
  y += 62;
  rows.forEach((t, i) => {
    const d = String(t.dt), p = t.pv ? (t.v / t.pv - 1) * 100 : null;
    font(700, 32); x.fillStyle = "#22252A"; x.fillText(fit(cleanN(t.n), 560), P, y);
    font(500, 23); x.fillStyle = "#666D76";
    x.fillText(fit(`${showReg ? (byCode[t.g]?.name || "") + " · " : ""}${plain(sqp(typeOf(t.a)))} · ${t.f}층 · ${+d.slice(4, 6)}월 ${+d.slice(6)}일 계약`, 600), P, y + 36);
    x.textAlign = "right"; font(800, 34); x.fillStyle = "#22252A"; x.fillText(won(t.v), W - P, y + 2);
    if (p != null) { font(500, 23); x.fillStyle = "#666D76"; const rs = ` · 이전 ${won(t.pv)}`; x.fillText(rs, W - P, y + 36);
      font(800, 25); x.fillStyle = "#E5383B"; x.fillText(`+${p.toFixed(1)}%`, W - P - (font(500, 23), x.measureText(rs).width), y + 36); }
    x.textAlign = "left";
    if (i < rows.length - 1) { x.strokeStyle = "#EEF0F2"; x.lineWidth = 2; x.beginPath(); x.moveTo(P, y + 62); x.lineTo(W - P, y + 62); x.stroke(); }
    y += RH; });
  if (L.length > N) { font(700, 26); x.fillStyle = "#5B616B"; x.fillText(`외 ${L.length - N}건 · 전체는 집도장에서`, P, y + 4); }
  x.strokeStyle = "#EEF0F2"; x.lineWidth = 2; x.beginPath(); x.moveTo(P, H - 124); x.lineTo(W - P, H - 124); x.stroke();
  font(500, 24); x.fillStyle = "#666D76"; x.fillText("국토교통부 실거래가 · % = 같은 평형 이전 최고가 대비", P, H - 76);
  font(700, 26); x.fillStyle = "#22252A"; x.textAlign = "right"; x.fillText("jipdojang.pages.dev", W - P, H - 76); x.textAlign = "left";
  return new Promise(res => cv.toBlob(res, "image/png"));
}

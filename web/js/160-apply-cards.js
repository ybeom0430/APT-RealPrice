/* 청약 결과 공유 카드: 지금 고른 기간·결과의 공고를 끝난 순으로 (한 장에 7곳) — 결과 꼬리표 + 1순위 경쟁률 */
async function makeResultCard(L, title, per, k) {
  try { await document.fonts.ready; } catch (e) {}
  const F = '"Pretendard Variable",Pretendard,"Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  const N = L.length > 7 ? 6 : 7, rows = L.slice(0, N), RH = 116;
  const W = 1080, H = Math.min(1350, Math.max(1080, 600 + Math.max(rows.length, 1) * RH)), cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const x = cv.getContext("2d"), P = 72, font = (w, z) => x.font = `${w} ${z}px ${F}`;
  const fit = (t, w) => { if (x.measureText(t).width <= w) return t; while (t.length > 1 && x.measureText(t + "…").width > w) t = t.slice(0, -1); return t + "…"; };
  const TC = { 1: ["#E7F5EC", "#137a3e"], R: ["#EEF6F7", "#0A6A73"], P: ["#FFF4E0", "#A35D00"], U: ["#FDECEC", "#E5383B"] };
  x.fillStyle = "#F5F6F8"; x.fillRect(0, 0, W, H); x.fillStyle = "#fff"; rr(x, 32, 32, W - 64, H - 64, 40); x.fill();
  let y = 104; cardLogo(x, P, y, font);
  font(500, 24); x.fillStyle = "#666D76"; x.textAlign = "right"; x.fillText(`최근 ${per === 12 ? "1년" : per + "개월"} · ${md2(TODAY)} 기준`, W - P, y); x.textAlign = "left";
  y = 236; font(800, 64); x.fillStyle = "#22252A"; x.fillText(fit(`${title} 청약 결과`, 700), P, y);
  font(800, 64); x.fillStyle = "#0A6A73"; x.textAlign = "right"; x.fillText(`${L.length}곳`, W - P, y); x.textAlign = "left";
  font(500, 26); x.fillStyle = "#666D76"; x.fillText(k ? `${RES[k][0]}만` : "1순위 경쟁률 = 1순위 접수 ÷ 일반공급 세대", P, y + 50);
  y += 92; x.strokeStyle = "#22252A"; x.lineWidth = 3; x.beginPath(); x.moveTo(P, y); x.lineTo(W - P, y); x.stroke(); y += 64;
  if (!rows.length) { font(600, 30); x.fillStyle = "#666D76"; x.fillText("해당하는 청약 결과가 없어요", P, y + 10); }
  rows.forEach(({ x: a, r }, i) => {
    const [bg, fg] = TC[r.k], tag = RES[r.k][0]; font(800, 22); const tw = x.measureText(tag).width + 24;
    x.fillStyle = bg; rr(x, P, y - 34, tw, 36, 9); x.fill(); x.fillStyle = fg; x.fillText(tag, P + 12, y - 9);
    font(500, 22); x.fillStyle = "#666D76"; const reg = byCode[a.g]; x.fillText(fit(`${reg ? reg.name : a.sido || ""} · 접수 ${md2(a.re || a.rb)} · 일반 ${r.g.toLocaleString()}세대`, 520), P + tw + 14, y - 9);
    font(700, 30); x.fillStyle = "#22252A"; x.fillText(fit(a.n.replace(/행정중심복합도시\s*/, "").replace(/생활권\s*/, ""), 680), P, y + 32);
    x.textAlign = "right"; font(800, 44); x.fillStyle = r.cr < 1 ? "#E5383B" : r.cr >= 10 ? "#137a3e" : "#0A6A73";
    x.fillText(`${r.cr >= 100 ? Math.round(r.cr) : r.cr.toFixed(r.cr >= 10 ? 1 : 2)} : 1`, W - P, y + 20); x.textAlign = "left";
    if (i < rows.length - 1) { x.strokeStyle = "#EEF0F2"; x.lineWidth = 2; x.beginPath(); x.moveTo(P, y + 62); x.lineTo(W - P, y + 62); x.stroke(); }
    y += RH; });
  if (L.length > N) { font(700, 26); x.fillStyle = "#5B616B"; x.fillText(`외 ${L.length - N}곳 · 전체는 집도장 청약 결과에서`, P, y - 10); }
  x.strokeStyle = "#EEF0F2"; x.lineWidth = 2; x.beginPath(); x.moveTo(P, H - 124); x.lineTo(W - P, H - 124); x.stroke();
  font(500, 22); x.fillStyle = "#666D76"; x.fillText("한국부동산원 청약홈 접수 결과 · 계약률과는 달라요", P, H - 76);
  font(700, 26); x.fillStyle = "#22252A"; x.textAlign = "right"; x.fillText("jipdojang.pages.dev", W - P, H - 76); x.textAlign = "left";
  return new Promise(res => cv.toBlob(res, "image/png"));
}
/* 청약 화면 공유 카드: 고른 지역의 앞으로 2주(오늘~13일 뒤) 접수 일정 — 접수 시작 순, 한 장에 7곳 */
async function makeApplyCard(sub, title) {
  try { await document.fonts.ready; } catch (e) {}
  const end = addDay(TODAY, 13), st = x => x.sp || x.rb;
  const L = groupRows(sub).filter(x => st(x) && (x.re || st(x)) >= TODAY && st(x) <= end).sort((a, b) => st(a).localeCompare(st(b)) || (b.hh || 0) - (a.hh || 0));
  const N = L.length > 7 ? 6 : 7, rows = L.slice(0, N), RH = 116;
  const F = '"Pretendard Variable",Pretendard,"Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  const W = 1080, H = Math.min(1350, Math.max(1080, 600 + Math.max(rows.length, 1) * RH)), cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const x = cv.getContext("2d"), P = 72, font = (w, z) => x.font = `${w} ${z}px ${F}`;
  const fit = (t, w) => { if (x.measureText(t).width <= w) return t; while (t.length > 1 && x.measureText(t + "…").width > w) t = t.slice(0, -1); return t + "…"; };
  const dw = d => "일월화수목금토"[new Date(d + "T00:00:00Z").getUTCDay()];
  x.fillStyle = "#F5F6F8"; x.fillRect(0, 0, W, H); x.fillStyle = "#fff"; rr(x, 32, 32, W - 64, H - 64, 40); x.fill();
  let y = 104; cardLogo(x, P, y, font);
  font(500, 24); x.fillStyle = "#666D76"; x.textAlign = "right"; x.fillText(`${md2(TODAY)}(${dw(TODAY)}) ~ ${md2(end)}(${dw(end)})`, W - P, y); x.textAlign = "left";
  y = 236; font(800, 64); x.fillStyle = "#22252A"; const t1 = fit(`${title} 청약 일정`, 700); x.fillText(t1, P, y);
  font(800, 64); x.fillStyle = "#0A6A73"; x.textAlign = "right"; x.fillText(`${L.length}곳`, W - P, y); x.textAlign = "left";
  font(500, 26); x.fillStyle = "#666D76"; x.fillText("앞으로 2주 안에 접수하는 곳 · 접수 시작 순", P, y + 50);
  y += 92; x.strokeStyle = "#22252A"; x.lineWidth = 3; x.beginPath(); x.moveTo(P, y); x.lineTo(W - P, y); x.stroke(); y += 64;
  if (!rows.length) { font(600, 30); x.fillStyle = "#666D76"; x.fillText("앞으로 2주 안에 접수하는 곳이 없어요", P, y + 10); }
  rows.forEach((t, i) => {
    const a = st(t), b = t.re || a, on = a <= TODAY;
    // 왼쪽: 접수 날짜 상자
    x.fillStyle = on ? "#FDF1F0" : "#EEF6F7"; rr(x, P, y - 40, 124, 84, 14); x.fill();
    x.textAlign = "center"; font(800, on ? 30 : 27); x.fillStyle = on ? SEAL : "#0A6A73"; x.fillText(on ? "접수 중" : `${md2(a)}(${dw(a)})`, P + 62, y + 2);
    font(600, 20); x.fillStyle = "#666D76"; x.fillText(on ? `~${md2(b)}(${dw(b)})` : a !== b ? `~${md2(b)}(${dw(b)})` : "하루만", P + 62, y + 30); x.textAlign = "left";
    const L0 = P + 148, reg = byCode[t.g];
    font(700, 30); x.fillStyle = "#22252A"; x.fillText(fit(t.n, 500), L0, y - 2);
    font(500, 23); x.fillStyle = "#666D76";
    x.fillText(fit(`${reg ? reg.name : t.sido || ""} · ${t.ch === "민간참여" ? "공공" : t.ch}${t.hh ? ` · ${(+t.hh).toLocaleString()}세대` : ""}`, 520), L0, y + 32);
    x.textAlign = "right"; const pr = priceRange(t.m || []); font(800, 31); x.fillStyle = "#22252A"; x.fillText(pr || "분양가 공고 확인", W - P, y - 2);
    const d = t.nv && t.st !== "분양 완료" ? nvPct(t) : null;
    if (d != null) { font(700, 23); x.fillStyle = Math.abs(d) < 3 ? "#5B616B" : d < 0 ? "#2B6BE6" : "#E5383B";
      x.fillText(`주변 새 아파트보다 ${Math.abs(d) < 3 ? "비슷" : `${Math.abs(d).toFixed(0)}% ${d < 0 ? "낮음" : "높음"}`}`, W - P, y + 32); }
    x.textAlign = "left";
    if (i < rows.length - 1) { x.strokeStyle = "#EEF0F2"; x.lineWidth = 2; x.beginPath(); x.moveTo(P, y + 62); x.lineTo(W - P, y + 62); x.stroke(); }
    y += RH; });
  if (L.length > N) { font(700, 26); x.fillStyle = "#5B616B"; x.fillText(`외 ${L.length - N}곳 · 전체 달력은 집도장에서`, P, y - 10); }
  x.strokeStyle = "#EEF0F2"; x.lineWidth = 2; x.beginPath(); x.moveTo(P, H - 124); x.lineTo(W - P, H - 124); x.stroke();
  font(500, 22); x.fillStyle = "#666D76"; x.fillText("청약홈·LH 공고 · 분양가는 주택형별 최고가 · 자격·일정은 공고문 확인", P, H - 76);
  font(700, 26); x.fillStyle = "#22252A"; x.textAlign = "right"; x.fillText("jipdojang.pages.dev", W - P, H - 76); x.textAlign = "left";
  return new Promise(res => cv.toBlob(res, "image/png"));
}

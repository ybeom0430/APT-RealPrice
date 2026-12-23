/* 동네 리포트 공유 카드 (시·군·구·동 화면): 최근 30일 계약 거래 수·신고가, 84㎡ 중간값·1년 변동·전세가율, 가장 크게 뛴 신고가·가장 비싼 거래 */
async function makeTownCard(o) {
  try { await document.fonts.ready; } catch (e) {}
  const F = '"Pretendard Variable",Pretendard,"Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  const W = 1080, H = 1350, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const x = cv.getContext("2d"), P = 72, font = (w, z) => x.font = `${w} ${z}px ${F}`;
  const fit = (t, w) => { if (x.measureText(t).width <= w) return t; while (t.length > 1 && x.measureText(t + "…").width > w) t = t.slice(0, -1); return t + "…"; };
  const line = yy => { x.strokeStyle = "#EEF0F2"; x.lineWidth = 2; x.beginPath(); x.moveTo(P, yy); x.lineTo(W - P, yy); x.stroke(); };
  x.fillStyle = "#F5F6F8"; x.fillRect(0, 0, W, H); x.fillStyle = "#fff"; rr(x, 32, 32, W - 64, H - 64, 40); x.fill();
  let y = 104; cardLogo(x, P, y, font);
  font(500, 24); x.fillStyle = "#666D76"; x.textAlign = "right"; x.fillText(`${ymd(meta.asof)} 계약분까지`, W - P, y); x.textAlign = "left";
  y = 226; font(800, 60); x.fillStyle = "#22252A"; x.fillText(fit(`${o.name} 동네 리포트`, IN_W(x)), P, y);
  y += 54; font(500, 30); x.fillStyle = "#5B616B"; x.fillText("최근 30일, ", P, y); let w0 = x.measureText("최근 30일, ").width;
  font(800, 30); x.fillStyle = "#0A6A73"; x.fillText(`${o.n30.toLocaleString()}건`, P + w0, y); w0 += x.measureText(`${o.n30.toLocaleString()}건`).width;
  font(500, 30); x.fillStyle = "#5B616B"; x.fillText(" 거래 중 신고가 ", P + w0, y); w0 += x.measureText(" 거래 중 신고가 ").width;
  font(800, 30); x.fillStyle = "#E5383B"; x.fillText(`${o.hi.length}건`, P + w0, y);
  // 지표 3칸
  y += 40; const bw = (W - P * 2 - 32) / 3, bh = 124;
  const box = (i, lab, val, col) => { const bx = P + i * (bw + 16); x.fillStyle = "#F5F6F8"; rr(x, bx, y, bw, bh, 22); x.fill();
    font(600, 24); x.fillStyle = "#666D76"; x.fillText(lab, bx + 24, y + 44); font(800, 40); x.fillStyle = col || "#22252A"; x.fillText(val, bx + 24, y + 98); };
  box(0, "84㎡ 중간값", o.m84 ? wonS(o.m84) : "-");
  box(1, "1년 변동", o.g == null ? "-" : `${o.g > 0 ? "▲" : o.g < 0 ? "▼" : ""}${Math.abs(o.g).toFixed(1)}%`, o.g > 0 ? "#E5383B" : o.g < 0 ? "#2B6BE6" : null);
  box(2, "전세가율", o.jr ? `${o.jr}%` : "-"); y += bh;
  // 목록 두 개
  const list = (title, L, sub, right, rsub) => { y += 76; font(800, 30); x.fillStyle = "#22252A"; x.fillText(title, P, y); y += 18;
    if (!L.length) { y += 52; font(500, 26); x.fillStyle = "#666D76"; x.fillText("최근 30일엔 없어요", P, y); y += 10; return; }
    L.slice(0, 3).forEach((it, i) => { y += i ? 92 : 60; font(800, 26); x.fillStyle = "#B4B9C0"; x.fillText(String(i + 1), P, y);
      font(700, 30); x.fillStyle = "#22252A"; x.fillText(fit(cleanN(it[0].n), 520), P + 40, y - 6); font(500, 22); x.fillStyle = "#666D76"; x.fillText(fit(sub(it), 560), P + 40, y + 26);
      x.textAlign = "right"; font(800, 32); x.fillStyle = "#22252A"; x.fillText(right(it), W - P, y - 4); const rs = rsub(it); if (rs) { font(700, 22); x.fillStyle = rs[1]; x.fillText(rs[0], W - P, y + 26); } x.textAlign = "left";
      if (i < Math.min(3, L.length) - 1) line(y + 48); }); y += 10; };
  const sub = ([c, r]) => `${c.d || ""} · ${plainT(sqp(typeOf(r[1])))} · ${r[2]}층 · ${+String(r[0]).slice(4, 6)}.${+String(r[0]).slice(6)} 계약`;
  list("가장 크게 뛴 신고가", o.hi, sub, ([, r]) => won(r[3]), ([, r, p]) => [`이전 최고보다 ▲${((r[3] / p[3] - 1) * 100).toFixed(1)}%`, "#E5383B"]);
  list("가장 비싼 거래", o.top, sub, ([, r]) => won(r[3]), () => null);
  line(H - 124); font(500, 22); x.fillStyle = "#666D76"; x.fillText(`국토교통부 실거래가 · 계약일 기준${o.apN ? ` · 분양·입주 예정 ${o.apN}곳` : ""}`, P, H - 76);
  font(700, 26); x.fillStyle = "#22252A"; x.textAlign = "right"; x.fillText("jipdojang.pages.dev", W - P, H - 76); x.textAlign = "left";
  return new Promise(res => cv.toBlob(res, "image/png"));
}
const IN_W = () => 1080 - 72 * 2, plainT = t => String(t).replace(/\u2060/g, "");
/* 미분양 (통계청 KOSIS · 국토교통부 미분양주택현황, 월 1회·한두 달 늦게 발표). 구가 있는 시는 시 전체 숫자(w) */
function unsoldOf(reg) {
  const u = reg && reg.us, M = meta.usm; if (!u || !M || !u.s.length) return null;
  const i = u.s.length - 1, now = u.s[i]; if (now == null) return null;
  const ym = M[i], lab = u.w ? `${u.n} 전체` : (reg.name);
  return { now, prev: u.s[i - 1], yago: u.s[0] !== undefined && i >= 12 ? u.s[i - 12] : null, s: u.s, M, lab, when: `${ym.slice(0, 4)}년 ${+ym.slice(4)}월` };
}
function unsoldBars(reg) {
  const u = unsoldOf(reg); if (!u) return "";
  const mx = Math.max(1, ...u.s.filter(v => v != null)), dd = (a, b) => b == null ? "" : a === b ? "그대로" : `${a > b ? "▲" : "▼"} ${Math.abs(a - b).toLocaleString()}호`;
  return `<div class="sup us"><p class="sup-h">미분양 주택 <b class="num">${u.now.toLocaleString()}호</b> <small>${esc(u.lab)} · ${u.when} 기준</small></p>
    <div class="us-b" aria-hidden="true">${u.s.map((v, j) => `<i title="${u.M[j].slice(0, 4)}.${u.M[j].slice(4)} ${v == null ? "-" : v.toLocaleString() + "호"}"><b style="height:${v ? Math.max(4, v / mx * 100).toFixed(0) : 0}%"></b></i>`).join("")}</div>
    <p class="us-d">${u.prev != null ? `<span>지난달보다 <b class="${u.now > u.prev ? "up" : u.now < u.prev ? "dn" : ""}">${dd(u.now, u.prev)}</b></span>` : ""}${u.yago != null ? `<span>1년 전보다 <b class="${u.now > u.yago ? "up" : u.now < u.yago ? "dn" : ""}">${dd(u.now, u.yago)}</b></span>` : ""}</p>
    <p class="sub fn f6">국토교통부 월별 통계${reg.us.w ? ", 구가 아닌 시 전체 기준" : ""}</p></div>`;
}
/* 앞으로 입주 물량 (지역 화면): 청약홈 모집공고의 입주 예정 연도별 공급 세대(일반분양). 무순위·임대 재공고는 같은 집이라 빼고, 같은 단지 공고는 한 번만 */
function supplyBars(ap, code, dong) {
  const seen = new Set(), by = {};
  ap.filter(x => x.g === code && x.mv && x.mv >= YM && !x.rm && !x.rent && x.ch !== "무순위" && (!dong || (x.a || "").includes(dong))).forEach(x => {
    const k = (x.grp || x.n.replace(/\(.*$/, "")).replace(/\s+/g, ""); if (seen.has(k)) return; seen.add(k);
    const y = x.mv.slice(0, 4); by[y] = (by[y] || 0) + (x.hh || 0); });
  const Y = Object.keys(by).sort(); if (!Y.length) return "";
  const mx = Math.max(...Y.map(y => by[y]));
  return `<div class="sup"><p class="sup-h">앞으로 입주 물량 <small>청약홈 모집공고의 공급 세대</small></p>
    ${Y.map(y => `<div class="sup-r"><span>${y}년</span><i><b style="width:${Math.max(3, by[y] / mx * 100).toFixed(1)}%"></b></i><span class="num">${by[y].toLocaleString()}세대</span></div>`).join("")}
    <p class="sub fn f6">재건축·재개발 조합원 몫과 청약홈에 없는 공고(LH 일부 등)는 빠져 있어 실제는 더 많을 수 있음</p></div>`;
}

/* 공유 카드: 단지 요약을 이미지(1080×1350)로 만들어 카톡 등으로 보낸다 */
let shareState = null;
function wrapText(ctx, text, maxW) {
  const words = text.split(" "), lines = []; let cur = "";
  for (const w of words) {
    const t = cur ? cur + " " + w : w;
    if (ctx.measureText(t).width <= maxW) { cur = t; continue; }
    if (cur) lines.push(cur);
    cur = w;
    while (ctx.measureText(cur).width > maxW) { let i = cur.length; while (i > 1 && ctx.measureText(cur.slice(0, i)).width > maxW) i--; lines.push(cur.slice(0, i)); cur = cur.slice(i); }
  }
  if (cur) lines.push(cur);
  return lines;
}
/* 공유 이미지 공통: 사이트 로고(붉은 인주 도장 '집')와 '신고가' 도장 — 화면과 같은 모양 */
const SEAL = "#D63A2F";
function cardLogo(x, P, y, font) {
  x.save(); x.translate(P + 26, y - 10); x.rotate(-6 * Math.PI / 180);
  x.fillStyle = SEAL; rr(x, -26, -26, 52, 52, 12); x.fill();
  x.strokeStyle = "rgba(255,255,255,.85)"; x.lineWidth = 2.5; rr(x, -21, -21, 42, 42, 9); x.stroke();
  font(800, 28); x.fillStyle = "#fff"; x.textAlign = "center"; x.fillText("집", 0, 10); x.restore();
  x.textAlign = "left"; font(800, 34); x.fillStyle = "#22252A"; x.fillText("집도장", P + 66, y + 1);
}
function cardStamp(x, cx, cy, t, font) {  // '신고가' 도장: 붉은 테두리 + 살짝 기울임
  x.save(); font(800, 30); const w = x.measureText(t).width + 32, h = 50;
  x.translate(cx + w / 2, cy); x.rotate(-6 * Math.PI / 180);
  x.fillStyle = "#FDF1F0"; rr(x, -w / 2, -h / 2, w, h, 9); x.fill(); x.strokeStyle = SEAL; x.lineWidth = 3.5; rr(x, -w / 2, -h / 2, w, h, 9); x.stroke();
  x.fillStyle = SEAL; x.textAlign = "center"; x.fillText(t, 0, 11); x.restore(); x.textAlign = "left";
}
const cardDay = () => { const k = DAYS ? Object.keys(DAYS).sort().pop() : ""; return k ? `${+k.slice(5, 7)}.${+k.slice(8)} 업데이트 · ` : ""; };
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
async function makeCard(st, pick) {
  try { await document.fonts.ready; } catch (e) {}
  const F = '"Pretendard Variable",Pretendard,"Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  const W = 1080, H = 1350, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const x = cv.getContext("2d"), P = 72, IN = W - P * 2;
  const font = (w, z) => x.font = `${w} ${z}px ${F}`;
  // 카드의 주인공 거래: 고른 거래(신고가 목록에서 공유) 또는 최근 거래. 그 거래 이전 같은 평형 최고가를 넘었으면 신고가
  const L = pick || st.last, before = st.ok.filter(r => r[0] < L[0] || (r[0] === L[0] && r !== L && r[3] < L[3]));
  const pvR = before.reduce((a, r) => !a || r[3] > a[3] ? r : a, null), isHigh = !!pvR && L[3] > pvR[3];
  const n3 = st.ok.filter(r => r[0] > shiftM(L[0], -3) && r[0] <= L[0]).length;
  x.fillStyle = "#F5F6F8"; x.fillRect(0, 0, W, H);
  x.fillStyle = "#fff"; rr(x, 32, 32, W - 64, H - 64, 40); x.fill();
  // 머리: 로고
  let y = 104;
  cardLogo(x, P, y, font);
  font(600, 26); x.fillStyle = "#666D76"; x.textAlign = "right"; x.fillText("아파트 실거래가 리포트", W - P, y); x.textAlign = "left";
  // 단지명
  y += 92; font(800, 60); x.fillStyle = "#22252A";
  const nameL = wrapText(x, st.c.n, IN).slice(0, 2); nameL.forEach((l, i) => x.fillText(l, P, y + i * 72)); y += (nameL.length - 1) * 72;
  y += 52; font(600, 30); x.fillStyle = "#5B616B";
  const facts = [`${st.reg.sido} ${regLabel(st.reg.code) || st.reg.name} ${st.c.d}`, st.c.hh ? `${st.c.hh.toLocaleString()}세대` : "", st.c.y ? `${st.c.y}년 준공` : ""].filter(Boolean).join("  ·  ");
  x.fillText(facts, P, y);
  // 가격
  y += 76; font(700, 30);
  const chipT = `전용 ${st.sub ? st.sub.toFixed(2) : st.type}㎡ · ${pyeong(st.type)}평형`; const cw = x.measureText(chipT).width + 40;
  x.fillStyle = "#22252A"; rr(x, P, y - 36, cw, 52, 26); x.fill(); x.fillStyle = "#fff"; x.fillText(chipT, P + 20, y);
  font(600, 30); x.fillStyle = "#666D76"; x.fillText(pick ? "실거래" : "최근 실거래", P + cw + 18, y);
  y += 120; font(800, 116); x.fillStyle = "#22252A"; x.fillText(won(L[3]), P - 4, y);
  if (isHigh) cardStamp(x, P + x.measureText(won(L[3])).width + 26, y - 50, "신고가", font);
  y += 54; font(500, 30); x.fillStyle = "#666D76"; const dl = `${ymd(L[0])} 계약 · ${L[2]}층 · ${L[5] ? "직거래" : "중개거래"}`; x.fillText(dl, P, y);
  if (st.vsSale != null && !pick) { const dw = x.measureText(dl + "    ").width; font(700, 30); x.fillStyle = st.vsSale > 0 ? "#E5383B" : "#2B6BE6";
    x.fillText(`분양가 ${wonS(st.ahE[2])} 대비 ${st.vsSale > 0 ? "▲" : "▼"}${Math.abs(st.vsSale).toFixed(1)}%`, P + dw, y); }
  if (isHigh) { y += 50; font(800, 32); x.fillStyle = "#E5383B"; const up = `이전 최고보다 ▲${won(L[3] - pvR[3])}`; x.fillText(up, P, y);
    const uw = x.measureText(up).width; font(500, 28); x.fillStyle = "#666D76"; x.fillText(`이전 ${won(pvR[3])} · ${String(pvR[0]).slice(2, 4)}.${String(pvR[0]).slice(4, 6)} 계약`, P + uw + 22, y);
    if (L[5]) { y += 40; font(500, 24); x.fillStyle = "#666D76"; x.fillText("직거래는 가족 간 거래 등일 수 있어 시세로 보기 전에 확인이 필요해요", P, y); } }
  // 지표 3칸
  y += 44; const bw = (IN - 32) / 3, bh = 124;
  const box = (i, lbl, val, col) => { const bx = P + i * (bw + 16); x.fillStyle = "#F5F6F8"; rr(x, bx, y, bw, bh, 22); x.fill();
    font(600, 26); x.fillStyle = "#666D76"; x.fillText(lbl, bx + 24, y + 46); font(800, 42); x.fillStyle = col; x.fillText(val, bx + 24, y + 100); };
  const sg = v => v == null ? "-" : `${v > 0.05 ? "▲" : v < -0.05 ? "▼" : ""}${Math.abs(v).toFixed(1)}%`, cg = v => v == null || Math.abs(v) < 0.05 ? "#22252A" : v > 0 ? "#E5383B" : "#2B6BE6";
  box(0, "1년 전보다", sg(st.g), cg(st.g));
  const isTop = st.offHigh != null && st.offHigh > -0.05;
  if (isHigh || pick) box(1, "최근 3개월 거래", `${n3}건`, "#22252A");
  else box(1, "3년 최고가 대비", isTop ? "최고가" : sg(st.offHigh), isTop ? "#E5383B" : cg(st.offHigh));
  box(2, st.jr ? "전세가율" : "평당가", st.jr ? `${st.jr}%` : +st.type ? ppaS(ppaOf(st.last[3], +st.type)) : "-", "#22252A");
  // 그래프 (3년 월 중간값)
  y += bh + 40; const gh = pick ? (isHigh && L[5] ? 290 : 330) : isHigh ? 200 : 220, gx0 = P + 70, gx1 = W - P - 8, gy0 = y + 10, gy1 = y + gh;
  const start = shiftM(meta.asof, -36), X0 = ymI(start), X1 = ymI(meta.asof), toX = n => gx0 + (ymI(n) - X0) / (X1 - X0) * (gx1 - gx0);
  const byM = (rows) => { const b = {}; rows.forEach(r => { if (r[0] < start) return; const k = Math.floor(r[0] / 100); (b[k] = b[k] || []).push(r[3]); }); return Object.keys(b).sort().map(k => [+k * 100 + 15, md(b[k])]); };
  const sl = byM(st.ok), jl = byM(st.js), vals = sl.concat(jl).map(p => p[1]).concat(st.ok.filter(r => r[0] >= start).map(r => r[3]));
  if (vals.length) {
    const vmin = Math.min(...vals), vmax = Math.max(...vals), stp = niceStep((vmax - vmin) / 3 || 1000), lo = Math.max(0, Math.floor(vmin / stp) * stp - stp), hi = Math.floor(vmax / stp) * stp + stp;
    const toY = v => gy0 + (1 - (v - lo) / (hi - lo)) * (gy1 - gy0);
    font(500, 22); x.textAlign = "right";
    for (let v = lo; v <= hi + 1; v += stp) { x.strokeStyle = "#EEF0F2"; x.lineWidth = 2; x.beginPath(); x.moveTo(gx0, toY(v)); x.lineTo(gx1, toY(v)); x.stroke(); x.fillStyle = "#666D76"; x.fillText(wonS(v), gx0 - 12, toY(v) + 8); }
    x.textAlign = "center";
    for (let yy = Math.floor(start / 10000) + 1; yy <= Math.floor(meta.asof / 10000); yy++) { const xx = toX(yy * 10000 + 101); x.fillStyle = "#666D76"; x.fillText(String(yy), xx, gy1 + 34); }
    x.textAlign = "left";
    // 매매와 전세 사이(갭)를 옅게 칠하고 오른쪽 끝에 갭 금액
    if (sl.length >= 6 && jl.length >= 6) { const a0 = Math.max(sl[0][0], jl[0][0]), a1 = Math.min(sl[sl.length - 1][0], jl[jl.length - 1][0]);
      const S = sl.filter(p => p[0] >= a0 && p[0] <= a1), J = jl.filter(p => p[0] >= a0 && p[0] <= a1);
      if (S.length > 1 && J.length > 1) { x.fillStyle = "rgba(208,138,30,.12)"; x.beginPath(); S.forEach((p, i) => i ? x.lineTo(toX(p[0]), toY(p[1])) : x.moveTo(toX(p[0]), toY(p[1]))); J.slice().reverse().forEach(p => x.lineTo(toX(p[0]), toY(p[1]))); x.closePath(); x.fill(); } }
    st.ok.filter(r => r[0] >= start).forEach(r => { x.fillStyle = "rgba(14,124,134,.22)"; x.beginPath(); x.arc(toX(r[0]), toY(r[3]), 6, 0, 7); x.fill(); });
    const line = (pts, col) => { if (pts.length < 2) return; x.strokeStyle = col; x.lineWidth = 5; x.lineJoin = "round"; x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(toX(p[0]), toY(p[1])) : x.moveTo(toX(p[0]), toY(p[1]))); x.stroke(); };
    line(jl, "#D08A1E"); line(sl, "#0A6A73");
    x.fillStyle = "#E5383B"; x.beginPath(); x.arc(toX(L[0]), toY(L[3]), 10, 0, 7); x.fill(); x.strokeStyle = "#fff"; x.lineWidth = 3; x.stroke();
    const jLast = jl.length && jl[jl.length - 1][0] >= shiftM(L[0], -6) ? jl[jl.length - 1][1] : null;  // 6개월 안 전세 중간값이 있을 때만
    if (jLast && L[3] > jLast) { const gy = (toY(L[3]) + toY(jLast)) / 2; font(800, 26); x.textAlign = "right"; x.fillStyle = "#9A6413"; x.fillText(`갭 ${wonS(L[3] - jLast)}`, toX(L[0]) - 22, gy + 9); x.textAlign = "left"; }
    font(600, 24); let lx = gx0; const leg = (t, col) => { x.fillStyle = col; rr(x, lx, gy1 + 58, 26, 8, 4); x.fill(); x.fillStyle = "#5B616B"; x.fillText(t, lx + 36, gy1 + 68); lx += x.measureText(t).width + 76; };
    leg("매매 월 중간값", "#0A6A73"); if (jl.length) leg((typeof JMODE !== "undefined" ? JMODE[jMode] : "전세") + " 월 중간값", "#D08A1E"); x.fillStyle = "#E5383B"; x.beginPath(); x.arc(lx + 8, gy1 + 62, 8, 0, 7); x.fill(); x.fillStyle = "#5B616B"; x.fillText(pick ? "이 거래" : "최근 거래", lx + 26, gy1 + 70);
  }
  // 요약 문장
  y = gy1 + 128; font(500, 30);
  const lines = pick ? [] : [...document.querySelectorAll("#brief li")].map(li => { const sp = [...li.children].map(e => e.innerText.trim()).filter(Boolean); return (sp.length > 1 ? sp.join(" ") : li.innerText).trim(); }).slice(1).filter(t => t && !t.startsWith("⚠") && !t.includes("거래는")).slice(0, 2);
  let ly = y;
  for (const t of lines) { const wl = wrapText(x, t, IN - 28); if (ly + wl.length * 44 > H - 150) break;
    x.fillStyle = "#22252A"; x.beginPath(); x.arc(P + 6, ly - 10, 5, 0, 7); x.fill();
    x.fillStyle = "#3A3F47"; wl.forEach((l, i) => x.fillText(l, P + 28, ly + i * 44)); ly += wl.length * 44 + 14; }
  // 바닥
  x.strokeStyle = "#EEF0F2"; x.lineWidth = 2; x.beginPath(); x.moveTo(P, H - 124); x.lineTo(W - P, H - 124); x.stroke();
  font(500, 24); x.fillStyle = "#666D76"; x.fillText(`국토교통부 실거래가 · ${cardDay()}${ymd(meta.asof)} 계약분까지`, P, H - 76);
  font(700, 26); x.fillStyle = "#22252A"; x.textAlign = "right"; x.fillText("jipdojang.pages.dev", W - P, H - 76); x.textAlign = "left";
  return new Promise(res => cv.toBlob(res, "image/png"));
}
async function openShare(pick) {
  if (!shareState) return;
  const st = shareState;
  shareImage(() => makeCard(st, pick), `집도장_${st.c.n}_${st.type}㎡${pick ? "_" + pick[0] : ""}.png`, st.c.n, `${st.c.n} ${st.type}㎡ 실거래가 · 집도장\n${location.origin}${location.pathname}`);
}
async function shareImage(make, fname, title, text) {  // 공유 카드 창: 이미지 만들기 → 보내기/저장/링크
  const m = document.createElement("div"); m.className = "modal";
  m.innerHTML = `<div class="box"><h3>공유 카드<button aria-label="닫기">×</button></h3><div class="msg">카드를 만드는 중…</div></div>`;
  document.body.appendChild(m);
  const close = () => m.remove(); m.onclick = e => { if (e.target === m) close(); }; $("h3 button", m).onclick = close;
  const blob = await make(), url = URL.createObjectURL(blob);
  fname = fname.replace(/[\\/:*?"<>|\s]+/g, "_");
  const file = new File([blob], fname, { type: "image/png" });
  // 휴대폰은 공유 창(카톡 선택)으로, PC는 공유 창이 윈도우 앱 목록이라 '이미지 복사 → 카톡 대화창에 붙여넣기'로
  const mobile = /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
  const canFile = mobile && !!(navigator.canShare && navigator.canShare({ files: [file] }));
  const canCopy = !mobile && !!(navigator.clipboard && window.ClipboardItem);
  const mac = /Mac/.test(navigator.platform), key = mac ? "⌘+V" : "Ctrl+V";
  $(".msg", m).outerHTML = `<img src="${url}" alt="${esc(title)} 공유 카드"><div class="acts">
    ${canFile ? `<button class="pri" data-a="share">카톡 등으로 보내기</button>` : canCopy ? `<button class="pri" data-a="copy">이미지 복사</button>` : ""}
    <button data-a="save" class="${canFile || canCopy ? "" : "tl"}">이미지 저장</button><button data-a="link">링크 복사</button></div>
    <p class="note">${canFile ? "보내기를 누르면 휴대폰의 공유 창이 열려요. 카카오톡을 고르면 이 이미지가 전송돼요."
      : canCopy ? `<b>이미지 복사</b>를 누른 뒤 카카오톡 PC 대화창에서 <b>${key}</b>로 붙여넣으면 바로 보낼 수 있어요.`
      : "이미지를 저장한 뒤 카카오톡 대화창에 끌어다 놓으면 돼요."} 링크를 함께 보내면 받는 분이 이 화면을 바로 열 수 있어요.</p>`;
  m.querySelectorAll("[data-a]").forEach(b => b.onclick = async () => {
    const a = b.dataset.a;
    if (a === "share") { try { await navigator.share({ files: [file], title, text }); } catch (e) {} }
    if (a === "copy") { try { await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]); b.textContent = `복사했어요 · 카톡에서 ${key}`; }
      catch (e) { b.textContent = "복사가 안 돼요 · 이미지 저장을 써 주세요"; } }
    if (a === "save") { const l = document.createElement("a"); l.href = url; l.download = fname; document.body.appendChild(l); l.click(); l.remove(); }
    if (a === "link") { try { await navigator.clipboard.writeText(location.href); b.textContent = "복사했어요"; } catch (e) { prompt("아래 주소를 복사하세요", location.href); } }
  });
}


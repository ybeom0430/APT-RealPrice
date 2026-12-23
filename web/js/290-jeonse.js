let jMode = "all";  // 전세 계약 구분: all 전체 · new 신규만 · ren 갱신만 (단지 화면에서 고름)
const JMODE = { all: "전세", new: "신규 전세", ren: "갱신 전세" };
const jOk = r => jMode === "all" || (jMode === "ren" ? r[5] === 2 : r[5] !== 2);  // 구분이 안 적힌 계약은 신규로 본다
const SHOW_JSAFE = false;  // 전세 안전 점검 카드 (잠시 숨김 — true 로 바꾸면 다시 보임)
/* 전세 안전 점검 (단지 화면): 보증금 ÷ 매매 기준값 → 4단계, 위험 신호 2개면 한 단계 올림.
   매매 기준 = 최근 3개월 같은 평형 정상 거래 중간값(3건 미만이면 6개월, 그래도 3건 미만이면 판단 안 함).
   집값이 내려가는 중이면 실거래가 늦게 따라오므로: 최근 두 거래가 모두 중간값보다 낮으면 그 평균을 기준으로(더 보수적으로).
   근저당·선순위 보증금은 실거래 자료로 알 수 없어 신호에 넣지 않고, 확인할 것으로 항상 안내 */
const JS_LV = [["여유", "ok"], ["보통", "mid"], ["주의", "warn"], ["위험", "bad"]];
function jeonseCheck(sales, jeon, dep, asof) {
  const c3 = shiftM(asof, -3), c6 = shiftM(asof, -6), by = (L, f) => L.filter(r => r[0] >= f).sort((a, b) => a[0] - b[0]);
  let S = by(sales, c3), mon = 3; if (S.length < 3) { S = by(sales, c6); mon = 6; }
  if (S.length < 3) return { none: true, n: S.length };
  const med = md(S.map(r => r[3])), l2 = S.slice(-2), low = l2.length === 2 && l2.every(r => r[3] < med);
  const base = low ? (l2[0][3] + l2[1][3]) / 2 : med;
  const S3 = by(sales, c3), ya = sales.filter(r => r[0] >= shiftM(asof, -15) && r[0] < shiftM(asof, -12));
  const fall = S3.length >= 3 && ya.length >= 3 ? md(S3.map(r => r[3])) / md(ya.map(r => r[3])) - 1 : null;
  const J6 = by(jeon, c6), jmax = J6.length >= 2 ? Math.max(...J6.map(r => r[3])) : null;
  const ratio = dep / base * 100, margin = (1 - dep / base) * 100;
  const lv0 = ratio <= 70 ? 0 : ratio <= 80 ? 1 : ratio <= 90 ? 2 : 3, why = [];
  if (fall != null && fall < -0.05) why.push(`이 평형 최근 3개월 매매가가 1년 전보다 ${Math.abs(fall * 100).toFixed(0)}% 낮아요`);
  if (jmax && dep > jmax) why.push(`최근 6개월 이 평형 전세 중 가장 비싼 ${won(jmax)}보다 보증금이 높아요`);
  return { ratio, margin, base, med, low, mon, n: S.length, last: S[S.length - 1], lv: Math.min(3, lv0 + (why.length ? 1 : 0)), lv0, why, jn: J6.length };
}
function mountJeonse(el, sales, jeon, type) {
  const J6 = jeon.filter(r => r[0] >= shiftM(meta.asof, -6));
  if (mountJeonse.t !== type || mountJeonse.el !== el) { mountJeonse.t = type; mountJeonse.el = el; mountJeonse.dep = mountJeonse.def = J6.length ? Math.round(md(J6.map(r => r[3])) / 100) * 100 : 0; }
  const parse = v => { const n = parseFloat(String(v).replace(/[^\d.]/g, "")); return !n ? 0 : n < 100 ? Math.round(n * 10000) : Math.round(n); };
  const show_ = () => {
    const dep = mountJeonse.dep, R = dep ? jeonseCheck(sales, jeon, dep, meta.asof) : null;
    const res = !dep ? `<p class="sub" style="margin:8px 0 0">보증금을 넣으면 바로 계산해요.</p>`
      : R.none ? `<div class="js-r"><p><b>이 평형은 최근 6개월 매매가 ${R.n}건뿐이라 판단하기 어려워요.</b> 거래가 적을 땐 숫자 하나에 결과가 크게 흔들려서 신호를 켜지 않았어요.</p></div>`
      : (() => { const [nm, cl] = JS_LV[R.lv], m = R.margin, ls = String(R.last[0]);
        const line = m < 3 ? "보증금이 매매 기준값과 거의 같거나 더 높아요. 집을 팔아도 보증금을 다 돌려받지 못할 수 있어요."
          : R.lv0 === 0 && !R.why.length ? `집값이 ${m.toFixed(0)}% 넘게 떨어져야 보증금에 닿아요.`
          : R.lv0 === 1 && !R.why.length ? `집값이 ${m.toFixed(0)}% 떨어지면 보증금과 같아져요. 아파트에서 흔한 수준이에요.`
          : `집값이 ${Math.max(0, m).toFixed(0)}% 떨어지면 보증금보다 낮아질 수 있어요.`;
        return `<div class="js-r ${cl}"><span class="js-lv">${nm}</span><div><p class="js-1">매매가의 <b class="num">${R.ratio.toFixed(0)}%</b> · ${line}</p>
          ${R.why.length ? `<ul class="js-why">${R.why.map(w => `<li>${w} → 한 단계 올려 봤어요</li>`).join("")}</ul>` : ""}
          <p class="js-b">매매 기준 ${won(Math.round(R.base))} = ${R.low ? `최근 두 거래가 ${R.mon}개월 중간값(${won(Math.round(R.med))})보다 낮아 두 거래 평균` : `최근 ${R.mon}개월 ${type}㎡ ${R.n}건 중간값`} · 마지막 거래 ${+ls.slice(4, 6)}.${+ls.slice(6)}</p></div></div>`; })();
    el.innerHTML = `<div class="card-h"><h2>전세 안전 점검</h2><span class="sub m0">${type}㎡ · 실거래 기준</span></div>
      <label class="js-in"><span>보증금</span><input id="jsdep" inputmode="decimal" value="${dep ? (dep / 10000).toFixed(2).replace(/0+$/, "").replace(/\.$/, "") : ""}" placeholder="예: 3.2" aria-label="보증금(억 원)"><span>억 원</span><small>${J6.length && dep === mountJeonse.def ? `최근 6개월 이 평형 전세 중간값으로 채워 뒀어요. 계약할 보증금으로 바꿔 보세요` : ""}</small></label>
      ${res}
      <details class="js-ck"><summary>계약 전에 꼭 확인할 것</summary><ul>
        <li><b>등기부등본</b>: 근저당·가압류처럼 먼저 잡힌 빚이 있는지. 이건 실거래 자료로 알 수 없어서 위 신호에 들어 있지 않아요. <a href="https://www.iros.go.kr" target="_blank" rel="noopener">인터넷등기소 ↗</a></li>
        <li><b>전세보증금 반환보증</b>: 이 집이 가입 가능한지 계약 전에 확인. <a href="https://www.khug.or.kr" target="_blank" rel="noopener">주택도시보증공사 ↗</a></li>
        <li><b>전입신고·확정일자</b>: 잔금 날 바로. <a href="https://www.gov.kr" target="_blank" rel="noopener">정부24 ↗</a></li>
        <li><b>집주인의 밀린 세금</b>: 국세·지방세 체납이 있으면 보증금보다 먼저 가져갈 수 있어요.</li>
      </ul><p class="sub" style="margin:6px 0 0">기준: 70% 이하 여유 · 70~80% 보통 · 80~90% 주의 · 90% 초과 위험. 집값이 내려가는 중이거나 보증금이 최근 전세보다 높으면 한 단계 올려요. 참고용 계산이라 계약 판단은 공인중개사와 함께 해 주세요.</p></details>`;
    const inp = el.querySelector("#jsdep");
    inp.onchange = () => { mountJeonse.dep = parse(inp.value); show_(); };
    inp.onkeydown = e => { if (e.key === "Enter") inp.blur(); };
  };
  show_();
}

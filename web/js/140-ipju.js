/* 입주 탭(/ipju): 이번 달~2달 뒤 입주 단지. 월을 골라 보고, 누르면 동네 전세 흐름·같은 달 입주 합계 */
let ipSido = "전체", ipG = "";
async function viewIpju() {
  document.title = "입주 예정 아파트 · 집도장";
  show(`${SKEL}`);
  const ap = await loadApply();
  { const q = new URLSearchParams(location.search); if (q.get("sd")) ipSido = q.get("sd"); ipG = q.get("g") || ""; }  // 링크로 받은 지역 그대로
  const draw = () => {
    const all = moveSoon(ap), inSd = all.filter(x => ipSido === "전체" || x.sido === ipSido);
    const sds = ["전체", ...SIDO.filter(sd => all.some(x => x.sido === sd))];
    // 시·군·구: 고른 시·도 안에서 입주 예정이 있는 곳만, 많은 순
    const cnt = {}; inSd.forEach(x => { if (x.g) cnt[x.g] = (cnt[x.g] || 0) + 1; });
    const sgs = ipSido === "전체" ? [] : Object.keys(cnt).filter(g => byCode[g]).sort((a, b) => cnt[b] - cnt[a] || byCode[a].name.localeCompare(byCode[b].name, "ko"));
    if (ipG && !cnt[ipG]) ipG = "";
    const L = ipG ? inSd.filter(x => x.g === ipG) : inSd;
    { const q = new URLSearchParams(); if (ipSido !== "전체") q.set("sd", ipSido); if (ipG) q.set("g", ipG); const u = "/ipju" + (q.toString() ? "?" + q : ""); if (location.pathname + location.search !== u) history.replaceState(null, "", u); }
    show(`
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h1 style="margin:0">입주 예정</h1><a class="tomap" href="/map/bun">지도로 보기 ›</a></div>
      <p class="sub">달을 골라 입주 예정 아파트와 동네 전세 흐름 보기</p>
      <div class="chips" style="margin-top:12px" id="isd">${sds.map(sd => `<button class="chip ${sd === ipSido ? "on" : ""}" data-s="${sd}">${sd === "전체" ? "전국" : sd}</button>`).join("")}</div>
      ${sgs.length > 1 ? `<div class="chips ipg" id="ipg"><button class="chip ${ipG ? "" : "on"}" data-g="">${esc(ipSido)} 전체</button>${sgs.map(g => `<button class="chip ${g === ipG ? "on" : ""}" data-g="${g}">${esc(byCode[g].name)} <small>${cnt[g]}</small></button>`).join("")}</div>` : ""}
      <section class="card" id="bl">${moveHtml(L)}</section>
      <details class="foot"><summary>기준</summary>입주 예정은 모집공고에 적힌 달까지만 공개돼요(날짜는 단지가 따로 알려요). 실제 입주는 늦어질 수 있어요. 분양가는 모집공고의 주택형별 최고 금액(발코니 확장·옵션 제외)이고, 분양권 가격은 같은 단지·같은 주택형으로 확실히 맞춰진 거래만 보여 줘요(이름·면적·동이 애매하면 빼요). 전세 중간값은 국토교통부 전월세 신고 자료(84㎡, 월세 없는 전세, 월 3건 이상)예요.</details>${srcFoot(["ap", "rt"])}`);
    $("#isd").querySelectorAll("button").forEach(b => b.onclick = () => { ipSido = b.dataset.s; ipG = ""; draw(); });
    if ($("#ipg")) { $("#ipg").querySelectorAll("button").forEach(b => b.onclick = () => { ipG = b.dataset.g; draw(); }); $("#ipg .chip.on")?.scrollIntoView({ block: "nearest", inline: "nearest" }); }
    $("#bl").querySelectorAll("[data-mvm]").forEach(b => b.onclick = () => { bunMv = b.dataset.mvm; draw(); });
  };
  draw();
}

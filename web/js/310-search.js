/* 최근 본 단지(이 기기에만, 8곳) — 검색창을 누르면 바로 보인다 */
const rcx = () => { try { return JSON.parse(localStorage.getItem("rcx") || "[]"); } catch (e) { return []; } };
const rcxAdd = x => { try { localStorage.setItem("rcx", JSON.stringify([x, ...rcx().filter(y => y.s !== x.s)].slice(0, 8))); } catch (e) {} };
/* 검색: 단지·분양 단지(자체 자료) + 지하철역·학교·주소(카카오 지도 검색, 저장하지 않음) */
let searchList = null;
const loadSearch = async () => searchList || (searchList = await getJSON("data/search.json"));
{
  const box = $("#tsch"), inp = $("input", box), sug = $(".sug", box); let idx = -1, tok = 0, timer = 0;
  const SUDO = /^(서울|경기|인천|부산|대구|광주|대전|울산|세종|강원|충청|충북|충남|전라|전북|전남|전남광주|경상|경북|경남|제주)/;  // 전국 (국내 주소만)
  const kakaoHits = q => new Promise(res => {
    if (!(window.kakao && kakao.maps.services)) return kakaoSdk().then(() => kakaoHits(q).then(res), () => res([]));
    const ps = new kakao.maps.services.Places(), geo = new kakao.maps.services.Geocoder(), OK = kakao.maps.services.Status.OK;
    let out = [], left = 2;
    const done = () => { if (--left === 0) res(out); };
    ps.keywordSearch(q, (r, st) => {
      if (st === OK) {
        const seen = {};
        r.forEach(p => {
          if (!SUDO.test(p.address_name)) return;
          const cat = p.category_name || "", last = cat.split(" > ").pop();
          let t = null, n = p.place_name, sub = (p.road_address_name || p.address_name);
          if (p.category_group_code === "SW8" || /기차역|KTX|SRT|전철역/.test(cat)) {  // 지하철·기차역: 같은 역은 한 줄로
            t = "역"; n = n.split(" ").find(w => /역$/.test(w)) || n;
          } else if (p.category_group_code === "SC4" && /^(초등학교|중학교|고등학교|대학교)$/.test(last) && !/행정실|정문|후문|운동장|도서관|체육관|캠퍼스\S*관/.test(n)) t = "학교";
          else if (/아파트/.test(cat)) { t = "아파트"; n = n.replace(/아파트(?=$|\()/, ""); }
          if (!t) return;  // 가게·공원 등은 뺀다
          const key = t + n;
          if (t === "역" && seen[key]) return; seen[key] = 1;
          out.push({ t, n, sub, la: +p.y, lo: +p.x });
        });
      }
      done(); }, { size: 15 });
    geo.addressSearch(q, (r, st) => { if (st === OK) r.filter(a => SUDO.test(a.address_name)).slice(0, 3).forEach(a => out.unshift({ t: "주소", n: a.address_name, sub: a.road_address ? a.road_address.address_name : "", la: +a.y, lo: +a.x })); done(); });
  });
  const run = async () => {
    const my = ++tok, raw = inp.value.trim(), s = raw.replace(/\s+/g, "");
    if (s.length < 2) { showRecent(); return; }
    let list = []; try { list = await loadSearch(); } catch (e) {}
    const ap = await loadApply();
    const a = [], b = [];
    for (const it of list) { const nn = it[1].replace(/\s+/g, ""); if (nn.includes(s)) a.push([nn.startsWith(s) ? 1 : 0, it]); else if (it[2].includes(s) && b.length < 12) b.push(it); }
    a.sort((x, y) => y[0] - x[0] || (y[1][6] || 0) - (x[1][6] || 0));  // 이름이 앞에서 맞는 곳 → 세대수 많은 곳
    const cx = a.slice(0, 12).map(x => x[1]).concat(b).slice(0, 12);
    const apSeen = new Set(), apH = ap.filter(x => { const k = x.n.replace(/\(.*$/, "").replace(/\s+/g, ""); if (!apLive(x) || !k.includes(s) || apSeen.has(k)) return false; apSeen.add(k); return true; }).slice(0, 6);  // 같은 단지 공고는 한 줄로
    const pl = await kakaoHits(raw);
    await loadDongs().catch(() => {});
    if (my !== tok) return;
    const onMap = $("#ttabs a.on")?.dataset.t === "map";
    const rg = regionHits(raw).slice(0, 6);
    const secRg = rg.length ? `<div class="hd">지역 — ${onMap ? "지도에서 보기" : "그 지역 시장 흐름"}</div>` + rg.map(([n, sub, g, d]) => `<a href="${onMap || isLocal(g) ? `#/map/r/${g}${d ? "/" + encodeURIComponent(d) : ""}` : `#/m/${g}${d ? "/" + encodeURIComponent(d) : ""}`}"><span><i class="ic ${d ? "ad" : "apt"}">${d ? "동" : "시·군·구"}</i>${esc(n)}</span><small>${esc(sub)}</small></a>`).join("") : "";
    const hl = t => { const i = t.indexOf(raw); return i < 0 ? esc(t) : esc(t.slice(0, i)) + `<mark>${esc(raw)}</mark>` + esc(t.slice(i + raw.length)); };
    const secCx = cx.length ? `<div class="hd">단지</div>` + cx.map(([seq, n, d, g, v, ar, hh]) => seq[0] === "k" ? `<a href="/k/${seq.slice(1)}"><span>${d === "임대" || d === "혼합" ? `<i class="ic rt">임대</i>` : ""}${hl(n)}</span><small>${esc(byCode[g]?.name || "")}${v ? ` · 연립 ${ar}㎡ <b class="num">${wonS(v)}</b>` : ""}</small></a>`
      : `<a class="sx" href="/c/${g}/${encodeURIComponent(seq)}"><span class="sxl"><b>${hl(n)}</b><small>${esc(byCode[g]?.name || "")} ${esc(d)}${hh ? ` · ${hh.toLocaleString()}세대` : ""}</small></span>${v ? `<span class="sxr num"><b>${wonS(v)}</b><small>${ar}㎡ 최근</small></span>` : ""}</a>`).join("") : "";
    const secAp = apH.length ? `<div class="hd">분양·입주 예정</div>` + apH.map(x => `<a href="/a/${x.no}"><span><i class="ic ap">${x.st === "분양 완료" ? "입주예정" : x.st === "청약 중" ? "청약중" : "분양"}</i>${esc(x.n.replace(/\(.*$/, "").trim())}</span><small>${esc(byCode[x.g]?.name || x.sido)}</small></a>`).join("") : "";
    const cxN = new Set(cx.map(x => x[1].replace(/\s+/g, ""))), plU = pl.filter(p => !(p.t === "아파트" && cxN.has(p.n.replace(/\s+/g, ""))));  // 아래 '단지'에 이미 있는 아파트는 장소에서 빼기
    const secPl = plU.length ? `<div class="hd">장소 · 누르면 주변 단지</div>` + plU.slice(0, 8).map(p => `<a href="/p/${p.la.toFixed(6)}/${p.lo.toFixed(6)}/${encodeURIComponent(p.n)}/${mode}"><span><i class="ic ${{ "역": "st", "학교": "sc", "아파트": "apt", "주소": "ad" }[p.t]}">${p.t}</i>${esc(p.n)}</span><small>${esc(p.sub.replace(/^(서울|경기|인천)\S*\s/, ""))}</small></a>`).join("") : "";
    const placeLike = /(역|초|중|고|학교|대학교|로|길|번길|\d)$/.test(s) || /\d/.test(s);  // 역·학교·주소처럼 보이면 장소부터
    const body = secRg + (placeLike ? secPl + (mode === "bun" ? secAp + secCx : secCx + secAp) : mode === "bun" ? secAp + secPl + secCx : secCx + secAp + secPl);
    idx = -1;
    sug.innerHTML = body || `<div class="empty">검색 결과가 없어요. 단지명 일부, 역 이름(예: 서울역), 학교 이름, 주소로 찾아 보세요.</div>`;
    sug.style.display = "block";
  };
  const showRecent = () => {
    const R_ = rcx(), F = favs();
    const row = x => `<a class="sx" href="/c/${x.g}/${encodeURIComponent(x.s)}"><span class="sxl"><b>${esc(x.n)}</b><small>${esc(byCode[x.g]?.name || "")} ${esc(x.d || "")}</small></span>${x.v ? `<span class="sxr num"><b>${wonS(x.v)}</b><small>${typeOf(x.a)}㎡</small></span>` : ""}</a>`;
    const body = (F.length ? `<div class="hd">관심 단지</div>` + F.map(f => row({ g: f.g, s: f.s, n: cleanN(f.n), d: "" })).join("") : "")
      + (R_.length ? `<div class="hd hdx">최근 본 단지<button type="button" id="rcxc">지우기</button></div>` + R_.filter(x => !F.some(f => f.s === x.s)).map(row).join("") : "");
    if (!body) { sug.style.display = "none"; return; }
    idx = -1; sug.innerHTML = body; sug.style.display = "block";
    const c = $("#rcxc", sug); if (c) c.onclick = e => { e.stopPropagation(); try { localStorage.removeItem("rcx"); } catch (er) {} showRecent(); };
  };
  inp.addEventListener("focus", () => { loadSearch().catch(() => {}); loadApply(); if (inp.value.trim().length < 2) showRecent(); });
  inp.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(run, 220); });
  inp.addEventListener("keydown", e => {
    const a = [...sug.querySelectorAll("a")];
    if (e.key === "Enter" && !a.length) { clearTimeout(timer); run(); return; }
    if (!a.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); idx = (idx + (e.key === "ArrowDown" ? 1 : -1) + a.length) % a.length; a.forEach((x, i) => x.classList.toggle("on", i === idx)); }
    else if (e.key === "Enter") (a[idx] || a[0]).click();
  });
  sug.addEventListener("click", e => { if (!e.target.closest("a")) return; sug.style.display = "none"; inp.value = ""; inp.blur(); });
  document.addEventListener("click", e => { if (!box.contains(e.target)) sug.style.display = "none"; });
}
$("#q").placeholder = innerWidth <= 480 ? "단지·역·학교" : innerWidth < 1200 ? "단지·역·학교·주소 검색" : $("#q").placeholder;  // 좁은 화면에서 예시가 잘리지 않게
if (mobile()) setSnap("half");
boot();

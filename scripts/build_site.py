"""수집한 실거래 CSV → 사이트가 읽는 작은 JSON 파일들.

결과 (site/data/):
    regions.json            지역 목록 + 지역별 단지 수·84㎡ 중간값
    c/{지역코드}.json        지역의 단지 목록 (대표 평형 최근가 등)
    t/{지역코드}.json        지역의 단지별 거래 (단지 상세 화면용)
    r/{지역코드}.json        지역의 단지별 전월세 [계약일, 면적, 층, 보증금, 월세, 신규1/갱신2/모름0, 종전보증금(-1=없음)]
    search.json             단지 검색용 목록
    recent.json             첫 화면: 새로 신고된 거래 / 신고가
    meta.json               기준일 등
    apply.json              분양 중·예정 단지 (청약홈 공고 최근 1년 + 아직 계약이 끝나지 않은 공고 + 아직 입주 전인 단지)
"""

import csv
import difflib
import re
import statistics
import datetime as dt
import glob
import json
import math
import os
from collections import defaultdict

import make_page
import rh as rhm

ROOT = os.environ.get("APT_ROOT") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
DATA = os.path.join(ROOT, "data")
OUT = os.path.join(ROOT, "site", "data")
TARGET_AREA = 84.5      # 일반인이 익숙한 국민평형(84㎡) 기준
RECENT_DAYS = 7


def dump(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))


def road_addr(c):
    if not c.get("roadNm"):
        return ""
    bon = (c.get("roadNmBonbun") or "").lstrip("0")
    bu = (c.get("roadNmBubun") or "").lstrip("0")
    if not bon:
        return c["roadNm"]
    return f'{c["roadNm"]} {bon}' + (f"-{bu}" if bu else "")


def area2(a):
    """전용면적을 소수 둘째 자리에서 버림. 반올림하면 84.9974㎡가 85.0㎡로 바뀌어 평형이 잘못 갈린다."""
    return math.floor(float(a) * 100) / 100


def area_type(a):
    """전용면적 → 평형 묶음 (소수점 버림). 84.97, 84.51 → 84"""
    return int(float(a))


def load_region(code):
    complexes = {}
    path = os.path.join(DATA, "complexes", f"{code}.csv")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            complexes = {r["aptSeq"]: r for r in csv.DictReader(f)}
    trades = defaultdict(list)
    for f in sorted(glob.glob(os.path.join(DATA, "trades", code, "*.csv"))):
        with open(f, encoding="utf-8") as fh:
            for r in csv.DictReader(fh):
                ymd = int(f"{r['dealYear']}{int(r['dealMonth']):02d}{int(r['dealDay']):02d}")
                trades[r["aptSeq"]].append([
                    ymd,
                    area2(r["excluUseAr"]),
                    int(r["floor"]) if r["floor"].lstrip("-").isdigit() else 0,
                    int(r["dealAmount"]),
                    1 if r["cdealType"].strip() else 0,
                    1 if r["dealingGbn"] == "직거래" else 0,
                    (r.get("aptDong") or "").strip(),
                ])
    for seq in trades:
        trades[seq].sort()
        flag_outliers(trades[seq])
    return complexes, trades


def ymd_days(ymd):
    return dt.date(ymd // 10000, ymd // 100 % 100, ymd % 100).toordinal()


def flag_outliers(rows):
    """시세에서 크게 벗어난 거래를 '시세 제외'(취소 칸 = 2)로 표시한다.
    같은 평형·앞뒤 3개월 다른 거래 4건 이상의 중간값과 비교:
      - 중간값의 70% 미만 또는 145% 초과
      - 직거래이면서 중간값의 85% 미만 (가족 간 거래 등)"""
    by_t = defaultdict(list)
    for r in rows:
        if not r[4]:
            by_t[area_type(r[1])].append(r)
    for grp in by_t.values():
        days = [ymd_days(r[0]) for r in grp]
        for i, r in enumerate(grp):
            nb = [g[3] for j, g in enumerate(grp) if j != i and abs(days[j] - days[i]) <= 92]
            if len(nb) < 4:
                continue
            m = median(nb)
            if r[3] < m * 0.7 or r[3] > m * 1.45 or (r[5] and r[3] < m * 0.85):
                r[4] = 2


def load_rents(code):
    rents = defaultdict(list)
    for f in sorted(glob.glob(os.path.join(DATA, "rents", code, "*.csv"))):
        with open(f, encoding="utf-8") as fh:
            for r in csv.DictReader(fh):
                if not r.get("aptSeq") or not r.get("deposit"):
                    continue
                ymd = int(f"{r['dealYear']}{int(r['dealMonth']):02d}{int(r['dealDay']):02d}")
                ct_ = {"신규": 1, "갱신": 2}.get((r.get("contractType") or "").strip(), 0)
                num = lambda k: (r.get(k) or "").replace(",", "").strip()
                pre = num("preDeposit")
                rents[r["aptSeq"]].append([
                    ymd, area2(r["excluUseAr"]),
                    int(r["floor"]) if r["floor"].lstrip("-").isdigit() else 0,
                    int(num("deposit")), int(num("monthlyRent") or 0), ct_,
                    int(pre) if pre.isdigit() else -1,
                ])
    for seq in rents:
        rents[seq].sort()
    return rents


def jeonse_ratio(sales, rents, t, asof):
    """같은 평형의 전세 보증금 중간값 ÷ 매매 중간값 (%). 최근 6개월, 거래가 적으면 1년."""
    for days in (183, 365):
        cut = int((asof - dt.timedelta(days=days)).strftime("%Y%m%d"))
        s = [r[3] for r in sales if not r[4] and area_type(r[1]) == t and r[0] >= cut]
        j = [r[3] for r in rents if r[4] == 0 and area_type(r[1]) == t and r[0] >= cut]
        if len(s) >= 2 and len(j) >= 2:
            return math.floor(median(j) / median(s) * 100 + 0.5)  # 화면(자바스크립트 Math.round)과 같은 반올림
    return None


def pick_rep_type(rows):
    """정상 거래가 있는 평형 중 84.5㎡에 가장 가까운 것."""
    types = {area_type(r[1]) for r in rows if not r[4]}
    if not types:
        return None
    return min(types, key=lambda t: (abs(t + 0.5 - TARGET_AREA), -t))


def load_bld():
    """건축물대장 요약 (collect_bld.py 결과): aptSeq → 세대수·동수·최고층"""
    path = os.path.join(DATA, "bld.csv")
    if not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as f:
        return {r["aptSeq"]: r for r in csv.DictReader(f) if r.get("hhld")}


BLD = {}
COORDS = {}  # aptSeq → (위도, 경도)  — scripts/geocode.py 결과
CITY = {}  # 지역코드 → 주소에서 찾을 시·구 이름 앞 두 글자 (청약홈 공고 대조용)
KAPT = {"addr": {}, "name": {}}


def norm_name(n):
    n = re.sub(r"\(.*?\)|아파트|\s", "", n or "")
    return n.replace("에스케이", "SK").replace("엘에이치", "LH").upper()


def load_kapt():
    """K-apt 기본정보 (collect_kapt.py 결과) → 도로명주소·단지명으로 찾는 표"""
    path = os.path.join(DATA, "kapt.csv")
    if not os.path.exists(path):
        return
    with open(path, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if not r.get("hhld"):
                continue
            b = r.get("bjdCode") or ""
            m = re.search(r"(\S+(?:로|길))\s+(\d+)(?:-(\d+))?", r.get("doroJuso") or "")
            if m:
                KAPT["addr"].setdefault((b[:4], m.group(1), int(m.group(2)), int(m.group(3) or 0)), []).append(r)
            KAPT["name"].setdefault((b[:4], b[5:10], norm_name(r["kaptName"])), []).append(r)


KAPT_USED = set()  # 실거래 단지와 맞춰진 K-apt 단지 (나머지 임대 단지는 지도에 따로 표시)


def build_rentals(regions, map_cx=()):
    """실거래(매매)에 없는 K-apt 단지(임대·혼합·거래 없는 분양) → 지도 표시용 목록 (좌표는 geocode.py 가 만든 kapt_coords.csv)."""
    kp, cp = os.path.join(DATA, "kapt.csv"), os.path.join(DATA, "kapt_coords.csv")
    if not (os.path.exists(kp) and os.path.exists(cp)):
        return []
    with open(cp, encoding="utf-8") as f:
        ll = {r["kaptCode"]: (float(r["lat"]), float(r["lng"])) for r in csv.DictReader(f)}
    kc = os.path.join(DATA, "kapt_centers.csv")  # 단지 가운데(전자지도 건물군)가 있으면 그쪽을 쓴다
    if os.path.exists(kc):
        with open(kc, encoding="utf-8") as f:
            ll.update({r["kaptCode"]: (float(r["lat"]), float(r["lng"])) for r in csv.DictReader(f)})
    codes = {r["code"] for r in regions}
    out = []
    with open(kp, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if r["kaptCode"] in KAPT_USED or r["kaptCode"] not in ll:  # 실거래와 안 맞춰진 단지 전부(임대·혼합 + 거래 없는 분양 단지)
                continue
            g = (r.get("bjdCode") or "")[:5]
            if g not in codes:
                continue
            la, lo = ll[r["kaptCode"]]
            if r.get("sale") not in ("임대", "혼합") and traded_nearby(r["kaptName"], la, lo, map_cx):
                continue  # 이름 표기가 달라 못 맞춘 실거래 단지 — 지도에 두 번 나오지 않게
            out.append([r["kaptCode"], re.sub(r"\s+", " ", r["kaptName"]).strip(), g, la, lo, int(r.get("hhld") or 0), int(r.get("dong") or 0),
                        int(r.get("topFlr") or 0), (r.get("useDate") or "")[:6], r.get("bcompany") or "", r.get("heat") or "",
                        r.get("hall") or "", r.get("sale") or "", r.get("doroJuso") or ""])
    return out


def traded_nearby(name, la, lo, map_cx):
    """가까운 실거래 단지가 사실상 같은 단지인가: 60m 안이거나, 300m 안에서 이름이 비슷하면."""

    a = re.sub(r"[0-9]+(차|단지)|[,·.\-]", "", norm_name(name))
    for c in map_cx:
        if abs(c[0] - la) > 0.003 or abs(c[1] - lo) > 0.004:
            continue
        d = math.hypot((c[0] - la) * 111, (c[1] - lo) * 88.6)
        if d < 0.06:
            return True
        b = re.sub(r"[0-9]+(차|단지)|[,·.\-]", "", norm_name(c[2]))
        if d < 0.3 and a and b and (a in b or b in a or difflib.SequenceMatcher(None, a, b).ratio() >= 0.6):
            return True
    return False


AH = {"by_dong": defaultdict(list), "nodong": []}


def ah_norm(n):
    n = re.sub(r"\(.*?\)|\[.*?\]|아파트|공공분양|민간분양|신혼희망타운|주상복합|\s|[·.,\-]", "", n or "")
    n = n.replace("에스케이", "SK").replace("엘에이치", "LH").replace("이편한세상", "E편한세상").upper()
    return n


def load_applyhome():
    """청약홈 분양 공고·주택형 → 법정동 이름으로 찾는 표"""
    pp, mp = os.path.join(DATA, "applyhome_pblanc.csv"), os.path.join(DATA, "applyhome_mdl.csv")
    if not (os.path.exists(pp) and os.path.exists(mp)):
        return
    mdl = defaultdict(list)
    with open(mp, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            m = re.match(r"0*(\d+\.\d+)", r["HOUSE_TY"] or "")
            if not m or not r["SUPLY_AR"]:
                continue
            amt = int(r["LTTOT_TOP_AMOUNT"]) if (r["LTTOT_TOP_AMOUNT"] or "").isdigit() else 0
            mdl[r["HOUSE_MANAGE_NO"]].append([round(float(m.group(1)), 2), round(float(r["SUPLY_AR"]), 2), amt])
    with open(pp, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if r["HOUSE_MANAGE_NO"] not in mdl:
                continue
            if re.search(r"공가|분양전환|취소분|자격상실|제명|재건축매입|잔여|임대|보류지", r["HOUSE_NM"]):
                continue  # 오래된 단지의 재공급분이라 원래 분양가가 아님
            item = {"no": r["HOUSE_MANAGE_NO"], "nm": ah_norm(r["HOUSE_NM"]), "de": r["RCRIT_PBLANC_DE"].replace("-", ""),
                    "url": r["PBLANC_URL"], "m": mdl[r["HOUSE_MANAGE_NO"]], "addr": r["HSSPLY_ADRES"]}
            ds = set(re.findall(r"([가-힣0-9]*[가-힣](?:동|읍|면|가|리))(?=[\s,)\d]|$)", r["HSSPLY_ADRES"] or ""))
            for d in ds:
                AH["by_dong"][d].append(item)
            if not ds:  # 'OO지구 A3BL'처럼 동 이름이 없는 공고는 단지명이 거의 같을 때만
                AH["nodong"].append(item)


def name_ok(a, b):
    """단지명이 같은 단지로 볼 만큼 비슷한가 (한쪽이 다른 쪽을 포함하면 짧은 쪽이 7자 이상이거나 길이가 60% 이상)"""
    if a in b or b in a:
        short, long_ = sorted((a, b), key=len)
        return len(short) >= 7 or len(short) / len(long_) >= 0.6
    return difflib.SequenceMatcher(None, a, b).ratio() >= 0.85


def blk(n):
    m = re.findall(r"(\d+)(?:BL|블록|단지|차)", n)
    return tuple(m)


def match_applyhome(c, city=""):
    """실거래 단지 → 청약홈 공고 (같은 법정동 + 단지명 비슷). 여러 공고면 가장 이른 공고."""
    if not AH["by_dong"]:
        return None
    nm = ah_norm(c.get("aptNm"))
    if len(nm) < 3:
        return None
    hits = []
    cands = {id(it): it for d in (c.get("umdNm") or "").split() for it in AH["by_dong"].get(d, [])}
    for it in cands.values():
        if city and city not in it["addr"]:
            continue
        a, b = nm, it["nm"]
        na, nb = blk(a), blk(b)
        if na and nb and na != nb:  # 1BL과 2BL, 1단지와 2단지처럼 번호가 다르면 다른 단지
            continue
        if name_ok(a, b):
            hits.append(it)
    if not hits:
        for it in AH["nodong"]:
            a, b = nm, it["nm"]
            if city and city in it["addr"] and (a in b or b in a) and name_ok(a, b) \
                    and not (blk(a) and blk(b) and blk(a) != blk(b)):
                hits.append(it)
    if not hits:
        return None
    hits.sort(key=lambda it: it["de"])
    return hits[0]


def match_kapt(c):
    """실거래 단지 → K-apt 단지. 1) 도로명주소 2) 같은 법정동 안의 같은 단지명. 하나로 정해질 때만."""
    s4 = (c.get("sggCd") or "")[:4]
    road, bon = (c.get("roadNm") or "").strip(), (c.get("roadNmBonbun") or "").lstrip("0")
    if road and bon.isdigit():
        hit = KAPT["addr"].get((s4, road, int(bon), int((c.get("roadNmBubun") or "0").lstrip("0") or 0)))
        if hit and len(hit) == 1:
            return hit[0]
    hit = KAPT["name"].get((s4, c.get("umdCd") or "", norm_name(c.get("aptNm"))))
    if hit and len(hit) == 1:
        return hit[0]
    return None


def summarize(seq, c, rows, cut3m, asof_n, rents=None, asof=None):
    rep = pick_rep_type(rows)
    ok = [r for r in rows if not r[4]]
    out = {
        "s": seq, "n": c.get("aptNm", ""), "d": c.get("umdNm", ""),
        "y": c.get("buildYear", ""), "j": c.get("jibun", ""), "r": road_addr(c),
        "t": sorted({area_type(r[1]) for r in ok}),
        "c3": sum(1 for r in ok if r[0] >= cut3m),
        "n36": len(ok),
    }
    y84 = [r[3] for r in ok if r[0] >= asof_n - 10000 and area_type(r[1]) == 84]  # 최근 1년 84㎡ 거래 — 동 대장 단지 고르기용
    if y84:
        out["m84y"], out["n84y"] = median(y84), len(y84)
    ah = match_applyhome(c, CITY.get("cur", ""))
    if ah:
        out["ah"] = {"de": ah["de"], "url": ah["url"], "m": ah["m"]}
    if seq in COORDS:
        out["la"], out["lo"] = COORDS[seq]
    load_area()
    if AREA.get(seq):
        out["ar"] = AREA[seq]
    k = match_kapt(c) if KAPT["addr"] or KAPT["name"] else None
    if k:
        KAPT_USED.add(k["kaptCode"])
    b = BLD.get(seq)
    if k:  # K-apt는 단지 단위라 우선 사용
        if float(k.get("hhld") or 0) > 0:
            out["hh"] = int(float(k["hhld"]))
        elif b and b.get("hhld"):
            out["hh"] = int(b["hhld"])
        if k.get("sale") in ("임대", "혼합"):  # 분양·임대 혼합 단지 표시용
            out["sl"] = k["sale"]
        if k.get("dong"):
            out["dn"] = int(float(k["dong"]))
        if k.get("topFlr") and k["topFlr"] not in ("0", "0.0"):
            out["fl"] = int(float(k["topFlr"]))
        for key, col in (("bc", "bcompany"), ("ht", "heat"), ("hl", "hall")):
            v = (k.get(col) or "").strip()
            if v:
                out[key] = v
    elif b:
        out["hh"] = int(b["hhld"])
        if b.get("dong"):
            out["dn"] = int(b["dong"])
        if b.get("flr"):
            out["fl"] = int(b["flr"])
    if rep is not None:
        rr = [r for r in ok if area_type(r[1]) == rep]
        last = rr[-1]
        out["p"] = {"a": rep, "v": last[3], "dt": last[0], "f": last[2]}
        out["mx"] = max(r[3] for r in rr)
        if last[0] >= cut3m and is_new_high(rows, last):
            out["h"] = 1  # 대표 평형의 최근 3개월 안 마지막 거래가 신고가
        now = [r[3] for r in rr if r[0] >= cut3m]
        ago = [r[3] for r in rr if cut3m - 10000 <= r[0] < cut3m - 10000 + (asof_n - cut3m)]
        if now and ago:
            out["g"] = math.floor((median(now) / median(ago) - 1) * 1000 + 0.5) / 10  # 화면과 같은 반올림
        if rents:
            js = [r for r in rents if r[4] == 0 and area_type(r[1]) == rep]
            if js:
                out["jv"] = {"v": js[-1][3], "dt": js[-1][0]}
            jr = jeonse_ratio(rows, rents, rep, asof)
            if jr is not None:
                out["jr"] = jr
    return out



FIND_B = (("s", 49, 70), ("m", 70, 100), ("l", 100, 1e9))  # 단지 찾기 평형대: 20평대(전용 59 안팎)·30평대(74·84)·40평대 이상


def find_entry(code, s, rows, rents, cut1y):
    """단지 찾기용 한 줄: 평형대마다 최근 1년 매매 중간값·건수·㎡당 중간값, 전세 중간값·건수. 1년 안 거래가 없으면 None"""
    bs = {}
    for k, lo, hi in FIND_B:
        tr = [r for r in rows if not r[4] and r[0] >= cut1y and lo <= r[1] < hi]
        if not tr:
            continue
        js = [r[3] for r in (rents or []) if r[4] == 0 and r[0] >= cut1y and lo <= r[1] < hi]
        bs[k] = [median([r[3] for r in tr]), len(tr), round(median([r[3] / r[1] for r in tr]), 1),
                 median(js) if js else 0, len(js)]
    if not bs:
        return None
    y = str(s.get("y") or "")[:4]
    return [s["s"], code, s["n"], s.get("d", ""), int(y) if y.isdigit() else 0, s.get("hh") or 0,
            s.get("la", 0), s.get("lo", 0), s.get("g"), bs]


def build_rank(all_trades, codes, regions, asof, local=(), names=None, outdir=None):
    """순위 탭: 기간별 시·군·구 상승률 (같은 단지·같은 평형끼리 비교).
    회차마다 '이번 기간' vs '바로 앞 같은 길이 기간'에 둘 다 거래된 단지·평형의 거래가 중간값 비율을 모아, 위아래 10%를 뺀 평균을 지역 값으로 쓴다.
    지난 회차도 매일 최신 자료로 다시 계산한다(늦게 신고된 거래가 반영돼 값이 더 정확해진다).
    묶음: 시·도(sd) › 경기는 구가 있는 시(cg, 예: 수원) › 시·군·구(rows) › 단지(outdir/rank/<회차>_<시·도>.json, 눌렀을 때만 받음)."""
    import bisect
    D = lambda d: int(d.strftime("%Y%m%d"))
    sido_of = {r["code"]: r["sido"] for r in regions}
    gk = defaultdict(int)  # 경기: 구가 있는 시(수원장안·수원권선…) → '수원' (화면의 cityGroups와 같은 규칙)
    for r in regions:
        if r["sido"] == "경기":
            gk[r["name"][:2]] += 1
    city_of = {r["code"]: r["name"][:2] for r in regions if r["sido"] == "경기" and gk[r["name"][:2]] > 1 and len(r["name"]) > 2}
    names = names or {}
    # 단지·평형별 [날짜], [가격] (취소·시세 제외 거래 빼고)
    series = []
    for seq, rows in all_trades.items():
        code = codes.get(seq)
        if not code or code in local:
            continue
        by = defaultdict(lambda: ([], []))
        for r in rows:
            if r[4]:
                continue
            a = by[area_type(r[1])]
            a[0].append(r[0]); a[1].append(r[3])
        for t, (ds, ps) in by.items():
            if len(ds) >= 2:
                series.append((code, ds, ps, seq, t))
    # 회차 만들기
    last_sun = asof - dt.timedelta(days=(asof.weekday() + 1) % 7)  # 기준일 이하 가장 가까운 일요일
    issues = {"w": [], "m": [], "q": [], "h": []}
    for k in range(26):  # 주간: 4주(월~일) vs 그 앞 4주
        e = last_sun - dt.timedelta(weeks=k); s = e - dt.timedelta(days=27); ps = s - dt.timedelta(days=28)
        issues["w"].append({"id": e.strftime("%Y%m%d"), "lab": f"{e.year}년 {e.month}월 {(e.day - 1) // 7 + 1}주차",
                            "a": D(s), "b": D(e), "pa": D(ps), "pb": D(s - dt.timedelta(days=1))})
    def month_start(y, m):
        while m <= 0: y, m = y - 1, m + 12
        while m > 12: y, m = y + 1, m - 12
        return dt.date(y, m, 1)
    cur = month_start(asof.year, asof.month)  # 이번 달(진행 중)은 빼고 다 끝난 달부터
    for k in range(1, 25):  # 월간: 그달 vs 앞달
        s = month_start(cur.year, cur.month - k); e = month_start(s.year, s.month + 1) - dt.timedelta(days=1)
        p = month_start(s.year, s.month - 1)
        issues["m"].append({"id": s.strftime("%Y%m"), "lab": f"{s.year}년 {s.month}월", "a": D(s), "b": D(e), "pa": D(p), "pb": D(s - dt.timedelta(days=1))})
    q0 = month_start(asof.year, (asof.month - 1) // 3 * 3 + 1)  # 진행 중인 분기 시작
    for k in range(1, 9):  # 분기: 그 분기 vs 앞 분기
        s = month_start(q0.year, q0.month - 3 * k); e = month_start(s.year, s.month + 3) - dt.timedelta(days=1); p = month_start(s.year, s.month - 3)
        issues["q"].append({"id": f"{s.year}Q{(s.month - 1) // 3 + 1}", "lab": f"{s.year}년 {(s.month - 1) // 3 + 1}분기", "a": D(s), "b": D(e), "pa": D(p), "pb": D(s - dt.timedelta(days=1))})
    h0 = month_start(asof.year, 1 if asof.month <= 6 else 7)
    for k in range(1, 5):  # 반기: 그 반기 vs 앞 반기
        s = month_start(h0.year, h0.month - 6 * k); e = month_start(s.year, s.month + 6) - dt.timedelta(days=1); p = month_start(s.year, s.month - 6)
        issues["h"].append({"id": f"{s.year}H{1 if s.month == 1 else 2}", "lab": f"{s.year}년 {'상' if s.month == 1 else '하'}반기", "a": D(s), "b": D(e), "pa": D(p), "pb": D(s - dt.timedelta(days=1))})
    def tmean(qs):  # 위아래 10%를 뺀 평균 — 중간값보다 '같은 값' 쏠림(딱 0%)이 덜하고, 튀는 값에도 강하다
        v = sorted(qs); k = len(v) // 10; v = v[k:len(v) - k] or v
        return sum(v) / len(v)
    MIN = {"w": 20, "m": 20, "q": 30, "h": 40}  # 지역 값을 내려면 비교 단지·평형이 이만큼은 있어야
    first = min((x[1][0] for x in series), default=0)
    if outdir:
        os.makedirs(os.path.join(outdir, "rank"), exist_ok=True)
    asof_n = D(asof); lag = D(asof - dt.timedelta(days=30))
    out = {"asof": asof_n}
    for kind, lst in issues.items():
        keep = []
        for it in lst:
            if it["pa"] < first:
                continue
            ratios, nt, cx, nm = defaultdict(list), defaultdict(int), defaultdict(list), {}
            for code, ds, ps, seq, t in series:
                i0, i1 = bisect.bisect_left(ds, it["pa"]), bisect.bisect_right(ds, it["pb"])
                j0, j1 = bisect.bisect_left(ds, it["a"]), bisect.bisect_right(ds, it["b"])
                if i1 > i0 and j1 > j0:
                    a, b = median(ps[i0:i1]), median(ps[j0:j1]); q = b / a
                    if 0.6 <= q <= 1.6:  # 층·평형 표기 오류 같은 튀는 값은 뺀다
                        ratios[code].append(q)
                        nt[code] += j1 - j0
                        cx[code].append([seq, t, a, b, i1 - i0, j1 - j0])  # 단지·평형: 앞 기간 중간값, 이번 중간값, 앞/이번 거래 수
                        nm[seq] = names.get(seq, "")
            rows = []
            for code, qs in ratios.items():
                if len(qs) >= MIN[kind]:
                    rows.append([code, round((tmean(qs) - 1) * 100, 2), len(qs), nt[code]])
            if not rows:
                continue
            rows.sort(key=lambda r: -r[1])
            sd, cg = defaultdict(list), defaultdict(list)
            for code, qs in ratios.items():
                sd[sido_of.get(code, "")].extend(qs)
                if code in city_of:
                    cg[city_of[code]].extend(qs)
            allq = [q for qs in ratios.values() for q in qs]
            it2 = {k: it[k] for k in ("id", "lab", "a", "b", "pa", "pb")}
            it2.update({"rows": rows, "pv": it["b"] >= lag,  # 신고 기간(30일)이 안 끝난 회차 = 잠정
                        "sd": {k: [round((tmean(v) - 1) * 100, 2), len(v)] for k, v in sd.items() if k and len(v) >= MIN[kind] * 3},
                        "cg": {k: [round((tmean(v) - 1) * 100, 2), len(v)] for k, v in cg.items() if len(v) >= MIN[kind]},
                        "all": [round((tmean(allq) - 1) * 100, 2), len(allq)] if allq else None})
            if outdir:  # 시·도별로 나눠 저장(시·군·구를 눌렀을 때 그 시·도 파일만 받는다)
                by_sd = defaultdict(dict)
                for code, L in cx.items():
                    by_sd[sido_of.get(code, "")][code] = L
                for sdn, cs in by_sd.items():
                    dump(os.path.join(outdir, "rank", f"{kind}_{it['id']}_{sdn}.json"), {"n": {x[0]: nm[x[0]] for L in cs.values() for x in L}, "c": cs})
            keep.append(it2)
        out[kind] = keep
    return out


def load_silv(code):
    """분양권·입주권: 단지 번호가 없어서 '동|단지명'을 열쇠로 묶는다."""
    groups = {}
    for f in sorted(glob.glob(os.path.join(DATA, "silv", code, "*.csv"))):
        with open(f, encoding="utf-8") as fh:
            for r in csv.DictReader(fh):
                k = f'{r["umdNm"]}|{r["aptNm"]}'
                g = groups.setdefault(k, {"n": r["aptNm"], "d": r["umdNm"], "j": r["jibun"], "rows": []})
                ymd = int(f"{r['dealYear']}{int(r['dealMonth']):02d}{int(r['dealDay']):02d}")
                g["rows"].append([ymd, area2(r["excluUseAr"]),
                                  int(r["floor"]) if r["floor"].lstrip("-").isdigit() else 0,
                                  int(r["dealAmount"]), 1 if r["cdealType"].strip() else 0,
                                  1 if r["dealingGbn"] == "직거래" else 0, r["ownershipGbn"]])
    for g in groups.values():
        g["rows"].sort()
        flag_outliers(g["rows"])
    return groups


def load_rh(code):
    """연립주택 매매: (동, 지번, 이름, 준공연도) → 거래 줄(아파트와 같은 모양)"""
    groups = defaultdict(list)
    for f in sorted(glob.glob(os.path.join(DATA, "rh", code, "*.csv"))):
        with open(f, encoding="utf-8") as fh:
            for r in csv.DictReader(fh):
                groups[(r["umdNm"], r["jibun"], r["mhouseNm"], r["buildYear"])].append([
                    int(f"{r['dealYear']}{int(r['dealMonth']):02d}{int(r['dealDay']):02d}"), area2(r["excluUseAr"]),
                    int(r["floor"]) if r["floor"].lstrip("-").isdigit() else 0, int(r["dealAmount"]),
                    1 if r["cdealType"].strip() else 0, 1 if r["dealingGbn"] == "직거래" else 0, ""])
    return groups


def build_rh(regions, per_region, rentals, cut3m, asof_n):
    """4층 이하 단지(연립주택)의 거래를 단지 화면용으로 만든다: data/h/{지역}.json.
    거래가 드물어 튀기 쉬우므로 아파트 신고가·순위·지역 시세에는 넣지 않는다. rentals 줄 끝에 [가격, 면적, 계약일, 1년 변동]을 붙인다."""
    low, by = rhm.low_rise(os.path.join(DATA, "kapt.csv")), {r[0]: r for r in rentals}
    n = deals = 0
    for reg in regions:
        code = reg["code"]
        ks = [k for k in low.get(code, []) if k["kaptCode"] in by]
        groups = load_rh(code) if ks else {}
        dong = {c["umdCd"]: c["umdNm"] for c in per_region[code][0].values() if c.get("umdCd")}
        out = {"list": [], "rows": {}}
        for kc, keys in sorted(rhm.match(ks, groups, dong).items()):
            rows = sorted(r for g in keys for r in groups[g])
            flag_outliers(rows)
            k = by[kc]
            road = re.search(r"(\S+(?:로|길)\s+\d+(?:-\d+)?)", k[13])
            s = summarize(kc, {"aptNm": k[1], "umdNm": keys[0][0], "jibun": keys[0][1], "buildYear": k[8][:4]}, rows, cut3m, asof_n)
            s.pop("ah", None)  # 이름만으로 맞추는 분양 공고는 붙이지 않는다
            s.update({key: v for key, v in {"hh": k[5], "dn": k[6], "fl": k[7], "bc": k[9], "ht": k[10], "hl": k[11], "la": k[3], "lo": k[4], "r": road and road.group(1)}.items() if v})
            out["list"].append(s)
            out["rows"][kc] = rows
            n, deals = n + 1, deals + len(rows)
            if s.get("p"):
                k += [s["p"]["v"], s["p"]["a"], s["p"]["dt"], s.get("g")]
        if out["list"]:
            dump(os.path.join(OUT, "h", f"{code}.json"), out)
    print(f"연립주택 단지 {n}곳 거래 {deals}건 (4층 이하 단지 {sum(len(v) for v in low.values())}곳 가운데)")


AREA = {}  # aptSeq → [[전용, 공급|None, 세대수], ...] (collect_area.py, 건축물대장 전유공용면적)


def load_area():
    p = os.path.join(DATA, "area.csv")
    if AREA or not os.path.exists(p):
        return
    raw = defaultdict(list)
    with open(p, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            ex = float(r["ex"])
            sup = float(r["sup"]) if r["sup"] else None
            if sup and sup < ex * 1.15:  # 주거공용이 너무 작게 잡힌 호(일부 항목 누락) → 공급면적 모름
                sup = None
            raw[r["aptSeq"]].append((ex, sup, int(r["n"]), r.get("full", "1") != "0"))
    for seq, L in raw.items():
        # 같은 평형(전용 정수부)·공급면적 1㎡ 안쪽은 한 타입으로 묶는다 (84.98/84.99 같은 소수점 차이)
        g = []
        full = all(x[3] for x in L)  # 일부 동만 받은 큰 단지는 세대수를 쓰지 않는다
        for ex, sup, n, _ in sorted(L, key=lambda x: (int(x[0]), x[1] or 0)):
            for t in g:
                if int(t["ex"][0]) == int(ex) and ((sup is None and not t["sup"]) or (sup is not None and t["sup"] and abs(sup - t["sup"][0]) < 1)):
                    t["ex"].append(ex); t["n"] += n
                    if sup is not None:
                        t["sup"].append(sup)
                    break
            else:
                g.append({"ex": [ex], "sup": [sup] if sup is not None else [], "n": n})
        known = {int(t["ex"][0]) for t in g if t["sup"]}
        if not full:  # 일부 동만 본 단지는 공급면적이 확인된 타입만 남긴다
            g = [t for t in g if t["sup"] or int(t["ex"][0]) not in known]
        else:  # 같은 평형에 공급면적 모르는 호가 섞이면 확인된 타입에 세대수를 더한다
            for t in [t for t in g if not t["sup"] and int(t["ex"][0]) in known]:
                main = max((u for u in g if u["sup"] and int(u["ex"][0]) == int(t["ex"][0])), key=lambda u: u["n"])
                main["n"] += t["n"]
                g.remove(t)
        out = []
        for t in g:
            if t["n"] < 1:
                continue
            ex = max(t["ex"], key=t["ex"].count)
            sup = round(statistics.median(t["sup"]), 2) if t["sup"] else None
            out.append([round(ex, 2), sup, t["n"] if full else None])
        AREA[seq] = sorted(out, key=lambda x: (x[0], x[1] or 0))


def mark_leaders(items):
    """동 대장 단지: 같은 동에서 최근 1년 전용 84㎡ 거래가 중간값이 가장 높은 단지(국민평형 기준 평당가 1위).
    거래가 활발한 단지만 — 1년 84㎡ 거래 3건 이상, 100세대 이상(세대수 모르면 제외), 그 동에 조건 맞는 단지가 2곳 이상."""
    by = defaultdict(list)
    for it in items:
        if it.get("d") and it.get("m84y") and it.get("n84y", 0) >= 3 and (it.get("hh") or 0) >= 100:
            by[it["d"]].append(it)
    for L in by.values():
        if len(L) >= 2:
            max(L, key=lambda it: (it["m84y"], it["n84y"]))["dj"] = 1


def median(vals):
    v = sorted(vals)
    if not v:
        return None
    m = len(v) // 2
    return v[m] if len(v) % 2 else (v[m - 1] + v[m]) // 2


def prev_high(rows, trade):
    """신고가 거래의 직전 기록: 같은 평형의 이전 정상 거래 중 최고가와 그 계약일."""
    t = area_type(trade[1])
    prev = [r for r in rows if not r[4] and area_type(r[1]) == t and r[0] < trade[0]]
    if not prev:
        return None
    best = max(prev, key=lambda r: (r[3], r[0]))
    return best[3], best[0]


def with_prev(item, rows, trade):
    """신고가면 이전 최고가(pv)·그 날짜(pd)를 붙인다."""
    if item.get("h"):
        ph = prev_high(rows, trade)
        if ph:
            item["pv"], item["pd"] = ph
    return item


def is_new_high(rows, trade):
    """같은 평형의 다른 정상 거래 중 이전 계약보다 높거나 같으면 신고가 (비교 대상이 있어야 함)."""
    t = area_type(trade[1])
    prev = [r[3] for r in rows if not r[4] and area_type(r[1]) == t and r[0] < trade[0]]
    return bool(prev) and trade[3] > max(prev)


REG_SIDO = {}


def load_daily(names_by_seq, code_by_seq, trades_by_seq, days=RECENT_DAYS):
    """data/daily/YYYY-MM-DD.csv (새로 신고된 거래) → 최근 days일 (None이면 전부)."""
    files = sorted(glob.glob(os.path.join(DATA, "daily", "*.csv")))
    files = files[-days:] if days else files
    items = []
    for f in reversed(files):
        day = os.path.basename(f)[:10]
        with open(f, encoding="utf-8") as fh:
            for r in csv.DictReader(fh):
                seq = r["aptSeq"]
                if seq not in names_by_seq:
                    continue
                ymd = int(f"{r['dealYear']}{int(r['dealMonth']):02d}{int(r['dealDay']):02d}")
                tr = [ymd, area2(r["excluUseAr"]), int(r["floor"] or 0),
                      int(r["dealAmount"]), 1 if r["cdealType"].strip() else 0, 0]
                same = [x for x in trades_by_seq.get(seq, []) if x[:4] == tr[:4]]
                if same:
                    tr[4] = same[0][4]
                it = with_prev({
                    "k": day, "s": seq, "g": code_by_seq[seq], "n": names_by_seq[seq],
                    "dt": ymd, "a": tr[1], "f": tr[2], "v": tr[3], "x": tr[4],
                    "h": 0 if tr[4] else int(is_new_high(trades_by_seq.get(seq, []), tr)),
                }, trades_by_seq.get(seq, []), tr)
                if r.get("dealingGbn") == "직거래":
                    it["d"] = 1  # 직거래 (가족 간 거래일 수도 있어 화면·카드에 표시)
                items.append(it)
    return items


def add_hh(items, hh_by):
    """신고가 거래에 단지 세대수(hh)를 붙인다. 홈은 100세대 이상 단지를 먼저 보여준다."""
    for x in items:
        if x.get("h") and hh_by.get(x["s"]):
            x["hh"] = hh_by[x["s"]]
    return items


def fav_news(items, keep_days=30):
    """관심 단지 '새 거래'용: 최근 keep_days일(달력 기준) 새로 신고된 정상 거래를 시·군·구 → 단지로 묶는다.
    한 줄 = [신고일, 계약일, 전용면적, 층, 금액, 신고가, 이전 최고가, 직거래] (늦게 신고된 것부터)"""
    if not items:
        return {}
    last = dt.date.fromisoformat(max(x["k"] for x in items))
    cut = (last - dt.timedelta(days=keep_days)).isoformat()
    out = defaultdict(lambda: defaultdict(list))
    for x in items:
        if x["k"] > cut and not x["x"]:
            out[x["g"]][x["s"]].append([x["k"], x["dt"], x["a"], x["f"], x["v"], x["h"], x.get("pv", 0), x.get("d", 0)])
    for by in out.values():
        for L in by.values():
            L.sort(key=lambda r: (r[0], r[1]), reverse=True)
    return out


def map_boxes(cx, rentals):
    """시·군·구 → [남, 서, 북, 동] 위경도 범위"""
    out = {}
    for la, lo, g in [(c[0], c[1], c[3]) for c in cx] + [(r[3], r[4], r[2]) for r in rentals]:
        b = out.setdefault(g, [la, lo, la, lo])
        out[g] = [min(b[0], la), min(b[1], lo), max(b[2], la), max(b[3], lo)]
    return out


SHARD_BYTES = 90_000  # 조각 하나의 목표 크기(압축 전). 압축하면 20KB 안팎


def shard_complexes(tr, rents):
    """단지 → [매매, 전월세] 를 (단지 번호 % 조각 수) 로 나눈다. 큰 지역일수록 조각이 많다."""
    one = {q: [tr[q], rents.get(q, [])] for q in tr}
    size = sum(len(json.dumps(v, ensure_ascii=False, separators=(",", ":"))) for v in one.values())
    n = max(1, round(size / SHARD_BYTES))
    out = [{} for _ in range(n)]
    for q, v in one.items():
        out[int(q.split("-")[1]) % n][q] = v
    return n, out


def js_shift(n, k):
    """화면의 shiftM 과 같은 달 이동: 없는 날짜(2월 30일)는 다음 달로 넘긴다."""
    y, m = divmod((n // 10000) * 12 + n // 100 % 100 - 1 + k, 12)
    return int((dt.date(y, m + 1, 1) + dt.timedelta(days=n % 100 - 1)).strftime("%Y%m%d"))


def ppa_band(a):
    return 0 if a <= 60 else 1 if a <= 85 else 2 if a <= 135 else 3  # 화면의 band 와 같음


def region_ppa(tr, dong_of, asof_n):
    """평당가 지역 비교: 시·군·구("s")와 동("d")마다 면적대·월별 [평당가 합, 건수] (최근 3년, 취소·시세 제외 거래 빼고).
    "ps"·"pd" 는 '최근 1년'의 첫 달이 월 중간부터라, 그 달의 1년 안쪽 거래만 따로 더한 값."""
    c36, c12 = js_shift(asof_n, -36), js_shift(asof_n, -12)
    out = {"s": {}, "d": {}, "ps": {}, "pd": {}}

    def add(box, key, v):
        o = box.setdefault(key, [0, 0])
        o[0] += v
        o[1] += 1
    for q, rows in tr.items():
        d = dong_of.get(q, "")
        for r in rows:
            if r[4] or r[0] < c36:
                continue
            b, ym, v = str(ppa_band(r[1])), str(r[0] // 100), r[3] / (r[1] / 3.3058)
            add(out["s"].setdefault(b, {}), ym, v)
            add(out["d"].setdefault(d, {}).setdefault(b, {}), ym, v)
            if r[0] >= c12 and r[0] // 100 == c12 // 100:
                add(out["ps"], b, v)
                add(out["pd"].setdefault(d, {}), b, v)

    def rnd(o):
        for k, v in o.items():
            if isinstance(v, dict):
                rnd(v)
            else:
                v[0] = round(v[0], 4)
    rnd(out)
    return {**out, "c12": c12}


def asof_today():
    return (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)).date()


SIDO_FULL = {"서울특별시": "서울", "부산광역시": "부산", "대구광역시": "대구", "인천광역시": "인천", "광주광역시": "광주", "대전광역시": "대전",
             "울산광역시": "울산", "세종특별자치시": "세종", "경기도": "경기", "강원도": "강원", "강원특별자치도": "강원", "충청북도": "충북",
             "충청남도": "충남", "전라북도": "전북", "전북특별자치도": "전북", "전라남도": "전남", "경상북도": "경북", "경상남도": "경남",
             "제주특별자치도": "제주", "제주도": "제주", "전남광주통합특별시": "전남"}


def sido_short(s):
    """'충청남도' → '충남' (청약홈 지역 이름과 같은 짧은 이름)"""
    s = (s or "").strip()
    return SIDO_FULL.get(s, s[:2] if s not in SIDO_FULL.values() else s)


def region_of_address(addr, sido, regions, dongs):
    """공고 주소 → 우리 지역코드. 시·구 이름이 모두 주소에 들어 있는 지역 중 가장 구체적인 것,
    같은 시에 구가 여럿인데 주소에 구가 없으면(새로 생긴 구 등) 주소의 법정동이 그 구 단지에 있는지로 고른다."""
    addr = (addr or "").replace("서해구", "서구")  # 인천 서구 새 이름
    sido_k = sido_short(sido)
    pair = {"광주", "전남"}  # 전남광주통합특별시: 청약홈 지역 이름이 어느 쪽으로 오든 둘 다 본다
    cand = [r for r in regions if r.get("sido") == sido_k or sido_k in pair and r.get("sido") in pair]
    toks = {}
    for r in cand:
        n = r["name"]
        if r.get("lc"):  # 광역시·도: '대구 중구' → 중구, '청주 상당구' → 청주·상당구, '충주시' → 충주, '보은군' → 보은군
            n = re.sub(rf"^{r['sido']}\s+", "", n)
            toks[r["code"]] = [r["city"], r["gu"]] if r.get("city") else [re.sub(r"시$", "", n)]
        elif sido_k in ("서울",) or n.endswith(("구", "군")) and sido_k == "인천":
            toks[r["code"]] = [n[2:] if n.startswith("인천") else n]
        else:  # 수원장안 → 수원, 장안 / 평택 → 평택
            city, rest = n[:2], n[2:]
            toks[r["code"]] = [city] + ([rest] if rest else [])
    hits = [r for r in cand if all(t in addr for t in toks[r["code"]])]
    if hits:
        return max(hits, key=lambda r: sum(len(t) for t in toks[r["code"]]))["code"]
    city_hits = [r for r in cand if toks[r["code"]][0] in addr]
    ds = set(re.findall(r"([가-힣0-9]*[가-힣](?:동|읍|면|리|가))(?=[\s,)\d]|$)", addr))
    for r in city_hits:
        if ds & dongs.get(r["code"], set()):
            return r["code"]
    if len(city_hits) == 1:
        return city_hits[0]["code"]
    by_dong = [r for r in cand if ds & dongs.get(r["code"], set())]  # 구 이름이 바뀐 곳(인천 중구 등): 법정동으로
    return by_dong[0]["code"] if len(by_dong) == 1 else None


def channel(by, hp, kind):
    """청약 신청처 구분: LH(LH청약플러스) / SH·GH·iH(지방공사 공공분양) / 민간참여(공공분양, 공고문 확인) / 청약홈(민영)"""
    if "apply.lh.or.kr" in hp or "한국토지주택공사" in by:
        return "LH"
    if kind == "국민":
        for key, name in (("서울주택도시", "SH"), ("경기주택도시", "GH"), ("인천도시공사", "iH")):
            if key in by:
                return name
        return "민간참여"  # 공공분양(국민주택)인데 시행사가 민간 — 신청처는 공고문 확인
    return "청약홈"


def build_remndr_apply(regions, dongs, today, since):
    """무순위·잔여세대(불법행위 재공급 포함) 공고 → 분양 목록과 같은 모양(rm=1). 칸 이름이 공고 종류마다 조금씩 달라 넓게 찾는다."""
    pp, mp = os.path.join(DATA, "remndr_pblanc.csv"), os.path.join(DATA, "remndr_mdl.csv")
    if not os.path.exists(pp):
        return []
    mdl = defaultdict(list)
    if os.path.exists(mp):
        with open(mp, encoding="utf-8") as f:
            for r in csv.DictReader(f):
                m = re.match(r"0*(\d+\.\d+)([A-Z]*)", r.get("HOUSE_TY") or "")
                if not m:
                    continue
                num = lambda k: int(r[k]) if (r.get(k) or "").isdigit() else 0
                mdl[r["HOUSE_MANAGE_NO"] + "|" + (r.get("PBLANC_NO") or "")].append(
                    {"ty": m.group(1).rstrip("0").rstrip(".") + m.group(2), "ex": round(float(m.group(1)), 2),
                     "sup": round(float(r.get("SUPLY_AR") or 0), 2), "n": num("SUPLY_HSHLDCO"), "p": num("LTTOT_TOP_AMOUNT")})
    out = []
    with open(pp, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            g = lambda k: (r.get(k) or "").strip()
            pick = lambda pat: sorted(v.strip() for k, v in r.items() if v and re.search(pat, k) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", v.strip()))
            rcp = pick(r"RCEPT_(BGNDE|ENDDE)$|RCPTDE$")
            rb, re_ = (rcp[0], rcp[-1]) if rcp else ("", "")
            pz, cb, ce = g("PRZWNER_PRESNATN_DE"), g("CNTRCT_CNCLS_BGNDE"), g("CNTRCT_CNCLS_ENDDE")
            if (g("RCRIT_PBLANC_DE") or rb) < since and not ((ce or re_) >= today):
                continue
            st = ("청약 예정" if rb and today < rb else "청약 중" if re_ and today <= re_ else
                  "청약 마감" if pz and today < pz else "계약 예정" if cb and today < cb else
                  "계약 중" if ce and today <= ce else "분양 완료")
            sido = sido_short(g("SUBSCRPT_AREA_CODE_NM") or g("HSSPLY_ADRES").split(" ")[0])
            no = g("HOUSE_MANAGE_NO")
            out.append({"no": no + ("-" + g("PBLANC_NO") if g("PBLANC_NO") and g("PBLANC_NO") != no else "") + "r",
                        "n": g("HOUSE_NM"), "a": g("HSSPLY_ADRES"), "g": region_of_address(g("HSSPLY_ADRES"), sido, regions, dongs),
                        "sido": sido, "st": st, "pb": g("RCRIT_PBLANC_DE"), "sp": rb, "rb": rb, "re": re_, "pz": pz, "cb": cb, "ce": ce,
                        "mv": g("MVN_PREARNGE_YM"), "hh": int(g("TOT_SUPLY_HSHLDCO") or 0) if g("TOT_SUPLY_HSHLDCO").isdigit() else 0,
                        "bc": g("CNSTRCT_ENTRPS_NM"), "by": g("BSNS_MBY_NM"), "kind": g("HOUSE_SECD_NM") or "무순위·잔여세대", "cap": False,
                        "url": g("PBLANC_URL"), "hp": g("HMPG_ADRES"), "ch": "무순위", "rm": 1,
                        "m": mdl.get(no + "|" + g("PBLANC_NO"), []) or mdl.get(no + "|", [])})
    return out


def build_rent_apply(regions, dongs, today, since, asof):
    """공공지원민간임대 공고 → 분양 목록과 같은 모양(rent=1). 금액은 청약홈 '공급금액'(만원, 최고값)."""
    pp, mp, cp = (os.path.join(DATA, f) for f in ("rent_pblanc.csv", "rent_mdl.csv", "rent_cmpet.csv"))
    if not (os.path.exists(pp) and os.path.exists(mp)):
        return []
    d8 = lambda v: f"{v[:4]}-{v[4:6]}-{v[6:8]}" if re.fullmatch(r"\d{8}", v or "") else (v or "")
    num = lambda v: int(v) if (v or "").isdigit() else 0
    gen = defaultdict(lambda: [0, 0])  # (공고, 모델) → 일반공급 [세대, 접수]
    if os.path.exists(cp):
        with open(cp, encoding="utf-8") as f:
            for r in csv.DictReader(f):
                if r.get("SPSPLY_KND_CODE") == "00":
                    gen[(r["HOUSE_MANAGE_NO"], r["MODEL_NO"])] = [num(r.get("SPSPLY_KND_HSHLDCO") or r.get("SUPLY_HSHLDCO")), num(r.get("REQ_CNT"))]
    mdl = defaultdict(list)
    with open(mp, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            ex = float(r.get("EXCLUSE_AR") or 0)
            e = {"ty": r.get("TP") or "", "ex": round(ex, 2), "sup": round(float(r.get("SUPLY_AR") or 0), 2), "n": num(r.get("SUPLY_HSHLDCO")), "p": num(r.get("SUPLY_AMOUNT"))}
            g_ = gen.get((r["HOUSE_MANAGE_NO"], r.get("MODEL_NO")))
            if g_ and g_[0]:
                e["g"], e["q1"] = g_
            mdl[r["HOUSE_MANAGE_NO"]].append(e)
    out = []
    with open(pp, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            g = lambda k: (r.get(k) or "").strip()
            rb, re_, pz, cb, ce = d8(g("SUBSCRPT_RCEPT_BGNDE")), d8(g("SUBSCRPT_RCEPT_ENDDE")), d8(g("PRZWNER_PRESNATN_DE")), d8(g("CNTRCT_CNCLS_BGNDE")), d8(g("CNTRCT_CNCLS_ENDDE"))
            pb = d8(g("RCRIT_PBLANC_DE"))
            mv_future = g("MVN_PREARNGE_YM") >= asof.strftime("%Y%m")
            if pb < since and not ((ce or re_) >= today) and not mv_future:
                continue
            st = ("청약 예정" if rb and today < rb else "청약 중" if re_ and today <= re_ else
                  "청약 마감" if pz and today < pz else "계약 예정" if cb and today < cb else
                  "계약 중" if ce and today <= ce else "분양 완료")
            ms = mdl.get(g("HOUSE_MANAGE_NO"), [])
            x = {"no": g("HOUSE_MANAGE_NO"), "n": g("HOUSE_NM"), "a": g("HSSPLY_ADRES"),
                 "g": region_of_address(g("HSSPLY_ADRES"), g("SUBSCRPT_AREA_CODE_NM"), regions, dongs), "sido": g("SUBSCRPT_AREA_CODE_NM"),
                 "st": st, "pb": pb, "sp": "", "rb": rb, "re": re_, "pz": pz, "cb": cb, "ce": ce, "mv": g("MVN_PREARNGE_YM"),
                 "hh": num(g("TOT_SUPLY_HSHLDCO")), "bc": "", "by": g("BSNS_MBY_NM"), "kind": g("HOUSE_DETAIL_SECD_NM") or "공공지원민간임대",
                 "cap": False, "url": g("PBLANC_URL"), "hp": g("HMPG_ADRES"), "ch": "민간임대", "rent": 1, "m": ms}
            G, Q = sum(m.get("g", 0) for m in ms), sum(m.get("q1", 0) for m in ms)
            if G and any("q1" in m for m in ms):
                x["cr"] = round(Q / G, 2)  # 일반공급 경쟁률
            out.append(x)
    return out


BLOCK_RE = re.compile(r"[A-Z]*-?\d+(?:-\d+)?\s*(?:BL|블록)|\d+\s*단지", re.I)
PHASE_RE = re.compile(r"사전청약|본청약|추가\s*입주자|추가|잔여세대|잔여|재공고")
SUPPLY_RE = re.compile(r"신혼희망타운(?:\(공공분양\))?|지분적립형\s*분양주택|토지임대부\s*분양주택|공공분양주택|\((?:국민|민영)\)")
NOISE_RE = re.compile(r"\((?:사전청약|본청약)\)|사전청약|본청약|추가\s*입주자\s*모집(?:공고)?|추가\s*모집|잔여세대(?:\s*입주자모집공고)?|입주자\s*모집(?:공고)?|재공고|\(\s*\)")


def _blocks(x):
    return frozenset(re.sub(r"\s|BL$|블록$", "", b.upper()).replace("블록", "") for b in BLOCK_RE.findall(x["n"] + " " + x["a"]))


def _zones(x):
    """지구·동 이름 조각: '수원당수 공공주택지구', '당수1지구', '당수동' → {'당수'} (시 이름·숫자는 뗀다)"""
    t = x["n"] + " " + x["a"]
    city = {c[:-1] for c in re.findall(r"(\S{2,}시)\s", x["a"])} | {c[:2] for c in re.findall(r"(\S{2,}시)\s", x["a"])}
    raw = re.findall(r"(\S+?)\s*(?:공공주택지구|택지개발지구|도시개발구역|지구)", t) + re.findall(r"(\S{2,}?)동(?:[\s,)]|$)", x["a"])
    out = set()
    for w in raw:
        w = re.sub(r"\d+$", "", re.sub(r"[^가-힣\d]", "", w))
        for c in city:
            if w.startswith(c) and len(w) > len(c) + 1:
                w = w[len(c):]
        if len(w) >= 2:
            out.add(w)
    return out


def _clean(n):
    return re.sub(r"\s+", " ", NOISE_RE.sub(" ", n)).strip(" -")


def group_apply(items, order):
    """한 단지에 공고가 여러 개면 묶는다. 묶인 공고에 grp(대표 공고 번호)·lab(탭 이름)·gn(단지 이름)을 붙인다.
    1) 같은 날 공급 방식별로 나눈 공고: 같은 주소·같은 공고일·같은 블록 (공공분양+지분적립형, 국민+민영 …)
    2) 같은 블록의 다른 날 공고: 사전청약 → 본청약, 추가모집·잔여세대 — 같은 시군구·같은 블록 번호·같은 지구 이름
    3) 같은 단지 이름의 다른 날 공고(민간임대 반복 모집 등): 같은 시군구·같은 이름
    1단지·2단지, S-5·S-6블록처럼 번호가 다르면 따로. 무순위·잔여세대(줍줍) 목록은 따로 둔다."""
    xs = [x for x in items if not x.get("rm")]
    par = list(range(len(xs)))

    def find(i):
        while par[i] != i:
            par[i] = par[par[i]]
            i = par[i]
        return i

    def join(L):
        for k in L[1:]:
            par[find(k)] = find(L[0])
    keys = defaultdict(list)
    for i, x in enumerate(xs):
        b, rent = _blocks(x), bool(x.get("rent"))
        keys[("day", re.sub(r"\s+", "", x["a"]), x["pb"], b, rent)].append(i)
        rg = x.get("g") or " ".join(x["a"].split()[:2])  # 시군구 코드가 없는 지방 공고는 주소 앞 두 낱말(예: 부산 강서구)
        if b and rg:
            for z in _zones(x):
                keys[("blk", rg, b, z, rent)].append(i)
        if rg:
            keys[("name", rg, re.sub(r"\s|\(.*?\)", "", _clean(x["n"])), b, rent)].append(i)  # 블록이 다르면(1BL·2BL) 따로
    for L in keys.values():
        if len(L) > 1:
            join(L)
    groups = defaultdict(list)
    for i, x in enumerate(xs):
        groups[find(i)].append(x)
    for L in groups.values():
        if len(L) < 2:
            continue
        lead = min(L, key=lambda x: (order[x["st"]], "" if True else "", -int(x["pb"].replace("-", "") or 0), -x.get("hh", 0)))
        same = [x for x in L if x["pb"] == lead["pb"]]
        many_days = len({x["pb"] for x in L}) > 1
        sup = {x["no"]: (SUPPLY_RE.search(x["n"]).group(0).strip("()") if SUPPLY_RE.search(x["n"]) else "") for x in L}
        many_sup = len(set(sup.values())) > 1
        # 단지 이름: 같은 날 공고끼리 앞부분이 같으면 그 부분, 아니면 대표 공고 이름에서 사전청약·공급 방식 같은 말을 뺀 것
        names = [_clean(x["n"]) for x in same]
        pre = os.path.commonprefix(names) if len(same) > 1 else names[0]
        if len(same) > 1 and not re.search(r"[\s()]$", pre):
            pre = pre[:max(pre.rfind(" "), pre.rfind("("), pre.rfind(")")) + 1]
        base = re.sub(r"[\s(]+$", "", pre).strip()
        if len(same) > 1 or not base:
            base = base or _clean(lead["n"])
        base = re.sub(r"\s+", " ", SUPPLY_RE.sub(" ", base)).strip() if many_sup else base
        base = base.rstrip(" (") or lead["n"]
        for x in L:
            parts = []
            if many_sup and sup[x["no"]]:
                parts.append(sup[x["no"]] + (")" if sup[x["no"]].count("(") > sup[x["no"]].count(")") else ""))
            if many_days:
                ph = PHASE_RE.search(x["n"])
                parts.append(((re.sub(r"\s", "", ph.group(0)).replace("추가입주자", "추가모집").replace("잔여", "잔여세대").replace("세대세대", "세대") + " ") if ph else "")
                             + f'{x["pb"][2:4]}.{int(x["pb"][5:7])} 공고')
            if not parts:  # 같은 날, 공급 방식 말이 없을 때: 이름에서 서로 다른 부분
                d = x["n"][len(os.path.commonprefix([y["n"] for y in same])):].strip(" ()")
                parts.append(d or x["n"])
            x.update({"grp": lead["no"], "lab": " · ".join(parts), "gn": base})
        labs = [x["lab"] for x in L]
        for x in L:  # 같은 달 공고가 둘이면 날짜까지
            if labs.count(x["lab"]) > 1 and many_days:
                x["lab"] = x["lab"].replace(f'{x["pb"][2:4]}.{int(x["pb"][5:7])} 공고', f'{x["pb"][2:4]}.{int(x["pb"][5:7])}.{int(x["pb"][8:10])} 공고')


def lh_key(name):
    """공고명 비교용: 띄어쓰기·괄호([정정공고] 포함)·'입주자모집공고'·'주택'·'지구' 같은 덧말을 뗀다
    (청약홈 '의정부법조타운지구 S3블록 공공분양주택' ↔ LH '의정부법조타운 S3블록 공공분양주택 입주자모집공고')"""
    n = re.sub(r"\(.*?\)|\[.*?\]", "", name or "")
    n = re.sub(r"입주자|모집|공고문?|잔여세대|추가|본청약|주택|아파트|지구|\s|[·,.]", "", n)
    return n.upper().replace("BL", "블록")


def link_lh(items):
    """LH가 접수하는 공고에 LH 청약플러스 상세 주소(lu)를 붙인다 (data/lh_notice.csv, scripts/collect_lh.py).
    이름이 같고(덧말 뗀 뒤) 블록 번호가 같고 게시일이 청약홈 공고일과 30일 안일 때만 — 애매하면 붙이지 않는다(그땐 LH 첫 화면)."""
    path = os.path.join(DATA, "lh_notice.csv")
    if not os.path.exists(path):
        return
    with open(path, encoding="utf-8") as f:
        lh = [r for r in csv.DictReader(f) if r.get("DTL_URL", "").startswith("https://apply.lh.or.kr/")]
    blk = lambda k: set(re.findall(r"[A-Z]*-?\d+블록", k))
    for x in items:
        if x.get("ch") != "LH" or not x.get("pb"):
            continue
        k, pb = lh_key(x["n"]), dt.date.fromisoformat(x["pb"][:10])
        best = []
        for r in lh:
            try:
                d = dt.datetime.strptime(r["PAN_NT_ST_DT"], "%Y.%m.%d").date()
            except ValueError:
                continue
            rk = lh_key(r["PAN_NM"])
            extra = lambda n: bool(re.search(r"잔여|추가", n))  # 첫 모집 ↔ 잔여세대 추가 모집은 다른 공고
            if abs((d - pb).days) > 30 or blk(rk) != blk(k) or extra(r["PAN_NM"]) != extra(x["n"]):
                continue
            sc = 1.0 if rk == k else difflib.SequenceMatcher(None, rk, k).ratio()
            if sc >= 0.85:
                best.append((sc, d, r["DTL_URL"]))
        best.sort(reverse=True)  # 점수 → 게시일 늦은 순: 같은 공고의 [정정공고]가 있으면 그게 최신 내용
        if best:
            x["lu"] = best[0][2]
            x["lp"] = sorted({re.search(r"panId=(\d+)", b[2]).group(1) for b in best if re.search(r"panId=(\d+)", b[2])})  # 원 공고·정정공고 모두 (평면도는 원 공고 팸플릿에서 뽑음)


def silv_match(x, groups):
    """분양 공고 x 와 같은 단지의 분양권 묶음 하나를 찾는다 — 엄격하게, 애매하면 None.
    1) 분양권 거래의 전용면적이 거의 다(80% 이상) 공고 주택형 면적(±0.06㎡)과 맞을 것 (차수·다른 단지 걸러짐)
    2) 그리고 동 이름이 공고 주소에 있거나, 단지명이 꽤 닮았을 것
    3) 후보가 둘 이상이면 점수 차가 뚜렷할 때만"""
    exs = [m["ex"] for m in x.get("m") or [] if m.get("ex")]
    if not exs:
        return None
    k = re.sub(r"\(.*?\)|\s|아파트|단지", "", x.get("n") or "")
    norm = lambda n: re.sub(r"\(.*?\)|\s|아파트|단지", "", n or "")
    merged = {}  # 띄어쓰기만 다른 같은 단지(예: '연희공원호반써밋파크에디션' · '연희공원 호반써밋 파크에디션')는 합친다
    for g in sorted(groups.values(), key=lambda g: -len(norm(g["n"]))):
        gk = norm(g["n"])  # 같은 동에서 앞에 지역 이름만 더 붙은 이름이면 같은 단지('인천 연희공원…' = '연희공원…'). 뒤에 붙는 '2차' 등은 다른 단지
        same = next((key for key, v in merged.items() if v["d"] == g["d"] and gk and key.endswith(gk)), gk)
        m = merged.setdefault(same, {"n": g["n"], "d": g["d"], "key": same, "rows": []})
        m["rows"] += [r for r in g["rows"] if r[6] != "입"]
    cands = []
    for gk, g in merged.items():
        rows = g["rows"]
        if not rows:
            continue
        fit = sum(1 for r in rows if any(abs(r[1] - e) <= 0.06 for e in exs)) / len(rows)  # 거래 건수 기준
        if fit < 0.8:
            continue
        sim = difflib.SequenceMatcher(None, gk, k).ratio()
        dong = bool(g["d"]) and g["d"] in (x.get("a") or "")
        if not (dong or sim >= 0.6):
            continue
        g["rows"] = sorted(rows)
        cands.append((fit + sim + (0.5 if dong else 0), g))
    cands.sort(key=lambda c: -c[0])
    if not cands or (len(cands) > 1 and cands[0][0] - cands[1][0] < 0.3):
        return None
    return cands[0][1]


def link_silv(apply, silv_by, asof):
    """분양 공고에 분양권 실거래를 붙인다: 주택형마다 최근 3개월(없으면 6개월) 거래 중간값 vs 그 주택형 최고 분양가.
    pq = [전용, 최고 분양가, 거래 중간값, 건수, 기간(개월), 마지막 거래일] — 거래가 가장 많은 주택형 하나"""
    used = {}
    for x in apply:
        if x.get("rent") or x.get("st") not in ("분양 완료", "계약 중", "계약 예정"):
            continue
        g = silv_match(x, silv_by.get(x.get("g")) or {})
        if not g:
            continue
        best = None
        for mon in (3, 6):
            cut = int((asof - dt.timedelta(days=mon * 30)).strftime("%Y%m%d"))
            rows = [r for r in g["rows"] if not r[4] and r[0] >= cut]
            for m in x["m"]:
                if not m.get("p") or not m.get("ex"):
                    continue
                rr = [r for r in rows if abs(r[1] - m["ex"]) <= 0.06]
                if len(rr) >= 2 and (best is None or len(rr) > best[3]):
                    best = [m["ex"], m["p"], median([r[3] for r in rr]), len(rr), mon, rr[-1][0]]
            if best:
                break
        if best:
            x["pq"] = best
            used.setdefault((x.get("g"), g["d"], g["key"]), []).append(x)
    for xs in used.values():  # 분양권 묶음 하나에 공고 여러 개(차수가 같은 이름으로 신고된 경우 등)가 걸리면 어느 쪽 거래인지 몰라 모두 뺀다
        if len({(re.sub(r"\s|[()]|본청약|사전청약|잔여세대|무순위", "", y["n"]), y["pq"][1]) for y in xs}) > 1:  # 띄어쓰기만 다른 같은 공고(무순위 등)는 같은 것으로. 분양가가 다르면 다른 차수
            for y in xs:
                y.pop("pq", None)


def load_unsold(regions):
    """data/unsold.json (통계청 KOSIS 시·군·구별 미분양, scripts/collect_unsold.py) → 사이트 지역 코드에 연결.
    통계는 '평택시'·'용인시'처럼 시 단위로 나오는 곳이 있어, 구가 있는 시(용인기흥 등)는 시 전체 숫자를 쓰고 w=1 로 표시.
    이름이 하나로만 맞을 때만 연결한다(인천 서구처럼 개편으로 애매하면 연결하지 않음)."""
    path = os.path.join(DATA, "unsold.json")
    if not os.path.exists(path):
        return None, {}, {}
    with open(path, encoding="utf-8") as f:
        t = json.load(f).get("t", {}).get("u")
    if not t:
        return None, {}, {}
    rows, by_sido, sido_tot = t["rows"], defaultdict(dict), {}
    for k, v in rows.items():
        sd, _, nm = k.partition("|")
        if nm == "계":
            sido_tot[sd] = v
        elif nm:
            by_sido[sd][nm] = v
    out = {}
    for r in regions:
        names = by_sido.get(r["sido"], {})
        nm = r["name"]
        if " " in nm and nm.split(" ", 1)[0] in (r["sido"], "강원", "경남"):  # '부산 중구' → '중구', '강원 고성군' → '고성군'
            nm = nm.split(" ", 1)[1]
        if nm == r["sido"] and r["sido"] in sido_tot and not names:  # 세종처럼 시·도 하나가 곧 지역
            out[r["code"]] = {"s": sido_tot[r["sido"]], "w": 0, "n": r["sido"]}
            continue
        hit = [n for n in (nm, nm + "시", nm + "군", nm + "구") if n in names]
        whole = 0
        if not hit:  # 구가 있는 시: '용인기흥' → '용인시'
            hit = [n for n in names if n.endswith("시") and len(n) >= 3 and nm.replace(" ", "").startswith(n[:-1]) and len(nm.replace(" ", "")) > len(n) - 1]
            whole = 1
        if len(hit) == 1:
            out[r["code"]] = {"s": names[hit[0]], "w": whole, "n": hit[0]}
    return t["months"], out, sido_tot


def build_apply(regions, dongs, asof):
    """청약홈 공고 → 분양 중·예정 목록 (화면용). 최근 1년 공고 + 계약이 아직 안 끝난 공고."""
    pp, mp = os.path.join(DATA, "applyhome_pblanc.csv"), os.path.join(DATA, "applyhome_mdl.csv")
    if not (os.path.exists(pp) and os.path.exists(mp)):
        return []
    # 경쟁률: (공고, 주택형) → 일반공급 세대·1/2순위 접수·해당/기타지역 경쟁률, 특별공급 세대·신청
    cmp, spr = defaultdict(dict), {}
    cpath, spath = os.path.join(DATA, "applyhome_cmpet.csv"), os.path.join(DATA, "applyhome_spsply.csv")
    if os.path.exists(cpath):
        with open(cpath, encoding="utf-8") as f:
            for r in csv.DictReader(f):
                c = cmp[(r["HOUSE_MANAGE_NO"], r["HOUSE_TY"])]
                rk, req = r["SUBSCRPT_RANK_CODE"], int(r["REQ_CNT"] or 0) if (r["REQ_CNT"] or "").isdigit() else 0
                if rk == "1":
                    c["g"] = int(r["SUPLY_HSHLDCO"] or 0)
                    c["q1"] = c.get("q1", 0) + req
                    c["rh" if r["RESIDE_SENM"] == "해당지역" else "ro"] = r["CMPET_RATE"]
                elif rk == "2":
                    c["q2"] = c.get("q2", 0) + req
    if os.path.exists(spath):
        with open(spath, encoding="utf-8") as f:
            for r in csv.DictReader(f):
                spr[(r["HOUSE_MANAGE_NO"], r["HOUSE_TY"])] = (int(r["SPSPLY_HSHLDCO"] or 0), int(r["REQ_TOTAL"] or 0))
    mdl = defaultdict(list)
    with open(mp, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            m = re.match(r"0*(\d+\.\d+)([A-Z]*)", r["HOUSE_TY"] or "")
            if not m:
                continue
            num = lambda k: int(r[k]) if (r.get(k) or "").isdigit() else 0
            e = {"ty": m.group(1).rstrip("0").rstrip(".") + m.group(2), "ex": round(float(m.group(1)), 2),
                 "sup": round(float(r["SUPLY_AR"] or 0), 2), "n": num("SUPLY_HSHLDCO") + num("SPSPLY_HSHLDCO"),
                 "p": num("LTTOT_TOP_AMOUNT")}
            key = (r["HOUSE_MANAGE_NO"], r["HOUSE_TY"])
            if key in cmp:
                e.update({k: v for k, v in cmp[key].items() if v not in (None, "")})
            if key in spr and spr[key][0]:
                e["s"], e["sq"] = spr[key]
            mdl[r["HOUSE_MANAGE_NO"]].append(e)
    # 청약 상태는 자료 기준일(asof)이 아니라 '오늘'(한국 시간, 사이트를 만드는 날) 기준
    today = (dt.datetime.utcnow() + dt.timedelta(hours=9)).strftime("%Y-%m-%d")
    since = (asof - dt.timedelta(days=365)).strftime("%Y-%m-%d")
    out = []
    with open(pp, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            g = lambda k: (r.get(k) or "").strip()
            end = g("CNTRCT_CNCLS_ENDDE") or g("RCEPT_ENDDE")
            mv_future = g("MVN_PREARNGE_YM") >= asof.strftime("%Y%m")  # 아직 입주 전 (공사 중)
            if g("RCRIT_PBLANC_DE") < since and not (end and end >= today) and not mv_future:
                continue
            if re.search(r"공가|분양전환|취소분|자격상실|제명|재건축매입|보류지", g("HOUSE_NM")):
                continue
            rb, re_, pz, cb, ce = g("RCEPT_BGNDE"), g("RCEPT_ENDDE"), g("PRZWNER_PRESNATN_DE"), g("CNTRCT_CNCLS_BGNDE"), g("CNTRCT_CNCLS_ENDDE")
            sp = g("SPSPLY_RCEPT_BGNDE") or rb
            # 실제 접수일: 특별공급·1순위·2순위 접수일 칸이 있으면 그 마지막 날까지만 '청약 중'
            rk = sorted(v for k, v in r.items() if v and re.fullmatch(r"\d{4}-\d{2}-\d{2}", v.strip())
                        and re.match(r"(SPSPLY_RCEPT|GNRL_RNK[12])_.*(BGNDE|ENDDE|RCPTDE)$", k))
            if rk and any(k.startswith("GNRL_RNK") and (r.get(k) or "").strip() for k in r):  # 순위별 접수일이 있을 때만
                re_ = rk[-1].strip()
            st = ("청약 예정" if sp and today < sp else "청약 중" if re_ and today <= re_ else
                  "청약 마감" if pz and today < pz else "계약 예정" if cb and today < cb else
                  "계약 중" if ce and today <= ce else "분양 완료")
            out.append({"no": g("HOUSE_MANAGE_NO"), "n": g("HOUSE_NM"), "a": g("HSSPLY_ADRES"), "g": region_of_address(g("HSSPLY_ADRES"), g("SUBSCRPT_AREA_CODE_NM"), regions, dongs),
                        "sido": g("SUBSCRPT_AREA_CODE_NM"), "st": st, "pb": g("RCRIT_PBLANC_DE"), "sp": sp, "rb": rb, "re": re_, "pz": pz, "cb": cb, "ce": ce,
                        "mv": g("MVN_PREARNGE_YM"), "hh": int(g("TOT_SUPLY_HSHLDCO") or 0), "bc": g("CNSTRCT_ENTRPS_NM"), "by": g("BSNS_MBY_NM"),
                        "kind": g("HOUSE_DTL_SECD_NM"), "cap": g("PARCPRC_ULS_AT") == "Y", "url": g("PBLANC_URL"), "hp": g("HMPG_ADRES"),
                        "ch": channel(g("BSNS_MBY_NM"), g("HMPG_ADRES"), g("HOUSE_DTL_SECD_NM")),
                        "m": mdl.get(g("HOUSE_MANAGE_NO"), [])})
            ms = out[-1]["m"]
            gsum, q1sum = sum(x.get("g", 0) for x in ms), sum(x.get("q1", 0) for x in ms)
            if gsum and any("q1" in x for x in ms):
                out[-1]["cr"] = round(q1sum / gsum, 2)  # 1순위 평균 경쟁률(일반공급, 해당+기타지역)
            # 1순위에서 모든 주택형이 예비입주자까지 채울 만큼(공급 세대의 6배 = 공급 + 예비 500%) 접수되면 2순위는 열리지 않는다
            # → 1순위 끝난 뒤엔 '청약 마감'. (공급 세대만 넘었다고 마감으로 보면 안 된다: 2026.12.9 세종 L6·L7이 실제로는 2순위 접수 중이었음.
            #   지난 공고 2,500여 건으로 확인: 6배 이상이면 2순위 접수자가 있던 경우 684건 중 11건, 1배 기준이면 1,264건 중 423건)
            r1 = sorted(v.strip() for k, v in r.items() if k.startswith("GNRL_RNK1_") and re.fullmatch(r"\d{4}-\d{2}-\d{2}", (v or "").strip()))
            full1 = ms and all(x.get("g") and x.get("q1", 0) >= x["g"] * 6 for x in ms if x.get("g"))  and any(x.get("g") for x in ms)
            if r1 and st == "청약 중" and today > r1[-1] and full1:
                out[-1]["st"], out[-1]["re"] = ("청약 마감" if pz and today < pz else "계약 예정"), r1[-1]
    link_lh(out)
    out += build_rent_apply(regions, dongs, today, since, asof)
    out += build_remndr_apply(regions, dongs, today, since)
    order = {"청약 중": 0, "청약 예정": 1, "청약 마감": 2, "계약 예정": 3, "계약 중": 4, "분양 완료": 5}
    group_apply(out, order)
    out.sort(key=lambda x: (order[x["st"]], x["sp"] if x["st"] in ("청약 중", "청약 예정") else "", "" if x["st"] in ("청약 중", "청약 예정") else x["pb"]), reverse=False)
    done = [x for x in out if x["st"] == "분양 완료"]
    done.sort(key=lambda x: x["pb"], reverse=True)
    return [x for x in out if x["st"] != "분양 완료"] + done


def main():
    global BLD
    make_page.write()  # web/ 의 화면 코드를 합쳐 site/index.html 로
    for cp in (os.path.join(DATA, "coords.csv"), os.path.join(DATA, "centers.csv")):  # 정문 좌표 → 있으면 단지 가운데로 덮어씀
        if os.path.exists(cp):
            with open(cp, encoding="utf-8") as f:
                COORDS.update({r["aptSeq"]: (float(r["lat"]), float(r["lng"])) for r in csv.DictReader(f)})
    if os.path.exists(os.path.join(DATA, "status.json")):  # 수집 점검 결과도 사이트 자료에 싣는다
        os.makedirs(os.path.join(OUT), exist_ok=True)
        with open(os.path.join(DATA, "status.json"), encoding="utf-8") as f:
            dump(os.path.join(OUT, "status.json"), json.load(f))
    BLD = load_bld()
    load_kapt()
    load_applyhome()
    with open(os.path.join(DATA, "regions.json"), encoding="utf-8") as f:
        regions = json.load(f)

    latest = 0
    all_trades, names, codes, search = {}, {}, {}, []
    per_region = {}
    for reg in regions:
        cx, tr = load_region(reg["code"])
        per_region[reg["code"]] = (cx, tr)
        for seq, rows in tr.items():
            if rows:
                latest = max(latest, rows[-1][0])
    # 국토부 자료에 가끔 이웃 구 단지가 섞여 온다(예: 강북구 조회에 도봉구 단지 2건).
    # 단지번호 앞 5자리 구에도 같은 단지가 있으면 그쪽으로 합쳐 지도·목록에 두 번 나오지 않게 한다.
    # (화성·인천·광주처럼 구가 새로 나뉜 곳은 옛 구 번호가 지금 목록에 없어 그대로 둔다)
    for code, (cx, tr) in per_region.items():
        for seq in [s for s in tr if s[:5] != code and s[:5] in per_region and s in per_region[s[:5]][1]]:
            home = per_region[seq[:5]][1][seq]
            have = {tuple(r[:4]) for r in home}
            home += [r for r in tr.pop(seq) if tuple(r[:4]) not in have]
            home.sort()
            cx.pop(seq, None)
    asof =dt.datetime.strptime(str(latest), "%Y%m%d").date() if latest else dt.date.today()
    cut3m = int((asof - dt.timedelta(days=91)).strftime("%Y%m%d"))
    asof_n = int(asof.strftime("%Y%m%d"))
    months = []
    y, m = asof.year, asof.month
    for _ in range(36):
        months.append(y * 100 + m)
        m -= 1
        if m == 0:
            y, m = y - 1, 12
    months.reverse()
    midx = {ym: i for i, ym in enumerate(months)}
    total_vol = [0] * 36
    local = set()  # 예전엔 지방 거점 도시를 지도에만 뒀다. 이제 광역시도 합계·순위·최근 목록에 함께 넣는다
    sido_g = defaultdict(list)                         # 시·도별 단지 1년 변동률(같은 단지끼리 비교)
    sido_vol = defaultdict(lambda: [0] * 36)          # 시·도별 월 거래량
    sido_p84 = defaultdict(lambda: [[] for _ in range(36)])  # 시·도별 월 84㎡ 거래가(취소·시세 제외 거래 빼고)

    region_out = []
    reg_nx = {}  # 시·군·구 → 단지 화면용 파일 조각 수
    hh_by = {}  # 단지 → 세대수 (신고가 목록에서 믿을 만한 것을 고를 때)
    us_months, us_by, us_sido = load_unsold(regions)
    silv_by = {}  # 지역별 분양권 묶음 — 분양 공고와 맞춰 웃돈 보기
    new84 = {}  # 지역별 최근 7년 안 준공 단지의 84㎡ 최근 거래가 — 분양가와 비교용
    n_rent = 0
    map_cx = []
    cut1y = asof_n - 10000  # 지도 전세가: 최근 1년 안 전세만 (오래된 전세는 시세로 보이면 안 됨)
    find_by = defaultdict(list)  # 단지 찾기: 시·도별 (화면에서 고른 시·도 파일만 받음)
    for reg in regions:
        code = reg["code"]
        cx, tr = per_region[code]
        items = []
        CITY["cur"] = "인천" if reg["name"] in ("제물포구", "영종구", "검단구") else reg["name"][:2]
        rents = load_rents(code)
        for seq, rows in tr.items():
            c = cx.get(seq, {"aptNm": seq})
            s = summarize(seq, c, rows, cut3m, asof_n, rents.get(seq), asof)
            items.append(s)
            all_trades[seq] = rows
            names[seq] = s["n"]
            codes[seq] = code
            p_ = s.get("p") or {}  # 검색 결과에 바로 보여줄 최근 거래가(대표 평형)·세대수
            search.append([seq, s["n"], s["d"], code, p_.get("v", 0), round(p_.get("a", 0)), s.get("hh") or 0])
        for it in items:
            hh_by[it["s"]] = it.get("hh") or 0
            fe = find_entry(code, it, tr[it["s"]], rents.get(it["s"]), cut1y)
            if fe:
                find_by[reg["sido"]].append(fe)
        items.sort(key=lambda s: (-s["c3"], -s["n36"]))
        mark_leaders(items)
        dump(os.path.join(OUT, "c", f"{code}.json"), items)
        y0 = asof.year - 7
        new84[code] = [it["p"]["v"] for it in items if str(it.get("y") or "")[:4].isdigit() and int(str(it["y"])[:4]) >= y0
                       and it.get("p") and 84 <= it["p"]["a"] < 86]
        for it in items:  # 지도용: 좌표가 있고 최근 거래가 있는 단지
            if "la" in it and "p" in it:
                y = str(it.get("y") or "")[:4]
                map_cx.append([it["la"], it["lo"], it["n"], code, it["s"], it["p"]["v"], it["p"]["a"], it.get("g"), it.get("hh"), it.get("d", ""),
                               int(y) if y.isdigit() else None, it.get("h", 0), it.get("sl", ""), it.get("dj", 0),
                               it["jv"]["v"] if it.get("jv") and it["jv"]["dt"] >= cut1y else None, it.get("jr")])
        dump(os.path.join(OUT, "t", f"{code}.json"), {seq: tr[seq] for seq in tr})
        # 단지 화면용: 매매+전월세를 단지 번호로 나눈 작은 파일 (지역 전체를 받지 않게). 화면의 loadCx 와 같은 규칙
        reg_nx[code], shards = shard_complexes(tr, rents)
        for k, part in enumerate(shards):
            dump(os.path.join(OUT, "x", f"{code}-{k}.json"), part)
        dump(os.path.join(OUT, "ra", f"{code}.json"), region_ppa(tr, {it["s"]: it.get("d") or "" for it in items}, asof_n))
        n_rent += sum(len(v) for v in rents.values())
        silv = load_silv(code)
        silv_by[code] = silv
        s_list = []
        for k, g in silv.items():
            sm = summarize(k, {"aptNm": g["n"], "umdNm": g["d"], "jibun": g["j"]}, g["rows"], cut3m, asof_n)
            s_list.append(sm)
        s_list.sort(key=lambda x: (-x["c3"], -x["n36"]))
        dump(os.path.join(OUT, "s", f"{code}.json"), {"list": s_list, "rows": {k: g["rows"] for k, g in silv.items()}})
        vol = [0] * 36
        p84m = [[] for _ in range(36)]
        for rows in tr.values():
            for r in rows:
                i = midx.get(r[0] // 100)
                if i is None or r[4]:
                    continue
                vol[i] += 1
                if code not in local:
                    total_vol[i] += 1
                sido_vol[reg["sido"]][i] += 1
                if area_type(r[1]) == 84:
                    p84m[i].append(r[3])
                    sido_p84[reg["sido"]][i].append(r[3])
        p84 = [s["p"]["v"] for s in items
               if "p" in s and 84 <= s["p"]["a"] <= 85 and s["p"]["dt"] >= cut3m]
        # 같은 단지끼리 비교한 1년 변동률의 중간값 (지역 안의 거래 구성 변화에 덜 흔들림)
        gs = [s["g"] for s in items if "g" in s]
        sido_g[reg["sido"]].extend(gs)
        g = round(median([x * 10 for x in gs]) / 10, 1) if len(gs) >= 5 else None
        # 최근 1년 요약 (엑셀 '전체요약'과 같은 항목)
        cut12 = int((asof - dt.timedelta(days=365)).strftime("%Y%m%d"))
        y_ok, y_cx, y_ppa, y84 = [], 0, [], []
        for rows in tr.values():
            for r in rows:
                if r[0] < cut12:
                    continue
                if r[4]:
                    y_cx += 1
                    continue
                y_ok.append(r[3])
                y_ppa.append(r[3] / (r[1] / 3.3058))
                if area_type(r[1]) == 84:
                    y84.append(r[3])
        s12 = {"n": len(y_ok), "avg": round(sum(y_ok) / len(y_ok)) if y_ok else None,
               "med": median(y_ok), "ppa": round(sum(y_ppa) / len(y_ppa)) if y_ppa else None,
               "a84": round(sum(y84) / len(y84)) if y84 else None, "cx": y_cx}
        jrs = [s["jr"] for s in items if "jr" in s]
        # 84㎡ 전세(월세 0) 거래가 월별 중간값, 최근 6개월 — 분양 '입주 예정'에서 동네 전세 흐름으로
        jm = defaultdict(list)
        for rr in rents.values():
            for r in rr:
                i = midx.get(r[0] // 100)
                if i is not None and i >= 30 and r[4] == 0 and area_type(r[1]) == 84:
                    jm[i].append(r[3])
        jm6 = [[months[i], median(jm[i]) if len(jm[i]) >= 3 else None, len(jm[i])] for i in range(30, 36)]
        j84 = [s["jv"]["v"] for s in items if "jv" in s and "p" in s and 84 <= s["p"]["a"] <= 85 and s["jv"]["dt"] >= cut3m]
        region_out.append({**reg, "jr": median(jrs) if len(jrs) >= 5 else None, "nj": len(jrs),
                           "j84": median(j84), "nj84": len(j84), "jm": jm6, "s12": s12, "ns": len(s_list), "nc": len(items), "m84": median(p84), "n84": len(p84),
                           "vol": vol, "med": [median(x) for x in p84m], "g": g, "ng": len(gs), "nx": reg_nx[reg["code"]],
                           "v3": sum(vol[33:36]), **({"us": us_by[reg["code"]]} if reg["code"] in us_by else {})})

    REG_SIDO.update({r["code"]: r["sido"] for r in regions})
    recent = add_hh([x for x in load_daily(names, codes, all_trades) if x["g"] not in local], hh_by)
    mode = "new"
    if not recent:
        # 아직 '새로 신고된 거래' 기록이 없을 때: 가장 최근 계약일 기준 거래로 대신한다.
        mode = "contract"
        cut = int((asof - dt.timedelta(days=RECENT_DAYS)).strftime("%Y%m%d"))
        for seq, rows in all_trades.items():
            if codes[seq] in local:
                continue
            for r in rows:
                if r[0] >= cut:
                    it = with_prev({"k": str(r[0]), "s": seq, "g": codes[seq], "n": names[seq],
                                    "dt": r[0], "a": r[1], "f": r[2], "v": r[3], "x": r[4],
                                    "h": 0 if r[4] else int(is_new_high(rows, r))}, rows, r)
                    if r[5]:
                        it["d"] = 1
                    recent.append(it)
        recent.sort(key=lambda x: (-x["dt"], -x["v"]))

    cut7 = int((asof - dt.timedelta(days=RECENT_DAYS)).strftime("%Y%m%d"))
    n7 = h7 = 0
    sido_of = {r["code"]: r["sido"] for r in regions}
    n7s = defaultdict(lambda: [0, 0])  # 시도별 지난 7일 [거래, 신고가]
    for seq, rows in all_trades.items():
        if codes[seq] in local:
            continue
        for r in rows:
            if r[0] >= cut7 and not r[4]:
                hi = int(is_new_high(rows, r))
                n7 += 1
                h7 += hi
                n7s[sido_of.get(codes[seq], "")][0] += 1
                n7s[sido_of.get(codes[seq], "")][1] += hi
    all84_now, all84_ago = [], []
    for code in per_region:
        if code in local:
            continue
        for rows in per_region[code][1].values():
            for r in rows:
                if r[4] or area_type(r[1]) != 84:
                    continue
                i = midx.get(r[0] // 100)
                if i is not None and i >= 33:
                    all84_now.append(r[3])
                elif i is not None and 21 <= i <= 23:
                    all84_ago.append(r[3])
    m84_all = median(all84_now)
    dump(os.path.join(OUT, "regions.json"), region_out)
    # 지도: 단지 + 지역·동 묶음(중심 = 단지 좌표 중간값, 가격 = 84㎡ 대표가 중간값)
    def agg(rows):
        p84 = [r[5] for r in rows if 84 <= r[6] < 86]
        j84 = [r[14] for r in rows if 84 <= r[6] < 86 and r[14]]
        ppa = [round(r[5] * 3.3058 / r[6]) for r in rows if r[5] and r[6]]  # 평당가(만원) = 단지 최근 거래가 ÷ 전용면적(평) — 사이트 다른 화면과 같은 기준
        return [round(statistics.median([r[0] for r in rows]), 5), round(statistics.median([r[1] for r in rows]), 5), len(rows),
                median(p84) if len(p84) >= 3 else None, median(j84) if len(j84) >= 3 else None, median(ppa) if len(ppa) >= 3 else None]
    by_r, by_d = defaultdict(list), defaultdict(list)
    with open(os.path.join(DATA, "regions.json"), encoding="utf-8") as f:
        sido_of = {x["code"]: x["sido"] for x in json.load(f)}
    by_s = defaultdict(list)
    for r in map_cx:
        by_r[r[3]].append(r)
        if r[3] in sido_of:
            by_s[sido_of[r[3]]].append(r)
        by_d[(r[3], r[9])].append(r)
    for sd, L in find_by.items():
        L.sort(key=lambda e: -sum(b[1] for b in e[9].values()))
        dump(os.path.join(OUT, "find", f"{sd}.json"), {"asof": asof_n, "b": [[k, lo, hi] for k, lo, hi in FIND_B], "list": L})
    dongs = {code: {c.get("umdNm", "").split()[-1] for c in per_region[code][0].values() if c.get("umdNm")} for code in per_region}
    apply = build_apply(regions, dongs, asof_today())
    link_silv(apply, silv_by, asof)
    for x in apply:  # 분양가 vs 주변 새 아파트 시세 (단지 화면 '주변 새 아파트와 비교'와 같은 기준)
        p84 = [m["p"] for m in x.get("m") or [] if m.get("p") and math.floor(m.get("ex") or 0) == 84]
        v = new84.get(x.get("g")) or []
        if p84 and len(v) >= 3 and not x.get("rent"):
            x["nv"] = [max(p84), median(v), len(v)]
    dump(os.path.join(OUT, "apply.json"), {"asof": asof_today().strftime("%Y%m%d"), "items": apply})
    dump(os.path.join(OUT, "apply-now.json"), {"asof": asof_today().strftime("%Y%m%d"), "items": [x for x in apply if x.get("st") != "분양 완료"]})  # 홈 첫 화면용 (전체 목록의 약 5%)
    os.makedirs(os.path.join(OUT, "a"), exist_ok=True)  # 공고 하나씩 — 검색엔진용 미리 그린 화면(functions/a)이 가볍게 읽도록
    for f in glob.glob(os.path.join(OUT, "a", "*.json")):
        os.remove(f)
    for x in apply:
        if re.fullmatch(r"[0-9A-Za-z_-]+", str(x.get("no") or "")):
            dump(os.path.join(OUT, "a", f"{x['no']}.json"), x)
    print(f"분양 목록 {len(apply)}건 (진행 중 {sum(x['st'] != '분양 완료' for x in apply)}건, 지역 못 찾음 {sum(not x['g'] for x in apply)}건)")
    # 동 범위(scripts/build_bnd.py 결과)를 그대로 화면용으로 복사
    bsrc, bdst = os.path.join(DATA, "bnd"), os.path.join(OUT, "bnd")
    if os.path.isdir(bsrc):
        os.makedirs(bdst, exist_ok=True)
        for fn in os.listdir(bsrc):
            with open(os.path.join(bsrc, fn), "rb") as fi, open(os.path.join(bdst, fn), "wb") as fo:
                fo.write(fi.read())
    rentals = build_rentals(regions, map_cx)
    build_rh(regions, per_region, rentals, cut3m, asof_n)
    dump(os.path.join(OUT, "map.json"), {
        "cols": ["lat", "lng", "name", "region", "seq", "price", "area", "chg1y", "hh", "dong", "year", "newhigh", "sale", "leader", "jeonse", "jratio"],
        "bb": map_boxes(map_cx, rentals),  # 시·군·구 → 단지가 있는 범위 (화면에 걸치는 곳만 data/mc 를 받음)
        "rg": {k: agg(v) for k, v in by_r.items()},
        "sd": {k: agg(v) for k, v in by_s.items()},  # 전국을 한눈에 볼 때(지도 많이 줄였을 때) 시·도 하나씩
        "dg": [[k[0], k[1]] + agg(v) for k, v in by_d.items() if len(v) >= 2]})
    # 지도 가까이 볼 때만 쓰는 자료: 시·군·구마다 실거래 단지 cx · 거래 없는 단지 rt · 입주 전 분양 ap
    ym_now = asof_today().strftime("%Y%m")
    rt_by, ap_by = defaultdict(list), defaultdict(list)
    for r in rentals:
        rt_by[r[2]].append(r)
    for x in apply:  # 진행 중인 공고는 apply-now.json 에 있으므로 여기엔 '분양 완료·입주 전'만
        if x.get("st") == "분양 완료" and (x.get("mv") or "") >= ym_now:
            ap_by[x.get("g")].append(x)
    for reg in regions:
        c = reg["code"]
        dump(os.path.join(OUT, "mc", f"{c}.json"), {"cx": by_r.get(c, []), "rt": rt_by[c], "ap": ap_by[c]})
    dump(os.path.join(OUT, "rentals.json"), {"cols": ["kaptCode", "name", "region", "lat", "lng", "hh", "dong", "topFlr", "useYm", "bcompany", "heat", "hall", "sale", "road", "price", "area", "dt", "chg1y"], "items": rentals,
                                                 "cx": [c for c in map_cx if c[12]]})  # cx: 실거래도 있는 임대·혼합 단지 (임대 탭)
    search += [[f"k{r[0]}", r[1], r[12], r[2]] + ([r[14], round(r[15]), r[5]] if len(r) > 14 else []) for r in rentals]  # 검색에서도 찾게 (k로 시작 = 거래 없는 단지, 3번째 = 임대/혼합/분양)
    print(f"지도용 거래 없는 단지 {len(rentals)}곳 (임대·혼합 {sum(1 for r in rentals if r[12] in ("임대", "혼합"))})")
    dump(os.path.join(OUT, "search.json"), search)
    # 날짜별 화면이 그날 신고분 전체로 계산되도록, 날짜 단위로 통째로 담는다(최근 신고일 3일 전부 + 그 이전은 신고가만)
    days = sorted({x["k"] for x in recent}, reverse=True)[:3]
    keep = [x for x in recent if x["k"] in days] + [x for x in recent if x["k"] not in days and x.get("h")][:600]
    dump(os.path.join(OUT, "recent.json"), {"mode": mode, "items": keep})
    # 날짜별 기록은 지우지 않고 계속 쌓는다: data/day/날짜.json(그날 신고분 전체) + days.json(날짜별 건수)
    if mode == "new":
        allday = add_hh([x for x in load_daily(names, codes, all_trades, days=None) if x["g"] not in local], hh_by)
        byday = defaultdict(list)
        for x in allday:
            byday[x["k"]].append(x)
        idx = {}
        for d, L in byday.items():
            dump(os.path.join(OUT, "day", f"{d}.json"), {"items": L})
            ok = [x for x in L if not x["x"]]
            sd = defaultdict(lambda: [0, 0])
            for x in ok:
                k = REG_SIDO.get(x["g"])
                if k:
                    sd[k][0] += 1
                    sd[k][1] += x["h"]
            idx[d] = {"n": len(ok), "h": sum(x["h"] for x in ok), "s": dict(sd)}
        dump(os.path.join(OUT, "days.json"), idx)
        news = fav_news(allday)
        for reg in region_out:  # 새 거래가 없는 지역도 빈 파일을 만들어 '없음'과 '못 받음'을 구분
            dump(os.path.join(OUT, "n", f"{reg['code']}.json"), news.get(reg["code"], {}))
    # 상승·보합·하락 거래: 같은 단지·같은 평형의 직전 정상 거래보다 1% 넘게 비싸면 상승, 1% 넘게 싸면 하락, 그 사이 보합
    # (취소·시세 제외·직거래는 비교에서 뺀다) — 시·군·구·월별 [상승, 보합, 하락] 건수. 묶음(시·도, 권역)은 화면에서 더한다
    ud = defaultdict(lambda: [[0, 0, 0] for _ in months])
    for seq, rows in all_trades.items():
        code = codes[seq]
        if code in local:
            continue
        last = {}
        for r in rows:
            if r[4] or r[5]:
                continue
            t = area_type(r[1]); pv = last.get(t); i = midx.get(r[0] // 100)
            if pv and i is not None:
                q = r[3] / pv[3] - 1
                ud[code][i][0 if q > 0.01 else 2 if q < -0.01 else 1] += 1
            last[t] = r
    sido_ud = defaultdict(lambda: [[0, 0, 0] for _ in months])
    for code, v in ud.items():
        for i, x in enumerate(v):
            for j in range(3):
                sido_ud[sido_of.get(code, "")][i][j] += x[j]
    def up_pct(v):  # 상승거래 비중(%) — 비교 30건 미만 달은 비움
        return [round(u / (u + f + d) * 100, 1) if u + f + d >= 30 else None for u, f, d in v]
    idx = idx if mode == "new" else {}
    rank = build_rank(all_trades, codes, regions, asof, local, names, OUT)
    rank["ud"] = {"m": months, "r": dict(ud)}
    dump(os.path.join(OUT, "rank.json"), rank)
    print(f"순위: 주간 {len(rank['w'])}회 · 월간 {len(rank['m'])}회 · 분기 {len(rank['q'])}회 · 반기 {len(rank['h'])}회")
    ds = {}  # 시·도마다 '새로 신고된 거래'를 처음 기록한 날 — 그 전 날짜는 비교할 이전 자료가 없어 0이 아니라 '집계 전'
    for d in sorted(idx if mode == "new" else {}):
        for k in idx[d]["s"]:
            ds.setdefault(k, d)
    dump(os.path.join(OUT, "meta.json"), {"asof": asof_n, "months": months, "vol": total_vol, "ds": ds,
                                          "sv": {k: v for k, v in sido_vol.items()},
                                          "sp": {k: [median(x) if len(x) >= 30 else None for x in v] for k, v in sido_p84.items()},
                                          "sg": {k: round(median([x * 10 for x in v]) / 10, 1) for k, v in sido_g.items() if len(v) >= 30},
                                          "su": {k: up_pct(v) for k, v in sido_ud.items() if k}, "sun": {k: [sum(x) for x in v] for k, v in sido_ud.items() if k},
                                          "n7": n7, "h7": h7, "n7s": dict(n7s), "m84": m84_all,
                                          "built": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
                                          "trades": sum(len(v) for k, v in all_trades.items() if codes[k] not in local),
                                          "complexes": sum(1 for k in all_trades if codes[k] not in local), "rents": n_rent,
                                          "mxp": sorted({q.split("-")[0] for q, c in codes.items() if q.split("-")[0] != c}),
                                          **({"usm": us_months, "uss": us_sido} if us_months else {})})
    print(f"기준일 {asof}, 단지 {len(all_trades)}, 최근목록 {len(recent)} ({mode})")
    write_sitemap(search, regions, asof_n, apply)


def write_sitemap(search, regions, asof_n, apply=None):
    """구글·네이버에 알릴 주소 목록: 메뉴 화면 + 시·도 + 시·군·구 + 단지(한 단지 = 한 주소, 화면의 대표 주소와 같게)"""
    from urllib.parse import quote
    base = "https://jipdojang.pages.dev"
    day = f"{str(asof_n)[:4]}-{str(asof_n)[4:6]}-{str(asof_n)[6:8]}" if asof_n else ""
    urls = [("/", "1.0"), ("/map", "0.8"), ("/bunyang", "0.8"), ("/ipju", "0.8"), ("/rank", "0.7"), ("/trend", "0.7")]
    urls += [(f"/m/s/{quote(sd)}", "0.6") for sd in dict.fromkeys(r["sido"] for r in regions)]
    urls += [(f"/m/{r['code']}", "0.6") for r in regions]
    urls += [(f"/a/{x['no']}", "0.6") for x in (apply or []) if re.fullmatch(r"[0-9A-Za-z_-]+", str(x.get("no") or ""))]
    # 매매 거래가 없는 단지(임대 등)는 번호 앞에 k가 붙어 있고 화면 주소가 /k/번호 다
    urls += [(f"/k/{x[0][1:]}" if x[0][0] == "k" else f"/c/{x[3]}/{quote(x[0])}", "0.5") for x in search if x[0] and x[3]]
    # 한 파일이 크면(4만 개·5MB) 구글이 '가져올 수 없음'으로 오래 머무는 일이 있어, 메뉴·지역·청약 1개 + 단지 1만 개씩으로 나누고 목록 파일로 묶는다
    lm = f"<lastmod>{day}</lastmod>" if day else ""
    # 단지는 저마다 마지막 거래 계약일을 적는다. 모두 오늘 날짜로 적으면 구글이 날짜를 믿지 않는다
    last = {}
    for r in regions:
        p = os.path.join(OUT, "c", f"{r['code']}.json")
        for c in (json.load(open(p, encoding="utf-8")) if os.path.exists(p) else []):
            d = str(max((c.get("p") or {}).get("dt") or 0, (c.get("jv") or {}).get("dt") or 0))
            if len(d) == 8:
                last[f"/c/{r['code']}/{quote(c['s'])}"] = f"<lastmod>{d[:4]}-{d[4:6]}-{d[6:]}</lastmod>"
    head = len(urls) - sum(1 for u, _ in urls if u.startswith(("/c/", "/k/")))
    parts = [("main", urls[:head])] + [(f"c{i // 10000 + 1}", urls[i:i + 10000]) for i in range(head, len(urls), 10000)]
    root = os.path.dirname(OUT)
    for name, chunk in parts:
        with open(os.path.join(root, f"sitemap-{name}.xml"), "w", encoding="utf-8") as f:
            f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
            for u, pr in chunk:
                f.write(f"  <url><loc>{base}{u}</loc>{last.get(u, "") if u.startswith(("/c/", "/k/")) else "" if u.startswith("/a/") else lm}<priority>{pr}</priority></url>\n")
            f.write("</urlset>\n")
    with open(os.path.join(root, "sitemap.xml"), "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
        for name, _ in parts:
            f.write(f"  <sitemap><loc>{base}/sitemap-{name}.xml</loc>{lm}</sitemap>\n")
        f.write("</sitemapindex>\n")
    print(f"사이트맵 {len(urls):,}개 주소 · 파일 {len(parts)}개")


if __name__ == "__main__":
    main()

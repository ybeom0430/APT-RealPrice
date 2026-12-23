"""데이터 정합성 점검: 수집한 원자료와 사이트에 실리는 자료가 서로 맞는지 매일 대조한다.

check_data.py가 '수집이 돌았는지'를 본다면, 이 점검은 '들어온 값이 맞는지'를 본다.
사용: python scripts/build_site.py && python scripts/audit_data.py
결과: data/audit.json {at, problems, warnings, stats}
문제(problems)가 있으면 종료 코드 1 → 수집 작업이 실패로 표시되고 메일이 간다.

점검 항목
  A. 원자료(매매)
     A1 값 범위: 전용면적 5~350㎡, 층 -5~90, 거래금액 300만~300억 원, 계약일이 파일의 달과 같은지
     A2 완전히 같은 줄 수 (호수가 공개되지 않아 같은 층·같은 면적·같은 값 거래는 원래 같은 줄로 온다 → 기록만)
  B. 날짜별 신고 기록 ↔ 원자료
     B1 날짜별 기록(data/daily)의 거래가 원자료에 모두 있는지
     B2 사이트 날짜 파일(day/날짜.json) 건수 = 날짜 목록(days.json) 건수
  C. 신고가 표시
     C1 신고가로 표시된 거래: 이전 최고가가 있고, 그보다 비싸고, 이전 최고가 날짜가 더 앞인지
     C2 하루 신고가 비율이 비정상으로 높지 않은지(50건 이상인 날 50% 초과면 계산 오류 의심)
  D. 지도 위치
     D1 단지 좌표가 자기 시군구 경계 안(1km 여유)에 있는지
     D3 같은 단지가 지도에 두 번 나오지 않는지
     D2 단지 가운데 위치가 정문 좌표에서 500m 넘게 떨어지지 않았는지
  E. 단지 정보
     E1 타입별 세대수 합(전체를 다 센 단지)이 단지 세대수와 10% 넘게 다르지 않은지
  F. 청약 일정
     F1 상태(청약 예정·중·마감, 계약 예정·중, 분양 완료)가 오늘 날짜와 일정에 맞는지
"""
import csv
import datetime as dt
import glob
import json
import math
import os
import sys
from collections import Counter, defaultdict

ROOT = os.environ.get("APT_ROOT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
OUT = os.path.join(ROOT, "site", "data")


def jload(p):
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def csv_rows(p):
    if not os.path.exists(p):
        return []
    with open(p, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def meters(a, b):
    return math.hypot((a[0] - b[0]) * 111000, (a[1] - b[1]) * 111000 * math.cos(math.radians(a[0])))


def trade_key(r):
    return (r["aptSeq"], int(r["dealYear"]), int(r["dealMonth"]), int(r["dealDay"]), r["excluUseAr"].strip(), (r["floor"] or "").strip(), r["dealAmount"].replace(",", "").strip())


def main():
    now = dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)
    problems, warnings, stats = [], [], {}
    regions = jload(os.path.join(DATA, "regions.json"))
    rname = {r["code"]: (r.get("sido", "") + " " + r["name"]).strip() for r in regions}

    # ── A. 원자료 ──
    bad, dup, total, keys = Counter(), 0, 0, set()
    samples = defaultdict(list)
    for code in rname:
        for p in sorted(glob.glob(os.path.join(DATA, "trades", code, "*.csv"))):
            ym = os.path.basename(p)[:6]
            seen = set()
            for r in csv_rows(p):
                total += 1
                k = trade_key(r)
                keys.add(k)
                line = tuple(r.values())
                if line in seen:
                    dup += 1
                seen.add(line)
                why = []
                try:
                    a, amt = float(r["excluUseAr"]), int(r["dealAmount"].replace(",", ""))
                    fl = int(r["floor"]) if (r["floor"] or "").strip().lstrip("-").isdigit() else 0
                    if not 5 <= a <= 350:
                        why.append("면적")
                    if not -5 <= fl <= 90:
                        why.append("층")
                    if not 300 <= amt <= 3_000_000:
                        why.append("금액")
                    if f'{int(r["dealYear"])}{int(r["dealMonth"]):02d}' != ym:
                        why.append("계약월")
                    dt.date(int(r["dealYear"]), int(r["dealMonth"]), int(r["dealDay"]))
                except (ValueError, KeyError):
                    why.append("형식")
                for w in why:
                    bad[w] += 1
                    if len(samples[w]) < 3:
                        samples[w].append(f'{rname[code]} {r["aptSeq"]} {r["dealYear"]}.{r["dealMonth"]}.{r["dealDay"]} {r["excluUseAr"]}㎡ {r["floor"]}층 {r["dealAmount"]}')
    stats["매매 원자료"] = total
    for w, n in bad.items():
        msg = f"A1 값 범위: {w} 이상 {n:,}건 (예: {' / '.join(samples[w])})"
        (problems if w in ("형식", "계약월") or n > max(20, total * 0.001) else warnings).append(msg)
    stats["같은 줄 거래"] = dup

    # ── B. 날짜별 기록 ↔ 원자료 ──
    miss, dn, local = [], 0, {r["code"] for r in regions if r.get("lc")}
    for p in sorted(glob.glob(os.path.join(DATA, "daily", "*.csv"))):
        for r in csv_rows(p):
            if r["aptSeq"][:5] not in rname:
                continue
            dn += 1
            if trade_key(r) not in keys:
                ym = f'{int(r["dealYear"])}{int(r["dealMonth"]):02d}'
                months_have = os.path.exists(os.path.join(DATA, "trades", r["aptSeq"][:5], f"{ym}.csv"))
                if months_have:  # 오래돼 원자료 보관 기간(36개월)을 넘긴 달은 빼고
                    miss.append(f'{os.path.basename(p)[:10]} {r["aptSeq"]} {r["dealYear"]}.{r["dealMonth"]}.{r["dealDay"]}')
    stats["날짜별 기록"] = dn
    if miss:
        (problems if len(miss) > max(5, dn * 0.005) else warnings).append(
            f"B1 날짜별 기록 중 원자료에 없는 거래 {len(miss):,}건 (예: {', '.join(miss[:3])}) — 신고 뒤 면적·금액이 정정되면 생김")
    site = os.path.exists(os.path.join(OUT, "days.json"))
    if site:
        idx = jload(os.path.join(OUT, "days.json"))
        wrong = []
        for d, v in idx.items():
            p = os.path.join(OUT, "day", f"{d}.json")
            if not os.path.exists(p):
                wrong.append(f"{d}(파일 없음)")
                continue
            items = jload(p)["items"]
            ok = [x for x in items if not x["x"]]
            if len(ok) != v["n"] or sum(x["h"] for x in ok) != v["h"]:
                wrong.append(f'{d}(목록 {v["n"]}/{v["h"]} ≠ 파일 {len(ok)}/{sum(x["h"] for x in ok)})')
            # ── C. 신고가 ──
            bad_h = [x for x in ok if x["h"] and not ("pv" in x and x["v"] > x["pv"] and x.get("pd", 0) < x["dt"])]
            if bad_h:
                problems.append(f"C1 {d} 신고가 표시 모순 {len(bad_h)}건 (예: {bad_h[0]['n']} {bad_h[0]['v']:,} vs 이전 {bad_h[0].get('pv')})")
            if len(ok) >= 50 and v["h"] > len(ok) * 0.5:
                problems.append(f"C2 {d} 신고가 비율 {v['h']}/{len(ok)} ({v['h'] / len(ok) * 100:.0f}%) — 계산 오류 의심")
        if wrong:
            problems.append(f"B2 날짜 파일 건수 불일치 {len(wrong)}일: {', '.join(wrong[:5])}")
        stats["날짜 파일"] = len(idx)

    # ── D. 지도 위치 ──
    if site:
        from shapely.geometry import Point, Polygon
        from shapely.ops import unary_union
        from shapely.prepared import prep
        bnd = {}
        for p in glob.glob(os.path.join(DATA, "bnd", "*.json")):
            polys = []
            for v in jload(p).values():
                for ring in v.get("p", []):
                    if len(ring) >= 3:
                        polys.append(Polygon([(q[1], q[0]) for q in ring]).buffer(0))
            if polys:
                bnd[os.path.basename(p)[:5]] = prep(unary_union(polys).buffer(0.011))  # 약 1km 여유
        m = jload(os.path.join(OUT, "map.json"))
        m["cx"] = [c for p in sorted(glob.glob(os.path.join(OUT, "mc", "*.json"))) for c in jload(p)["cx"]]
        ci = {c: i for i, c in enumerate(m["cols"])}
        out, checked = [], 0
        twice = [s for s, n in Counter(c[ci["seq"]] for c in m["cx"]).items() if n > 1]
        if twice:
            problems.append(f"D3 지도에 두 번 나오는 단지 {len(twice)}곳: {', '.join(twice[:5])}")
        for c in m["cx"]:
            g = c[ci["region"]]
            if g in bnd:
                checked += 1
                if not bnd[g].contains(Point(c[ci["lng"]], c[ci["lat"]])):
                    out.append(f'{c[ci["name"]]}({rname.get(g, g)})')
        stats["지도 단지(경계 대조)"] = checked
        if out:
            (problems if len(out) > max(10, checked * 0.01) else warnings).append(
                f"D1 시군구 경계 밖 단지 {len(out)}곳: {', '.join(out[:8])}")
    co = {r["aptSeq"]: (float(r["lat"]), float(r["lng"])) for r in csv_rows(os.path.join(DATA, "coords.csv"))}
    far = []
    for r in csv_rows(os.path.join(DATA, "centers.csv")):
        if r["aptSeq"] in co:
            d = meters(co[r["aptSeq"]], (float(r["lat"]), float(r["lng"])))
            if d > 500:
                far.append((d, r["aptSeq"]))
    if far:
        far.sort(reverse=True)
        warnings.append(f"D2 가운데 위치가 정문에서 500m 넘게 떨어진 단지 {len(far)}곳 (가장 먼 곳 {far[0][1]} {far[0][0]:.0f}m) — 아주 큰 단지면 정상")

    # ── E. 단지 정보 ──
    hh = {}
    for r in csv_rows(os.path.join(DATA, "bld.csv")):
        if (r.get("hhld") or "").isdigit() and int(r["hhld"]):
            hh[r["aptSeq"]] = int(r["hhld"])
    sums, full = defaultdict(int), set()
    for r in csv_rows(os.path.join(DATA, "area.csv")):
        if r.get("full") == "1" and (r.get("n") or "").isdigit():
            sums[r["aptSeq"]] += int(r["n"])
            full.add(r["aptSeq"])
    off = sorted(((abs(sums[s] - hh[s]) / hh[s], s, sums[s], hh[s]) for s in full if s in hh and hh[s] >= 100), reverse=True)
    off = [x for x in off if x[0] > 0.10]
    stats["면적표 대조 단지"] = sum(1 for s in full if s in hh and hh[s] >= 100)
    if off:
        warnings.append(f"E1 타입별 세대수 합이 단지 세대수와 10% 넘게 다른 단지 {len(off)}곳 (예: "
                        + ", ".join(f"{s} {a}/{b}세대" for _, s, a, b in off[:4]) + ") — 임대동·상가 세대 포함 여부 차이일 수 있음")

    # ── F. 청약 일정 ──
    if site and os.path.exists(os.path.join(OUT, "apply.json")):
        ap = jload(os.path.join(OUT, "apply.json"))
        t = f'{ap["asof"][:4]}-{ap["asof"][4:6]}-{ap["asof"][6:]}'
        rule = {
            "청약 예정": lambda x: not x.get("sp") or t < x["sp"],
            "청약 중": lambda x: (not x.get("sp") or x["sp"] <= t) and (not x.get("re") or t <= x["re"]),
            "청약 마감": lambda x: (not x.get("sp") or x["sp"] <= t) and (not x.get("pz") or t < x["pz"]),
            "계약 예정": lambda x: not x.get("cb") or t < x["cb"],
            "계약 중": lambda x: (not x.get("cb") or x["cb"] <= t) and (not x.get("ce") or t <= x["ce"]),
            "분양 완료": lambda x: not x.get("ce") or x["ce"] < t or not x.get("cb"),
        }
        wrong = [f'{x["n"]}({x["st"]})' for x in ap["items"] if x["st"] in rule and not rule[x["st"]](x)]
        stats["청약 공고"] = len(ap["items"])
        if wrong:
            problems.append(f"F1 청약 상태가 일정과 안 맞는 공고 {len(wrong)}건: {', '.join(wrong[:5])}")

    res = {"at": now.strftime("%Y-%m-%d %H:%M"), "problems": problems, "warnings": warnings, "stats": stats}
    with open(os.path.join(DATA, "audit.json"), "w", encoding="utf-8") as f:
        json.dump(res, f, ensure_ascii=False, indent=1)
    print("정합성 점검", res["at"], "|", ", ".join(f"{k} {v:,}" for k, v in stats.items()))
    for p in problems:
        print("  ✗ 문제:", p)
    for w in warnings:
        print("  △ 참고:", w)
    if not problems:
        print("  ✓ 문제 없음")
    summ = os.environ.get("GITHUB_STEP_SUMMARY")
    if summ:
        with open(summ, "a", encoding="utf-8") as f:
            f.write("## 데이터 정합성 점검\n" + "".join(f"- ✗ {p}\n" for p in problems) + "".join(f"- △ {w}\n" for w in warnings)
                    + ("- ✓ 문제 없음\n" if not problems else ""))
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())

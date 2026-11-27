"""단지 평형별 면적(전유·공용·공급) 시험: 건축물대장 전유공용면적을 단지 지번으로 전부 받아 타입별로 묶는다.
사용: probe_area.py 11410-4982 11710-8865 ...  (aptSeq; data/complexes 에서 지번을 찾는다)
결과: data/test/_area_<aptSeq>.json
"""
import csv, glob, json, os, sys, urllib.parse
from collections import Counter, defaultdict
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import collect_trades as ct

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def find(seq):
    for f in glob.glob(os.path.join(ROOT, "data", "complexes", "*.csv")):
        with open(f, encoding="utf-8") as fh:
            for r in csv.DictReader(fh):
                if r["aptSeq"] == seq:
                    return r
    return None


def pages(c):
    rows, page, calls = [], 1, 0
    while True:
        q = {"serviceKey": ct.load_key(), "_type": "json", "numOfRows": "1000", "pageNo": str(page), "sigunguCd": c["sggCd"],
             "bjdongCd": c["umdCd"], "platGbCd": "0" if c.get("landCd", "1") == "1" else "1", "bun": c["bonbun"], "ji": c["bubun"]}
        text = ct.fetch("https://apis.data.go.kr/1613000/BldRgstHubService/getBrExposPubuseAreaInfo?" + urllib.parse.urlencode(q))
        calls += 1
        body = json.loads(text)["response"]["body"]
        it = body.get("items") or {}
        it = it.get("item", []) if isinstance(it, dict) else it
        it = [it] if isinstance(it, dict) else it
        rows += it
        if not it or len(rows) >= int(body.get("totalCount") or 0) or page >= 30:
            return rows, calls, int(body.get("totalCount") or 0)
        page += 1


for seq in sys.argv[1:]:
    c = find(seq)
    if not c:
        print(seq, "단지 없음"); continue
    rows, calls, total = pages(c)
    units = defaultdict(lambda: {"ex": 0.0, "pub": defaultdict(float), "purp": ""})
    for r in rows:
        if r.get("mainPurpsCdNm") not in ("아파트", "공동주택") and "아파트" not in (r.get("etcPurps") or ""):
            pass
        k = (r.get("mgmBldrgstPk"), r.get("dongNm"), r.get("hoNm"))
        u = units[k]
        a = float(r.get("area") or 0)
        if r.get("exposPubuseGbCdNm") == "전유":
            u["ex"] += a; u["purp"] = (u["purp"] or r.get("etcPurps") or r.get("mainPurpsCdNm") or "")
        else:
            u["pub"][(r.get("etcPurps") or "").strip() or "기타"] += a
    purp_all = Counter()
    for u in units.values():
        for p, a in u["pub"].items():
            purp_all[p] += 1
    types = defaultdict(list)
    for (pk, dn, ho), u in units.items():
        if u["ex"] > 0:
            types[round(u["ex"], 2)].append(u)
    out = {"seq": seq, "name": c["aptNm"], "rows": len(rows), "total": total, "calls": calls, "units": len(units),
           "pub_names": purp_all.most_common(30),
           "types": [{"ex": ex, "n": len(L), "pub_med": sorted(round(sum(u["pub"].values()), 2) for u in L)[len(L) // 2],
                      "pub_sample": {p: round(a, 2) for p, a in L[0]["pub"].items()}} for ex, L in sorted(types.items())]}
    os.makedirs(os.path.join(ROOT, "data", "test"), exist_ok=True)
    with open(os.path.join(ROOT, "data", "test", f"_area_{seq}.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print(seq, c["aptNm"], "rows", len(rows), "/", total, "calls", calls, "types", len(types))

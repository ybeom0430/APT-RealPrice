"""통계청(KOSIS) 국토교통부 미분양 통계 → data/unsold.json

- 시·군·구별 미분양현황 (116/DT_MLTM_2082)
- 공사완료후 미분양현황 (116/DT_MLTM_5328, 준공 후 미분양)
월 1회 발표(약 한 달 늦음). 최근 13개월을 시도·시군구 이름 그대로 저장하고,
사이트 코드와의 연결은 build_site.py 에서 한다.
"""
import json, os, sys, urllib.parse, urllib.request

KEY = os.environ.get("KOSIS_KEY", "").strip()
OUT = os.path.join(os.path.dirname(__file__), "..", "data", "unsold.json")
URL = "https://kosis.kr/openapi/Param/statisticsParameterData.do"
TABLES = {"u": "DT_MLTM_2082", "c": "DT_MLTM_5328"}


def fetch(tbl, n):
    best = None
    for lv in (2, 3, 4):  # 표마다 분류 단계 수가 달라서 맞는 것을 찾는다
        q = {"method": "getList", "apiKey": KEY, "format": "json", "jsonVD": "Y", "orgId": "116", "tblId": tbl,
             "itmId": "ALL", "prdSe": "M", "newEstPrdCnt": str(n), **{f"objL{i}": "ALL" for i in range(1, lv + 1)}}
        with urllib.request.urlopen(f"{URL}?{urllib.parse.urlencode(q)}", timeout=60) as r:
            d = json.loads(r.read().decode("utf-8"))
        if isinstance(d, list):
            return d
        best = d
    raise RuntimeError(f"{tbl}: {best}")


def main():
    if not KEY:
        print("KOSIS_KEY 없음 → 미분양 건너뜀"); return
    out = {"src": "국토교통부 미분양주택현황보고 (KOSIS)", "t": {}}
    for k, tbl in TABLES.items():
        try:
            rows = fetch(tbl, 13)
        except Exception as e:
            print(f"{tbl} 실패: {e}"); continue
        items = sorted({x.get("ITM_NM") for x in rows})
        lvls = sorted({tuple(x.get(f"C{i}_NM") is not None for i in range(1, 5)) for x in rows})
        print(f"{tbl}: {len(rows)}행 · 항목 {items} · 분류 {lvls}")
        months = sorted({x["PRD_DE"] for x in rows})
        # 분류 이름을 '시도|시군구|…' 로 이어 붙여 키로 쓴다 (항목이 여러 개면 첫 항목 = 합계 성격만)
        item0 = rows[0].get("ITM_ID")
        ser = {}
        for x in rows:
            if x.get("ITM_ID") != item0:
                continue
            key = "|".join(x[f"C{i}_NM"].strip() for i in range(1, 5) if x.get(f"C{i}_NM"))
            try:
                v = int(float(x["DT"]))
            except (TypeError, ValueError):
                v = None
            ser.setdefault(key, {})[x["PRD_DE"]] = v
        out["t"][k] = {"tbl": tbl, "item": rows[0].get("ITM_NM"), "months": months,
                       "rows": {key: [m.get(p) for p in months] for key, m in sorted(ser.items())}}
        sample = [kk for kk in out["t"][k]["rows"] if kk.startswith("경기")][:40]
        print("  경기 예시:", sample)
    if not out["t"]:
        sys.exit("미분양 자료를 하나도 못 받았어요")
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print("저장:", OUT)


if __name__ == "__main__":
    main()

"""청약홈(한국부동산원) 아파트 분양 공고와 주택형(공급면적·분양가) 수집.

전국 자료가 몇천~몇만 줄뿐이라 매번 전부 다시 받는다 (호출 20회 안팎).
  data/applyhome_pblanc.csv  공고: 주택관리번호, 단지명, 공급위치, 지역, 공고일, 입주예정월, 시공사, 총공급세대, 공고 링크
  data/applyhome_mdl.csv     주택형: 주택관리번호, 주택형, 공급면적, 공급세대(일반+특별), 분양가(최고)
수도권(서울·경기·인천) 공고만 남긴다.

사용: python scripts/collect_applyhome.py
"""
import csv
import json
import os
import sys
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import collect_trades as ct  # noqa: E402

ROOT = os.environ.get("APT_ROOT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
BASE = "https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/"
AREAS = {"서울", "경기", "인천"}
P_COLS = ["HOUSE_MANAGE_NO", "HOUSE_NM", "HSSPLY_ADRES", "SUBSCRPT_AREA_CODE_NM", "RCRIT_PBLANC_DE",
          "MVN_PREARNGE_YM", "CNSTRCT_ENTRPS_NM", "TOT_SUPLY_HSHLDCO", "HOUSE_DTL_SECD_NM", "PBLANC_URL"]
M_COLS = ["HOUSE_MANAGE_NO", "HOUSE_TY", "SUPLY_AR", "SUPLY_HSHLDCO", "SPSPLY_HSHLDCO", "LTTOT_TOP_AMOUNT"]


def fetch_all(op):
    rows, page = [], 1
    while True:
        q = {"serviceKey": ct.load_key(), "page": str(page), "perPage": "1000"}
        data = json.loads(ct.fetch(BASE + op + "?" + urllib.parse.urlencode(q)))
        items = data.get("data") or []
        rows += items
        if not items or page * 1000 >= int(data.get("totalCount") or 0):
            return rows
        page += 1


def write(path, cols, rows):
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        for r in rows:
            w.writerow({c: ("" if r.get(c) is None else str(r.get(c)).strip()) for c in cols})


def main():
    pb = [r for r in fetch_all("getAPTLttotPblancDetail") if (r.get("SUBSCRPT_AREA_CODE_NM") or "").strip() in AREAS]
    keep = {r["HOUSE_MANAGE_NO"] for r in pb}
    md = [r for r in fetch_all("getAPTLttotPblancMdl") if r.get("HOUSE_MANAGE_NO") in keep]
    pb.sort(key=lambda r: (r.get("RCRIT_PBLANC_DE") or "", r["HOUSE_MANAGE_NO"]))
    md.sort(key=lambda r: (r["HOUSE_MANAGE_NO"], r.get("HOUSE_TY") or ""))
    write(os.path.join(DATA, "applyhome_pblanc.csv"), P_COLS, pb)
    write(os.path.join(DATA, "applyhome_mdl.csv"), M_COLS, md)
    ct.write_status("applyhome", pblanc=len(pb), models=len(md), errors=0)
    print(f"수도권 분양 공고 {len(pb)}건, 주택형 {len(md)}건")


if __name__ == "__main__":
    main()

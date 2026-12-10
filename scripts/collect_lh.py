"""LH 청약플러스 분양 공고 목록 수집 (공공데이터포털: 한국토지주택공사_분양임대공고문 조회 서비스).

쓰는 곳: 사이트 '분양'에서 LH가 접수하는 공고의 버튼을 LH 청약플러스 그 공고 화면(DTL_URL)으로 바로 연결.
분양주택(05)·신혼희망타운(39)만, 최근 약 1년 반 게시분을 전부 받는다 (호출 10회 안팎).
  data/lh_notice.csv         PAN_ID, 공고명, 지역, 상태, 게시일, 마감일, 유형, 상세 주소
  data/status/lh_notice.json 받은 건수·응답 모양(문제가 생겼을 때 보려고)

사용: python scripts/collect_lh.py
"""
import csv
import datetime as dt
import json
import os
import sys
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import collect_trades as ct  # noqa: E402

ROOT = os.environ.get("APT_ROOT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
URL = "https://apis.data.go.kr/B552555/lhLeaseNoticeInfo1/lhLeaseNoticeInfo1"
KINDS = ("05", "39")  # 분양주택, 신혼희망타운
COLS = ["PAN_ID", "PAN_NM", "CNP_CD_NM", "PAN_SS", "PAN_NT_ST_DT", "CLSG_DT", "UPP_AIS_TP_NM", "AIS_TP_CD_NM", "DTL_URL"]


def rows_in(obj):
    """응답 모양이 [ {dsSch..}, {dsList:[..]} ] 등으로 감싸져 있어도 공고 줄(PAN_NM 이 있는 사전)만 골라낸다"""
    if isinstance(obj, dict):
        if "PAN_NM" in obj:
            return [obj]
        return [r for v in obj.values() for r in rows_in(v)]
    if isinstance(obj, list):
        return [r for v in obj for r in rows_in(v)]
    return []


def fetch_kind(kind, start, end, log):
    out, page = [], 1
    while page <= 30:
        q = {"ServiceKey": ct.load_key(), "PG_SZ": "100", "PAGE": str(page), "UPP_AIS_TP_CD": kind,
             "PAN_NT_ST_DT": start, "CLSG_DT": end,  # 안내서 이름
             "PAN_ST_DT": start.replace(".", ""), "PAN_ED_DT": end.replace(".", "")}  # 실제로 먹는 이름 (응답 dsSch 에 보임)
        text = ct.fetch(URL + "?" + urllib.parse.urlencode(q))
        try:
            data = json.loads(text)
        except ValueError:
            log.append({"kind": kind, "page": page, "not_json": text[:300]})
            raise RuntimeError("LH 응답이 JSON 이 아닙니다: " + text[:200])
        rows = rows_in(data)
        if page == 1:
            log.append({"kind": kind, "shape": json.dumps(data, ensure_ascii=False)[:600]})
        out += rows
        total = int(next((r.get("ALL_CNT") for r in rows if r.get("ALL_CNT")), 0) or 0)
        if not rows or len(out) >= total:
            return out
        page += 1
    return out


def main():
    today = dt.date.today()
    start = (today - dt.timedelta(days=540)).strftime("%Y.%m.%d")
    end = today.strftime("%Y.%m.%d")  # 게시일 기준 기간
    log, rows = [], []
    try:
        for k in KINDS:
            rows += fetch_kind(k, start, end, log)
    finally:
        os.makedirs(os.path.join(DATA, "status"), exist_ok=True)
        with open(os.path.join(DATA, "status", "lh_notice.json"), "w", encoding="utf-8") as f:
            json.dump({"at": dt.datetime.utcnow().isoformat() + "Z", "n": len(rows), "range": [start, end], "log": log}, f, ensure_ascii=False, indent=1)
    seen, uniq = set(), []
    for r in rows:
        if r.get("PAN_ID") and r["PAN_ID"] not in seen:
            seen.add(r["PAN_ID"])
            uniq.append(r)
    if not uniq:
        sys.exit("LH 공고를 하나도 못 받았어요 — data/status/lh_notice.json 확인")  # 빈 목록으로 덮어쓰지 않음
    with open(os.path.join(DATA, "lh_notice.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=COLS, extrasaction="ignore")
        w.writeheader()
        for r in uniq:
            w.writerow({c: str(r.get(c) or "").strip() for c in COLS})
    print(f"LH 공고 {len(uniq)}건")


if __name__ == "__main__":
    main()

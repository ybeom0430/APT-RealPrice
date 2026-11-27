"""K-apt(공동주택관리정보시스템) 단지 기본정보 수집.

1) 단지 목록: AptListService4/getSigunguAptList4 (시군구별) → data/kapt_list.csv (매번 새로 받음, 지역당 1~2회)
2) 기본정보: AptBasisInfoServiceV5/getAphusBassInfoV5 (단지별) → data/kapt.csv
   한 번 받은 단지는 다시 조회하지 않는다. 새 단지만 조회.

건축물대장 지번으로 못 찾는 택지지구 새 아파트(블록 지번)와, 여러 단지가
하나로 묶여 등록된 대단지의 단지별 세대수를 보완한다.

사용: python scripts/collect_kapt.py --budget 4500
"""
import argparse
import csv
import json
import os
import sys
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import collect_trades as ct  # noqa: E402

ROOT = os.environ.get("APT_ROOT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
LIST = os.path.join(DATA, "kapt_list.csv")
OUT = os.path.join(DATA, "kapt.csv")
BASE = "https://apis.data.go.kr/1613000/"
LIST_COLS = ["kaptCode", "kaptName", "bjdCode", "sgg"]
COLS = ["kaptCode", "kaptName", "bjdCode", "doroJuso", "hhld", "dong", "topFlr", "useDate",
        "bcompany", "heat", "hall", "sale", "m60", "m85", "m135", "m136"]
MAP = {"hhld": "kaptdaCnt", "dong": "kaptDongCnt", "topFlr": "kaptTopFloor", "useDate": "kaptUsedate",
       "bcompany": "kaptBcompany", "heat": "codeHeatNm", "hall": "codeHallNm", "sale": "codeSaleNm",
       "m60": "kaptMparea60", "m85": "kaptMparea85", "m135": "kaptMparea135", "m136": "kaptMparea136",
       "doroJuso": "doroJuso", "kaptName": "kaptName", "bjdCode": "bjdCode"}


class Limit(Exception):
    pass


def get(path, params):
    q = dict(params, serviceKey=ct.load_key(), _type="json")
    try:
        text = ct.fetch(BASE + path + "?" + urllib.parse.urlencode(q))
    except RuntimeError as e:
        if "429" in str(e):
            raise Limit()
        raise
    try:
        data = json.loads(text)
    except ValueError:
        if "LIMITED" in text.upper() or ">22<" in text or ">23<" in text:
            raise Limit()
        raise RuntimeError(text[:200])
    resp = data.get("response", data)
    code = (resp.get("header") or {}).get("resultCode")
    if code in ("22", "23"):
        raise Limit()
    if code not in ("00", "000", None):
        raise RuntimeError(str(resp.get("header")))
    return resp.get("body") or {}


def as_list(body):
    items = body.get("items")
    if isinstance(items, dict):
        items = items.get("item", [])
    if items is None:
        items = body.get("item", [])
    return items if isinstance(items, list) else [items]


def clean(v):
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v).strip() if v is not None else ""


def regions():
    with open(os.path.join(DATA, "regions.json"), encoding="utf-8") as f:
        return [r["code"] for r in json.load(f)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--budget", type=int, default=4500)
    ap.add_argument("--skip-list", action="store_true", help="단지 목록은 다시 받지 않음")
    a = ap.parse_args()
    used = 0

    # 1) 단지 목록 (시군구별)
    lst = {}
    if os.path.exists(LIST):
        with open(LIST, encoding="utf-8") as f:
            lst = {r["kaptCode"]: r for r in csv.DictReader(f)}
    try:
        if not a.skip_list:
            asked = set()
            for code in regions():
              for sgg in (code, code[:4] + "0"):  # 새 행정코드로 0건이면 옛 코드로 한 번 더
                if sgg in asked:
                    break
                asked.add(sgg)
                page, n = 1, 0
                while True:
                    body = get("AptListService4/getSigunguAptList4", {"sigunguCode": sgg, "numOfRows": "1000", "pageNo": str(page)})
                    used += 1
                    items = as_list(body)
                    n += len(items)
                    for it in items:
                        lst[it["kaptCode"]] = {"kaptCode": it["kaptCode"], "kaptName": clean(it.get("kaptName")),
                                               "bjdCode": clean(it.get("bjdCode")), "sgg": code}
                    if page * 1000 >= int(body.get("totalCount") or 0) or not items:
                        break
                    page += 1
                if n:
                    break
    except Limit:
        print("단지 목록을 받다가 호출 한도에 도달")
    with open(LIST, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=LIST_COLS)
        w.writeheader()
        for k in sorted(lst):
            w.writerow(lst[k])

    # 2) 기본정보 (새 단지만)
    done = {}
    if os.path.exists(OUT):
        with open(OUT, encoding="utf-8") as f:
            done = {r["kaptCode"]: r for r in csv.DictReader(f)}
    todo = [k for k in sorted(lst) if k not in done]
    got = err = 0
    limit_hit = False

    def save():
        with open(OUT, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=COLS)
            w.writeheader()
            for k in sorted(done):
                w.writerow({c: done[k].get(c, "") for c in COLS})

    try:
        for i, code in enumerate(todo):
            if used >= a.budget:
                break
            try:
                body = get("AptBasisInfoServiceV5/getAphusBassInfoV5", {"kaptCode": code})
            except Limit:
                print("기본정보를 받다가 호출 한도에 도달 — 다음 실행 때 이어서 받습니다")
                limit_hit = True
                break
            except Exception as e:
                used += 1
                err += 1
                print("오류", code, str(e)[:120])
                continue
            used += 1
            it = (as_list(body) or [{}])[0]
            done[code] = {"kaptCode": code, **{k: clean(it.get(v)) for k, v in MAP.items()}}
            got += 1
            if i % 300 == 299:
                save()
    finally:
        save()
    ct.write_status("kapt", listed=len(lst), done=got, errors=err, calls=used, limit_hit=limit_hit,
                    remaining=len(todo) - got, total=len(done))
    print(f"단지 목록 {len(lst)}개, 기본정보 새로 {got}개 (오류 {err}), 누적 {len(done)}개, 남은 {len(todo) - got}개, 호출 {used}회")


if __name__ == "__main__":
    main()

"""단지별 건축물대장 정보(세대수·동수·최고층·사용승인일·주차대수) 수집.

실거래 자료의 지번(시군구·법정동·본번·부번)으로 건축HUB 건축물대장을 조회한다.
  1) 총괄표제부(getBrRecapTitleInfo): 여러 동으로 된 단지 전체 요약
  2) 총괄표제부가 없으면 표제부(getBrTitleInfo)의 주건축물을 합산

결과: data/bld.csv  (한 번 받은 단지는 다시 조회하지 않음)
사용: python scripts/collect_bld.py --budget 9000
"""
import argparse
import csv
import glob
import json
import os
import sys
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import collect_trades as ct  # noqa: E402

ROOT = os.environ.get("APT_ROOT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "bld.csv")
COLS = ["aptSeq", "hhld", "dong", "flr", "useApr", "pkng", "vlRat", "src", "bldNm"]
BASE = "https://apis.data.go.kr/1613000/BldRgstHubService/"


class Limit(Exception):
    pass


def call(key, func, p):
    q = dict(p, serviceKey=key, _type="json", numOfRows="100", pageNo="1")
    text = ct.fetch(BASE + func + "?" + urllib.parse.urlencode(q))
    try:
        data = json.loads(text)
    except ValueError:
        if "LIMITED" in text.upper() or "<returnReasonCode>22<" in text:
            raise Limit()
        raise RuntimeError(text[:200])
    head = data.get("response", {}).get("header", {})
    if head.get("resultCode") not in ("00", "000", None):
        if head.get("resultCode") == "22":
            raise Limit()
        raise RuntimeError(f"{head}")
    items = (data["response"].get("body") or {}).get("items") or {}
    items = items.get("item", []) if isinstance(items, dict) else items
    return items if isinstance(items, list) else [items]


def num(v):
    try:
        return int(float(v or 0))
    except (TypeError, ValueError):
        return 0


def lookup(key, c):
    p = {"sigunguCd": c["sggCd"], "bjdongCd": c["umdCd"], "platGbCd": "1" if c.get("landCd") == "2" else "0",
         "bun": c["bonbun"].zfill(4), "ji": (c["bubun"] or "0").zfill(4)}
    rec = [r for r in call(key, "getBrRecapTitleInfo", p) if num(r.get("hhldCnt")) > 0]
    if rec:
        r = max(rec, key=lambda r: num(r.get("hhldCnt")))
        return 1, {"hhld": num(r.get("hhldCnt")), "dong": num(r.get("mainBldCnt")), "flr": "",
                   "useApr": (r.get("useAprDay") or "").strip(), "pkng": num(r.get("totPkngCnt")) or "",
                   "vlRat": r.get("vlRat") or "", "src": "recap", "bldNm": (r.get("bldNm") or "").strip()}
    tit = [r for r in call(key, "getBrTitleInfo", p)
           if (r.get("mainAtchGbCdNm") or "").strip() == "주건축물" and num(r.get("hhldCnt")) > 0]
    if tit:
        days = sorted(d for d in ((r.get("useAprDay") or "").strip() for r in tit) if d)
        return 2, {"hhld": sum(num(r.get("hhldCnt")) for r in tit), "dong": len(tit),
                   "flr": max(num(r.get("grndFlrCnt")) for r in tit), "useApr": days[0] if days else "",
                   "pkng": "", "vlRat": "", "src": "title", "bldNm": (tit[0].get("bldNm") or "").strip()}
    return 2, {"hhld": "", "dong": "", "flr": "", "useApr": "", "pkng": "", "vlRat": "", "src": "none", "bldNm": ""}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--budget", type=int, default=9000)
    ap.add_argument("--minutes", type=float, default=200, help="이 시간이 지나면 저장하고 끝냄")
    ap.add_argument("--workers", type=int, default=3, help="동시에 조회할 개수")
    a = ap.parse_args()
    key = ct.load_key()
    done = {}
    if os.path.exists(OUT):
        with open(OUT, encoding="utf-8") as f:
            done = {r["aptSeq"]: r for r in csv.DictReader(f)}
    todo = []
    for path in sorted(glob.glob(os.path.join(ROOT, "data", "complexes", "*.csv"))):
        with open(path, encoding="utf-8") as f:
            todo += [r for r in csv.DictReader(f) if r["aptSeq"] not in done and r.get("bonbun")]

    def save():
        with open(OUT, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=COLS)
            w.writeheader()
            for k in sorted(done):
                w.writerow({c: done[k].get(c, "") for c in COLS})

    import threading
    import time
    from concurrent.futures import ThreadPoolExecutor
    lock, stop = threading.Lock(), threading.Event()
    deadline = time.time() + a.minutes * 60
    stats = {"used": 0, "got": 0, "miss": 0, "err": 0, "limit": False}

    def work(c):
        if stop.is_set():
            return
        with lock:
            if stats["used"] + 2 > a.budget or time.time() > deadline:
                stop.set()
                return
            stats["used"] += 2  # 최대치로 미리 잡아 두고 실제 사용량으로 정산
        try:
            n, rec = lookup(key, c)
        except Limit:
            print("오늘 호출 한도에 도달 — 다음 실행 때 이어서 받습니다")
            stats["limit"] = True
            stop.set()
            return
        except Exception as e:  # 한 단지 오류는 건너뛰고 다음 실행 때 다시
            if "429" in str(e):  # 호출이 너무 많음(한도 초과) → 오늘은 그만
                if not stop.is_set():
                    print("호출 한도 초과(429) — 다음 실행 때 이어서 받습니다")
                stats["limit"] = True
                stop.set()
                with lock:
                    stats["used"] -= 2
                return
            with lock:
                stats["err"] += 1
                stats["used"] -= 1
            print("오류", c["aptSeq"], str(e)[:120])
            return
        with lock:
            stats["used"] -= 2 - n
            done[c["aptSeq"]] = dict(rec, aptSeq=c["aptSeq"])
            stats["got" if rec["src"] != "none" else "miss"] += 1
            if (stats["got"] + stats["miss"]) % 500 == 0:
                save()

    try:
        with ThreadPoolExecutor(max_workers=a.workers) as ex:
            list(ex.map(work, todo))
    finally:
        with lock:
            save()
    used, got, miss, err = stats["used"], stats["got"], stats["miss"], stats["err"]
    ct.write_status("bld", done=got + miss, found=got, missing=miss, errors=err, calls=used,
                    limit_hit=stats["limit"], remaining=len(todo) - got - miss, total=len(done))
    print(f"대상 {len(todo)}개 중 조회 {got + miss}개 (찾음 {got}, 못 찾음 {miss}, 오류 {err}), 호출 {used}회, 남은 단지 {len(todo) - got - miss}개")


if __name__ == "__main__":
    main()

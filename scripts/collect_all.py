"""수도권 아파트 매매 실거래가 일괄 수집기.

- 지역 목록: data/regions.json
- 결과:
    data/trades/{지역코드}/{YYYYMM}.csv   거래 (한 줄 = 거래 1건)
    data/complexes/{지역코드}.csv          단지 정보 (단지 고유번호 aptSeq 기준, 최신값으로 갱신)
- 이미 받은 달은 건너뛴다. 단, 최근 RECENT_MONTHS 개월은 늦게 들어오는 신고 때문에 매번 다시 받는다.
- 하루 호출 한도를 넘지 않도록 --budget 회에서 멈춘다. 다음 실행 때 이어서 받는다.

사용 예:
    python scripts/collect_all.py --months 36 --budget 9000
"""

import time
import argparse
import csv
import datetime as dt
import threading
from concurrent.futures import ThreadPoolExecutor
import json
import os
import sys
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import collect_trades as ct  # noqa: E402
import rh as rhm  # noqa: E402

ROOT = os.environ.get("APT_ROOT") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
RECENT_MONTHS = 2  # 신고 기한(계약 후 30일) 안의 두 달. 국토부가 연속 요청을 막아 3→2로 줄임

TRADE_COLS = [
    "aptSeq", "dealYear", "dealMonth", "dealDay", "excluUseAr", "floor", "dealAmount",
    "aptDong", "cdealType", "cdealDay", "dealingGbn", "rgstDate", "slerGbn", "buyerGbn",
]
DIFF_COLS = ["aptSeq", "dealYear", "dealMonth", "dealDay", "excluUseAr", "floor", "dealAmount", "cdealType"]
DAILY_COLS = ["aptSeq", "dealYear", "dealMonth", "dealDay", "excluUseAr", "floor", "dealAmount",
              "cdealType", "cdealDay", "dealingGbn"]
COMPLEX_COLS = [
    "aptSeq", "aptNm", "sggCd", "umdCd", "umdNm", "jibun", "bonbun", "bubun", "landCd",
    "roadNm", "roadNmSggCd", "roadNmCd", "roadNmSeq", "roadNmbCd", "roadNmBonbun",
    "roadNmBubun", "buildYear", "lastDealYm",
]


class Budget:
    """하루 호출 수 한도. 여러 줄(스레드)이 함께 써도 정확히 세도록 잠근다."""
    def __init__(self, limit):
        self.limit, self.used, self.lock = limit, 0, threading.Lock()

    def take(self):
        with self.lock:
            if self.used >= self.limit:
                return False
            self.used += 1
            return True


WORKERS = int(os.environ.get("COLLECT_WORKERS", "4"))  # 동시에 받는 지역 수 (국토부 서버 응답이 느려 기다리는 시간을 겹친다)


def month_list(n, today=None):
    today = today or dt.date.today()
    y, m = today.year, today.month
    out = []
    for _ in range(n):
        out.append(f"{y}{m:02d}")
        m -= 1
        if m == 0:
            y, m = y - 1, 12
    return out  # 최신 달부터


KINDS = {
    # 종류: (API 서비스 이름, 저장 폴더, 저장할 칸)
    "trade": ("RTMSDataSvcAptTradeDev", "trades", None),
    "silv": ("RTMSDataSvcSilvTrade", "silv",
             ["aptNm", "umdNm", "jibun", "dealYear", "dealMonth", "dealDay", "excluUseAr", "floor",
              "dealAmount", "ownershipGbn", "cdealType", "cdealDay", "dealingGbn"]),
    "rent": ("RTMSDataSvcAptRent", "rents",
             ["aptSeq", "dealYear", "dealMonth", "dealDay", "excluUseAr", "floor", "deposit", "monthlyRent",
              "contractType", "contractTerm", "preDeposit", "preMonthlyRent", "useRRRight"]),
    # 연립다세대: 옛 주소(끝에 2가 없는 것)는 403이 난다. 4층 이하 단지가 있는 시·군·구만 받는다 (rh.py)
    "rh": ("RTMSDataSvcRHTrade2", "rh",
           ["mhouseNm", "umdNm", "jibun", "houseType", "buildYear", "dealYear", "dealMonth", "dealDay", "excluUseAr", "floor",
            "dealAmount", "cdealType", "cdealDay", "dealingGbn"]),
}
MONEY_COLS = {"dealAmount", "deposit", "monthlyRent", "preDeposit", "preMonthlyRent"}


def service_url(svc, key, lawd, ym, page):
    return f"https://apis.data.go.kr/1613000/{svc}/get{svc}?" + urllib.parse.urlencode(
        {"serviceKey": key, "LAWD_CD": lawd, "DEAL_YMD": ym, "pageNo": page, "numOfRows": ct.ROWS_PER_PAGE})


def fetch_month(key, lawd, ym, budget, svc="RTMSDataSvcAptTradeDev"):
    """한 지역·한 달 전체. 한도에 걸리면 None."""
    page, rows = 1, []
    while True:
        if not budget.take():
            return None
        url = service_url(svc, key, lawd, ym, page)
        code, msg, total, items = ct.parse(ct.fetch(url))
        if code == "22" or "LIMITED" in msg.upper():
            return None  # 오늘 호출 한도 초과 → 다음 실행 때 이어서
        if code not in ("00", "000"):
            raise RuntimeError(f"[{lawd} {ym}] API 오류 코드={code} 메시지={msg}")
        rows.extend(items)
        if len(rows) >= total or not items:
            return rows
        page += 1


def to_int_amount(s):
    return s.replace(",", "").strip()


def write_plain(path, rows, cols):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(cols)
        for r in rows:
            w.writerow([to_int_amount(r.get(c) or "") if c in MONEY_COLS else (r.get(c) or "") for c in cols])


def write_trades(path, rows):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    rows = sorted(rows, key=lambda r: (int(r.get("dealDay") or 0), r.get("aptSeq", ""),
                                      r.get("excluUseAr", ""), r.get("floor", ""),
                                      r.get("dealAmount", "")))
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(TRADE_COLS)
        for r in rows:
            vals = [r.get(c, "") for c in TRADE_COLS]
            vals[TRADE_COLS.index("dealAmount")] = to_int_amount(vals[TRADE_COLS.index("dealAmount")])
            w.writerow(vals)


def trade_keys(rows):
    """거래를 비교하기 위한 열쇠. 같은 날 같은 조건 거래가 여러 건일 수 있어 개수까지 센다."""
    from collections import Counter
    return Counter(tuple((r.get(c) or "").strip() for c in DIFF_COLS) for r in rows)


def read_trades_csv(path):
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def log_new(day_path, before_rows, after_rows):
    """전에 없던 거래(새 신고·새 취소 표시)를 오늘 날짜 파일에 덧붙인다."""
    before = trade_keys(before_rows)
    new = []
    for r in after_rows:
        k = tuple((r.get(c) or "").strip() for c in DIFF_COLS)
        if before[k] > 0:
            before[k] -= 1
        else:
            new.append(r)
    if not new:
        return 0
    os.makedirs(os.path.dirname(day_path), exist_ok=True)
    first = not os.path.exists(day_path)
    with open(day_path, "a", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        if first:
            w.writerow(DAILY_COLS)
        for r in new:
            w.writerow([(r.get(c) or "").replace(",", "").strip() if c == "dealAmount"
                        else (r.get(c) or "") for c in DAILY_COLS])
    return len(new)


def load_complexes(path):
    if not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as f:
        return {r["aptSeq"]: r for r in csv.DictReader(f)}


def merge_complexes(store, rows, ym):
    for r in rows:
        seq = r.get("aptSeq")
        if not seq:
            continue
        old = store.get(seq)
        if old and old.get("lastDealYm", "") > ym:
            continue  # 더 최신 정보가 이미 있음
        rec = {c: r.get(c, "") for c in COMPLEX_COLS}
        rec["lastDealYm"] = ym
        store[seq] = rec


def save_complexes(path, store):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=COMPLEX_COLS)
        w.writeheader()
        for seq in sorted(store):
            w.writerow(store[seq])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--months", type=int, default=36)
    ap.add_argument("--budget", type=int, default=9000)
    ap.add_argument("--codes", nargs="*", help="일부 지역만 (기본: 전체)")
    ap.add_argument("--kind", choices=list(KINDS), default="trade", help="trade=아파트 매매, silv=분양권·입주권, rent=아파트 전월세, rh=연립(4층 이하 단지) 매매")
    args = ap.parse_args()

    with open(os.path.join(ROOT, "data", "regions.json"), encoding="utf-8") as f:
        regions = json.load(f)
    codes = args.codes or [r["code"] for r in regions]  # 수도권·광역시 모두 매매·분양권·전월세
    low = rhm.low_rise(os.path.join(ROOT, "data", "kapt.csv")) if args.kind == "rh" else {}
    if args.kind == "rh" and not args.codes:
        codes = [c for c in codes if c in low]
    months = month_list(args.months)
    recent = set(months[:RECENT_MONTHS])
    key = ct.load_key()
    budget = Budget(args.budget)

    done, skipped, stopped, new_count, errors = 0, 0, False, 0, 0
    # '공개일': 국토부는 낮 동안 자료를 올리므로 새벽(오전 9시 전) 수집분은 전날 공개분으로 기록한다
    kst_today = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9) - dt.timedelta(hours=9)).date()  # = 한국시간에서 9시간 뺀 날
    day_path = os.path.join(ROOT, "data", "daily", f"{kst_today}.csv")
    # 최신 달부터 모든 지역을 돌고, 그다음 과거 달로 간다 → 한도에 걸려도 최근 자료가 먼저 채워진다.
    svc, folder, cols = KINDS[args.kind]

    mins = float(os.environ.get("COLLECT_MINUTES", "0"))  # 이 시간이 지나면 받은 데까지 저장하고 끝냄
    deadline = time.time() + mins * 60 if mins else None

    # 국토부가 이 실행의 기계(IP)를 막으면 하나도 못 받으면서 시간만 쓴다 → 처음 N곳이 모두 실패하면 바로 끝내고
    # 다음 예약 실행(다른 기계)에 넘긴다. 하나라도 받았으면 끝까지 간다.
    probe = {"ok": 0, "fail": 0, "gave_up": False}
    FAIL_FAST = int(os.environ.get("COLLECT_FAIL_FAST", "12"))

    def get(lawd, ym):  # 받기만 여러 줄에서 동시에, 파일 쓰기는 아래에서 한 줄로 차례대로
        if deadline and time.time() > deadline:
            return None, TimeoutError("정해진 시간이 지나 다음 실행으로 넘김")
        if probe["gave_up"]:
            return None, ConnectionError("국토부가 이 실행의 요청을 받아 주지 않아 다음 실행으로 넘김")
        try:
            t0 = time.time()
            r = fetch_month(key, lawd, ym, budget, svc)
            probe["ok"] += 1
            if os.environ.get("COLLECT_TRACE"):
                print(f"   {lawd} {ym} {time.time() - t0:.1f}초 {len(r) if r else 0}건", flush=True)
            return r, None
        except Exception as e:
            probe["fail"] += 1
            if FAIL_FAST and not probe["ok"] and probe["fail"] >= FAIL_FAST and not probe["gave_up"]:
                probe["gave_up"] = True
                print(f"처음 {probe['fail']}곳이 모두 실패 — 국토부가 이 실행을 막는 것 같아 그만두고 다음 실행에 넘김", flush=True)
            return None, e

    pool = ThreadPoolExecutor(WORKERS)
    for ym in months:
        todo = []
        for lawd in codes:
            path = os.path.join(ROOT, "data", folder, lawd, f"{ym}.csv")
            if os.path.exists(path) and ym not in recent:
                skipped += 1
            else:
                todo.append(lawd)
        t0 = time.time()
        results = list(pool.map(lambda l: get(l, ym), todo))
        if todo:
            print(f"{ym}: {len(todo)}개 지역 {time.time() - t0:.0f}초 · 누적 호출 {budget.used}회", flush=True)
        for lawd, (rows, err) in zip(todo, results):
            path = os.path.join(ROOT, "data", folder, lawd, f"{ym}.csv")
            if err is not None:  # 한 지역·월 실패는 건너뛰고 계속 (다음 실행 때 다시)
                errors += 1
                print("오류", lawd, ym, str(err)[:150])
                continue
            if rows is None:
                stopped = True
                break
            if args.kind == "rh":
                rows = [r for r in rows if rhm.keep(r, [k["kaptName"] for k in low.get(lawd, [])])]
            if cols:  # 분양권·입주권·전월세: 단지 정보 파일·새 신고 기록 없이 그대로 저장
                write_plain(path, rows, cols)
                done += 1
                continue
            had_file = os.path.exists(path)
            before = read_trades_csv(path)
            for r in rows:  # 비교를 위해 금액 표기를 저장 형식(쉼표 없음)에 맞춘다
                r["dealAmount"] = to_int_amount(r.get("dealAmount", ""))
            if had_file:  # 처음 받는 달은 '새 신고'로 치지 않는다
                new_count += log_new(day_path, before, rows)
            write_trades(path, rows)
            cpath = os.path.join(ROOT, "data", "complexes", f"{lawd}.csv")
            store = load_complexes(cpath)
            merge_complexes(store, rows, ym)
            save_complexes(cpath, store)
            done += 1
        if stopped:
            break
        if probe["gave_up"]:
            break
        if deadline and time.time() > deadline:
            print(f"정해진 {mins:.0f}분이 지나 여기까지 저장하고 끝냄 (남은 달은 다음 실행 때)", flush=True)
            break

    ct.write_status(args.kind, done=done, skipped=skipped, calls=budget.used, errors=errors,
                    limit_hit=stopped, new=new_count, months=len(months), regions=len(codes))
    msg = f"받은 지역·월 {done}개, 건너뜀 {skipped}개, 오류 {errors}개, 호출 {budget.used}회, 새로 신고된 거래 {new_count}건"
    if stopped:
        msg += " — 오늘 호출 한도에 도달해 멈춤. 다음 실행 때 이어서 받습니다."
    print(msg)


if __name__ == "__main__":
    main()

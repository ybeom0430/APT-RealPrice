"""국토교통부 아파트 매매 실거래가(상세) 수집기.

사용법:
    python scripts/collect_trades.py --lawd 41220 --ym 202610 [--ym 202611 ...] --out data/test

인증키는 환경변수 MOLIT_KEY 에서 읽는다 (GitHub 비밀 보관함).
공공데이터포털의 Encoding 키 / Decoding 키 어느 쪽을 넣어도 동작한다.
외부 라이브러리 없이 파이썬 기본 기능만 쓴다.
"""

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

ENDPOINT = (
    "https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/"
    "getRTMSDataSvcAptTradeDev"
)
ROWS_PER_PAGE = 1000
TIMEOUT_SEC = 12  # 국토부가 연결을 끊을 때 오래 기다리지 않도록 (정상 응답은 1~3초)
MAX_RETRY = 4


def load_key():
    key = os.environ.get("MOLIT_KEY", "").strip().strip('"').strip("'")
    if not key:
        sys.exit("MOLIT_KEY 가 비어 있습니다. GitHub Settings > Secrets 에 등록했는지 확인하세요.")
    # Encoding 키(%2B 등 포함)가 들어오면 원래 모양으로 되돌린다.
    if "%" in key:
        key = urllib.parse.unquote(key)
    return key


def build_url(key, lawd, ym, page):
    params = {
        "serviceKey": key,
        "LAWD_CD": lawd,
        "DEAL_YMD": ym,
        "pageNo": page,
        "numOfRows": ROWS_PER_PAGE,
    }
    return ENDPOINT + "?" + urllib.parse.urlencode(params)


DELAY = float(os.environ.get("COLLECT_DELAY", "0"))  # 요청 사이 쉬는 초 (국토부가 연달아 받으면 막아서)


def fetch(url):
    last_err = None
    for attempt in range(1, MAX_RETRY + 1):
        if DELAY:
            time.sleep(DELAY)
        try:
            t0 = time.time()
            with urllib.request.urlopen(url, timeout=TIMEOUT_SEC) as res:
                body = res.read().decode("utf-8")
            if time.time() - t0 > 10:  # 느린 응답은 기록 (어디서 막히는지 보려고)
                print(f"  느린 응답 {time.time() - t0:.0f}초 (시도 {attempt})", flush=True)
            return body
        except (urllib.error.URLError, TimeoutError, OSError) as err:
            last_err = err
            print(f"  응답 없음/오류 (시도 {attempt}): {str(err)[:80]}", flush=True)
            time.sleep(1 + attempt)
    raise RuntimeError(f"요청 실패 ({MAX_RETRY}회 재시도): {last_err}")


def parse(xml_text):
    """XML 응답 → (결과코드, 결과메시지, 전체건수, 거래목록)."""
    root = ET.fromstring(xml_text)
    code = (root.findtext(".//resultCode") or root.findtext(".//returnReasonCode") or "").strip()
    msg = (root.findtext(".//resultMsg") or root.findtext(".//returnAuthMsg") or "").strip()
    total = int((root.findtext(".//totalCount") or "0").strip() or 0)
    items = []
    for item in root.iter("item"):
        row = {}
        for child in item:
            row[child.tag] = (child.text or "").strip()
        items.append(row)
    return code, msg, total, items


def collect_month(key, lawd, ym):
    page, rows = 1, []
    while True:
        code, msg, total, items = parse(fetch(build_url(key, lawd, ym, page)))
        if code not in ("00", "000"):
            raise RuntimeError(f"[{lawd} {ym}] API 오류 코드={code} 메시지={msg}")
        rows.extend(items)
        if len(rows) >= total or not items:
            return total, rows
        page += 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--lawd", required=True, help="법정동코드 앞 5자리 (예: 41220 평택시)")
    ap.add_argument("--ym", required=True, action="append", help="계약년월 YYYYMM, 여러 번 지정 가능")
    ap.add_argument("--out", default="data/test")
    args = ap.parse_args()

    key = load_key()
    os.makedirs(args.out, exist_ok=True)
    summary = []
    for ym in args.ym:
        total, rows = collect_month(key, args.lawd, ym)
        path = os.path.join(args.out, f"{args.lawd}_{ym}.json")
        with open(path, "w", encoding="utf-8") as f:
            json.dump(rows, f, ensure_ascii=False, indent=1)
        line = f"{args.lawd} {ym}: 전체 {total}건, 받은 {len(rows)}건 → {path}"
        print(line)
        summary.append(line)
    with open(os.path.join(args.out, "_summary.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(summary) + "\n")


if __name__ == "__main__":
    main()


def write_status(name, **info):
    """수집 결과를 data/status/{name}.json 에 남긴다 (check_data.py가 모아서 점검)."""
    import datetime as _dt
    root = os.environ.get("APT_ROOT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    d = os.path.join(root, "data", "status")
    os.makedirs(d, exist_ok=True)
    now = _dt.datetime.now(_dt.timezone.utc) + _dt.timedelta(hours=9)
    with open(os.path.join(d, f"{name}.json"), "w", encoding="utf-8") as f:
        json.dump({"name": name, "at": now.strftime("%Y-%m-%d %H:%M"), **info}, f, ensure_ascii=False, indent=1)

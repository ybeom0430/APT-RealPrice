"""단지 평형별 면적 받기 — 건축물대장 전유공용면적(getBrExposPubuseAreaInfo).

한 단지(지번)의 모든 호를 받아 호마다 전용면적과 주거공용면적(벽체·계단실·승강기·홀·복도 등)을 더해
공급면적을 구하고, (전용, 공급) 같은 호끼리 세대수를 센다.
호출이 많이 드는 자료라(100줄씩, 호마다 7~10줄) 거래가 많은 단지부터 하루 한도 안에서 조금씩 채운다.

사용: python scripts/collect_area.py --budget 9000 --minutes 150
결과: data/area.csv       aptSeq, ex(전용㎡), sup(공급㎡, 계산 못 하면 빈칸), n(세대수)
      data/area_done.csv  aptSeq, rows(받은 줄 수), units(호 수), at(받은 날)
"""
import argparse
import csv
import datetime as dt
import glob
import json
import os
import re
import sys
import time
import urllib.parse
from collections import Counter, defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import api  # noqa: E402
import collect_trades as ct  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "area.csv")
DONE = os.path.join(ROOT, "data", "area_done.csv")
URL = "https://apis.data.go.kr/1613000/BldRgstHubService/getBrExposPubuseAreaInfo"
ROWS = 100  # 이 서비스는 한 번에 100줄까지만 준다

# 주거공용(공급면적에 들어가는 공용): 벽체·계단실·승강기·홀·복도 등.
# 주차장·관리사무소·커뮤니티·기계실 같은 기타공용은 뺀다.
RES = re.compile(r"벽체|계단|승강|엘리베이|E\.?V|복도|홀|코어|전실|PIT|피트|덕트|AD|DA|PD|현관|로비|주거공용")
OTHER = re.compile(r"주차|관리|경비|경로|어린이|유아|도서|주민|커뮤니|휘트|피트니스|헬스|체육|사우나|수영|골프|탁구|동호|클럽|연회|문화|"
                   r"스튜디오|아트|멀티|열람|생태|게스트|독서|기계|전기|발전|펌프|보일러|저류|열교환|방재|MDF|공조|휀룸|팬룸|창고|화장실|"
                   r"상가|근린|부대|복리|저수|정화|변전|쓰레기")


def is_res(purp):
    """공용 항목 이름이 주거공용인가. '계단실,승강기,홀,휀룸,창고' 처럼 섞인 이름은 쉼표로 나눈 첫 항목으로 본다."""
    p = (purp or "").strip()
    if not p:
        return False
    first = re.split(r"[,·/]", p)[0]
    if OTHER.search(first):
        return False
    return bool(RES.search(first))


def priority():
    """거래가 많은 단지부터: data/trades 의 거래 줄 수를 단지별로 센다."""
    cnt = Counter()
    for f in glob.glob(os.path.join(ROOT, "data", "trades", "*", "*.csv")):
        with open(f, encoding="utf-8") as fh:
            for r in csv.DictReader(fh):
                cnt[r["aptSeq"]] += 1
    return cnt


def summarize(rows):
    units = defaultdict(lambda: [0.0, 0.0, True])  # 호 → [전용, 주거공용, 주거용 여부]
    for r in rows:
        k = (r.get("mgmBldrgstPk"), (r.get("dongNm") or "").strip(), (r.get("hoNm") or "").strip())
        a = float(r.get("area") or 0)
        if r.get("exposPubuseGbCdNm") == "전유":
            units[k][0] += a
            purp = f'{r.get("mainPurpsCdNm") or ""} {r.get("etcPurps") or ""}'.strip()
            if purp and not re.search(r"아파트|공동주택|주택|주거|세대", purp):
                units[k][2] = False  # 상가·근린생활시설 등
        elif is_res(r.get("etcPurps")):
            units[k][1] += a
    out = Counter()
    for ex, pub, home in units.values():
        if not home or ex < 10 or ex > 400:  # 아파트 세대가 아닌 전유(상가·관리시설 등)는 뺀다
            continue
        sup = round(ex + pub, 2) if pub >= ex * 0.08 else ""  # 주거공용이 너무 작으면(옛 대장) 공급면적 계산 안 함
        out[(round(ex, 2), sup)] += 1
    return out, len(units)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--budget", type=int, default=9000)
    ap.add_argument("--minutes", type=float, default=150)
    a = ap.parse_args()
    key = ct.load_key()
    deadline = time.time() + a.minutes * 60

    done = {}
    if os.path.exists(DONE):
        with open(DONE, encoding="utf-8") as f:
            done = {r["aptSeq"]: r for r in csv.DictReader(f)}
    area = defaultdict(list)
    if os.path.exists(OUT):
        with open(OUT, encoding="utf-8") as f:
            for r in csv.DictReader(f):
                area[r["aptSeq"]].append(r)

    cx = {}
    rp = os.path.join(ROOT, "data", "regions.json")
    local = set()
    if os.path.exists(rp):
        with open(rp, encoding="utf-8") as f:
            local = {r["code"] for r in json.load(f) if r.get("lc")}
    for path in glob.glob(os.path.join(ROOT, "data", "complexes", "*.csv")):
        if os.path.basename(path)[:5] in local:
            continue
        with open(path, encoding="utf-8") as f:
            for r in csv.DictReader(f):
                if r.get("bonbun") and r["aptSeq"] not in done:
                    cx[r["aptSeq"]] = r
    pr = priority()
    todo = sorted(cx, key=lambda s: -pr.get(s, 0))
    todo = [s for s in todo if pr.get(s, 0) > 0]

    used = got = err = 0
    limit_hit = False
    today = dt.date.today().isoformat()

    def save():
        with open(OUT, "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(["aptSeq", "ex", "sup", "n"])
            for s in sorted(area):
                for r in sorted(area[s], key=lambda r: (float(r["ex"]), str(r["sup"]))):
                    w.writerow([s, r["ex"], r["sup"], r["n"]])
        with open(DONE, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=["aptSeq", "rows", "units", "at"])
            w.writeheader()
            for s in sorted(done):
                w.writerow({k: done[s].get(k, "") for k in ["aptSeq", "rows", "units", "at"]})

    try:
        for seq in todo:
            if used >= a.budget or time.time() > deadline:
                break
            c = cx[seq]
            base = {"serviceKey": key, "_type": "json", "numOfRows": str(ROWS), "sigunguCd": c["sggCd"], "bjdongCd": c["umdCd"],
                    "platGbCd": "0" if c.get("landCd", "1") == "1" else "1", "bun": c["bonbun"], "ji": c["bubun"]}
            rows, page, total = [], 1, None
            try:
                while True:
                    body = api.get_body(URL + "?" + urllib.parse.urlencode({**base, "pageNo": str(page)}))
                    used += 1
                    if total is None:
                        total = int(body.get("totalCount") or 0)
                        need = -(-total // ROWS)
                        if need - 1 > a.budget - used:  # 오늘 남은 한도로 다 못 받는 큰 단지는 내일로
                            raise StopIteration
                    rows += api.items(body)
                    if len(rows) >= total or page * ROWS >= total:
                        break
                    page += 1
            except StopIteration:  # 오늘 한도로 못 받는 큰 단지는 건너뛰고(내일 다시) 작은 단지를 계속
                continue
            except api.Limit:
                limit_hit = True
                break
            except Exception as e:  # 이 단지만 건너뜀
                err += 1
                print("오류", seq, str(e)[:120])
                continue
            types, units = summarize(rows)
            area[seq] = [{"ex": ex, "sup": sup, "n": n} for (ex, sup), n in types.items()]
            done[seq] = {"aptSeq": seq, "rows": len(rows), "units": units, "at": today}
            got += 1
            if got % 50 == 0:
                save()
    finally:
        save()
    left = len([s for s in todo if s not in done])
    print(f"평형 면적: 이번에 {got}곳, 호출 {used}회, 오류 {err}, 남은 단지 {left}곳" + (" — 오늘 한도 도달" if limit_hit else ""))
    ct.write_status("area", done=got, calls=used, errors=err, limit_hit=limit_hit, remaining=left, total=len(done))


if __name__ == "__main__":
    main()

"""청약 일정 대조: 청약홈 '오늘의 청약'(오늘 접수 받는 공고) ↔ 사이트 분양 목록의 '청약 중'.

청약 정보는 틀리면 안 되므로 매일 수집 뒤 공식 화면과 한 건씩 맞춰 본다.
  - 청약홈에는 오늘 접수인데 사이트에는 '청약 중'이 아님 → 문제 (상태 계산이 틀렸거나 공고를 못 받음)
  - 사이트는 '청약 중'인데 청약홈 오늘 목록에 없음 → 문제
  - 비교 대상: APT(특별공급·1순위·2순위), 잔여세대(무순위·재공급·임의공급), 공공지원민간임대
    · 오피스텔·도시형·생활숙박시설은 사이트가 다루지 않아 뺀다
    · LH 공공분양은 LH청약플러스에서 접수해 청약홈 목록에 없으므로 뺀다
결과: data/status/applyhome_check.json, 문제가 있으면 종료 코드 1
사용: python scripts/check_applyhome.py [사이트 apply.json 경로]
"""
import datetime as dt
import json
import os
import re
import sys
import urllib.request

ROOT = os.environ.get("APT_ROOT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "https://www.applyhome.co.kr/co/coa/selectSubscrptSchdulList.do?searchDate={}"
SKIP_LABEL = ("오피스텔", "도시형", "생활숙박")
SKIP_CH = {"LH"}
# 사이트가 일부러 싣지 않는 공고 (build_site.build_apply 와 같은 규칙: 조합원 취소분·공가 등 남은 몇 세대 재공급)
EXCLUDED_NAME = re.compile(r"공가|분양전환|취소분|자격상실|제명|재건축매입|보류지")
RENT_KEY = "rent:"  # 공공지원민간임대는 청약홈 목록에 번호가 없고 이름만 있어 이름으로 맞춘다


def norm(name):
    return re.sub(r"[\s()（）\[\]·.,-]", "", name or "")


def parse(html):
    """청약홈 목록 HTML → {주택관리번호: 구분 이름} (구분: 'APT 2순위', 'APT 잔여세대' 등)"""
    out, label = {}, ""
    for m in re.finditer(r"<strong>([^<]+)</strong>|data-hmno=\"(\d+)\"|class=\"SelRentList\"[^>]*>\s*(?:<span>[^<]*</span>)?([^<]+)<", html):
        if m.group(1):
            label = m.group(1).strip()
        elif m.group(2) and not any(k in label for k in SKIP_LABEL):
            out[m.group(2)] = label
        elif m.group(3) and norm(m.group(3)):
            out[RENT_KEY + norm(m.group(3))] = label or "공공지원민간임대"
    return out


def official_names():
    """주택관리번호 → 공고 이름 (수집해 둔 청약홈 공고 목록에서)"""
    path = os.path.join(ROOT, "data", "applyhome_pblanc.csv")
    if not os.path.exists(path):
        return {}
    import csv
    with open(path, encoding="utf-8") as f:
        return {r["HOUSE_MANAGE_NO"]: r.get("HOUSE_NM", "") for r in csv.DictReader(f)}


def fetch(day):
    req = urllib.request.Request(URL.format(day), headers={"User-Agent": "Mozilla/5.0 (jipdojang data check)"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace")


def key_of(x):
    return RENT_KEY + norm(x["n"]) if x.get("ch") == "민간임대" else x["no"].rstrip("r").split("-")[0]


def compare(official, items, names=None):
    names = names or {}
    ours = {key_of(x): x for x in items if x.get("st") == "청약 중" and x.get("ch") not in SKIP_CH}
    by_no = {key_of(x): x for x in items}
    problems = []
    for no, label in sorted(official.items()):
        x = by_no.get(no)
        # LH 공고도 사이트가 '청약 중'이면 맞는 것 (SKIP_CH 는 반대 방향 대조에서만 뺀다)
        if no in ours or (x and x.get("st") == "청약 중") or EXCLUDED_NAME.search(names.get(no, "")):
            continue
        problems.append(f"청약홈 오늘 접수({label}) {no} — 사이트: " + (f"'{x['st']}' {x['n']}" if x else "공고를 받지 못함"))
    for no, x in sorted(ours.items()):
        if no not in official:
            problems.append(f"사이트는 '청약 중'인데 청약홈 오늘 목록에 없음 {no} {x['n']} ({x.get('ch')})")
    return problems


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "site", "data", "apply.json")
    with open(path, encoding="utf-8") as f:
        d = json.load(f)
    today = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)).strftime("%Y%m%d")
    asof = str(d.get("asof", ""))
    res = {"checked_at": (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)).strftime("%Y-%m-%d %H:%M"), "day": today}
    if asof and asof != today:
        res.update(ok=True, note=f"사이트 분양 목록 기준일({asof})이 오늘이 아니라 대조를 건너뜀")
    else:
        try:
            official = parse(fetch(today))
        except Exception as e:  # 청약홈에 닿지 못하면 '문제'가 아니라 '확인 못 함'
            official = None
            res.update(ok=True, note=f"청약홈에 접속하지 못해 대조를 못 했습니다: {str(e)[:120]}")
        if official is not None:
            names = official_names()
            probs = compare(official, d["items"], names)
            res.update(ok=not probs, official=len(official), problems=probs)
            # 앞으로 이틀 치 청약홈 일정에 있는데 아직 공고 자료를 못 받은 곳 → 미리 알림(문제로 치지는 않음: 공공데이터가 하루쯤 늦게 올라오기도 함)
            by_no = {x["no"].rstrip("r").split("-")[0] for x in d["items"]}
            warn = []
            for k in (1, 2):
                day = (dt.datetime.strptime(today, "%Y%m%d") + dt.timedelta(days=k)).strftime("%Y%m%d")
                try:
                    for no, label in sorted(parse(fetch(day)).items()):
                        if no not in by_no and not no.startswith(RENT_KEY) and not EXCLUDED_NAME.search(names.get(no, "")):
                            warn.append(f"{day} 청약홈 일정({label}) {no} — 아직 공고 자료 없음")
                except Exception:
                    pass
            res["warnings"] = sorted(set(warn))
    os.makedirs(os.path.join(ROOT, "data", "status"), exist_ok=True)
    with open(os.path.join(ROOT, "data", "status", "applyhome_check.json"), "w", encoding="utf-8") as f:
        json.dump(res, f, ensure_ascii=False, indent=1)
    print(json.dumps(res, ensure_ascii=False, indent=1))
    return 0 if res["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())

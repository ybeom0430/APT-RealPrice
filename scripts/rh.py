"""연립주택(4층 이하 단지) 거래와 K-apt 단지 맞추기.

아파트처럼 불리지만 4층 이하라 법적으로 연립주택인 단지는 아파트 실거래 자료에 없고 '연립다세대' 자료에 따로 있다.
그 자료에는 단지 번호가 없어서 이름·법정동·준공연도로 K-apt 단지와 맞춘다. 애매하면 붙이지 않는다(틀린 가격보다 빈칸이 낫다).
"""
import csv
import difflib
import os
import re


def norm(n):
    n = re.sub(r"\(.*?\)|\[.*?\]|아파트|연립주택|연립|주택|빌라트?|타운하우스|\s|[·.,\-_&']", "", n or "")
    return n.replace("에스케이", "SK").replace("엘에이치", "LH").replace("이편한세상", "E편한세상").upper()


def nums(n):
    """이름 속 단지·차수 번호: '한보라마을1단지' → {'1'}"""
    return set(re.findall(r"(\d+)(?=단지|차|블록|BL)", n.upper()))


def score(kname, name):
    """두 이름이 같은 단지를 가리키는 정도 0~1"""
    a, b = norm(kname), norm(name)
    if not a or not b:
        return 0
    if nums(a) and nums(b) and nums(a) != nums(b):
        return 0
    a, b = (re.sub(r"\d+(단지|차|블록|BL)", "", x) or x for x in (a, b))
    if a == b:
        return 1
    s, l = sorted((a, b), key=len)
    if len(s) >= 3 and s in l:
        return 0.8 + 0.19 * len(s) / len(l)
    return difflib.SequenceMatcher(None, a, b).ratio()


def low_rise(path):
    """K-apt 에서 4층 이하 단지만: 시·군·구 → [줄]"""
    out = {}
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            for r in csv.DictReader(f):
                if (r.get("topFlr") or "").isdigit() and 1 <= int(r["topFlr"]) <= 4:
                    out.setdefault((r.get("bjdCode") or "")[:5], []).append(r)
    return out


def keep(row, names):
    """저장할 거래인가: 연립 전부 + 다세대 가운데 K-apt 단지 이름과 맞는 것 (동네 빌라 전체는 받지 않는다)"""
    return row.get("houseType") == "연립" or any(score(n, row.get("mhouseNm")) >= 0.8 for n in names)


def match(low, groups, dong_name):
    """low: 그 시·군·구의 K-apt 4층 이하 단지, groups: {(동, 지번, 이름, 준공연도): 거래들}, dong_name: 법정동코드 5자리 → 이름
    → {kaptCode: [열쇠, ...]}. 거래 묶음 하나는 단지 하나에만 붙는다."""
    pairs = []
    for k in low:
        ky, kd = (k.get("useDate") or "")[:4], dong_name.get((k.get("bjdCode") or "")[5:10])
        for g in groups:
            dong, _, name, year = g
            if kd and dong.split()[-1] != kd.split()[-1]:
                continue
            if not (ky.isdigit() and year.isdigit()) or abs(int(ky) - int(year)) > 1:
                continue
            s = score(k["kaptName"], name)
            if s >= (0.6 if kd else 0.8):
                pairs.append((s, k["kaptCode"], g))
    pairs.sort(key=lambda p: (-p[0], p[1], p[2]))
    out, used = {}, set()
    for s, code, g in pairs:
        if g in used:
            continue
        have = out.get(code)
        if have and norm(have[0][2]) != norm(g[2]):  # 이미 다른 이름과 맞춰진 단지에는 더 붙이지 않는다
            continue
        out.setdefault(code, []).append(g)
        used.add(g)
    return out

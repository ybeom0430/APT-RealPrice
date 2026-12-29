"""연립주택(4층 이하 단지) 거래와 K-apt 단지 맞추기.

아파트처럼 불리지만 4층 이하라 법적으로 연립주택인 단지는 아파트 실거래 자료에 없고 '연립다세대' 자료에 따로 있다.
그 자료에는 단지 번호가 없어서 이름·법정동·준공연도로 K-apt 단지와 맞춘다. 애매하면 붙이지 않는다(틀린 가격보다 빈칸이 낫다).
"""
import csv
import os
import re


def norm(n):
    n = re.sub(r"\(.*?\)|\[.*?\]|아파트|연립주택|연립|주택|빌라트?|타운하우스|\s|[·.,\-_&']", "", n or "")
    return n.replace("에스케이", "SK").replace("엘에이치", "LH").replace("이편한세상", "E편한세상").upper()


def nums(n):
    """이름 속 단지·차수·블록 번호: '한보라마을1단지' → {'1'}. 동 번호('101동-108동')는 뺀다"""
    return set(re.findall(r"\d+", re.sub(r"\d+\s*동?\s*[-~]\s*\d+\s*동|\d+\s*동", "", n or "")))


def score(kname, name, area=""):
    """두 이름이 같은 단지를 가리키는 정도 0~1. area: 이름 앞에 흔히 붙는 동네 이름들('보라동 분당구')"""
    if nums(kname) and nums(name) and nums(kname) != nums(name):
        return 0
    side = [set(re.findall(r"\(([EWSN])\)", x or "")) for x in (kname, name)]
    if side[0] and side[1] and side[0] != side[1]:  # 9-2BL(W) ≠ 9-2BL(E)
        return 0
    for w in re.findall(r"[(\[](.*?)[)\]]", name or ""):  # 괄호 속 이름이 다르면 다른 단지: 장안타운(건영빌라) ≠ 장안타운한신라이프
        w = re.sub(r"[^가-힣]", "", norm(re.sub(r"\d+\s*동", "", w)))
        if len(w) >= 2 and w not in norm(kname) and w not in norm(re.sub(r"[()]", "", kname)):
            return 0
    a, b = (re.sub(r"\d+동?([-~]\d+동?)?|단지|차$|블록|BL", "", norm(x)) for x in (kname, name))
    if not a or not b:
        return 0
    if a == b:
        return 1
    stems = [re.sub(r"(동|읍|면|리|시|군|구)$", "", x) for x in area.split()]
    cut = lambda x: next((x[len(t):] for t in stems if len(t) >= 2 and x.startswith(t) and len(x) - len(t) >= 2), x)
    if cut(a) == cut(b):
        return 0.95
    s, l = sorted((a, b), key=len)
    return 0.8 + 0.14 * len(s) / len(l) if len(s) >= 3 and s in l else 0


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
    cand = {}  # 거래 묶음 → [(점수, 단지)]
    for k in low:
        ky, kd = (k.get("useDate") or "")[:4], dong_name.get((k.get("bjdCode") or "")[5:10])
        for g in groups:
            dong, _, name, year = g
            if kd and dong.split()[-1] != kd.split()[-1]:
                continue
            if not (ky.isdigit() and year.isdigit()) or abs(int(ky) - int(year)) > 1:
                continue
            sc = score(k["kaptName"], name, " ".join([dong] + (k.get("doroJuso") or "").split()[1:3]))
            if sc:
                cand.setdefault(g, []).append((sc, k["kaptCode"], k["kaptName"]))
    got = {}
    for g, cs in cand.items():
        cs.sort(key=lambda c: (-c[0], c[1]))
        if len(cs) > 1 and (cs[0][0] == cs[1][0] or (nums(cs[0][2]) and not nums(g[2]))):
            continue  # 1단지·2단지 가운데 어느 쪽인지 알 수 없다
        got.setdefault(cs[0][1], []).append((cs[0][0], g))
    out, by = {}, {k["kaptCode"]: k["kaptName"] for k in low}
    for code, L in got.items():
        if not nums(by[code]) and len({frozenset(nums(g[2])) for _, g in L}) > 1:
            continue  # 단지 이름엔 번호가 없는데 1차·2차 거래가 섞여 있다
        best = max(sc for sc, _ in L)
        out[code] = sorted(g for sc, g in L if sc >= best - 0.05)
    return out

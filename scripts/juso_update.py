"""주소 변동 자동 연계: 행안부 주소 연계(승인키)로 매일 바뀐 주소·건물만 받아 새 단지 위치를 채운다.

전체 파일(위치정보요약DB·전자지도)은 처음 한 번만 쓰고, 그 뒤로는 바뀐 것만 쌓는다.

사용
  python scripts/juso_update.py base <entrc_seoul.txt> <entrc_gyunggi.txt> <entrc_incheon.txt>
      위치정보요약DB 전체분에서 아파트가 될 만한 주소(건물군·이름 있는 주택/업무 건물)의 출입구 좌표만 골라
      data/juso/entrc_base.csv.gz 로 저장한다. (처음 한 번, 또는 전체분을 새로 받았을 때)
  python scripts/juso_update.py fetch <저장폴더>
      data/juso/last.txt 다음 날부터 어제까지의 변동자료를 받는다(10일씩). 승인키는 환경변수 JUSO_KEY.
      200001 = 출입구 좌표 변동(TH_SGCO_RNADR_POSITION), 300001 = 건물 도형 변동(TI_SGCO_RNADR_MST)
  python scripts/juso_update.py apply <저장폴더>
      받은 변동자료 중 수도권만 data/juso/entrc_delta.csv · buld_delta.csv 에 반영한다.
  python scripts/juso_update.py fill
      좌표가 없는 단지만 채운다(이미 있는 좌표는 건드리지 않는다).
        coords.csv / kapt_coords.csv  ← 출입구 좌표(전체분 + 변동분)
        centers.csv / kapt_centers.csv ← 변동분 건물 도형의 가운데 (같은 건물군 건물들 → 없으면 같은 주소 건물들)
"""
import csv
import datetime as dt
import glob
import gzip
import os
import re
import subprocess
import sys
from collections import defaultdict

ROOT = os.environ.get("APT_ROOT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
JDIR = os.path.join(DATA, "juso")


def _regions():
    import json
    with open(os.path.join(DATA, "regions.json"), encoding="utf-8") as f:
        return {r["code"] for r in json.load(f)}


SGG = _regions()  # 사이트가 다루는 시군구(수도권 + 지방 거점)만
BASE = os.path.join(JDIR, "entrc_base.csv.gz")
EDELTA = os.path.join(JDIR, "entrc_delta.csv")
BDELTA = os.path.join(JDIR, "buld_delta.csv")
LAST = os.path.join(JDIR, "last.txt")
FIRST_DAY = "20261031"  # 전체분(202610 위치정보요약DB·전자지도) 이후부터 받는다
E_COLS = ["sgg", "seq", "road12", "name", "bon", "bu", "x", "y", "op", "eff"]
B_COLS = ["adr", "road12", "bon", "bu", "eqb", "x", "y", "area", "eff"]
_TF = {}


def tf(src, dst):
    if (src, dst) not in _TF:
        from pyproj import Transformer
        _TF[(src, dst)] = Transformer.from_crs(src, dst, always_xy=True)
    return _TF[(src, dst)]


def to_ll(x, y):
    lng, lat = tf(5179, 4326).transform(x, y)
    return round(lat, 6), round(lng, 6)


def kst_today():
    return (dt.datetime.utcnow() + dt.timedelta(hours=9)).date()


def read_csv(p, cols):
    if not os.path.exists(p):
        return []
    with open(p, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def write_csv(p, cols, rows):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    tmp = p + ".tmp"
    with open(tmp, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        w.writerows(rows)
    os.replace(tmp, p)


# ───────── 1. 전체분 → 기준 색인 ─────────
def cmd_base(paths):
    pts = defaultdict(list)
    names = {}
    for p in paths:
        with open(p, encoding="cp949", errors="replace") as f:
            for line in f:
                c = line.rstrip("\r\n").split("|")
                if len(c) < 18 or c[0] not in SGG or c[8] != "0" or not c[16] or not c[17]:
                    continue
                if not (c[14] == "1" or c[11].strip()):
                    continue  # 이름도 단지도 아닌 건물(대부분 단독주택·창고)은 뺀다. 새로 짓는 단지는 변동분으로 들어온다

                try:
                    x, y = float(c[16]), float(c[17])
                except ValueError:
                    continue
                k = (c[6], int(c[9] or 0), int(c[10] or 0))
                pts[k].append((x, y))
                names[c[6]] = c[7]
    os.makedirs(JDIR, exist_ok=True)
    with gzip.open(BASE, "wt", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["road12", "name", "bon", "bu", "x", "y"])
        for k in sorted(pts):
            ps = pts[k]
            w.writerow([k[0], names[k[0]], k[1], k[2], round(sum(p[0] for p in ps) / len(ps), 1), round(sum(p[1] for p in ps) / len(ps), 1)])
    print(f"기준 색인 {len(pts):,}개 주소 → {os.path.relpath(BASE, ROOT)} ({os.path.getsize(BASE) / 1e6:.1f}MB)")


# ───────── 2. 변동자료 받기 ─────────
def cmd_fetch(out):
    last = open(LAST).read().strip() if os.path.exists(LAST) else FIRST_DAY
    start = dt.datetime.strptime(last, "%Y%m%d").date() + dt.timedelta(days=1)
    end = kst_today() - dt.timedelta(days=1)
    if start > end:
        print(f"받을 변동자료 없음 (마지막 {last})")
        return 0
    tools = os.path.join(ROOT, "tools", "ads")
    cp = f"{tools}/ADSClient-1.1.jar{os.pathsep}{tools}"
    if not os.path.exists(os.path.join(tools, "JusoFetch.class")):
        subprocess.run(["javac", "-encoding", "UTF-8", "-cp", f"{tools}/ADSClient-1.1.jar", os.path.join(tools, "JusoFetch.java")], check=True)
    ok_to = None
    d = start
    while d <= end:
        e = min(end, d + dt.timedelta(days=9))
        good = True
        for cntc in ("200001", "300001"):
            r = subprocess.run(["java", "-cp", cp, "JusoFetch", cntc, d.strftime("%Y%m%d"), e.strftime("%Y%m%d"), os.path.join(out, cntc)],
                               capture_output=True, text=True, timeout=300)
            first = (r.stdout.strip().splitlines() or ["(응답 없음)"])[0]
            print(f"{cntc} {d:%Y%m%d}~{e:%Y%m%d}: {first} · 파일 {r.stdout.count('FILE ')}개")
            if r.returncode != 0:
                good = False
                print(r.stdout[-800:], r.stderr[-800:])
        if not good:
            break  # 실패한 구간부터 다음에 다시 받는다
        ok_to = e
        d = e + dt.timedelta(days=1)
    if ok_to:
        with open(os.path.join(out, "range.txt"), "w") as f:
            f.write(ok_to.strftime("%Y%m%d"))
    return 0 if ok_to == end else 1


# ───────── 3. 변동자료 반영 ─────────
def cmd_apply(src):
    import shapefile
    import zipfile
    for z in glob.glob(os.path.join(src, "**", "*.ZIP"), recursive=True) + glob.glob(os.path.join(src, "**", "*.zip"), recursive=True):
        d = z[:-4] + "_x"
        if not os.path.isdir(d):
            with zipfile.ZipFile(z) as zf:
                zf.extractall(d)
    # 출입구 좌표 (200001)
    erows = {(r["sgg"], r["seq"]): r for r in read_csv(EDELTA, E_COLS)}
    ne = 0
    for p in sorted(glob.glob(os.path.join(src, "**", "*TH_SGCO_RNADR_POSITION*.TXT"), recursive=True)):
        with open(p, encoding="cp949", errors="replace") as f:
            for line in f:
                c = line.rstrip("\r\n").split("|")
                if len(c) < 19 or c[0][:5] not in SGG or c[8] != "0":
                    continue
                k = (c[0][:5], c[14])
                old = erows.get(k)
                if old and old["eff"] > c[12]:
                    continue  # 더 새 기록이 이미 있음
                erows[k] = {"sgg": k[0], "seq": k[1], "road12": c[6], "name": c[7], "bon": int(c[9] or 0), "bu": int(c[10] or 0),
                            "x": c[17], "y": c[18], "op": c[13], "eff": c[12]}
                ne += 1
    # 건물 도형 (300001): 주소별 건물 윤곽 → 가운데·면적
    brows = {r["adr"]: r for r in read_csv(BDELTA, B_COLS)}
    nb = nd = 0
    days = sorted({m.group(1) for m in (re.search(r"JUSURB\.(\d{8})", p) for p in glob.glob(os.path.join(src, "**", "*JUSURB*"), recursive=True)) if m})
    for day in days:  # 날짜 순서대로: 삭제 → 추가
        for p in glob.glob(os.path.join(src, "**", f"*JUSURB.{day}.TI_SGCO_RNADR_MST.Deletion.TXT"), recursive=True):
            with open(p, encoding="cp949", errors="replace") as f:
                next(f, None)
                for line in f:
                    a = line.split("|")[0].strip()
                    if a in brows:
                        del brows[a]
                        nd += 1
        for p in glob.glob(os.path.join(src, "**", f"*JUSURB.{day}.TI_SGCO_RNADR_MST.shp"), recursive=True):
            r = shapefile.Reader(p, encoding="cp949")  # 이름에 점이 많아 확장자까지 넘긴다
            for s in r.iterShapeRecords():
                a = s.record.as_dict()
                if str(a["SIG_CD"]) not in SGG or str(a.get("BULD_SE_CD") or "0") != "0" or not s.shape.points:
                    continue
                g = poly(s.shape)
                if g is None:
                    continue
                c = g.centroid
                brows[a["ADR_MNG_NO"]] = {"adr": a["ADR_MNG_NO"], "road12": f'{a["SIG_CD"]}{a["RN_CD"]}', "bon": int(a["BULD_MNNM"] or 0),
                                          "bu": int(a["BULD_SLNO"] or 0), "eqb": int(a["EQB_MAN_SN"] or 0), "x": round(c.x, 1),
                                          "y": round(c.y, 1), "area": round(g.area), "eff": a.get("EFFECT_DE") or ""}
                nb += 1
    write_csv(EDELTA, E_COLS, sorted(erows.values(), key=lambda r: (r["sgg"], int(r["seq"]))))
    write_csv(BDELTA, B_COLS, sorted(brows.values(), key=lambda r: r["adr"]))
    rng = os.path.join(src, "range.txt")
    if os.path.exists(rng):
        with open(LAST, "w") as f:
            f.write(open(rng).read().strip())
    print(f"출입구 변동 {ne:,}건 반영 (누적 {len(erows):,}) · 건물 도형 추가·수정 {nb:,}건, 삭제 {nd:,}건 (누적 {len(brows):,})"
          + (f" · 받은 날짜 ~{open(LAST).read().strip()}" if os.path.exists(LAST) else ""))


def poly(sh):
    from shapely.geometry import Polygon
    from shapely.ops import unary_union
    parts = list(sh.parts) + [len(sh.points)]
    ps = [Polygon(sh.points[parts[i]:parts[i + 1]]).buffer(0) for i in range(len(parts) - 1) if parts[i + 1] - parts[i] >= 3]
    ps = [p for p in ps if not p.is_empty]
    return unary_union(ps) if ps else None


# ───────── 4. 빈 좌표 채우기 ─────────
def load_index():
    """(road12, bon, bu) → 출입구 점들. 변동분에 살아 있는 출입구가 있으면 그것을, 없으면 전체분을 쓴다."""
    base, names = {}, {}
    if os.path.exists(BASE):
        with gzip.open(BASE, "rt", encoding="utf-8") as f:
            for r in csv.DictReader(f):
                base[(r["road12"], int(r["bon"]), int(r["bu"]))] = [(float(r["x"]), float(r["y"]))]
                names[r["road12"]] = r["name"]
    live, dead = defaultdict(list), set()
    for r in read_csv(EDELTA, E_COLS):
        k = (r["road12"], int(r["bon"]), int(r["bu"]))
        names.setdefault(r["road12"], r["name"])
        if r["op"] == "63":
            dead.add(k)
            continue
        try:
            live[k].append((float(r["x"]), float(r["y"])))
        except ValueError:
            pass
    full = dict(base)
    for k in dead:
        if k not in live:
            full.pop(k, None)  # 폐지된 주소
    full.update(live)
    by7, byname = {}, {}
    for (rc, bon, bu), ps in full.items():
        by7[(rc[5:], names.get(rc, ""), bon, bu)] = ps
        byname[(names.get(rc, ""), bon, bu, rc[:4])] = ps
    return full, by7, byname


def mean_ll(ps):
    return to_ll(sum(p[0] for p in ps) / len(ps), sum(p[1] for p in ps) / len(ps))


def num(c, k):
    v = (c.get(k) or "").strip()
    return int(v) if v.isdigit() else 0


ROAD_RE = re.compile(r"(\S+(?:로|길))\s+(\d+)(?:-(\d+))?")


def complex_addr():
    """aptSeq → (도로명 12자리, 본번, 부번, 도로명, 본래 행)"""
    out = {}
    for path in sorted(glob.glob(os.path.join(DATA, "complexes", "*.csv"))):
        with open(path, encoding="utf-8") as f:
            for c in csv.DictReader(f):
                out[c["aptSeq"]] = c
    return out


def buld_centers():
    """변동분 건물 도형 → 주소별 가운데. 같은 건물군(EQB)에 속한 건물이 있으면 그 건물군 전체의 가운데."""
    rows = read_csv(BDELTA, B_COLS)
    by_eqb = defaultdict(list)
    for r in rows:
        if int(r["eqb"] or 0):
            by_eqb[(r["road12"][:5], r["eqb"])].append(r)
    addr = defaultdict(list)
    for r in rows:
        addr[(r["road12"], int(r["bon"]), int(r["bu"]))].append(r)

    def center(k):
        rs = addr.get(k)
        if not rs:
            return None
        group = {(r["road12"][:5], r["eqb"]) for r in rs if int(r["eqb"] or 0)}
        use = [q for g in group for q in by_eqb[g]] or rs
        w = sum(max(float(q["area"]), 1) for q in use)
        x = sum(float(q["x"]) * max(float(q["area"]), 1) for q in use) / w
        y = sum(float(q["y"]) * max(float(q["area"]), 1) for q in use) / w
        return to_ll(x, y), ("eqbd" if group else "buldd")
    return center


def cmd_fill():
    full, by7, byname = load_index()
    center = buld_centers()
    stat = defaultdict(int)
    # 실거래 단지
    cp, cep = os.path.join(DATA, "coords.csv"), os.path.join(DATA, "centers.csv")
    coords = read_csv(cp, None)
    centers = read_csv(cep, None)
    have, have_c = {r["aptSeq"] for r in coords}, {r["aptSeq"] for r in centers}
    kapt = None
    for seq, c in complex_addr().items():
        rc = (c.get("roadNmSggCd") or "").strip() + (c.get("roadNmCd") or "").strip()
        k = (rc, num(c, "roadNmBonbun"), num(c, "roadNmBubun"))
        if seq not in have:
            hit, how = None, ""
            if len(rc) == 12 and k[1]:
                hit, how = full.get(k), "road"
                if not hit:
                    hit, how = by7.get((rc[5:], (c.get("roadNm") or "").strip(), k[1], k[2])), "road7"
            if not hit and os.path.exists(os.path.join(DATA, "kapt.csv")):
                if kapt is None:
                    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
                    import build_site as kapt
                    kapt.load_kapt()
                kk = kapt.match_kapt(c) or {}
                m = ROAD_RE.search(kk.get("doroJuso") or "")
                if m:
                    hit, how = byname.get((m.group(1), int(m.group(2)), int(m.group(3) or 0), (kk.get("bjdCode") or "")[:4])), "kapt"
            if hit:
                lat, lng = mean_ll(hit)
                coords.append({"aptSeq": seq, "lat": lat, "lng": lng, "how": how + "+d"})
                have.add(seq)
                stat["좌표"] += 1
        if seq in have and seq not in have_c and k[1]:
            r = center(k)
            if r:
                (lat, lng), how = r
                centers.append({"aptSeq": seq, "lat": lat, "lng": lng, "how": how})
                have_c.add(seq)
                stat["가운데"] += 1
    # K-apt 단지 (거래 없는 단지)
    kp, kcp = os.path.join(DATA, "kapt_coords.csv"), os.path.join(DATA, "kapt_centers.csv")
    kc, kcc = read_csv(kp, None), read_csv(kcp, None)
    khave, khave_c = {r["kaptCode"] for r in kc}, {r["kaptCode"] for r in kcc}
    for r in read_csv(os.path.join(DATA, "kapt.csv"), None):
        if (r.get("bjdCode") or "")[:5] not in SGG:
            continue
        m = ROAD_RE.search(r.get("doroJuso") or "")
        if not m:
            continue
        nk = (m.group(1), int(m.group(2)), int(m.group(3) or 0), (r.get("bjdCode") or "")[:4])
        if r["kaptCode"] not in khave:
            hit = byname.get(nk)
            if hit:
                lat, lng = mean_ll(hit)
                kc.append({"kaptCode": r["kaptCode"], "lat": lat, "lng": lng})
                khave.add(r["kaptCode"])
                stat["K-apt 좌표"] += 1
        if r["kaptCode"] in khave and r["kaptCode"] not in khave_c:
            for k in center_keys_by_name(nk):
                res = center(k)
                if res:
                    (lat, lng), how = res
                    kcc.append({"kaptCode": r["kaptCode"], "lat": lat, "lng": lng, "how": how})
                    khave_c.add(r["kaptCode"])
                    stat["K-apt 가운데"] += 1
                    break
    if stat:
        write_csv(cp, ["aptSeq", "lat", "lng", "how"], sorted(coords, key=lambda r: r["aptSeq"]))
        write_csv(cep, ["aptSeq", "lat", "lng", "how"], sorted(centers, key=lambda r: r["aptSeq"]))
        write_csv(kp, ["kaptCode", "lat", "lng"], sorted(kc, key=lambda r: r["kaptCode"]))
        write_csv(kcp, ["kaptCode", "lat", "lng", "how"], sorted(kcc, key=lambda r: r["kaptCode"]))
    print("새로 채운 위치:", dict(stat) or "없음")


_NAME_KEYS = None


def center_keys_by_name(nk):
    """(도로명, 본번, 부번, 시군구 앞 4자리) → 변동분 건물 도형의 주소 키들"""
    global _NAME_KEYS
    if _NAME_KEYS is None:
        _NAME_KEYS = defaultdict(list)
        names = {}
        for r in read_csv(EDELTA, E_COLS):
            names[r["road12"]] = r["name"]
        if os.path.exists(BASE):
            with gzip.open(BASE, "rt", encoding="utf-8") as f:
                for r in csv.DictReader(f):
                    names.setdefault(r["road12"], r["name"])
        for r in read_csv(BDELTA, B_COLS):
            k = (r["road12"], int(r["bon"]), int(r["bu"]))
            _NAME_KEYS[(names.get(r["road12"], ""), k[1], k[2], r["road12"][:4])].append(k)
    return _NAME_KEYS.get(nk, [])


if __name__ == "__main__":
    cmd, args = sys.argv[1], sys.argv[2:]
    if cmd == "base":
        cmd_base(args)
    elif cmd == "fetch":
        sys.exit(cmd_fetch(args[0]))
    elif cmd == "apply":
        cmd_apply(args[0])
    elif cmd == "fill":
        cmd_fill()
    else:
        sys.exit(__doc__)

"""단지 표시 위치를 '정문'에서 '단지 가운데'로: 도로명주소 전자지도(건물·건물군 도형)로 계산.

사용: python scripts/build_centers.py <전자지도 폴더> [...]
  폴더 안에 시도 코드 폴더(11000 서울, 28000 인천, 41000 경기 …)가 있고, 각 폴더에 TL_SPBD_BULD·TL_SPBD_EQB 파일이 있어야 한다.
결과: data/centers.csv  aptSeq, lat, lng, how(eqb=건물군 가운데, buld=건물들 가운데)
      data/kapt_centers.csv  kaptCode, lat, lng, how
- 실거래 단지: 도로명주소(시군구+도로명코드+본번+부번)가 같은 건물 → 그 건물들이 속한 건물군(단지 울타리) 도형의 가운데.
  건물군이 없으면 같은 주소 건물들 가운데.
- K-apt 단지(거래 없는 단지): 지금 좌표(정문)에서 30m 안에 있는 건물군 중 가장 가까운 것의 가운데.
기존 정문 좌표(coords.csv·kapt_coords.csv)는 그대로 두고, build_site.py가 centers 쪽을 먼저 쓴다.
"""
import csv
import glob
import logging
import os
import sys
import warnings
from collections import defaultdict

import shapefile
from pyproj import Transformer
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union
from shapely.strtree import STRtree

logging.disable(logging.CRITICAL)
warnings.filterwarnings("ignore")
ROOT = os.environ.get("APT_ROOT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
TO_LL = Transformer.from_crs(5179, 4326, always_xy=True)
TO_XY = Transformer.from_crs(4326, 5179, always_xy=True)


def poly(sh):
    parts = list(sh.parts) + [len(sh.points)]
    ps = [Polygon(sh.points[parts[i]:parts[i + 1]]).buffer(0) for i in range(len(parts) - 1) if parts[i + 1] - parts[i] >= 3]
    ps = [p for p in ps if not p.is_empty]
    return unary_union(ps) if ps else None


def inside_point(g):
    c = g.centroid
    return c if g.contains(c) else g.representative_point()  # ㄱ자 단지처럼 가운데가 밖으로 나가면 안쪽 점


def load(folder):
    eq, addr = {}, defaultdict(lambda: [set(), []])
    for sd in sorted(glob.glob(os.path.join(folder, "[0-9]" * 5))):
        if not os.path.exists(os.path.join(sd, "TL_SPBD_EQB.shp")):
            continue
        r = shapefile.Reader(os.path.join(sd, "TL_SPBD_EQB"), encoding="cp949")
        for s in r.iterShapeRecords():
            a, g = s.record.as_dict(), poly(s.shape)
            if g:
                eq[(a["SIG_CD"], int(a["EQB_MAN_SN"]))] = g
        if not os.path.exists(os.path.join(sd, "TL_SPBD_BULD.shp")):  # 건물 파일이 없는 시도는 건물군만(아래에서 정문 좌표로 찾음)
            print(f"{os.path.basename(sd)}: 건물군 {len(eq):,} (건물 파일 없음)")
            continue
        r = shapefile.Reader(os.path.join(sd, "TL_SPBD_BULD"), encoding="cp949")
        for s in r.iterShapeRecords():
            a = s.record.as_dict()
            if not a.get("RN_CD"):
                continue
            k = (f'{a["SIG_CD"]}{a["RN_CD"]}', int(a["BULD_MNNM"] or 0), int(a["BULD_SLNO"] or 0))
            if int(a["EQB_MAN_SN"] or 0):
                addr[k][0].add((a["SIG_CD"], int(a["EQB_MAN_SN"])))
            b = s.shape.bbox
            addr[k][1].append(((b[0] + b[2]) / 2, (b[1] + b[3]) / 2))
        print(f"{os.path.basename(sd)}: 건물군 {len(eq):,} · 주소 {len(addr):,} (누적)")
    return eq, addr


def ll(x, y):
    lng, lat = TO_LL.transform(x, y)
    return round(lat, 6), round(lng, 6)


def main(folders):
    eq, addr = {}, {}
    for f in folders:
        e, a = load(f)
        eq.update(e)
        addr.update(a)
    out, stat = [], defaultdict(int)
    for path in sorted(glob.glob(os.path.join(DATA, "complexes", "*.csv"))):
        with open(path, encoding="utf-8") as fh:
            for c in csv.DictReader(fh):
                num = lambda k: int(c[k]) if (c.get(k) or "").strip().isdigit() else 0
                a = addr.get(((c.get("roadNmSggCd") or "").strip() + (c.get("roadNmCd") or "").strip(), num("roadNmBonbun"), num("roadNmBubun")))
                if not a:
                    continue
                gs = [eq[e] for e in a[0] if e in eq]
                if gs:
                    p, how = inside_point(unary_union(gs)), "eqb"
                    x, y = p.x, p.y
                else:
                    x, y, how = sum(q[0] for q in a[1]) / len(a[1]), sum(q[1] for q in a[1]) / len(a[1]), "buld"
                lat, lng = ll(x, y)
                out.append({"aptSeq": c["aptSeq"], "lat": lat, "lng": lng, "how": how})
                stat[how] += 1
    # 주소로 못 찾은 단지(건물 파일이 없는 시도 포함): 정문 좌표에서 30m 안 가장 가까운 건물군
    keys = list(eq)
    tree = STRtree([eq[k] for k in keys]) if keys else None

    def near_eqb(lat, lng):
        x, y = TO_XY.transform(lng, lat)
        pt = Point(x, y)
        cand = list(tree.query(pt.buffer(30)))
        if not cand:
            return None
        i = min(cand, key=lambda i: eq[keys[i]].distance(pt))
        return inside_point(eq[keys[i]]) if eq[keys[i]].distance(pt) <= 30 else None

    have = {r["aptSeq"] for r in out}
    cp = os.path.join(DATA, "coords.csv")
    if tree and os.path.exists(cp):
        with open(cp, encoding="utf-8") as f:
            for r in csv.DictReader(f):
                if r["aptSeq"] in have:
                    continue
                p = near_eqb(float(r["lat"]), float(r["lng"]))
                if p:
                    lat, lng = ll(p.x, p.y)
                    out.append({"aptSeq": r["aptSeq"], "lat": lat, "lng": lng, "how": "near"})
                    stat["near"] += 1
    with open(os.path.join(DATA, "centers.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["aptSeq", "lat", "lng", "how"])
        w.writeheader()
        w.writerows(sorted(out, key=lambda r: r["aptSeq"]))
    print(f"실거래 단지 가운데 {len(out):,}곳 {dict(stat)}")
    # K-apt 단지: 정문 좌표 → 가까운 건물군
    kp = os.path.join(DATA, "kapt_coords.csv")
    if os.path.exists(kp) and tree:
        kout = []
        with open(kp, encoding="utf-8") as f:
            for r in csv.DictReader(f):
                p = near_eqb(float(r["lat"]), float(r["lng"]))
                if not p:
                    continue
                lat, lng = ll(p.x, p.y)
                kout.append({"kaptCode": r["kaptCode"], "lat": lat, "lng": lng, "how": "eqb"})
        with open(os.path.join(DATA, "kapt_centers.csv"), "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=["kaptCode", "lat", "lng", "how"])
            w.writeheader()
            w.writerows(sorted(kout, key=lambda r: r["kaptCode"]))
        print(f"K-apt 단지 가운데 {len(kout):,}곳")


if __name__ == "__main__":
    main(sys.argv[1:])

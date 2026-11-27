"""동(법정동) 범위 만들기: 행정안전부 위치정보요약DB의 건물 출입구 좌표로 법정동마다 대략적인 경계를 그린다.

사용: python scripts/build_bnd.py <entrc_seoul.txt> <entrc_gyunggi.txt> <entrc_incheon.txt>
결과: data/bnd/{시군구코드}.json = {"법정동코드": {"n": "읍면동 이름", "p": [[[lat, lng], ...], ...]}}

방법 (공식 측량 경계가 아니라 '건물이 실제로 있는 곳'으로 그린 근사 경계)
  1) 출입구 좌표를 20m 칸으로 묶어 점 수를 줄인다.
  2) 시·군·구마다 모든 점으로 보로노이 칸을 만들고, 칸을 그 점의 법정동끼리 합친다
     → 이웃한 동끼리 빈틈·겹침 없이 경계를 나눠 갖는다.
  3) 시·군·구 바깥 테두리는 점들을 감싸는 오목 다각형(concave hull)으로 자른다.
  4) 10m 단위로 단순화해 파일 크기를 줄인다.
위치정보요약DB는 매달 갱신되므로 geocode.py 와 같이 다시 돌리면 된다.
"""
import collections
import json
import os
import sys

import shapely
from pyproj import Transformer
from shapely.geometry import MultiPoint, Point
from shapely.ops import unary_union

ROOT = os.environ.get("APT_ROOT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "bnd")
TF = Transformer.from_crs("EPSG:5179", "EPSG:4326", always_xy=True)
GRID = 20


def load(paths):
    by_sgg = collections.defaultdict(lambda: collections.defaultdict(set))
    names = {}
    for p in paths:
        with open(p, encoding="cp949", errors="replace") as f:
            for line in f:
                c = line.rstrip("\r\n").split("|")
                if len(c) < 18 or not c[16] or not c[17]:
                    continue
                try:
                    x, y = float(c[16]), float(c[17])
                except ValueError:
                    continue
                by_sgg[c[0]][c[2]].add((round(x / GRID) * GRID, round(y / GRID) * GRID))
                names[c[2]] = c[5]
    return by_sgg, names


def rings(geom):
    out = []
    for g in getattr(geom, "geoms", [geom]):
        if g.geom_type != "Polygon" or g.area < 2000:  # 2,000㎡ 미만 조각은 버림
            continue
        xs, ys = g.exterior.xy
        lon, lat = TF.transform(list(xs), list(ys))
        out.append([[round(a, 5), round(b, 5)] for a, b in zip(lat, lon)])
    return out


def build_sgg(dongs):
    pts = [(p, k) for k, v in dongs.items() for p in v]
    if len(pts) < 4:
        return {}
    mp = MultiPoint([p for p, _ in pts])
    outline = shapely.concave_hull(mp, ratio=0.2).buffer(80).buffer(-50)
    vor = shapely.voronoi_polygons(mp, extend_to=outline.envelope.buffer(500))
    tree = shapely.STRtree([Point(p) for p, _ in pts])
    cells = collections.defaultdict(list)
    for cell in vor.geoms:
        i = tree.query(cell, predicate="contains")
        if len(i):
            cells[pts[i[0]][1]].append(cell)
    return {k: unary_union(v).intersection(outline).simplify(10) for k, v in cells.items()}


def main(paths):
    by_sgg, names = load(paths)
    os.makedirs(OUT, exist_ok=True)
    total = 0
    for sgg, dongs in sorted(by_sgg.items()):
        polys = build_sgg(dongs)
        data = {k: {"n": names[k], "p": rings(g)} for k, g in polys.items()}
        data = {k: v for k, v in data.items() if v["p"]}
        with open(os.path.join(OUT, f"{sgg}.json"), "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        total += len(data)
        print(sgg, len(data))
    print(f"시군구 {len(by_sgg)}곳, 법정동 {total}개")


if __name__ == "__main__":
    main(sys.argv[1:])

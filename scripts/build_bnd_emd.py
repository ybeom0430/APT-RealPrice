"""동 경계를 실제 법정동 경계로: 도로명주소 전자지도의 읍면동 도형(TL_SCCO_EMD) → data/bnd/{시군구}.json
사용: python scripts/build_bnd_emd.py <전자지도 폴더> [...]
전자지도가 있는 시도만 바꾸고, 나머지는 기존(출입구 점으로 그린 경계)을 그대로 둔다.
형식은 build_bnd.py와 같다: {법정동코드10자리: {"n": 동이름, "p": [[[lat, lng], ...], ...]}}
"""
import glob, json, logging, os, sys, warnings
from collections import defaultdict
import shapefile
from pyproj import Transformer
from shapely.geometry import Polygon
from shapely.ops import unary_union

logging.disable(logging.CRITICAL); warnings.filterwarnings("ignore")
ROOT = os.environ.get("APT_ROOT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TO_LL = Transformer.from_crs(5179, 4326, always_xy=True)


def main(folders):
    out = defaultdict(dict)
    for folder in folders:
        for sd in sorted(glob.glob(os.path.join(folder, "[0-9]" * 5))):
            p = os.path.join(sd, "TL_SCCO_EMD")
            if not os.path.exists(p + ".shp"):
                continue
            r = shapefile.Reader(p, encoding="cp949")
            for s in r.iterShapeRecords():
                a = s.record.as_dict()
                parts = list(s.shape.parts) + [len(s.shape.points)]
                g = unary_union([Polygon(s.shape.points[parts[i]:parts[i + 1]]).buffer(0)
                                 for i in range(len(parts) - 1) if parts[i + 1] - parts[i] >= 3]).simplify(6)  # 6m 단순화
                gs = [g] if g.geom_type == "Polygon" else list(getattr(g, "geoms", []))
                rings = []
                for gg in gs:
                    if gg.area < 2000:  # 아주 작은 조각(섬 등)은 뺀다
                        continue
                    rings.append([[round(lat, 5), round(lng, 5)] for lng, lat in (TO_LL.transform(x, y) for x, y in gg.exterior.coords)])
                if rings:
                    code = a["EMD_CD"]
                    out[code[:5]][code + "00"] = {"n": a["EMD_KOR_NM"], "p": rings}
    for sgg, d in out.items():
        path = os.path.join(ROOT, "data", "bnd", f"{sgg}.json")
        with open(path, "w", encoding="utf-8") as f:
            json.dump(d, f, ensure_ascii=False, separators=(",", ":"))
    print(f"실제 법정동 경계: 시군구 {len(out)}곳, 동 {sum(len(d) for d in out.values())}개")


if __name__ == "__main__":
    main(sys.argv[1:])

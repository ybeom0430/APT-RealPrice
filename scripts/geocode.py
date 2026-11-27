"""단지 좌표 만들기: 행정안전부 위치정보요약DB(도로명주소 주출입구 좌표) ↔ 실거래 단지 도로명주소.

사용: python scripts/geocode.py <entrc_seoul.txt> <entrc_gyunggi.txt> <entrc_incheon.txt>
결과: data/coords.csv  (aptSeq, lat, lng, how)
  how = road   : 도로명코드(12자리)+건물본번+부번이 정확히 맞음
        road7  : 시군구코드가 바뀐 지역 — 도로명번호(7자리)+도로명+본번+부번으로 맞춤
        kapt   : 실거래에 도로명주소가 없어 K-apt 도로명주소로 맞춤
위치정보요약DB는 매달 갱신된다(주소기반산업지원서비스 → 제공하는 주소 → 위치정보요약DB). 새로 받으면 다시 돌리면 된다.
좌표: GRS80 UTM-K(EPSG:5179) → 위경도(EPSG:4326). 한 건물에 출입구가 여러 개면 평균.
"""
import csv
import glob
import os
import re
import sys
from collections import defaultdict

from pyproj import Transformer

ROOT = os.environ.get("APT_ROOT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
TF = Transformer.from_crs("EPSG:5179", "EPSG:4326", always_xy=True)


def load_entrc(paths):
    full, by7, byname = defaultdict(list), defaultdict(list), defaultdict(list)
    for p in paths:
        with open(p, encoding="cp949", errors="replace") as f:
            for line in f:
                c = line.rstrip("\r\n").split("|")
                if len(c) < 18 or c[8] != "0" or not c[16] or not c[17]:
                    continue  # 지하 주소·좌표 없음 제외
                try:
                    x, y = float(c[16]), float(c[17])
                except ValueError:
                    continue
                bon, bu = int(c[9] or 0), int(c[10] or 0)
                full[(c[6], bon, bu)].append((x, y))
                by7[(c[6][5:], c[7], bon, bu)].append((x, y))
                byname[(c[7], bon, bu, c[0][:4])].append((x, y))
    return full, by7, byname


def to_ll(pts):
    x = sum(p[0] for p in pts) / len(pts)
    y = sum(p[1] for p in pts) / len(pts)
    lng, lat = TF.transform(x, y)
    return round(lat, 6), round(lng, 6)


def main(paths):
    full, by7, byname = load_entrc(paths)
    print(f"위치정보 건물 {len(full):,}개")
    kapt = {}
    kp = os.path.join(DATA, "kapt.csv")
    if os.path.exists(kp):  # K-apt 단지명 → 도로명주소 (실거래에 도로명이 없는 단지 보완용)
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import build_site as bs
        bs.load_kapt()
        kapt = bs
    out, miss = [], []
    for path in sorted(glob.glob(os.path.join(DATA, "complexes", "*.csv"))):
        with open(path, encoding="utf-8") as f:
            for c in csv.DictReader(f):
                road, rc = (c.get("roadNm") or "").strip(), (c.get("roadNmCd") or "").strip()
                bon = int(c.get("roadNmBonbun") or 0) if (c.get("roadNmBonbun") or "").strip().isdigit() else 0
                bu = int(c.get("roadNmBubun") or 0) if (c.get("roadNmBubun") or "").strip().isdigit() else 0
                hit, how = None, ""
                if rc and bon:
                    hit, how = full.get(((c.get("roadNmSggCd") or "") + rc, bon, bu)), "road"
                    if not hit:
                        hit, how = by7.get((rc, road, bon, bu)), "road7"
                if not hit and kapt:
                    k = kapt.match_kapt(c)
                    m = re.search(r"(\S+(?:로|길))\s+(\d+)(?:-(\d+))?", (k or {}).get("doroJuso") or "")
                    if m:
                        hit = byname.get((m.group(1), int(m.group(2)), int(m.group(3) or 0), (k.get("bjdCode") or "")[:4]))
                        how = "kapt"
                if hit:
                    lat, lng = to_ll(hit)
                    out.append({"aptSeq": c["aptSeq"], "lat": lat, "lng": lng, "how": how})
                else:
                    miss.append(c)
    with open(os.path.join(DATA, "coords.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["aptSeq", "lat", "lng", "how"])
        w.writeheader()
        w.writerows(sorted(out, key=lambda r: r["aptSeq"]))
    # K-apt 단지(매매 거래가 없는 임대 단지 등 지도 표시용): 도로명주소 → 좌표
    kout = []
    if os.path.exists(kp):
        with open(kp, encoding="utf-8") as f:
            for r in csv.DictReader(f):
                m = re.search(r"(\S+(?:로|길))\s+(\d+)(?:-(\d+))?", r.get("doroJuso") or "")
                if not m:
                    continue
                hit = byname.get((m.group(1), int(m.group(2)), int(m.group(3) or 0), (r.get("bjdCode") or "")[:4]))
                if hit:
                    lat, lng = to_ll(hit)
                    kout.append({"kaptCode": r["kaptCode"], "lat": lat, "lng": lng})
        with open(os.path.join(DATA, "kapt_coords.csv"), "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=["kaptCode", "lat", "lng"])
            w.writeheader()
            w.writerows(sorted(kout, key=lambda r: r["kaptCode"]))
        print(f"K-apt 단지 좌표 {len(kout):,}개")
    total = len(out) + len(miss)
    print(f"단지 {total:,}개 중 좌표 {len(out):,}개 ({len(out) / max(total, 1) * 100:.1f}%), 못 찾음 {len(miss):,}개")
    return out, miss


if __name__ == "__main__":
    main(sys.argv[1:])

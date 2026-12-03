"""juso_update.py 시험: 가짜 변동자료로 '좌표 없는 새 단지만 채우기'가 제대로 되는지 확인."""
import csv
import gzip
import json
import os
import subprocess
import sys
import tempfile

import shapefile

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.join(HERE, "..", "scripts", "juso_update.py")


def w(path, text, enc="utf-8"):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding=enc) as f:
        f.write(text)


def rows(path):
    with open(path, encoding="utf-8") as f:
        return {r.get("aptSeq") or r.get("kaptCode"): r for r in csv.DictReader(f)}


def run(root, *args):
    r = subprocess.run([sys.executable, SCRIPT, *args], env={**os.environ, "APT_ROOT": root}, capture_output=True, text=True)
    assert r.returncode == 0, r.stdout + r.stderr
    return r.stdout


def main():
    root = tempfile.mkdtemp()
    d = os.path.join(root, "data")
    w(os.path.join(d, "regions.json"), json.dumps([{"code": "11110", "sido": "서울", "name": "종로구"}]))
    # 단지 3곳: OLD는 이미 좌표 있음, BASE는 전체분에만 주소 있음, NEW는 변동분으로 새로 생긴 주소
    w(os.path.join(d, "complexes", "11110.csv"),
      "aptSeq,roadNm,roadNmSggCd,roadNmCd,roadNmBonbun,roadNmBubun\n"
      "11110-OLD,가로,11110,4100001,1,0\n11110-BASE,가로,11110,4100001,5,0\n11110-NEW,새길,11110,4100260,10,0\n")
    w(os.path.join(d, "coords.csv"), "aptSeq,lat,lng,how\n11110-OLD,37.5,127.0,road\n")
    w(os.path.join(d, "centers.csv"), "aptSeq,lat,lng,how\n")
    os.makedirs(os.path.join(d, "juso"))
    with gzip.open(os.path.join(d, "juso", "entrc_base.csv.gz"), "wt", encoding="utf-8") as f:
        f.write("road12,name,bon,bu,x,y\n111104100001,가로,1,0,952000,1952000\n111104100001,가로,5,0,952100,1952000\n")
    src = os.path.join(root, "juso")
    w(os.path.join(src, "200001", "20261124", "x_x", "AlterD.JUSUEC.20261124.TH_SGCO_RNADR_POSITION.TXT"),
      "11110181410026000001000000|1111018100|서울특별시|종로구|행촌동||111104100260|새길|0|10|0|03026|20261119|31|35775|RM|01|952635.2|1952831.7\n"
      "41000000000000000000000000|4100000000|경기도|가|나||410004100260|밖길|0|1|0|1|20261119|31|1|RM|01|1|1\n", "cp949")
    b = os.path.join(src, "300001", "20261126", "x_x", "AlterD.JUSURB.20261126.TI_SGCO_RNADR_MST")
    os.makedirs(os.path.dirname(b), exist_ok=True)
    sw = shapefile.Writer(b + ".shp", shapeType=5, encoding="cp949")
    for fld in ["ADR_MNG_NO", "SIG_CD", "RN_CD", "BULD_SE_CD", "EFFECT_DE"]:
        sw.field(fld, "C", 30)
    for fld in ["BULD_MNNM", "BULD_SLNO", "EQB_MAN_SN"]:
        sw.field(fld, "N", 10)
    for i, (x, bon) in enumerate([(952600, 10), (952700, 12)]):  # 같은 건물군(77)의 건물 두 동
        sw.poly([[[x, 1952800], [x + 30, 1952800], [x + 30, 1952830], [x, 1952830], [x, 1952800]]])
        sw.record(f"A{i}", "11110", "4100260", "0", "20261120", bon, 0, 77)
    sw.close()
    w(b + ".Deletion.TXT", "ADR_MNG_NO|SIG_CD|RN_CD|BULD_SE_CD|BULD_MNNM|BULD_SLNO\n")
    w(os.path.join(src, "range.txt"), "20261202")

    out = run(root, "apply", src)
    assert "출입구 변동 1건" in out and "건물 도형 추가·수정 2건" in out, out  # 경기 줄은 다루지 않는 지역이라 빠짐
    assert open(os.path.join(d, "juso", "last.txt")).read().strip() == "20261202"
    run(root, "fill")
    c, ce = rows(os.path.join(d, "coords.csv")), rows(os.path.join(d, "centers.csv"))
    assert c["11110-OLD"]["lat"] == "37.5", "이미 있던 좌표는 바꾸면 안 된다"
    assert "11110-BASE" in c and c["11110-BASE"]["how"] == "road+d", c
    assert "11110-NEW" in c, "변동분 출입구로 새 단지 좌표가 채워져야 한다"
    assert ce["11110-NEW"]["how"] == "eqbd", ce  # 건물군 두 동의 가운데
    assert "11110-BASE" not in ce and "11110-OLD" not in ce
    # 같은 날짜를 다시 반영해도 결과가 같아야 한다(중복 없음)
    run(root, "apply", src)
    with open(os.path.join(d, "juso", "buld_delta.csv"), encoding="utf-8") as f:
        assert sum(1 for _ in f) == 3
    print("주소 변동 연계 시험 통과")


if __name__ == "__main__":
    main()

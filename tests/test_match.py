"""단지 연결 규칙 정답지 시험 (실제 저장소 자료 사용).

실거래 단지 ↔ 청약홈 분양 공고 / 건축물대장 / K-apt 연결이 규칙을 고친 뒤에도 그대로인지 확인한다.
정답은 사람이 확인한 것만 넣는다. 새로 확인한 단지가 생기면 아래 표에 한 줄씩 더하면 된다.
자료 파일이 아직 없는 항목은 건너뛴다(첫 수집 전).
"""
import csv
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "scripts"))
import build_site as bs  # noqa: E402

DATA = os.path.join(HERE, "..", "data")

# (지역코드, 단지번호, 단지명 확인용, 기대하는 청약홈 주택관리번호 또는 None=연결되면 안 됨)
APPLYHOME = [
    ("41220", "41220-3777", "평택지제역자이", "2021000043"),
    ("41220", "41220-3451", "더샵지제역센트럴파크1BL", "2021000351"),
    ("41220", "41220-3453", "더샵지제역센트럴파크2BL", "2020001447"),
    ("41220", "41220-3430", "더샵지제역센트럴파크3BL", None),   # 3BL 공고는 청약홈 자료에 없음 → 1·2BL에 붙으면 안 됨
    ("41220", "41220-3577", "e편한세상지제역", "2020000946"),
    ("41220", "41220-1820", "평택소사에스케이뷰", None),        # 2007년 준공, 청약홈(2020~) 이전
    ("41131", "41131-1538", "위례자이", None),                  # '위례자이 더 시티'와 다른 단지
    ("28275", "28260-3752", "서해그랑블", None),                # 청라동. 연수구 'KTX송도역 서해그랑블 더 파크'와 다른 단지
    ("11545", "11545-2820", "독산솔리힐아파트", None),          # '신독산 솔리힐 뉴포레'와 다른 단지
]
# (단지번호, 단지명, 기대 세대수) — 건축물대장
BLD = [
    ("41220-1820", "평택소사에스케이뷰", 750),
    ("11680-218", "은마", 4424),
    ("11710-8865", "헬리오시티", 9510),
]
# (지역코드, 단지번호, 단지명, 기대 세대수) — K-apt (도로명주소·단지명으로 연결)
KAPT = [
    ("41220", "41220-3459", "힐스테이트지제역", 1519),
]


def complexes(code):
    with open(os.path.join(DATA, "complexes", f"{code}.csv"), encoding="utf-8") as f:
        return {r["aptSeq"]: r for r in csv.DictReader(f)}


def city_of(code):
    with open(os.path.join(DATA, "regions.json"), encoding="utf-8") as f:
        name = {r["code"]: r["name"] for r in json.load(f)}[code]
    return "인천" if name in ("제물포구", "영종구", "검단구") else name[:2]


def main():
    fails, n = [], 0
    if os.path.exists(os.path.join(DATA, "applyhome_pblanc.csv")):
        bs.load_applyhome()
        for code, seq, nm, want in APPLYHOME:
            c = complexes(code)[seq]
            assert c["aptNm"] == nm, (seq, c["aptNm"])
            hit = bs.match_applyhome(c, city_of(code))
            got = hit["url"].split("houseManageNo=")[1].split("&")[0] if hit else None
            n += 1
            if got != want:
                fails.append(f"청약홈 {nm}: 기대 {want}, 결과 {got}")
    if os.path.exists(os.path.join(DATA, "bld.csv")):
        bld = bs.load_bld()
        for seq, nm, want in BLD:
            n += 1
            got = int(bld[seq]["hhld"]) if seq in bld else None
            if got != want:
                fails.append(f"건축물대장 {nm}: 기대 {want}세대, 결과 {got}")
    if os.path.exists(os.path.join(DATA, "kapt.csv")):
        bs.load_kapt()
        for code, seq, nm, want in KAPT:
            n += 1
            k = bs.match_kapt(complexes(code)[seq])
            got = int(float(k["hhld"])) if k else None
            if got != want:
                fails.append(f"K-apt {nm}: 기대 {want}세대, 결과 {got}")
    for f in fails:
        print("  [틀림]", f)
    assert not fails, f"{len(fails)}건 틀림"
    print(f"MATCH PASS ({n}건)")


if __name__ == "__main__":
    main()

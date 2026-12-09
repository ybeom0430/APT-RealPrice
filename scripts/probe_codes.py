"""지역코드 점검: 후보 코드마다 해당 월의 거래 건수(totalCount)만 1건씩 조회해 표로 남긴다.

부천(2024 구 부활), 화성(2026.2 구 신설), 인천(2026.7 구 개편)처럼
행정구역이 바뀐 곳의 실제 코드를 API 응답으로 확인하는 용도.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import collect_trades as ct  # noqa: E402

KNOWN = {
    # 서울
    "11110": "종로구", "11140": "중구", "11170": "용산구", "11200": "성동구", "11215": "광진구",
    "11230": "동대문구", "11260": "중랑구", "11290": "성북구", "11305": "강북구", "11320": "도봉구",
    "11350": "노원구", "11380": "은평구", "11410": "서대문구", "11440": "마포구", "11470": "양천구",
    "11500": "강서구", "11530": "구로구", "11545": "금천구", "11560": "영등포구", "11590": "동작구",
    "11620": "관악구", "11650": "서초구", "11680": "강남구", "11710": "송파구", "11740": "강동구",
    # 경기
    "41111": "수원장안", "41113": "수원권선", "41115": "수원팔달", "41117": "수원영통",
    "41131": "성남수정", "41133": "성남중원", "41135": "성남분당", "41150": "의정부",
    "41171": "안양만안", "41173": "안양동안", "41190": "부천(구 통합코드)", "41210": "광명",
    "41220": "평택", "41250": "동두천", "41271": "안산상록", "41273": "안산단원",
    "41281": "고양덕양", "41285": "고양일산동", "41287": "고양일산서", "41290": "과천",
    "41310": "구리", "41360": "남양주", "41370": "오산", "41390": "시흥", "41410": "군포",
    "41430": "의왕", "41450": "하남", "41461": "용인처인", "41463": "용인기흥", "41465": "용인수지",
    "41480": "파주", "41500": "이천", "41550": "안성", "41570": "김포", "41590": "화성(구 통합코드)",
    "41610": "광주", "41630": "양주", "41650": "포천", "41670": "여주", "41800": "연천",
    "41820": "가평", "41830": "양평",
    # 인천
    "28110": "인천중구", "28140": "인천동구", "28177": "미추홀구", "28185": "연수구",
    "28200": "남동구", "28237": "부평구", "28245": "계양구", "28260": "인천서구",
    "28710": "강화군", "28720": "옹진군",
}

# 개편 지역 주변을 넓게 훑어 새 코드를 찾는다.
SCAN = [f"411{n:02d}" for n in range(91, 100)] + \
       [f"415{n:02d}" for n in range(91, 100)] + \
       [f"28{n:03d}" for n in range(100, 300)]


# 지방 거점 도시(광역시·세종) 후보: 알려진 코드 + 주변 번호를 훑어 실제로 거래가 있는 코드를 찾는다.
LOCAL = {
    "26110": "부산 중구", "26140": "부산 서구", "26170": "부산 동구", "26200": "영도구", "26230": "부산진구",
    "26260": "동래구", "26290": "부산 남구", "26320": "부산 북구", "26350": "해운대구", "26380": "사하구",
    "26410": "금정구", "26440": "부산 강서구", "26470": "연제구", "26500": "수영구", "26530": "사상구", "26710": "기장군",
    "27110": "대구 중구", "27140": "대구 동구", "27170": "대구 서구", "27200": "대구 남구", "27230": "대구 북구",
    "27260": "수성구", "27290": "달서구", "27710": "달성군", "27720": "군위군",
    "29110": "광주 동구", "29140": "광주 서구", "29155": "광주 남구", "29170": "광주 북구", "29200": "광산구",
    "30110": "대전 동구", "30140": "대전 중구", "30170": "대전 서구", "30200": "유성구", "30230": "대덕구",
    "31110": "울산 중구", "31140": "울산 남구", "31170": "울산 동구", "31200": "울산 북구", "31710": "울주군",
    "36110": "세종",
}
LOCAL_SCAN = [f"{p}{n:03d}" for p in ("26", "27", "29", "30", "31", "36") for n in list(range(100, 260)) + list(range(700, 730))]


def count(key, lawd, ym):
    url = ct.ENDPOINT + "?" + ct.urllib.parse.urlencode({
        "serviceKey": key, "LAWD_CD": lawd, "DEAL_YMD": ym, "pageNo": 1, "numOfRows": 1})
    code, msg, total, _ = ct.parse(ct.fetch(url))
    if code not in ("00", "000"):
        return f"ERR {code} {msg}"
    return total


def main():
    key = ct.load_key()
    if os.environ.get("PROBE") == "local":
        return main_local(key)
    if os.environ.get("PROBE") == "nation":  # 도 지역 확대 전 후보 코드 확인 (data/test/_new_regions.json)
        import json
        LOCAL.clear(); LOCAL.update({r["code"]: r["sido"] + " " + r["name"] for r in json.load(open("data/test/_new_regions.json", encoding="utf-8"))})
        LOCAL_SCAN.clear()
        return main_local(key, ("202312", "202510", "202610"))
    if os.environ.get("PROBE") == "gwangju":  # 전남광주통합특별시(12xxx) 광주 5개 구
        LOCAL.clear(); LOCAL.update({"12210": "광주 동구", "12240": "광주 서구", "12270": "광주 남구", "12300": "광주 북구", "12330": "광산구"})
        LOCAL_SCAN.clear()
        return main_local(key)
    out = ["코드\t이름\t202501\t202603\t202610"]
    for lawd, name in KNOWN.items():
        row = [lawd, name] + [str(count(key, lawd, ym)) for ym in ("202501", "202603", "202610")]
        out.append("\t".join(row))
    out.append("")
    out.append("[스캔: 202610 기준 거래가 있는 코드만]")
    for lawd in SCAN:
        if lawd in KNOWN:
            continue
        n = count(key, lawd, "202610")
        if n != 0:
            out.append(f"{lawd}\t?\t{n}")
    os.makedirs("data/test", exist_ok=True)
    with open("data/test/_probe_codes.tsv", "w", encoding="utf-8") as f:
        f.write("\n".join(out) + "\n")
    print("\n".join(out))


def main_local(key, yms=("202510", "202610")):
    out = ["코드\t이름\t" + "\t".join(yms)]
    for lawd, name in LOCAL.items():
        out.append("\t".join([lawd, name] + [str(count(key, lawd, ym)) for ym in yms]))
    out.append("")
    out.append("[스캔: 202610 기준 거래가 있는데 위 목록에 없는 코드]")
    for lawd in LOCAL_SCAN:
        if lawd in LOCAL:
            continue
        n = count(key, lawd, "202610")
        if n != 0:
            out.append(f"{lawd}\t?\t{n}")
    os.makedirs("data/test", exist_ok=True)
    with open("data/test/_probe_codes_local.tsv", "w", encoding="utf-8") as f:
        f.write("\n".join(out) + "\n")
    print("\n".join(out))


if __name__ == "__main__":
    main()

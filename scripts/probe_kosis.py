"""KOSIS(통계청) 키 작동 확인 + '미분양' 통계표 찾기 (수동 확인용, 키는 출력하지 않음)"""
import json, os, urllib.parse, urllib.request

KEY = os.environ.get("KOSIS_KEY", "").strip()
WORD = os.environ.get("WORD", "미분양주택현황")
TBL = os.environ.get("TBL", "").strip()  # "orgId/tblId" 를 주면 그 표의 최근 자료 일부를 출력


def get(url, params):
    q = urllib.parse.urlencode({"apiKey": KEY, "format": "json", "jsonVD": "Y", **params})
    with urllib.request.urlopen(f"{url}?{q}", timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


if not KEY:
    raise SystemExit("KOSIS_KEY 비밀값이 비어 있어요")
res = get("https://kosis.kr/openapi/statisticsSearch.do", {"method": "getList", "searchNm": WORD, "resultCount": "30"})
if isinstance(res, dict):
    print("오류 응답:", {k: v for k, v in res.items() if k != "apiKey"})
else:
    print(f"검색 '{WORD}' 결과 {len(res)}건")
    for x in res:
        print(x.get("ORG_ID"), x.get("TBL_ID"), x.get("TBL_NM"), "|", x.get("ORG_NM"), "|", x.get("STRT_PRD_DE"), "~", x.get("END_PRD_DE"))
if TBL:
    org, tbl = TBL.split("/")
    for t in ("ITM", "PRD"):
        m = get("https://kosis.kr/openapi/statisticsData.do", {"method": "getMeta", "type": t, "orgId": org, "tblId": tbl})
        print(f"[{t}]", json.dumps(m, ensure_ascii=False)[:1500])
    base = {"method": "getList", "orgId": org, "tblId": tbl, "itmId": "ALL", "prdSe": "M", "newEstPrdCnt": "1"}
    for n in (1, 2, 3, 4):  # 분류 단계 수를 몰라서 하나씩 늘려 보기
        d = get("https://kosis.kr/openapi/Param/statisticsParameterData.do", {**base, **{f"objL{i}": "ALL" for i in range(1, n + 1)}})
        if isinstance(d, dict):
            print(f"분류 {n}단계: 오류", d.get("errMsg"))
            continue
        print(f"분류 {n}단계: 최근 1개월 {len(d)}행")
        for x in d[:70]:
            print(x.get("PRD_DE"), x.get("C1"), x.get("C1_NM"), "|", x.get("C2"), x.get("C2_NM"), "|", x.get("C3_NM"), "|", x.get("ITM_ID"), x.get("ITM_NM"), "=", x.get("DT"), x.get("UNIT_NM"))
        break

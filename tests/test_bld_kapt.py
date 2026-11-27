"""건축물대장·K-apt 수집 도구 시험 (가짜 응답으로 API 없이)."""
import csv
import json
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "scripts"))
os.environ["MOLIT_KEY"] = "x"
import collect_trades as ct  # noqa: E402

LIMIT_XML = "<OpenAPI_ServiceResponse><returnReasonCode>22</returnReasonCode>LIMITED</OpenAPI_ServiceResponse>"


def ok(items):
    return json.dumps({"response": {"header": {"resultCode": "00"}, "body": {"items": {"item": items} if items else "", "totalCount": len(items)}}})


def test_bld(root):
    os.makedirs(os.path.join(root, "data", "complexes"))
    with open(os.path.join(root, "data", "complexes", "41220.csv"), "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["aptSeq", "aptNm", "sggCd", "umdCd", "bonbun", "bubun", "landCd"])
        w.writerow(["A", "총괄있음", "41220", "12300", "0524", "0000", "1"])
        w.writerow(["B", "표제부만", "41220", "11700", "0766", "0000", "1"])
        w.writerow(["C", "한도", "41220", "11900", "0219", "0000", "1"])

    def fake(url):
        if "bun=0524" in url and "Recap" in url:
            return ok([{"hhldCnt": 750, "mainBldCnt": 13, "useAprDay": "20071009", "totPkngCnt": 995, "bldNm": "소사"}])
        if "Recap" in url:
            return ok([])
        if "bun=0766" in url:
            return ok({"hhldCnt": 59, "grndFlrCnt": 15, "useAprDay": "20070302", "mainAtchGbCdNm": "주건축물", "bldNm": "x"})
        return LIMIT_XML
    ct.fetch = fake
    import collect_bld
    collect_bld.ROOT, collect_bld.OUT = root, os.path.join(root, "data", "bld.csv")
    sys.argv = ["x", "--workers", "1"]
    collect_bld.main()
    rows = {r["aptSeq"]: r for r in csv.DictReader(open(collect_bld.OUT))}
    assert rows["A"]["hhld"] == "750" and rows["A"]["src"] == "recap", rows
    assert rows["B"]["hhld"] == "59" and rows["B"]["src"] == "title", rows
    assert "C" not in rows  # 한도에 걸린 단지는 저장하지 않음 → 다음에 다시
    st = json.load(open(os.path.join(root, "data", "status", "bld.json")))
    assert st["limit_hit"] and st["remaining"] == 1, st


def test_kapt(root):
    with open(os.path.join(root, "data", "regions.json"), "w") as f:
        json.dump([{"code": "41220"}, {"code": "41192"}], f)

    def fake(url):
        if "getSigunguAptList4" in url:
            if "sigunguCode=41192" in url:
                return ok([])
            if "sigunguCode=41190" in url:  # 새 코드로 0건이면 옛 코드로 다시
                return ok([{"kaptCode": "B1", "kaptName": "부천", "bjdCode": "4119010100"}])
            return ok([{"kaptCode": "A1", "kaptName": "힐스", "bjdCode": "4122011900"}])
        if "B1" in url:
            return LIMIT_XML
        return json.dumps({"response": {"header": {"resultCode": "00"}, "body": {"item": {
            "kaptCode": "A1", "kaptName": "힐스", "kaptdaCnt": 1519.0, "kaptDongCnt": "16", "doroJuso": "경기도 평택시 지제동삭1로 91"}}}})
    ct.fetch = fake
    import collect_kapt
    collect_kapt.ROOT, collect_kapt.DATA = root, os.path.join(root, "data")
    collect_kapt.LIST, collect_kapt.OUT = os.path.join(root, "data", "kapt_list.csv"), os.path.join(root, "data", "kapt.csv")
    sys.argv = ["x"]
    collect_kapt.main()
    lst = {r["kaptCode"]: r for r in csv.DictReader(open(collect_kapt.LIST))}
    assert set(lst) == {"A1", "B1"} and lst["B1"]["sgg"] == "41192", lst
    got = {r["kaptCode"]: r for r in csv.DictReader(open(collect_kapt.OUT))}
    assert got["A1"]["hhld"] == "1519" and got["A1"]["doroJuso"].endswith("91") and "B1" not in got, got


def main():
    with tempfile.TemporaryDirectory() as root:
        os.environ["APT_ROOT"] = root
        test_bld(root)
        test_kapt(root)
    print("BLD KAPT PASS")


if __name__ == "__main__":
    main()

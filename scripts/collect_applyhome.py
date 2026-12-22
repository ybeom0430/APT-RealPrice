"""청약홈(한국부동산원) 아파트 분양 공고와 주택형(공급면적·분양가) 수집.

전국 자료가 몇천~몇만 줄뿐이라 매번 전부 다시 받는다 (호출 20회 안팎).
  data/applyhome_pblanc.csv  공고: 주택관리번호, 단지명, 공급위치, 지역, 공고일, 입주예정월, 시공사, 총공급세대, 공고 링크
  data/applyhome_mdl.csv     주택형: 주택관리번호, 주택형, 공급면적, 공급세대(일반+특별), 분양가(최고)
  data/applyhome_stat/*.csv  시도별 월간 청약 통계(신청자·당첨자 연령, 경쟁률, 가점제 당첨 점수)
분양 공고는 전국을 남기고(사이트 '분양'은 전국), 시도별 통계만 수도권으로 거른다.

사용: python scripts/collect_applyhome.py
"""
import csv
import json, time
import re
import os
import sys
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import collect_trades as ct  # noqa: E402

ROOT = os.environ.get("APT_ROOT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
BASE = "https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/"
STAT = "https://api.odcloud.kr/api/ApplyhomeStatSvc/v1/"
STAT_OPS = {"getAPTReqstAreaStat": "신청자_연령", "getAPTReqstAgeStat": "신청자_연령상세", "getAPTPrzwnerAreaStat": "당첨자_연령",
            "getAPTPrzwnerAgeStat": "당첨자_연령상세", "getAPTCmpetrtAreaStat": "경쟁률", "getAPTApsPrzwnerStat": "가점"}
CMPET = "https://api.odcloud.kr/api/ApplyhomeInfoCmpetRtSvc/v1/"  # 청약접수 경쟁률·특별공급 신청현황
SP_KIND = {"nwwds": "NWWDS_NMTW", "lfe": "LFE_FRST", "mnych": "MNYCH", "ops": "OPS", "nwbb": "NWBB_NWBBSHR", "ygmn": "YGMN"}  # 신혼·생애최초·다자녀·노부모·신생아·청년
C_COLS = ["HOUSE_MANAGE_NO", "HOUSE_TY", "SUBSCRPT_RANK_CODE", "RESIDE_SENM", "SUPLY_HSHLDCO", "REQ_CNT", "CMPET_RATE"]
S_COLS = ["HOUSE_MANAGE_NO", "HOUSE_TY", "SPSPLY_HSHLDCO", "REQ_TOTAL", "SUBSCRPT_RESULT_NM"] + [f"{k}_n" for k in SP_KIND] + [f"{k}_req" for k in SP_KIND]
AREAS = {"서울", "경기", "인천"}  # 시도별 청약 통계만 이 지역으로 거른다
P_COLS = ["HOUSE_MANAGE_NO", "HOUSE_NM", "HSSPLY_ADRES", "SUBSCRPT_AREA_CODE_NM", "RCRIT_PBLANC_DE",
          "MVN_PREARNGE_YM", "CNSTRCT_ENTRPS_NM", "TOT_SUPLY_HSHLDCO", "HOUSE_DTL_SECD_NM", "PBLANC_URL",
          "SPSPLY_RCEPT_BGNDE", "RCEPT_BGNDE", "RCEPT_ENDDE", "PRZWNER_PRESNATN_DE", "CNTRCT_CNCLS_BGNDE", "CNTRCT_CNCLS_ENDDE",
          "BSNS_MBY_NM", "HMPG_ADRES", "PARCPRC_ULS_AT", "SPECLT_RDN_EARTH_AT", "MDAT_TRGET_AREA_SECD"]
M_COLS = ["HOUSE_MANAGE_NO", "HOUSE_TY", "SUPLY_AR", "SUPLY_HSHLDCO", "SPSPLY_HSHLDCO", "LTTOT_TOP_AMOUNT"]


def get_page(op, base, page):
    """한 쪽 받기. 청약홈 공공데이터가 가끔 빈 목록(0건)을 돌려줘서(2026.12.22 하루 중 몇 시간) 빈 응답이면 조금 쉬었다 다시 받는다."""
    q = {"serviceKey": ct.load_key(), "page": str(page), "perPage": "1000"}
    for i in range(4):
        data = json.loads(ct.fetch(base + op + "?" + urllib.parse.urlencode(q)))
        if data.get("data") or page > 1:
            return data
        if i < 3:
            print(f"  {op} {page}쪽이 비어서 옴(전체 {data.get('totalCount')}건) — {20 * (i + 1)}초 뒤 다시", flush=True)
            time.sleep(20 * (i + 1))
    return data


def fetch_all(op, base=BASE):
    rows, page = [], 1
    while True:
        data = get_page(op, base, page)
        items = data.get("data") or []
        rows += items
        if not items or page * 1000 >= int(data.get("totalCount") or 0):
            return rows
        page += 1


class Shrunk(Exception):
    pass


def write(path, cols, rows):
    """새로 받은 자료가 기존 파일의 절반도 안 되면 쓰지 않는다 — 공공데이터가 잠깐 빈 목록을 돌려줘도
    (2026.12.22 실제로 있었음) 청약 정보가 사이트에서 통째로 사라지지 않게. 공고는 쌓이기만 해서 정상이면 줄지 않는다."""
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            old = sum(1 for _ in f) - 1
        if old >= 20 and len(rows) < old * 0.5:
            raise Shrunk(f"{os.path.basename(path)}: 새로 받은 {len(rows)}줄이 기존 {old}줄의 절반도 안 돼 기존 파일을 그대로 둠")
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        for r in rows:
            w.writerow({c: ("" if r.get(c) is None else str(r.get(c)).strip()) for c in cols})


def main():
    pb = fetch_all("getAPTLttotPblancDetail")
    keep = {r["HOUSE_MANAGE_NO"] for r in pb}
    md = [r for r in fetch_all("getAPTLttotPblancMdl") if r.get("HOUSE_MANAGE_NO") in keep]
    pb.sort(key=lambda r: (r.get("RCRIT_PBLANC_DE") or "", r["HOUSE_MANAGE_NO"]))
    md.sort(key=lambda r: (r["HOUSE_MANAGE_NO"], r.get("HOUSE_TY") or ""))
    write(os.path.join(DATA, "applyhome_pblanc.csv"), P_COLS + sorted({k for r in pb for k in r} - set(P_COLS)), pb)  # 순위별 접수일 등 전부
    write(os.path.join(DATA, "applyhome_mdl.csv"), M_COLS, md)
    # 공공지원민간임대 공고·주택형·경쟁률 (아파트 분양과 따로 받는다)
    try:
        rp = fetch_all("getPblPvtRentLttotPblancDetail")
        rkeep = {r["HOUSE_MANAGE_NO"] for r in rp}
        rm = [r for r in fetch_all("getPblPvtRentLttotPblancMdl") if r.get("HOUSE_MANAGE_NO") in rkeep]
        rc = [r for r in fetch_all("getPblPvtRentLttotPblancCmpet", CMPET) if r.get("HOUSE_MANAGE_NO") in rkeep]
        rp.sort(key=lambda r: (r.get("RCRIT_PBLANC_DE") or "", r["HOUSE_MANAGE_NO"]))
        write(os.path.join(DATA, "rent_pblanc.csv"), sorted({k for r in rp for k in r}), rp)
        write(os.path.join(DATA, "rent_mdl.csv"), sorted({k for r in rm for k in r}), sorted(rm, key=lambda r: (r["HOUSE_MANAGE_NO"], str(r.get("MODEL_NO")))))
        write(os.path.join(DATA, "rent_cmpet.csv"), sorted({k for r in rc for k in r}), sorted(rc, key=lambda r: (r["HOUSE_MANAGE_NO"], str(r.get("MODEL_NO")), str(r.get("SPSPLY_KND_CODE")))))
        print(f"공공지원민간임대 공고 {len(rp)}건, 주택형 {len(rm)}건, 경쟁률 {len(rc)}줄")
    except Exception as e:
        print("오류 민간임대", str(e)[:120])
    # 무순위·잔여세대(불법행위 재공급·임의공급 포함) 공고·주택형 — 청약홈 달력의 'APT 잔여세대'
    try:
        rr = fetch_all("getRemndrLttotPblancDetail")
        rmd = fetch_all("getRemndrLttotPblancMdl")
        # 임의공급(청약홈 'APT 잔여세대'에 함께 나옴)은 따로 된 기능이지만 칸이 같다 — 날짜만 2026-12-18 꼴로 맞춘다
        try:
            fix = lambda r: {k: (f"{v[:4]}-{v[4:6]}-{v[6:]}" if isinstance(v, str) and re.fullmatch(r"20\d{6}", v) and k.endswith("DE") else v) for k, v in r.items()}
            opt = [fix(r) for r in fetch_all("getOPTLttotPblancDetail")]
            rr += opt
            rmd += fetch_all("getOPTLttotPblancMdl")
            print(f"임의공급 공고 {len(opt)}건")
        except Exception as e:
            print("오류 임의공급", str(e)[:120])
        rkeep2 = {r["HOUSE_MANAGE_NO"] for r in rr}
        rmd = [r for r in rmd if r.get("HOUSE_MANAGE_NO") in rkeep2]
        rr.sort(key=lambda r: (r.get("RCRIT_PBLANC_DE") or "", r["HOUSE_MANAGE_NO"], str(r.get("PBLANC_NO"))))
        write(os.path.join(DATA, "remndr_pblanc.csv"), sorted({k for r in rr for k in r}), rr)
        write(os.path.join(DATA, "remndr_mdl.csv"), sorted({k for r in rmd for k in r}), sorted(rmd, key=lambda r: (r["HOUSE_MANAGE_NO"], str(r.get("PBLANC_NO")), str(r.get("HOUSE_TY")))))
        print(f"무순위·잔여세대 공고 {len(rr)}건, 주택형 {len(rmd)}건")
    except Exception as e:
        print("오류 무순위", str(e)[:120])
    # 단지별 청약 경쟁률(일반공급 순위·거주지역별)과 특별공급 신청현황 — 우리 공고만 남긴다
    errors = 0
    try:
        cm = [r for r in fetch_all("getAPTLttotPblancCmpet", CMPET) if r.get("HOUSE_MANAGE_NO") in keep]
        cm.sort(key=lambda r: (r["HOUSE_MANAGE_NO"], r.get("HOUSE_TY") or "", str(r.get("SUBSCRPT_RANK_CODE")), r.get("RESIDE_SENM") or ""))
        write(os.path.join(DATA, "applyhome_cmpet.csv"), C_COLS, cm)
        sp = []
        for r in fetch_all("getAPTSpsplyReqstStus", CMPET):
            if r.get("HOUSE_MANAGE_NO") not in keep:
                continue
            o = {k: r.get(k) for k in ("HOUSE_MANAGE_NO", "HOUSE_TY", "SPSPLY_HSHLDCO", "SUBSCRPT_RESULT_NM")}
            tot = 0
            for k, f in SP_KIND.items():
                req = sum(int(r.get(f"{z}_{f}_CNT") or 0) for z in ("CRSPAREA", "CTPRVN", "ETC_AREA"))
                o[f"{k}_n"], o[f"{k}_req"] = r.get(f"{f}_HSHLDCO") or 0, req
                tot += req
            o["REQ_TOTAL"] = tot + int(r.get("INSTT_RECOMEND_DCSN_CNT") or 0) + int(r.get("TRANSR_INSTT_ENFSN_CNT") or 0)
            sp.append(o)
        sp.sort(key=lambda r: (r["HOUSE_MANAGE_NO"], r.get("HOUSE_TY") or ""))
        write(os.path.join(DATA, "applyhome_spsply.csv"), S_COLS, sp)
        print(f"경쟁률 {len(cm)}줄, 특별공급 신청현황 {len(sp)}줄")
    except Exception as e:
        errors += 1
        print("오류 경쟁률", str(e)[:120])
    # 시도별 월간 청약 통계 (서비스가 다르면 승인이 따로라, 실패해도 공고 자료는 그대로 둔다)
    stat_n = 0
    os.makedirs(os.path.join(DATA, "applyhome_stat"), exist_ok=True)
    for op, nm in STAT_OPS.items():
        try:
            rows = fetch_all(op, STAT)
            if any("SUBSCRPT_AREA_CODE_NM" in r for r in rows):  # 지역 칸이 있는 통계만 수도권으로 거른다
                rows = [r for r in rows if (r.get("SUBSCRPT_AREA_CODE_NM") or "").strip() in AREAS]
        except Exception as e:
            errors += 1
            print("오류", op, str(e)[:120])
            continue
        cols = sorted({k for r in rows for k in r})
        rows.sort(key=lambda r: (str(r.get("STAT_DE")), str(r.get("SUBSCRPT_AREA_CODE")), str(r.get("RESIDE_SECD", ""))))
        try:
            write(os.path.join(DATA, "applyhome_stat", f"{nm}.csv"), cols, rows)
        except Shrunk as e:
            errors += 1
            print("오류", e)
            continue
        stat_n += len(rows)
    ct.write_status("applyhome", done=len(pb), pblanc=len(pb), models=len(md), stat_rows=stat_n, errors=errors)
    print(f"전국 분양 공고 {len(pb)}건, 주택형 {len(md)}건")


if __name__ == "__main__":
    main()

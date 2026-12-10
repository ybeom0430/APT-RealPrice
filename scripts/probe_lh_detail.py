"""LH 분양임대공고별 상세정보 조회 시험: 평면도 같은 첨부파일이 오는지 응답을 그대로 저장한다.
결과: data/status/lh_detail_probe.json (응답 앞부분, 호출 주소별 상태)"""
import json, os, sys, urllib.parse, urllib.request, urllib.error
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import collect_trades as ct

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CANDS = ["https://apis.data.go.kr/B552555/lhLeaseNoticeDtlInfo1/getLeaseNoticeDtlInfo1",
         "https://apis.data.go.kr/B552555/lhLeaseNoticeDtlInfo1/lhLeaseNoticeDtlInfo1"]
# 병점복합타운 주복1블록(분양주택), 의정부법조타운 S1 — 목록 응답에서 본 값
CASES = [("0000061217", "050", "02", "05", "05"), ("0000061222", "050", "02", "05", "05")]
out = []
for url in CANDS:
    for pan, spl, ccr, upp, ais in CASES:
        q = {"ServiceKey": ct.load_key(), "PAN_ID": pan, "SPL_INF_TP_CD": spl, "CCR_CNNT_SYS_DS_CD": ccr, "UPP_AIS_TP_CD": upp, "AIS_TP_CD": ais}
        try:
            with urllib.request.urlopen(url + "?" + urllib.parse.urlencode(q), timeout=30) as r:
                t = r.read().decode("utf-8", "replace")
            out.append({"url": url, "pan": pan, "ok": True, "len": len(t), "body": t[:20000]})
        except urllib.error.HTTPError as e:
            out.append({"url": url, "pan": pan, "ok": False, "err": f"HTTP {e.code}", "body": e.read().decode("utf-8", "replace")[:500]})
        except Exception as e:
            out.append({"url": url, "pan": pan, "ok": False, "err": str(e)[:300]})
os.makedirs(os.path.join(ROOT, "data", "status"), exist_ok=True)
json.dump(out, open(os.path.join(ROOT, "data", "status", "lh_detail_probe.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print([(o["url"][-30:], o["pan"], o.get("ok"), o.get("err"), o.get("len")) for o in out])

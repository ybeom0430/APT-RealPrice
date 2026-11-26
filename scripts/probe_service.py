"""다른 실거래 API(분양권전매 등) 시험 조회: 응답 코드·건수·항목 이름을 확인한다."""
import json, os, sys, urllib.parse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import collect_trades as ct

svc, lawd, ym = sys.argv[1], sys.argv[2], sys.argv[3]
url = f"https://apis.data.go.kr/1613000/{svc}/get{svc}?" + urllib.parse.urlencode(
    {"serviceKey": ct.load_key(), "LAWD_CD": lawd, "DEAL_YMD": ym, "pageNo": 1, "numOfRows": 1000})
text = ct.fetch(url)
os.makedirs("data/test", exist_ok=True)
try:
    code, msg, total, items = ct.parse(text)
    out = {"service": svc, "code": code, "msg": msg, "total": total, "fields": list(items[0].keys()) if items else [], "sample": items[:3]}
except Exception as e:
    out = {"service": svc, "error": str(e), "raw": text[:500]}
json.dump(out, open(f"data/test/_probe_{svc}.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(json.dumps(out, ensure_ascii=False)[:800])

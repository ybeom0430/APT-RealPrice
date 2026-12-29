"""확인용: 한 지역·달의 매매 원자료에서 이름이 들어간 거래를 그대로 보여 준다 (저장 안 함).
KIND=trade(아파트) | rh(연립·다세대)"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import collect_all as ca
import collect_trades as ct

key, svc = ct.load_key(), {"trade": "RTMSDataSvcAptTradeDev", "rh": "RTMSDataSvcRHTrade"}[os.environ.get("KIND") or "trade"]
lawd, names = os.environ["LAWD"], [n for n in os.environ["NAMES"].split(",") if n]
for ym in os.environ["YMS"].split(","):
    try:
        rows = ca.fetch_month(key, lawd, ym, ca.Budget(20), svc) or []
    except Exception as e:
        print(f"== {lawd} {ym} 실패: {str(e).replace(key, '***')[:300]}")
        continue
    print(f"== {lawd} {ym} 전체 {len(rows)}건")
    hit = [r for r in rows if any(n in (r.get("aptNm") or r.get("mhouseNm") or "") for n in names)]
    for r in hit or rows[:2]:
        print(json.dumps(r, ensure_ascii=False))

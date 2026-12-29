"""확인용: 한 지역·달의 매매 원자료에서 이름이 들어간 거래를 그대로 보여 준다 (저장 안 함).
KIND=trade(아파트) | rh(연립·다세대), 쉼표로 여러 개를 쓰면 같은 자리에서 차례로 부른다"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import collect_all as ca
import collect_trades as ct

_url = ca.service_url
ca.service_url = lambda svc, *a: _url(svc, *a) if "/" not in svc else _url("X", *a).replace("/X/getX?", f"/{svc}?")
key, SVC = ct.load_key(), {"trade": "RTMSDataSvcAptTradeDev", "rh": "RTMSDataSvcRHTrade", "rh2": "RTMSDataSvcRHTrade2", "rh2b": "RTMSDataSvcRHTrade2/getRTMSDataSvcRHTrade"}
lawd, names = os.environ["LAWD"], [n for n in os.environ["NAMES"].split(",") if n]
for kind, ym in [(k, y) for y in os.environ["YMS"].split(",") for k in (os.environ.get("KIND") or "trade").split(",")]:
    try:
        rows = ca.fetch_month(key, lawd, ym, ca.Budget(20), SVC[kind]) or []
    except Exception as e:
        print(f"== {kind} {lawd} {ym} 실패: {str(e).replace(key, '***')[:300]}")
        continue
    print(f"== {kind} {lawd} {ym} 전체 {len(rows)}건")
    hit = [r for r in rows if any(n in (r.get("aptNm") or r.get("mhouseNm") or "") for n in names)]
    for r in hit or rows[:2]:
        print(json.dumps(r, ensure_ascii=False))

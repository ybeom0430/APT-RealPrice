"""확인용: 한 지역·달의 매매 원자료에서 단지 이름이 들어간 거래를 그대로 보여 준다 (저장 안 함)."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import collect_trades as ct

key = ct.load_key()
lawd, names = os.environ["LAWD"], os.environ["NAMES"].split(",")
for ym in os.environ["YMS"].split(","):
    total, rows = ct.collect_month(key, lawd, ym)
    print(f"== {lawd} {ym} 전체 {total}건")
    for r in rows:
        if any(n in r.get("aptNm", "") for n in names):
            print(r.get("aptNm"), r.get("aptSeq"), f"{r.get('dealYear')}-{r.get('dealMonth')}-{r.get('dealDay')}", r.get("excluUseAr"), r.get("floor"), r.get("dealAmount"), r.get("cdealType"), r.get("rgstDate"))

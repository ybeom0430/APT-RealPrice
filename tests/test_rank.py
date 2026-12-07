"""build_site.build_rank 시험: 같은 단지끼리 비교한 상승률·회차·잠정 표시."""
import datetime as dt
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts"))
import build_site as B  # noqa: E402

asof = dt.date(2026, 12, 6)  # 일요일
regions = [{"code": "11110", "sido": "서울", "name": "종로구"}, {"code": "11140", "sido": "서울", "name": "중구"}]
trades, codes = {}, {}
for n in range(45):  # 종로구: 45단지 모두 앞 4주 10억 → 이번 4주 11억(+10%), 중구: 45단지 10억 → 9억(-10%)
    for code, now in (("11110", 110000), ("11140", 90000)):
        seq = f"{code}-{n}"
        codes[seq] = code
        trades[seq] = [[20240105, 84.9, 3, 100000, 0], [20250815, 84.9, 3, 100000, 0], [20260315, 84.9, 3, 100000, 0], [20260415, 84.9, 3, 100000, 0], [20260815, 84.9, 3, 100000, 0], [20261020, 84.9, 5, 100000, 0], [20261120, 84.9, 7, now, 0]]
r = B.build_rank(trades, codes, regions, asof)
w = r["w"][0]
assert w["lab"] == "2026년 12월 1주차" and w["a"] == 20261109 and w["b"] == 20261206, w
assert w["pv"] is True  # 신고 기간 30일 안 → 잠정
rows = {x[0]: x for x in w["rows"]}
assert abs(rows["11110"][1] - 10) < 0.01 and abs(rows["11140"][1] + 10) < 0.01 and rows["11110"][2] == 45, rows
assert w["rows"][0][0] == "11110"  # 많이 오른 순
assert r["m"][0]["lab"] == "2026년 11월" and r["q"][0]["lab"] == "2026년 3분기" and r["h"][0]["lab"] == "2026년 상반기"
assert r["q"][0]["pv"] is False
print("ok test_rank")

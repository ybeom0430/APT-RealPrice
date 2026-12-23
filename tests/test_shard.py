"""단지 화면용 조각 파일·지역 평당가가 원자료와 맞는지 (화면의 loadCx·regionPPA 와 같은 규칙)"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts"))
import build_site as b
tr = {f"11111-{i}": [[20260101, 84.9, 3, 50000 + i, 0, 0]] * 60 for i in range(200)}
n, parts = b.shard_complexes(tr, {"11111-7": [[20260101, 84.9, 1, 30000, 0, 1, 0]]})
assert n > 1 and len(parts) == n
assert sum(len(p) for p in parts) == 200
for q in tr:
    assert parts[int(q.split("-")[1]) % n][q][0] == tr[q]
assert parts[7 % n]["11111-7"][1] and parts[8 % n]["11111-8"][1] == []
assert b.js_shift(20261222, -12) == 20251222 and b.js_shift(20260331, -1) == 20260303 and b.js_shift(20260115, -1) == 20251215
R = b.region_ppa({"a": [[20251210, 33.058, 1, 1000, 0], [20251225, 33.058, 1, 2000, 0], [20261201, 33.058, 1, 3000, 1], [20200101, 33.058, 1, 9, 0]]}, {"a": "가동"}, 20261222)
assert R["s"]["0"] == {"202512": [300.0, 2]} and R["ps"]["0"] == [200.0, 1] and R["d"]["가동"] == R["s"], R
print("ok — 단지 조각·지역 평당가")

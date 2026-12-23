"""구글·네이버에 알리는 주소가 실제로 있는 화면인지: 매매 거래 없는 단지(k…)는 /k/번호, 단지는 마지막 거래일"""
import json, os, re, sys, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts"))
import build_site as B

with tempfile.TemporaryDirectory() as t:
    B.OUT = os.path.join(t, "data"); os.makedirs(os.path.join(B.OUT, "c"))
    json.dump([{"s": "11110-1", "p": {"dt": 20261116}, "jv": {"dt": 20261201}}], open(os.path.join(B.OUT, "c", "11110.json"), "w"))
    B.write_sitemap([["11110-1", "가", "나동", "11110"], ["kA100", "임대단지", "임대", "11110"]], [{"code": "11110", "sido": "서울"}], 20261222, [{"no": "2026000001"}])
    s = open(os.path.join(t, "sitemap-c1.xml"), encoding="utf-8").read()
    m = open(os.path.join(t, "sitemap-main.xml"), encoding="utf-8").read()
assert "/c/11110/11110-1</loc><lastmod>2026-12-01<" in s, s
assert "/k/A100</loc>" in s and "/kA100" not in s, s
assert "/a/2026000001" in m and "/c/" not in m and "/k/" not in m
print("ok — 사이트맵")

"""홈 신고가를 고를 때 쓰는 세대수(hh)가 신고가 거래에만, 아는 단지에만 붙는지"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts"))
import build_site as b
L = b.add_hh([{"s": "a", "h": 1}, {"s": "a", "h": 0}, {"s": "b", "h": 1}], {"a": 300, "b": 0})
assert L == [{"s": "a", "h": 1, "hh": 300}, {"s": "a", "h": 0}, {"s": "b", "h": 1}], L
print("ok — 신고가 세대수")

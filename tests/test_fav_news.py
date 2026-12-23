"""관심 단지 새 거래 묶음: 30일치만, 취소 빼고, 늦게 신고된 것부터"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts"))
import build_site as b
def it(k, s="a", x=0, **kw):
    return {"k": k, "g": "1", "s": s, "dt": 20261201, "a": 84.9, "f": 3, "v": 50000, "x": x, "h": 0, **kw}
N = b.fav_news([it("2026-12-23", h=1, pv=48000), it("2026-12-01"), it("2026-11-23"), it("2026-12-20", x=1), it("2026-12-22", s="b", d=1)])
assert [r[0] for r in N["1"]["a"]] == ["2026-12-23", "2026-12-01"], N["1"]["a"]
assert N["1"]["a"][0][5:] == [1, 48000, 0] and N["1"]["b"][0][7] == 1
assert b.fav_news([]) == {}
print("ok — 관심 단지 새 거래")

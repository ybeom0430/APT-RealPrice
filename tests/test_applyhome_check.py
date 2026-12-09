"""청약홈 '오늘의 청약' 대조 — 2026.12.9 실제 화면으로 확인 (세종 L6·L7 2순위를 '마감'으로 잘못 보이던 사례 포함)"""
import json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts"))
import check_applyhome as ca

html = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures", "applyhome_today_20261209.html"), encoding="utf-8").read()
off = ca.parse(html)
assert len(off) == 9 and off["2026000612"] == "APT 1순위" and off["2026910310"] == "APT 잔여세대", off
assert "2026950101" not in off  # 오피스텔은 비교 대상 아님
it = lambda no, st, ch="청약홈", n="x": {"no": no, "st": st, "ch": ch, "n": n}
good = [it(n, "청약 중") for n in ["2026000612", "2026000592", "2026000568", "2026000570", "2026000571", "2026000574", "2026000588"]] + \
       [it("2026910310r", "청약 중", "무순위"), it("2026910309r", "청약 중", "무순위"), it("2026000611", "청약 중", "LH")]
assert ca.compare(off, good) == [], ca.compare(off, good)
bad = [dict(x, st="청약 마감") if x["no"] == "2026000570" else x for x in good] + [it("2026000999", "청약 중")]
p = ca.compare(off, bad)
assert len(p) == 2 and "2026000570" in p[0] and "2026000999" in p[1], p
print("ok — 청약홈 대조")

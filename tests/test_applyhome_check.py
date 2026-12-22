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
# 2026.12.21 실제 화면: 공공지원민간임대는 번호 없이 이름만 있음, 조합원 취소분은 사이트가 일부러 싣지 않음
h2 = """<li><strong>APT 1순위</strong><a data-hmno="2026000635">시흥</a></li>
<li><strong>공공지원민간임대</strong> <a href="#" class="SelRentList"> <span>[부산]</span> 부경경마공원역 대방 디에트르 더리버(AP1BL) </a></li>"""
o2 = ca.parse(h2)
assert set(o2) == {"2026000635", "rent:부경경마공원역대방디에트르더리버AP1BL"}, o2
ours = [it("2026850059", "청약 중", "민간임대", "부경경마공원역 대방 디에트르 더리버(AP1BL)")]
assert ca.compare(o2, ours, {"2026000635": "시흥 은계 에피트(조합원 취소분)(2회차)"}) == []
assert len(ca.compare(o2, ours)) == 1  # 이름 정보가 없으면 그대로 문제로 잡힘
# LH 공고(힐스테이트 고덕 A31BL 등)가 청약홈 오늘 목록에 있고 사이트도 '청약 중'이면 문제 아님 (2026.12.22 오경보)
assert ca.compare({"2026000640": "APT 특별공급"}, [it("2026000640", "청약 중", "LH", "힐스테이트 고덕엘리스트 A31BL")]) == []
print("ok — 청약홈 대조")

"""LH 공고 상세 주소 붙이기(build_site.link_lh) 시험 — 가짜 LH 목록으로"""
import csv, os, sys, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts"))
import build_site as b

U = "https://apply.lh.or.kr/lhapply/apply/wt/wrtanc/selectWrtancInfo.do?panId="
rows = [
    ("1", "병점복합타운 주복1블록 공공분양주택 입주자모집공고", "2026.11.26"),
    ("2", "인천계양 A6블록 공공분양주택 입주자모집공고", "2026.08.31"),
    ("3", "[정정공고]인천계양 A6블록 공공분양주택 입주자모집공고", "2026.09.14"),  # 정정이 최신 → 이쪽
    ("4", "의정부법조타운 S1블록 공공분양주택 입주자모집공고", "2026.12.04"),
    ("5", "김해진례C-1블록 공공분양주택 잔여세대 추가 입주자 모집", "2025.11.19"),  # 잔여세대 공고 ≠ 첫 모집
    ("6", "고양창릉 S-4블록 공공분양주택 입주자모집공고", "2025.01.10"),  # 30일 넘게 차이
]
with tempfile.TemporaryDirectory() as d:
    with open(os.path.join(d, "lh_notice.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f); w.writerow(["PAN_ID", "PAN_NM", "PAN_NT_ST_DT", "DTL_URL"])
        for i, n, dt_ in rows: w.writerow([i, n, dt_, U + i])
    b.DATA = d
    items = [
        {"ch": "LH", "n": "병점복합타운 주복1블록 공공분양", "pb": "2026-11-26"},
        {"ch": "LH", "n": "인천계양지구 A6블록 공공분양주택(본청약)", "pb": "2026-08-31"},
        {"ch": "LH", "n": "의정부법조타운지구 S3블록 공공분양주택", "pb": "2026-12-04"},  # S3 는 목록에 없음 → 안 붙임
        {"ch": "LH", "n": "김해진례 C-1블록 공공분양주택", "pb": "2025-10-23"},
        {"ch": "LH", "n": "고양창릉 S-4블록 공공분양주택(본청약)", "pb": "2026-06-30"},
        {"ch": "청약홈", "n": "병점복합타운 주복1블록 공공분양", "pb": "2026-11-26"},
    ]
    b.link_lh(items)
    got = [x.get("lu", "").replace(U, "") for x in items]
    assert got == ["1", "3", "", "", "", ""], got
print("LH 공고 연결 시험 통과")

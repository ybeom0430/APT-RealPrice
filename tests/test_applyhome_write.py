"""청약홈 자료가 잠깐 비어 와도(2026.12.22 실제 사례) 기존 파일을 지우지 않는지"""
import os, sys, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts"))
import collect_applyhome as ca
p = os.path.join(tempfile.mkdtemp(), "x.csv")
ca.write(p, ["a"], [{"a": i} for i in range(100)])
try:
    ca.write(p, ["a"], []); raise AssertionError("빈 자료로 덮어씀")
except ca.Shrunk:
    pass
assert sum(1 for _ in open(p)) - 1 == 100
ca.write(p, ["a"], [{"a": i} for i in range(80)])  # 조금 줄어드는 건 정상 저장
assert sum(1 for _ in open(p)) - 1 == 80
print("ok — 청약홈 자료 보호")

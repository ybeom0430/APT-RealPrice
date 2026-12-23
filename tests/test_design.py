"""글자 크기가 정해 둔 9가지 안에서만 쓰이는지 (다시 제각각으로 늘어나지 않게)"""
import os, re
s = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site", "index.html"), encoding="utf-8").read()
OK = {"11", "12", "13", "14", "16", "18", "22", "28", "34"}
bad = set(re.findall(r"font-size:\s*([\d.]+)px", s)) - OK
assert not bad, f"정해 두지 않은 글자 크기: {bad}"
print("ok — 글자 크기 규칙")

"""web/ 에 나눠 둔 화면 코드가 저마다 온전하고, 합친 화면도 문법이 맞는지"""
import glob, os, re, subprocess, sys, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts"))
import make_page


def check(path):
    r = subprocess.run(["node", "--check", path], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr[:600]


files = sorted(glob.glob(os.path.join(make_page.WEB, "js", "*.js")))
for f in files:
    check(f)
for f in glob.glob(os.path.join(make_page.WEB, "css", "*.css")):
    s = make_page.read(f)
    assert s.count("{") == s.count("}") and s.count("/*") == s.count("*/"), f"괄호가 안 맞음: {f}"
page = make_page.make()
assert "/*@" not in page, "자리 표시가 남아 있음"
with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8", delete=False) as t:  # 이름이 겹치면 합쳤을 때만 드러난다
    t.write(max(re.findall(r"<script>([\s\S]*?)</script>", page), key=len))
check(t.name); os.remove(t.name)
print(f"ok — 화면 코드 {len(files)}개 파일")

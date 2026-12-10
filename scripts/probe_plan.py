"""LH 팸플릿 PDF에서 평면도 쪽을 찾을 수 있는지 시험: 쪽마다 글자와 작은 미리보기 그림을 남긴다.
결과: data/status/plan_probe/{이름}/p-NN.jpg, text.json"""
import json, os, subprocess, sys, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CASES = {"byeongjeom": "https://apply.lh.or.kr/lhapply/lhFile.do?fileid=69618618"}
for name, url in CASES.items():
    d = os.path.join(ROOT, "data", "status", "plan_probe", name); os.makedirs(d, exist_ok=True)
    pdf = f"/tmp/{name}.pdf"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=120) as r, open(pdf, "wb") as f:
        f.write(r.read())
    n = int(next(l.split()[-1] for l in subprocess.run(["pdfinfo", pdf], capture_output=True, text=True).stdout.splitlines() if l.startswith("Pages:")))
    texts = []
    for p in range(1, n + 1):
        t = subprocess.run(["pdftotext", "-f", str(p), "-l", str(p), "-layout", pdf, "-"], capture_output=True, text=True).stdout
        texts.append(t[:3000])
    json.dump({"pages": n, "size": os.path.getsize(pdf), "texts": texts}, open(os.path.join(d, "text.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    subprocess.run(["pdftoppm", "-r", "30", "-jpeg", "-jpegopt", "quality=60", pdf, os.path.join(d, "p")], check=True)
    print(name, n, "쪽")

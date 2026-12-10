"""LH 분양 팸플릿(공공데이터 '분양임대공고별 상세정보'의 '카탈로그' 첨부)에서 주택형별 평면도를 잘라 사이트에 싣는다.
LH 팸플릿은 평면도 쪽마다 왼쪽 위에 색 상자로 주택형(61A, 84A…)이 있고, 왼쪽에 2D 평면도·오른쪽에 3D 평면도가 있다.
  1) 공고 목록(data/lh_notice.csv)에서 최근 분양주택·신혼희망타운 공고를 골라 상세정보로 팸플릿 주소를 얻는다
  2) 쪽마다 작은 그림으로 '왼쪽 위 색 상자'가 있는 쪽을 찾고, 그 상자 글자를 읽어 주택형을 얻는다
  3) 2D·3D 영역을 여백 없이 잘라 site/plan/{공고ID}/{주택형}.jpg, {주택형}-2d.jpg 로 저장
  4) site/plan/index.json 에 {공고ID: {주택형: [3D 있음, 2D 있음]}} — 사이트는 이걸 보고 그림을 띄운다
  5) 사람이 눈으로 확인할 수 있게 data/status/plan_review/{공고ID}.jpg 한 장짜리 모음을 남긴다
이미 처리한 공고는 건너뛴다 (팸플릿이 바뀌면 그 공고 폴더를 지우고 다시 돌리면 된다)."""
import csv, datetime as dt, json, os, re, subprocess, sys, urllib.parse, urllib.request
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import collect_trades as ct

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "site", "plan")
REV = os.path.join(ROOT, "data", "status", "plan_review")
DTL = "https://apis.data.go.kr/B552555/lhLeaseNoticeDtlInfo1/getLeaseNoticeDtlInfo1"
MAXN = int(os.environ.get("PLAN_MAX", "12"))
ONLY = os.environ.get("PLAN_ONLY", "")
DEBUG = bool(ONLY)  # 한 번에 처리할 공고 수 (팸플릿이 수십 MB라)


def detail(pan, url):
    q = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(url).query))
    p = {"ServiceKey": ct.load_key(), "PAN_ID": pan, "SPL_INF_TP_CD": "050" if q.get("uppAisTpCd") == "05" else "063",
         "CCR_CNNT_SYS_DS_CD": q.get("ccrCnntSysDsCd", "02"), "UPP_AIS_TP_CD": q.get("uppAisTpCd", "05"), "AIS_TP_CD": q.get("aisTpCd", "05")}
    return ct.fetch(DTL + "?" + urllib.parse.urlencode(p))


def catalog_urls(body):
    return [m.group(1) for m in re.finditer(r'"AHFL_URL":"([^"]+)","SL_PAN_AHFL_DS_CD_NM":"카탈로그"', body)]


def is_label_page(im):
    """왼쪽 위(가로 3~16%, 세로 8~24%)에 채도 높은 색 상자가 넓게 있으면 평면도 쪽"""
    w, h = im.size
    box = im.crop((int(w * .03), int(h * .08), int(w * .16), int(h * .24))).convert("HSV")
    px = list(box.getdata())
    sat = sum(1 for _, s, v in px if s > 70 and v > 80) / len(px)
    return sat > 0.25


def ocr_label(im):
    """왼쪽 위 색 상자만 찾아서, 그 안의 흰 글자(채도 낮고 밝은 점)만 검게 → 크게 키워 글자 읽기"""
    w, h = im.size
    reg = im.crop((int(w * .03), int(h * .08), int(w * .16), int(h * .24)))
    hsv = reg.convert("HSV"); W, H = reg.size; px = hsv.load()
    pts = [(x, y) for y in range(0, H, 2) for x in range(0, W, 2) if px[x, y][1] > 45 and px[x, y][2] > 80]
    if not pts:
        return None
    x0, x1 = min(p[0] for p in pts), max(p[0] for p in pts); y0, y1 = min(p[1] for p in pts), max(p[1] for p in pts)
    box = reg.crop((x0, y0, x1 + 1, y1 + 1)); bh = box.convert("HSV").load()
    bw = Image.new("L", box.size, 255); bp = bw.load()
    for y in range(box.height):
        for x in range(box.width):
            _, s_, v_ = bh[x, y]
            if s_ < 60 and v_ > 190:
                bp[x, y] = 0
    bw = bw.resize((bw.width * 3, bw.height * 3), Image.LANCZOS)
    bw.save("/tmp/lab.png")
    t = subprocess.run(["tesseract", "/tmp/lab.png", "-", "--psm", "7", "-c", "tessedit_char_whitelist=0123456789ABCDEFGHT"],
                       capture_output=True, text=True).stdout.replace(" ", "").strip()
    open("/tmp/lab.txt", "w").write(t)
    m = re.search(r"([0-9BOISGT]{2,3})([A-H]{1,2})", t)
    if not m:
        return None
    num = m.group(1).translate(str.maketrans("BOISGT", "801567"))
    return f"{num}{m.group(2)}" if num.isdigit() else None


def trim(im, pad=12):
    g = im.convert("L").point(lambda v: 255 if v < 235 else 0)
    bb = g.getbbox()
    if not bb:
        return None
    x0, y0, x1, y1 = bb
    return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))


def main():
    os.makedirs(OUT, exist_ok=True); os.makedirs(REV, exist_ok=True)
    idx_p = os.path.join(OUT, "index.json")
    idx = json.load(open(idx_p, encoding="utf-8")) if os.path.exists(idx_p) else {}
    cut = (dt.date.today() - dt.timedelta(days=400)).strftime("%Y.%m.%d")
    rows = [r for r in csv.DictReader(open(os.path.join(ROOT, "data", "lh_notice.csv"), encoding="utf-8"))
            if ((r["PAN_ID"] == ONLY) if ONLY else (r["PAN_NT_ST_DT"] >= cut and r["PAN_ID"] not in idx and "정정" not in r["PAN_NM"]))]
    rows.sort(key=lambda r: r["PAN_NT_ST_DT"], reverse=True)
    done = 0
    for r in rows:
        if done >= MAXN:
            break
        pan = r["PAN_ID"]
        try:
            cats = catalog_urls(detail(pan, r["DTL_URL"]))
        except Exception as e:
            print(pan, "상세정보 실패", e); continue
        if not cats:
            idx[pan] = {}; print(pan, "팸플릿 없음"); continue  # 팸플릿이 없으면 다시 보지 않음
        pdf = f"/tmp/{pan}.pdf"
        try:
            req = urllib.request.Request(cats[0], headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=180) as res, open(pdf, "wb") as f:
                f.write(res.read())
        except Exception as e:
            print(pan, "팸플릿 내려받기 실패", e); continue
        done += 1
        n = int(next(l.split()[-1] for l in subprocess.run(["pdfinfo", pdf], capture_output=True, text=True).stdout.splitlines() if l.startswith("Pages:")))
        got, shots = {}, []
        for p in range(1, n + 1):
            subprocess.run(["pdftoppm", "-f", str(p), "-l", str(p), "-r", "20", "-png", pdf, "/tmp/thumb"], check=True)
            th = Image.open(next(f"/tmp/{x}" for x in os.listdir("/tmp") if x.startswith("thumb") and x.endswith(".png"))).convert("RGB")
            for x in os.listdir("/tmp"):
                if x.startswith("thumb"): os.remove(f"/tmp/{x}")
            lp = is_label_page(th)
            if DEBUG:
                print("  쪽", p, th.size, "색상자" if lp else "-")
            if not lp:
                continue
            subprocess.run(["pdftoppm", "-f", str(p), "-l", str(p), "-r", "150", "-png", pdf, "/tmp/big"], check=True)
            bf = next(f"/tmp/{x}" for x in os.listdir("/tmp") if x.startswith("big") and x.endswith(".png"))
            big = Image.open(bf).convert("RGB"); os.remove(bf)
            lab = ocr_label(big)
            if DEBUG:
                print("  쪽", p, "글자", lab, open("/tmp/lab.txt").read().strip() if os.path.exists("/tmp/lab.txt") else "")
            if not lab or lab in got:
                continue
            w, h = big.size
            d3 = trim(big.crop((int(w * .50), int(h * .12), int(w * .96), int(h * .70))))
            d2 = trim(big.crop((int(w * .16), int(h * .24), int(w * .50), int(h * .72))))
            os.makedirs(os.path.join(OUT, pan), exist_ok=True)
            ok3 = ok2 = False
            if d3 and d3.width > 200:
                d3.thumbnail((1100, 1100)); d3.save(os.path.join(OUT, pan, f"{lab}.jpg"), quality=72, optimize=False); ok3 = True; shots.append((lab + " 3D", d3))
            if d2 and d2.width > 150:
                d2.thumbnail((900, 900)); d2.save(os.path.join(OUT, pan, f"{lab}-2d.jpg"), quality=72, optimize=False); ok2 = True; shots.append((lab + " 2D", d2))
            got[lab] = [int(ok3), int(ok2), p]
        os.remove(pdf)
        if got:  # 못 찾은 공고는 기록하지 않아 다음에 다시 시도
            idx[pan] = got
        print(pan, r["PAN_NM"][:30], n, "쪽 →", ", ".join(got) or "평면도 쪽 못 찾음")
        if shots:  # 확인용 모음
            cw = 260; ch = 200; cols = 4; rr = (len(shots) + cols - 1) // cols
            S = Image.new("RGB", (cw * cols, (ch + 18) * rr), "white"); dd = ImageDraw.Draw(S)
            for k, (t, im) in enumerate(shots):
                im2 = im.copy(); im2.thumbnail((cw - 8, ch - 8)); x, y = (k % cols) * cw, (k // cols) * (ch + 18)
                S.paste(im2, (x + 4, y + 18)); dd.text((x + 4, y + 2), t, fill="red")
            S.save(os.path.join(REV, f"{pan}.jpg"), quality=70)
    json.dump(idx, open(idx_p, "w", encoding="utf-8"), ensure_ascii=False, indent=0)


if __name__ == "__main__":
    main()

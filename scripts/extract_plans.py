"""LH 분양 팸플릿(공공데이터 '분양임대공고별 상세정보'의 '카탈로그' 첨부)에서 주택형별 평면도를 잘라 사이트에 싣는다.
LH 팸플릿은 평면도 쪽마다 왼쪽 위에 색 상자로 주택형(61A, 84A…)이 있고, 왼쪽에 2D 평면도·오른쪽에 3D 평면도가 있다.
  1) 공고 목록(data/lh_notice.csv)에서 최근 분양주택·신혼희망타운 공고를 골라 상세정보로 팸플릿 주소를 얻는다
  2) 쪽마다 작은 그림으로 '왼쪽 위 색 상자'가 있는 쪽을 찾는다 (주택형 글자는 그림이라 읽지 않고 쪽 순서로 둔다)
  3) 2D·3D 영역을 여백 없이 잘라 site/plan/{공고ID}/{순서}.jpg, {순서}-2d.jpg 로 저장
  4) site/plan/index.json 에 {공고ID: {순서: [3D 있음, 2D 있음, 쪽]}} — 사이트는 주택형 수와 평면도 쪽 수가 같을 때만 순서대로 붙여 띄운다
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


def trim(im, pad=12, edge=4):
    """여백을 잘라 낸다. 내용이 잘라 낸 영역의 가장자리에 닿아 있으면(그림이 잘렸거나 다른 내용과 붙어 있음) None —
    팸플릿마다 배치가 달라 잘못 잘린 그림을 싣지 않기 위해"""
    g = im.convert("L").point(lambda v: 255 if v < 235 else 0)
    bb = g.getbbox()
    if not bb:
        return None
    x0, y0, x1, y1 = bb
    if x0 <= edge or y0 <= edge or x1 >= im.width - edge or y1 >= im.height - edge:
        return None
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
            if os.environ.get("PLAN_DUMP"):  # 시험용: 평면도 쪽 원본을 남겨 자르기 방식을 맞춰 본다
                dd = os.path.join(ROOT, "data", "status", "plan_pages", pan); os.makedirs(dd, exist_ok=True)
                bb = big.copy(); bb.thumbnail((1400, 1400)); bb.save(os.path.join(dd, f"{p}.jpg"), quality=70)
            k = len(got) + 1  # 평면도 쪽 순서 (주택형 글자는 그림 글자라 못 읽는 경우가 많아, 사이트에서 주택형 목록과 개수가 같을 때만 순서대로 붙인다)
            w, h = big.size
            d3 = trim(big.crop((int(w * .50), int(h * .12), int(w * .96), int(h * .67))))  # 아래 0.67부터는 쪽 안내·열쇠 그림
            d2 = trim(big.crop((int(w * .16), int(h * .24), int(w * .50), int(h * .72))))
            os.makedirs(os.path.join(OUT, pan), exist_ok=True)
            ok3 = ok2 = False
            if d3 and d3.width > 200:
                d3.thumbnail((1100, 1100)); d3.save(os.path.join(OUT, pan, f"{k}.jpg"), quality=72); ok3 = True; shots.append((f"{k} 3D", d3))
            if d2 and d2.width > 150:
                d2.thumbnail((900, 900)); d2.save(os.path.join(OUT, pan, f"{k}-2d.jpg"), quality=72); ok2 = True; shots.append((f"{k} 2D", d2))
            lab = big.crop((int(w * .03), int(h * .08), int(w * .16), int(h * .24)))  # 사람 확인용으로 주택형 상자도 모음에
            shots.append((f"{k} 상자", lab))
            got[str(k)] = [int(ok3), int(ok2), p]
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

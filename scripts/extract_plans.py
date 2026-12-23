"""LH 분양 팸플릿(공공데이터 '분양임대공고별 상세정보'의 '카탈로그' 첨부)에서 주택형별 평면도를 잘라 사이트에 싣는다.
LH 팸플릿은 주택형마다 한 쪽에 평면도와 3D 평면도가 함께 있고, 주택형 순서(작은 면적 → 큰 면적)로 실린다.
  1) 공고 목록(data/lh_notice.csv)에서 최근 분양주택·신혼희망타운 공고를 골라 상세정보로 팸플릿 주소를 얻는다
  2) 쪽마다 '굵은 검은 벽선이 많은 큰 덩어리'가 2개 있는 쪽을 평면도 쪽으로 본다 (팸플릿마다 배치가 달라 위치로 자르지 않음)
  3) 두 덩어리 중 긴 가로 벽선이 있는 쪽을 평면, 없는 쪽을 3D로 잘라 site/plan/{공고ID}/{순서}.jpg, {순서}-2d.jpg 로 저장
  4) site/plan/index.json 에 {공고ID: {순서: [3D 있음, 2D 있음, 쪽]}} — 사이트는 주택형 수와 평면도 쪽 수가 같을 때만 순서대로 붙여 띄운다
  5) 사람이 눈으로 확인할 모음 그림을 data/status/plan_review/{공고ID}.jpg 로 만든다(저장소에는 올리지 않음, Actions 결과물로 받기)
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


def plans(im, cell=6):
    """쪽에서 '평면도처럼 보이는' 덩어리(굵은 검은 벽선이 많은 큰 덩어리)를 찾아 bbox 목록(점수 순)"""
    W, H = im.size
    g = im.convert("L")
    gw, gh = W // cell, H // cell
    sm = g.resize((gw, gh), Image.BOX)
    dark = g.point(lambda v: 255 if v < 50 else 0).resize((gw, gh), Image.BOX)
    px = sm.load(); dk = dark.load()
    top = int(gh * .07)  # 머리말 띠 제외
    occ = [[(y >= top and px[x, y] < 236) for x in range(gw)] for y in range(gh)]
    # 1칸 넓혀 이어 붙이기
    occ2 = [[any(occ[yy][xx] for yy in range(max(0, y - 1), min(gh, y + 2)) for xx in range(max(0, x - 1), min(gw, x + 2))) for x in range(gw)] for y in range(gh)]
    seen = [[False] * gw for _ in range(gh)]; comps = []
    for y in range(gh):
        for x in range(gw):
            if occ2[y][x] and not seen[y][x]:
                st = [(x, y)]; seen[y][x] = True; x0 = x1 = x; y0 = y1 = y; n = 0; blk = 0
                while st:
                    cx, cy = st.pop(); n += 1; blk += dk[cx, cy] / 255
                    x0 = min(x0, cx); x1 = max(x1, cx); y0 = min(y0, cy); y1 = max(y1, cy)
                    for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                        if 0 <= nx < gw and 0 <= ny < gh and occ2[ny][nx] and not seen[ny][nx]:
                            seen[ny][nx] = True; st.append((nx, ny))
                bw, bh = x1 - x0 + 1, y1 - y0 + 1
                comps.append(dict(b=(x0 * cell, y0 * cell, (x1 + 1) * cell, (y1 + 1) * cell), n=n, blk=blk, w=bw, h=bh))
    out = []
    for c in comps:
        x0, y0, x1, y1 = c["b"]; w, h = x1 - x0, y1 - y0
        if w < W * .12 or h < H * .15:  # 작은 것(글자·아이콘) 제외
            continue
        if w > W * .6 or h > H * .85:  # 쪽 전체에 걸친 것 제외
            continue
        dens = c["blk"] / c["n"]  # 검은 벽 비율
        out.append((dens, c["b"]))
    out.sort(reverse=True)
    return out


def hrun(im, b):
    """덩어리 안에서 가장 긴 가로 검은 선의 길이(폭 대비) — 평면도는 가로 벽이 길게 곧고, 3D(비스듬한 그림)는 짧다"""
    c = im.crop(b).convert("L"); w, h = c.size; px = c.load(); best = 0
    for y in range(h):
        run = mx = 0
        for x in range(w):
            if px[x, y] < 70:
                run += 1; mx = max(mx, run)
            else:
                run = 0
        best = max(best, mx / w)
    return best


def main():
    os.makedirs(OUT, exist_ok=True); os.makedirs(REV, exist_ok=True)
    idx_p = os.path.join(OUT, "index.json")
    idx = json.load(open(idx_p, encoding="utf-8")) if os.path.exists(idx_p) else {}
    cut = (dt.date.today() - dt.timedelta(days=560)).strftime("%Y.%m.%d")  # 공고 목록(약 1년 반)과 같은 범위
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
        try:
            got, shots = pages(pan, pdf)
        except Exception as e:  # 깨진 PDF 등: 이 공고만 건너뛰고 계속 (기록하지 않아 다음에 다시 시도)
            print(pan, "팸플릿 읽기 실패", repr(e)); continue
        finally:
            if os.path.exists(pdf):
                os.remove(pdf)
        idx[pan] = got  # 못 찾은 공고도 {} 로 남겨 매일 같은 공고를 다시 받지 않음 (방식을 고치면 index에서 지우고 다시 돌림)
        json.dump(idx, open(idx_p, "w", encoding="utf-8"), ensure_ascii=False, indent=0)  # 중간에 멈춰도 여기까지는 남게
        print(pan, r["PAN_NM"][:30], "→", ", ".join(got) or "평면도 쪽 못 찾음")
        if shots:  # 확인용 모음
            cw = 260; ch = 200; cols = 4; rr = (len(shots) + cols - 1) // cols
            S = Image.new("RGB", (cw * cols, (ch + 18) * rr), "white"); dd = ImageDraw.Draw(S)
            for k, (t, im) in enumerate(shots):
                im2 = im.copy(); im2.thumbnail((cw - 8, ch - 8)); x, y = (k % cols) * cw, (k // cols) * (ch + 18)
                S.paste(im2, (x + 4, y + 18)); dd.text((x + 4, y + 2), t, fill="red")
            S.save(os.path.join(REV, f"{pan}.jpg"), quality=70)
    json.dump(idx, open(idx_p, "w", encoding="utf-8"), ensure_ascii=False, indent=0)


def pages(pan, pdf):
    """팸플릿 PDF에서 평면도 쪽을 찾아 3D·평면 그림을 저장하고 {순서: [1, 1, 쪽]} 과 확인용 그림을 돌려준다."""
    n = int(next(l.split()[-1] for l in subprocess.run(["pdfinfo", pdf], capture_output=True, text=True).stdout.splitlines() if l.startswith("Pages:")))
    got, shots = {}, []
    for p in range(1, n + 1):
        subprocess.run(["pdftoppm", "-f", str(p), "-l", str(p), "-r", "60", "-png", pdf, "/tmp/mid"], check=True)
        mf = next(f"/tmp/{x}" for x in os.listdir("/tmp") if x.startswith("mid") and x.endswith(".png"))
        mid = Image.open(mf).convert("RGB"); os.remove(mf)
        cand = [b for sc, b in plans(mid) if sc >= 0.11][:2]  # 굵은 검은 벽선이 많은 큰 덩어리 2개 = 평면도 쪽 (옵션·사진 쪽은 점수가 낮음)
        if DEBUG:
            print("  쪽", p, [round(sc, 2) for sc, _ in plans(mid)[:3]])
        if len(cand) < 2:
            continue
        subprocess.run(["pdftoppm", "-f", str(p), "-l", str(p), "-r", "150", "-png", pdf, "/tmp/big"], check=True)
        bf = next(f"/tmp/{x}" for x in os.listdir("/tmp") if x.startswith("big") and x.endswith(".png"))
        big = Image.open(bf).convert("RGB"); os.remove(bf)
        if os.environ.get("PLAN_DUMP"):  # 시험용: 평면도 쪽 원본을 남겨 자르기 방식을 맞춰 본다
            dd = os.path.join(ROOT, "data", "status", "plan_pages", pan); os.makedirs(dd, exist_ok=True)
            bb = big.copy(); bb.thumbnail((1400, 1400)); bb.save(os.path.join(dd, f"{p}.jpg"), quality=70)
        k = len(got) + 1  # 평면도 쪽 순서 (주택형 글자는 그림이라 읽지 않고, 사이트에서 주택형 수와 같을 때만 순서대로 붙인다)
        sc_ = big.width / mid.width
        b3, b2 = sorted(cand, key=lambda b: hrun(mid, b))  # 긴 가로 벽선이 있는 쪽이 평면, 없는 쪽이 3D
        def cut(b, pad=10):
            x0, y0, x1, y1 = [int(v * sc_) for v in b]
            return big.crop((max(0, x0 - pad), max(0, y0 - pad), min(big.width, x1 + pad), min(big.height, y1 + pad)))
        d3, d2 = cut(b3), cut(b2)
        os.makedirs(os.path.join(OUT, pan), exist_ok=True)
        d3.thumbnail((1100, 1100)); d3.save(os.path.join(OUT, pan, f"{k}.jpg"), quality=72); shots.append((f"{k} 3D", d3))
        d2.thumbnail((1000, 1000)); d2.save(os.path.join(OUT, pan, f"{k}-2d.jpg"), quality=72); shots.append((f"{k} 2D", d2))
        got[str(k)] = [1, 1, p]
    return got, shots


if __name__ == "__main__":
    main()

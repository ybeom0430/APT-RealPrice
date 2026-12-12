"""수집 점검표: 매일 수집이 끝난 뒤 자료가 제대로 들어왔는지 확인한다.

결과: data/status.json  (사이트 빌드에도 실려 '자료 기준일·점검 결과'를 보여줄 수 있다)
문제(problems)가 하나라도 있으면 종료 코드 1 → GitHub 수집 작업이 '실패'로 표시되고 메일 알림이 간다.
경고(warnings)는 기록만 한다 (예: 첫 수집이 아직 덜 끝남, 호출 한도로 내일 이어 받기).

점검 항목
  1. 수집 기록: 각 수집 도구가 남긴 data/status/*.json 이 36시간 안에 갱신됐는지, 오류 비율
  2. 신선도: 가장 최근 매매 계약일이 오늘(한국시간)에서 4일 넘게 지났는지
  3. 빈 달: 최근 36개월 중 파일이 없는 지역·월
  4. 급감: 신고가 끝난 달(두 달 전)의 건수가 앞선 6개월 중간값의 10% 미만인 지역
     (규제·시장 변화로 30~70% 줄어드는 일은 실제로 있어서, 수집이 빠졌다고 볼 만한 수준만 잡는다.
      분양권은 입주가 끝나면 원래 거래가 사라지므로 평소 100건 이상인 지역만 본다)
"""
import csv
import datetime as dt
import glob
import json
import os
import statistics
import sys

ROOT = os.environ.get("APT_ROOT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
KINDS = {"trade": ("trades", "매매"), "silv": ("silv", "분양권·입주권"), "rent": ("rents", "전월세")}
EXPECT = {"trade": "매매", "silv": "분양권·입주권", "rent": "전월세", "bld": "건축물대장", "kapt": "K-apt", "applyhome": "청약홈"}


def kst_now():
    return dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)


def months_back(today, n):
    y, m, out = today.year, today.month, []
    for _ in range(n):
        out.append(f"{y}{m:02d}")
        m -= 1
        if m == 0:
            y, m = y - 1, 12
    return out


def count_rows(path):
    with open(path, encoding="utf-8") as f:
        return max(0, sum(1 for _ in f) - 1)


def main():
    now = kst_now()
    problems, warnings, summary = [], [], {}
    with open(os.path.join(DATA, "regions.json"), encoding="utf-8") as f:
        regions = json.load(f)
    names = {r["code"]: (r.get("sido", "") + " " + r["name"]).strip() for r in regions}
    local = {r["code"] for r in regions if r.get("lc")}

    # 1. 수집 기록
    for key, label in EXPECT.items():
        p = os.path.join(DATA, "status", f"{key}.json")
        if not os.path.exists(p):
            warnings.append(f"{label}: 수집 기록이 아직 없습니다")
            continue
        with open(p, encoding="utf-8") as f:
            st = json.load(f)
        summary[key] = st
        at = dt.datetime.strptime(st["at"], "%Y-%m-%d %H:%M").replace(tzinfo=now.tzinfo)
        paused = key in (os.environ.get("PAUSED") or "").split(",")  # 절약 모드로 일부러 쉬는 수집은 '안 돌았음'으로 보지 않음
        if (now - at).total_seconds() > 36 * 3600 and not paused:
            problems.append(f"{label}: 마지막 수집이 {st['at']} — 하루 넘게 수집이 돌지 않았습니다")
        done, err = st.get("done", 0) or 0, st.get("errors", 0) or 0
        if err and err > max(3, 0.05 * (done + err)):
            problems.append(f"{label}: 오류 {err}건 (처리 {done}건) — 오류 비율이 높습니다")
        elif err:
            warnings.append(f"{label}: 오류 {err}건 — 다음 수집 때 다시 받습니다")
        if st.get("limit_hit"):
            warnings.append(f"{label}: 호출 한도에 걸려 멈춤 — 다음 수집 때 이어 받습니다"
                            + (f" (남은 {st['remaining']:,}개)" if st.get("remaining") else ""))

    # 2. 신선도
    latest = 0
    for code in names:
        files = sorted(glob.glob(os.path.join(DATA, "trades", code, "*.csv")))
        for path in files[-2:]:
            with open(path, encoding="utf-8") as f:
                for r in csv.DictReader(f):
                    latest = max(latest, int(f"{r['dealYear']}{int(r['dealMonth']):02d}{int(r['dealDay']):02d}"))
    summary["latest_trade"] = latest
    if latest:
        lag = (now.date() - dt.date(latest // 10000, latest // 100 % 100, latest % 100)).days
        if lag > 4:
            problems.append(f"매매: 가장 최근 계약일이 {latest} ({lag}일 전) — 새 신고가 들어오지 않고 있습니다")
    else:
        problems.append("매매: 거래 자료가 없습니다")

    # 3·4. 빈 달·급감
    months = months_back(now.date(), 36)
    closed, base = months[2], months[3:9]  # 두 달 전 = 신고 기한(30일)이 지나 건수가 거의 확정된 달
    for kind, (folder, label) in KINDS.items():
        missing, drops = [], []
        for code, nm in names.items():
            if kind != "trade" and code in local:  # 지방은 아직 매매만 받는다
                continue
            have = {os.path.basename(p)[:6] for p in glob.glob(os.path.join(DATA, folder, code, "*.csv"))}
            miss = [m for m in months if m not in have]
            if miss:
                missing.append((nm, len(miss)))
            if closed in have and all(m in have for m in base):
                cnt = count_rows(os.path.join(DATA, folder, code, f"{closed}.csv"))
                med = statistics.median(count_rows(os.path.join(DATA, folder, code, f"{m}.csv")) for m in base)
                if med >= (100 if kind == "silv" else 30) and cnt < med * 0.1:
                    drops.append(f"{nm} {closed[:4]}.{closed[4:]} {cnt}건 (평소 {med:.0f}건)")
        summary[f"{kind}_missing_months"] = sum(n for _, n in missing)
        if missing:
            total = sum(n for _, n in missing)
            warnings.append(f"{label}: 아직 안 받은 지역·월 {total}개 (예: {', '.join(f'{a} {b}개월' for a, b in missing[:3])})")
        for d in drops:
            problems.append(f"{label}: 거래 건수 급감 — {d}")

    ok = not problems
    out = {"checked_at": now.strftime("%Y-%m-%d %H:%M"), "ok": ok, "problems": problems, "warnings": warnings, "summary": summary}
    with open(os.path.join(DATA, "status.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print(f"점검 {out['checked_at']} — {'이상 없음' if ok else f'문제 {len(problems)}건'}, 경고 {len(warnings)}건")
    for p in problems:
        print("  [문제]", p)
    for w in warnings:
        print("  [경고]", w)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

"""check_data.py 시험: 가짜 자료로 문제·경고를 제대로 잡는지 확인."""
import datetime as dt
import json
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.join(HERE, "..", "scripts", "check_data.py")
HEAD = "aptSeq,dealYear,dealMonth,dealDay\n"


def make(root, months, closed_rows, stale=False, latest_days_ago=1):
    kst = dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)
    os.makedirs(os.path.join(root, "data", "status"))
    with open(os.path.join(root, "data", "regions.json"), "w") as f:
        json.dump([{"code": "11110", "sido": "서울", "name": "종로구"}], f)
    latest = kst.date() - dt.timedelta(days=latest_days_ago)
    for kind in ("trades", "silv", "rents"):
        d = os.path.join(root, "data", kind, "11110")
        os.makedirs(d)
        for i, ym in enumerate(months):
            n = closed_rows if (i == 2 and kind == "trades") else 100
            with open(os.path.join(d, f"{ym}.csv"), "w") as f:
                f.write(HEAD)
                d1 = min(dt.date(int(ym[:4]), int(ym[4:]), 1), latest)  # 이번 달 1일이 '최근 계약일'보다 뒤면 안 된다(월초)
                for _ in range(n):
                    f.write(f"x,{d1.year},{d1.month},{d1.day}\n")
                if i == 0:
                    f.write(f"x,{latest.year},{latest.month},{latest.day}\n")
    at = (kst - dt.timedelta(hours=50 if stale else 2)).strftime("%Y-%m-%d %H:%M")
    for k in ("trade", "silv", "rent", "bld", "kapt", "applyhome"):
        with open(os.path.join(root, "data", "status", f"{k}.json"), "w") as f:
            json.dump({"name": k, "at": at, "done": 100, "errors": 0}, f)


def run(root):
    p = subprocess.run([sys.executable, SCRIPT], env=dict(os.environ, APT_ROOT=root), capture_output=True, text=True)
    with open(os.path.join(root, "data", "status.json")) as f:
        return p.returncode, json.load(f)


def months():
    sys.path.insert(0, os.path.join(HERE, "..", "scripts"))
    import check_data
    return check_data.months_back((dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)).date(), 36)


def main():
    ms = months()
    with tempfile.TemporaryDirectory() as r:
        make(r, ms, 100)
        code, st = run(r)
        assert code == 0 and st["ok"], st
    with tempfile.TemporaryDirectory() as r:
        make(r, ms, 3)  # 두 달 전 매매가 3건 → 급감
        code, st = run(r)
        assert code == 1 and any("급감" in p for p in st["problems"]), st
    with tempfile.TemporaryDirectory() as r:
        make(r, ms, 60)  # 40% 감소는 실제 시장 변화일 수 있어 문제 아님
        code, st = run(r)
        assert code == 0, st
    with tempfile.TemporaryDirectory() as r:
        make(r, ms, 100, stale=True)  # 수집이 이틀 넘게 안 돎
        code, st = run(r)
        assert code == 1 and any("하루 넘게" in p for p in st["problems"]), st
    with tempfile.TemporaryDirectory() as r:
        make(r, ms, 100, latest_days_ago=9)  # 새 신고가 9일째 없음
        code, st = run(r)
        assert code == 1 and any("최근 계약일" in p for p in st["problems"]), st
    with tempfile.TemporaryDirectory() as r:
        make(r, ms[:30], 100)  # 오래된 6개월 미수집 → 경고만
        code, st = run(r)
        assert code == 0 and any("아직 안 받은" in w for w in st["warnings"]), st
    print("CHECK PASS")


if __name__ == "__main__":
    main()

import os, sys, json, csv, tempfile, datetime as dt, urllib.parse
tmp = tempfile.mkdtemp(); os.environ["APT_ROOT"] = tmp; os.environ["MOLIT_KEY"] = "k"; os.environ["COLLECT_WORKERS"] = "1"  # 순서를 보는 시험이라 한 줄로 받기(동시 받기는 순서가 매번 달라짐)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts"))
import collect_trades as ct, collect_all as ca
os.makedirs(f"{tmp}/data"); json.dump([{"code":"41220"},{"code":"11110"}], open(f"{tmp}/data/regions.json","w"))
calls=[]
def fake(url):
    q=urllib.parse.parse_qs(urllib.parse.urlparse(url).query); calls.append((q["LAWD_CD"][0],q["DEAL_YMD"][0]))
    ym=q["DEAL_YMD"][0]
    return f'<response><header><resultCode>000</resultCode></header><body><items><item><aptSeq>A-1</aptSeq><aptNm>단지{ym}</aptNm><dealDay>3</dealDay><dealAmount> 12,500</dealAmount></item></items><totalCount>1</totalCount></body></response>'
ct.fetch=fake
# months order newest first
assert ca.month_list(3, dt.date(2026,1,5))==["202601","202512","202511"]
sys.argv=["x","--months","5","--budget","7"]; ca.main()
assert len(calls)==7                        # stopped at budget
assert calls[0][1]==max(c[1] for c in calls)  # newest first
calls.clear(); sys.argv=["x","--months","5","--budget","100"]; ca.main()
# second run: 2 recent months refetched for 2 codes (4) + the 3 not-yet-fetched old ones
assert len(calls)==4+3, calls
rows=list(csv.DictReader(open(f"{tmp}/data/trades/41220/{ca.month_list(1)[0]}.csv")))
assert rows[0]["dealAmount"]=="12500"
cx=list(csv.DictReader(open(f"{tmp}/data/complexes/41220.csv")))
assert len(cx)==1 and cx[0]["aptNm"]=="단지"+ca.month_list(1)[0]  # latest name kept
# 정해진 시간이 지나면 받지 않고 끝낸다 (COLLECT_MINUTES)
calls.clear(); os.environ["COLLECT_MINUTES"]="0.000001"; sys.argv=["x","--months","5","--budget","100"]; ca.main()
assert len(calls)==0, calls
del os.environ["COLLECT_MINUTES"]
# 처음 여러 곳이 모두 실패하면 바로 그만둔다 (국토부가 막은 기계에서 시간 낭비 안 함)
calls.clear(); os.environ["COLLECT_FAIL_FAST"]="3"
def _bad(url):
    q=urllib.parse.parse_qs(urllib.parse.urlparse(url).query); calls.append((q["LAWD_CD"][0],q["DEAL_YMD"][0])); raise ConnectionError("막힘")
ct.fetch=_bad; sys.argv=["x","--months","5","--budget","100"]; ca.main()
assert len(calls)==3, calls
ct.fetch=fake; del os.environ["COLLECT_FAIL_FAST"]
print("ALL PASS")

# --- 새 신고 기록: 같은 달을 다시 받을 때 늘어난 거래만 daily 파일에 남는다
import glob
state={"extra":False}
def fake2(url):
    q=urllib.parse.parse_qs(urllib.parse.urlparse(url).query); ym=q["DEAL_YMD"][0]
    items='<item><aptSeq>A-1</aptSeq><aptNm>단지</aptNm><dealYear>2026</dealYear><dealMonth>1</dealMonth><dealDay>3</dealDay><excluUseAr>84.9</excluUseAr><floor>5</floor><dealAmount> 12,500</dealAmount><cdealType></cdealType></item>'
    n=1
    if state["extra"]:
        items+='<item><aptSeq>A-1</aptSeq><aptNm>단지</aptNm><dealYear>2026</dealYear><dealMonth>1</dealMonth><dealDay>9</dealDay><excluUseAr>84.9</excluUseAr><floor>7</floor><dealAmount> 13,000</dealAmount><cdealType></cdealType></item>'
        n=2
    return f'<response><header><resultCode>000</resultCode></header><body><items>{items}</items><totalCount>{n}</totalCount></body></response>'
ct.fetch=fake2
import shutil; shutil.rmtree(f"{tmp}/data/trades"); shutil.rmtree(f"{tmp}/data/daily", ignore_errors=True)
sys.argv=["x","--months","2","--budget","100"]; ca.main()
assert not glob.glob(f"{tmp}/data/daily/*.csv"), "첫 수집은 새 신고로 치지 않음"
ca.main()
assert not glob.glob(f"{tmp}/data/daily/*.csv"), "변화 없으면 기록 없음"
state["extra"]=True; ca.main()
d=glob.glob(f"{tmp}/data/daily/*.csv"); assert len(d)==1
rows=list(csv.DictReader(open(d[0])))
assert len(rows)==2*2, rows   # 최근 2개월 × 2지역, 각 1건씩 새 거래
assert all(r["dealDay"]=="9" and r["dealAmount"]=="13000" for r in rows)
print("DAILY PASS")

# --- 분양권·입주권: 지정한 칸만 저장, 금액 쉼표 제거
def fake3(url):
    assert "RTMSDataSvcSilvTrade" in url
    return '<response><header><resultCode>000</resultCode></header><body><items><item><aptNm>분양단지</aptNm><umdNm>고덕동</umdNm><dealYear>2026</dealYear><dealMonth>10</dealMonth><dealDay>5</dealDay><excluUseAr>84.6</excluUseAr><floor>3</floor><dealAmount> 37,437</dealAmount><ownershipGbn>분</ownershipGbn><cdealType></cdealType></item></items><totalCount>1</totalCount></body></response>'
ct.fetch=fake3
sys.argv=["x","--months","1","--budget","10","--kind","silv"]; ca.main()
rows=list(csv.DictReader(open(glob.glob(f"{tmp}/data/silv/41220/*.csv")[0])))
assert rows[0]["dealAmount"]=="37437" and rows[0]["ownershipGbn"]=="분" and rows[0]["aptNm"]=="분양단지"
print("SILV PASS")

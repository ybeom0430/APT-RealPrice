import os, sys, json, csv, tempfile, datetime as dt, urllib.parse
tmp = tempfile.mkdtemp(); os.environ["APT_ROOT"] = tmp; os.environ["MOLIT_KEY"] = "k"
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
# second run: 3 recent months refetched for 2 codes (6) + the 3 not-yet-fetched old ones
assert len(calls)==6+3, calls
rows=list(csv.DictReader(open(f"{tmp}/data/trades/41220/{ca.month_list(1)[0]}.csv")))
assert rows[0]["dealAmount"]=="12500"
cx=list(csv.DictReader(open(f"{tmp}/data/complexes/41220.csv")))
assert len(cx)==1 and cx[0]["aptNm"]=="단지"+ca.month_list(1)[0]  # latest name kept
print("ALL PASS")

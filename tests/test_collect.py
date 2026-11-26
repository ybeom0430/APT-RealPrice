import sys, os, json, urllib.parse
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts"))
import collect_trades as c

def page_xml(n_items, total, start=0, code="000", msg="OK"):
    items = "".join(f"<item><aptNm>테스트아파트{start+i}</aptNm><dealAmount> 35,000</dealAmount><cdealType></cdealType></item>" for i in range(n_items))
    return f'<?xml version="1.0" encoding="UTF-8"?><response><header><resultCode>{code}</resultCode><resultMsg>{msg}</resultMsg></header><body><items>{items}</items><numOfRows>1000</numOfRows><pageNo>1</pageNo><totalCount>{total}</totalCount></body></response>'

calls = []
def fake_fetch(url):
    q = urllib.parse.parse_qs(urllib.parse.urlparse(url).query)
    calls.append(q)
    p = int(q["pageNo"][0])
    return page_xml(1000 if p == 1 else 500, 1500, start=(p-1)*1000)
c.fetch = fake_fetch

# 1) Encoding key is decoded
os.environ["MOLIT_KEY"] = '"ab%2Bcd%3D%3D"'
assert c.load_key() == "ab+cd==", c.load_key()
# 2) paging collects all 1500
total, rows = c.collect_month("ab+cd==", "41220", "202610")
assert total == 1500 and len(rows) == 1500 and len(calls) == 2
assert calls[0]["serviceKey"][0] == "ab+cd=="
assert rows[0]["dealAmount"] == "35,000"
# 3) API error surfaced
c.fetch = lambda url: page_xml(0, 0, code="30", msg="SERVICE_KEY_IS_NOT_REGISTERED_ERROR")
try:
    c.collect_month("k", "41220", "202610"); raise SystemExit("should fail")
except RuntimeError as e:
    assert "30" in str(e)
# 4) gateway-style error format
c.fetch = lambda url: "<OpenAPI_ServiceResponse><cmmMsgHeader><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg><returnReasonCode>30</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>"
try:
    c.collect_month("k", "41220", "202610"); raise SystemExit("should fail")
except RuntimeError as e:
    assert "SERVICE_KEY" in str(e)
# 5) zero trades month ok
c.fetch = lambda url: page_xml(0, 0)
assert c.collect_month("k","41220","202611") == (0, [])
print("ALL PASS")

"""건축HUB API 시험 조회 (JSON). 사용: probe_hub.py 서비스/기능 'k=v&k=v'
예) probe_hub.py BldRgstHubService/getBrRecapTitleInfo 'sigunguCd=41220&bjdongCd=10600&bun=0050&ji=0000'
"""
import json, os, sys, urllib.parse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import collect_trades as ct

path, q = sys.argv[1], sys.argv[2]
params = dict(urllib.parse.parse_qsl(q))
params.update({"serviceKey": ct.load_key()})
if path.startswith("odcloud:"):  # 한국부동산원 청약홈 등 odcloud 방식
    params.update({"page": "1", "perPage": params.get("perPage", "20")})
    url = "https://api.odcloud.kr/api/" + path[8:] + "?" + urllib.parse.urlencode(params)
else:
    params.update({"_type": "json", "numOfRows": params.get("numOfRows", "100"), "pageNo": "1"})
    url = f"https://apis.data.go.kr/1613000/{path}?" + urllib.parse.urlencode(params)
text = ct.fetch(url)
name = path.replace("odcloud:", "").replace("/", "_")
os.makedirs("data/test", exist_ok=True)
try:
    data = json.loads(text)
    if "data" in data and isinstance(data["data"], list):
        items = data["data"]
        out = {"path": path, "query": q, "total": data.get("totalCount"), "fields": list(items[0].keys()) if items else [], "sample": items[:5], **({} if items else {"raw": text[:1500]})}
        raise StopIteration
    body = data.get("response", {}).get("body", {})
    items = body.get("items", {})
    items = items.get("item", []) if isinstance(items, dict) else (items if isinstance(items, list) else [])
    if isinstance(items, dict):
        items = [items]
    out = {"path": path, "query": q, "header": data.get("response", {}).get("header"), "total": body.get("totalCount"),
           "fields": list(items[0].keys()) if items else [], "sample": items[:5]}
    if not items:
        out["raw"] = text[:1500]
except StopIteration:
    pass
except Exception as e:
    out = {"path": path, "query": q, "error": str(e), "raw": text[:800]}
with open(f"data/test/_hub_{name}.json", "a", encoding="utf-8") as f:
    f.write(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
print(json.dumps(out, ensure_ascii=False)[:600])

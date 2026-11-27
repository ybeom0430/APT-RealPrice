"""공공데이터포털 JSON API 공통 호출부.

여러 수집 도구(건축물대장, K-apt 등)가 같은 방식으로 부르고, 같은 방식으로 '오늘 한도 초과'를 알아챈다.
  - get_body(url): 응답의 body를 돌려준다. 한도 초과(HTTP 429, 결과코드 22·23, LIMITED)는 Limit 예외.
  - items(body): body 안의 항목 목록 (item이 하나면 목록으로 감싼다)
재시도(3회)·인증키 처리는 collect_trades.fetch / load_key를 그대로 쓴다.
"""
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import collect_trades as ct  # noqa: E402


class Limit(Exception):
    """오늘 호출 한도에 도달 — 받은 데까지 저장하고 다음 실행 때 이어 받는다."""


def get_body(url):
    for attempt in range(3):  # 가끔 내용 없이 빈 응답이 온다 → 잠시 쉬었다 다시
        try:
            text = ct.fetch(url)
        except RuntimeError as e:
            if "429" in str(e):
                raise Limit()
            raise
        if text.strip():
            break
        time.sleep(3 * (attempt + 1))
    else:
        raise RuntimeError("빈 응답(3회)")
    try:
        data = json.loads(text)
    except ValueError:
        if "LIMITED" in text.upper() or ">22<" in text or ">23<" in text:
            raise Limit()
        raise RuntimeError(text[:200])
    resp = data.get("response", data)
    code = (resp.get("header") or {}).get("resultCode")
    if code in ("22", "23"):
        raise Limit()
    if code not in ("00", "000", None):
        raise RuntimeError(str(resp.get("header")))
    return resp.get("body") or {}


def items(body):
    it = body.get("items")
    if isinstance(it, dict):
        it = it.get("item", [])
    if it is None or it == "":
        it = body.get("item", [])
    if not it:
        return []
    return it if isinstance(it, list) else [it]

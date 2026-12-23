# 집도장 (jipdojang.pages.dev)

전국 아파트 실거래가·청약 사이트.

- `web/` 화면 코드. **화면을 고칠 때는 여기만 고친다.**
  - `page.html` 뼈대, `css/` 모양, `js/` 기능(파일 이름 앞 번호 순서대로 합쳐짐)
- `scripts/` 자료 수집, 사이트 자료 만들기(`build_site.py`), 화면 합치기(`make_page.py`)
- `functions/`, `functions-lib/` 검색엔진용 화면
- `data/` 수집한 원본 자료
- `site/` 실제로 올라가는 폴더. `site/index.html` 과 `site/data/` 는 자동으로 만들어지므로 고치지 않는다.
- `tests/` 자동 시험

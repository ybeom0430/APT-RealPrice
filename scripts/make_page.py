"""web/ 에 나눠 둔 화면 코드를 하나로 합쳐 site/index.html 을 만든다.
  web/page.html  뼈대 (/*@css*/ 와 /*@js*/ 자리에 아래 파일들이 들어간다)
  web/css/*.css, web/js/*.js  파일 이름 앞 번호 순서대로
고칠 때는 web/ 만 고친다. site/index.html 은 만들 때마다 새로 쓰이므로 직접 고치지 않는다.
"""
import glob, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "web")


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def make():
    page = read(os.path.join(WEB, "page.html"))
    for kind in ("css", "js"):
        files = sorted(glob.glob(os.path.join(WEB, kind, f"*.{kind}")))
        mark = f"/*@{kind}*/\n"
        if not files or page.count(mark) != 1:
            raise SystemExit(f"화면을 만들 수 없음: web/{kind} 파일 {len(files)}개, 자리 표시 {page.count(mark)}개")
        page = page.replace(mark, "".join(read(f) for f in files))
    return page


def write():
    with open(os.path.join(ROOT, "site", "index.html"), "w", encoding="utf-8") as f:
        f.write(make())


if __name__ == "__main__":
    write()

#!/usr/bin/env python3
"""HTML 안의 `?v=숫자` 를 파일 내용 해시로 자동 갱신한다 (캐시 무효화).
파일이 바뀌면 해시가 바뀌고, 안 바뀌면 그대로라 수동으로 숫자를 올릴 필요가 없다.
  로컬에서:  python3 tools/stamp_versions.py
  자동:      .github/workflows/stamp-versions.yml (main에 push되면 실행)
"""
import hashlib, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP_DIRS = {'.git', 'art', 'node_modules'}
SITE = 'https://5bunman.kr/draw-roll/'
REF = re.compile(r'''((?:src|href|content)=["'])([^"'?#]+)\?v=([^"'&#]*)(["'])''')


def target(html_path, ref):
    if ref.startswith(SITE): ref = ref[len(SITE):]; base = ROOT
    elif ref.startswith('/'): ref = ref[1:]; base = ROOT
    elif re.match(r'[a-z]+:', ref) or ref.startswith('//'): return None   # 남의 사이트
    else: base = os.path.dirname(html_path)
    p = os.path.normpath(os.path.join(base, ref))
    return p if os.path.isfile(p) else None


def stamp(path):
    src = open(path, encoding='utf-8').read()

    def sub(m):
        f = target(path, m.group(2))
        if not f: return m.group(0)
        h = hashlib.md5(open(f, 'rb').read()).hexdigest()[:8]
        return f'{m.group(1)}{m.group(2)}?v={h}{m.group(4)}'

    out = REF.sub(sub, src)
    if out != src:
        open(path, 'w', encoding='utf-8', newline='').write(out)
        return True
    return False


def main():
    changed = []
    for d, dirs, files in os.walk(ROOT):
        dirs[:] = [x for x in dirs if x not in SKIP_DIRS]
        for n in files:
            if n.endswith('.html'):
                p = os.path.join(d, n)
                if stamp(p): changed.append(os.path.relpath(p, ROOT))
    print('갱신:', ', '.join(changed) if changed else '없음')


if __name__ == '__main__':
    sys.exit(main())

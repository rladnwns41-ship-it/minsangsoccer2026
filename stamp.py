#!/usr/bin/env python3
"""배포 전 캐시 무효화: index.html 의 CSS·JS 주소에 파일 내용 해시(?v=)를 붙임.
JS 모듈끼리의 import('./hub.js' 등)는 import map 으로 버전 주소에 연결 → 브라우저가 예전 파일을 절대 재사용하지 않음.
사용: python3 stamp.py  (커밋 전에 실행)"""
import hashlib, json, pathlib, re
pub = pathlib.Path(__file__).parent / 'public'
h = lambda p: hashlib.sha1((pub / p).read_bytes()).hexdigest()[:8]
html = (pub / 'index.html').read_text(encoding='utf-8')
html = re.sub(r'href="\./hub\.css(\?v=[0-9a-f]+)?"', f'href="./hub.css?v={h("hub.css")}"', html)
html = re.sub(r'src="\./js/main\.js(\?v=[0-9a-f]+)?"', f'src="./js/main.js?v={h("js/main.js")}"', html)
m = re.search(r'<script type="importmap">(.*?)</script>', html, re.S)
im = json.loads(m.group(1))
im['imports'] = {k: v for k, v in im['imports'].items() if not k.startswith('./js/')}
for f in sorted((pub / 'js').glob('*.js')):
    rel = f'./js/{f.name}'; im['imports'][rel] = f'{rel}?v={h("js/" + f.name)}'
html = html[:m.start(1)] + json.dumps(im, ensure_ascii=False, separators=(',', ':')) + html[m.end(1):]
import datetime
kst = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None) + datetime.timedelta(hours=9)
html = re.sub(r'<span id="buildV">.*?</span>', f'<span id="buildV">{kst:%m/%d %H:%M} · {h("js/main.js")}</span>', html)
(pub / 'index.html').write_text(html, encoding='utf-8')
print('stamped', len(im['imports']), 'entries')

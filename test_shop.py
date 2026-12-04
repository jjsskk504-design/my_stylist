"""가짜 Gemini로 SHOP 서버를 시험해요. 실제 API·키를 쓰지 않아요.
py test_shop.py          자동 시험
py test_shop.py --serve  http://127.0.0.1:8797 에서 화면 시험(가짜 결과)"""
import json, os, sys, tempfile, threading, urllib.error, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

FAKE, APP = 8796, 8797
os.environ.update(PORT=str(APP), TRYON_ENGINE='wearfits', WEARFITS_API_KEY='',
                  SHOP_VISION_BASE=f'http://127.0.0.1:{FAKE}')
import server, shop_search
shop_search.ENV_FILE = server.Path(tempfile.mkdtemp()) / '.env'  # 진짜 .env는 읽지 않아요
shop_search.LOG = shop_search.ENV_FILE.with_name('t.log')
os.environ.pop('GEMINI_API_KEY', None)
shop_search.ENV_FILE.write_text('GEMINI_API_KEY="fake-key"\n', 'utf-8')

seen, mode = [], {'ai': None}
ITEMS = {'items': [
    {'category': 'outerwear', 'sub': '가죽 재킷', 'name': '브라운 가죽 재킷', 'color': 'brown', 'fit': '오버핏', 'material': '가죽', 'pattern': '무지',
     'description': '지퍼 여밈의 짧은 기장', 'item_type': '블루종', 'target': 'mens', 'secondary_color': '', 'material_certain': True, 'brand': '', 'details': ['지퍼', '카라'],
     'terms': {'core': '브라운 레더 재킷', 'synonyms': ['남성 가죽 점퍼', '브라운 레더 재킷', 5], 'detail': '브라운 지퍼 레더 블루종'}, 'box_2d': [180, 200, 560, 800], 'confidence': .96},
    {'category': 'top', 'sub': '니트', 'name': '아이보리 니트', 'color': 'ivory', 'fit': '정핏', 'material': '니트', 'pattern': '무지',
     'description': '', 'material_certain': False, 'terms': {'core': '모델 분위기 아이보리 울 니트', 'synonyms': '니트', 'detail': ''}, 'box_2d': [200, 400, 520, 600], 'confidence': .41},
    {'category': 'person', 'box_2d': [0, 0, 1, 1]},
    {'category': 'shoes', 'sub': '<script>', 'color': 'neon', 'box_2d': [900, 300, 1200, 700], 'confidence': 7},
    {'category': 'bag', 'box_2d': [600, 300, 500, 700], 'confidence': .9}]}


class Fake(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def out(self, b, code=200):
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_POST(self):
        seen.append((self.path, json.loads(self.rfile.read(int(self.headers['Content-Length'])))))
        if mode['ai'] == 429:
            return self.out(b'{"error":{"code":429,"message":"fake-key leak","status":"X"}}', 429)
        if mode['ai'] == 503 and 'flash-lite' not in self.path:
            return self.out(b'{"error":{"code":503,"message":"x","status":"UNAVAILABLE"}}', 503)
        if mode['ai'] == 400:
            return self.out(b'{"error":{"code":400,"message":"API key not valid fake-key","status":"X"}}', 400)
        self.out(json.dumps({'candidates': [{'content': {'parts': [{'text': mode['ai'] if isinstance(mode['ai'], str) else json.dumps(ITEMS)}]}}]}).encode())

def post(path, body, **h):
    r = urllib.request.Request(f'http://127.0.0.1:{APP}{path}', data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', **h})
    try:
        with urllib.request.urlopen(r) as x:
            return x.status, json.loads(x.read())
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode('utf-8', 'replace')


def get(path, **h):
    try:
        with urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{APP}{path}', headers=h)) as x:
            return x.status, x.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, ''


for p, h in ((FAKE, Fake), (APP, server.Handler)):
    threading.Thread(target=ThreadingHTTPServer(('127.0.0.1', p), h).serve_forever, daemon=True).start()
if '--serve' in sys.argv:
    print(f'http://127.0.0.1:{APP}', flush=True)
    threading.Event().wait()

PNG = 'data:image/png;base64,iVBORw0KGgo='
code, txt = get('/api/shop/config')
assert code == 200 and 'fake' not in txt and json.loads(txt)['vision']['ready']
assert get('/api/shop/config', Host='evil.example')[0] == 403
assert get('/shop.js')[0] == 200
assert all(get(p)[0] == 404 for p in ('/shop_search.py', '/server.py', '/logs/shop_search.log', '/.env', '/.env.example', '/tryon.env', '/tryon.env.txt', '/test_shop.py', '/backup/'))
# 사진 분석: 동의가 없거나 형식이 틀리면 밖으로 나가지 않아요
assert post('/api/shop/analyze', {'image': PNG})[0] == 400
assert post('/api/shop/analyze', {'image': 'http://x/y.png', 'consent': True})[0] == 400
assert post('/api/shop/analyze', {'image': PNG, 'consent': True}, Host='evil.example')[0] == 403
assert post('/api/shop/analyze', {'image': PNG, 'consent': True}, **{'Content-Type': 'text/plain'})[0] == 403
assert post('/api/shop/analyze', [1])[0] == 400 and not seen
code, r = post('/api/shop/analyze', {'image': PNG, 'consent': True})
assert code == 200 and len(seen) == 1 and [i['cat'] for i in r['items']] == ['outer', 'top', 'shoes', 'bag'], r
assert r['items'][0]['terms'] == ['브라운 레더 블루종', '가죽 점퍼', '브라운 레더 재킷', '브라운 지퍼 레더 블루종'] and r['items'][1]['terms'] == ['아이보리 니트']
ct = shop_search.clean_term
co = shop_search.core_term
assert co('데님 자켓', 'denim', '데님') == '데님 자켓' and co('가죽 자켓', 'black', '') == '블랙 자켓' and co('블랙 진', 'black', '') == '블랙 진' and co(None, 'black', '') == ''
assert ct('청키한 데님 재킷', '데님') == '데님 재킷'
assert ct('브라운 레더자켓', '') == '브라운 자켓' and ct('차콜 울 코트', '울') == '차콜 울 코트' and ct('차콜 울 코트', '') == '차콜 코트' and ct('데님 팬츠', '') == '데님 팬츠'
assert len(ct('아주 길고 긴 설명 문장이 들어간 브라운 재킷 검색어', '')) <= 24 and ct(None, '') == ''
assert r['items'][0]['box'] == [180, 200, 560, 800]
assert r['items'][2]['sub'] == r['items'][2]['color'] == '' and r['items'][2]['box'] == [900, 300, 1000, 700] and r['items'][2]['confidence'] == 1
assert r['items'][3]['box'] is None and r['items'][3]['confidence'] == .5
assert 'gemini-3.8-flash:generateContent' in seen[0][0] and 'fake-key' not in seen[0][0]
assert 'Do not identify' in json.dumps(seen[0][1]) and 'box_2d' in json.dumps(seen[0][1]['generationConfig'])
assert 'GEMINI_API_KEY' not in os.environ  # 가상 피팅 설정에 영향 없음
pair = lambda b, name='a': {'category': 'shoes', 'sub': '구두', 'color': 'black', 'name': name, 'confidence': .9, 'box_2d': b}
p = shop_search.clean_items({'items': [pair([839, 591, 913, 673]), pair([900, 377, 950, 513]), pair([0, 0, 200, 200], 'b')]})
assert [(x['box'], x['confidence']) for x in p] == [([839, 377, 950, 673], .5), ([0, 0, 200, 200], .9)]
mode['ai'] = 'sorry'
assert post('/api/shop/analyze', {'image': PNG, 'consent': True})[0] == 502
mode['ai'] = 429
code, r = post('/api/shop/analyze', {'image': PNG, 'consent': True})
assert code == 502 and 'fake-key' not in r and len(seen) == 4  # 예비 모델로 한 번만
mode['ai'] = 400
code, r = post('/api/shop/analyze', {'image': PNG, 'consent': True})
assert code == 502 and 'fake-key' not in r and '키가' in json.loads(r)['error']
mode['ai'], n = 503, len(seen)  # 혼잡하면 다른 모델로 한 번만
code, r = post('/api/shop/analyze', {'image': PNG, 'consent': True})
assert code == 200 and r['model'] == shop_search.BACKUP_MODEL and len(seen) == n + 2
# 키가 없으면 호출하지 않고 안내해요
n = len(seen)
shop_search.ENV_FILE.unlink()
assert post('/api/shop/analyze', {'image': PNG, 'consent': True})[0] == 503 and len(seen) == n
assert post('/api/shop/products', {'q': 'x'})[0] == 404
kinds = [json.loads(x)['kind'] for x in shop_search.LOG.read_text('utf-8').splitlines()]
assert {'ok', 'bad_terms', 'bad_response', 'api_error'} <= set(kinds) and 'fake-key' not in shop_search.LOG.read_text('utf-8')
print('ok')

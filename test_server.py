"""가짜 WEARFITS로 서버를 시험해요. 실제 API·키·크레딧을 쓰지 않아요.
py test_server.py          자동 시험
py test_server.py --serve  http://127.0.0.1:8799 에서 화면 시험(가짜 결과)"""
import base64, json, os, sys, threading, urllib.error, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

FAKE, APP, HF = 8798, 8799, 8800
os.environ.update(PORT=str(APP), TRYON_ENGINE='wearfits', WEARFITS_API_KEY='fake-key', WEARFITS_BASE=f'http://127.0.0.1:{FAKE}', GEMINI_API_KEY='', LEFFA_BASE=f'http://127.0.0.1:{HF}', QWEN_BASE=f'http://127.0.0.1:{HF}', WESHOP_BASE=f'http://127.0.0.1:{HF}', HF_TOKEN='')
import server, wearfits

TWIN, JOB = 'a' * 64, '11111111-1111-1111-1111-11111111111'  # 작업 번호는 끝자리만 바뀌어요: 1 아바타, 2 피팅, 3 실패
IMG = (Path(__file__).parent / 'mens_wardrobe/tops/blue_shirt.webp').read_bytes()
seen, polls = [], {}
mode = {'post': 201, 'code': '', 'valid': True}


class Fake(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def out(self, code, body, ctype='application/json'):
        body = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        seen.append((self.path, body, self.headers.get('X-API-Key')))
        if mode['post'] != 201:
            return self.out(mode['post'], {'success': False, 'error': {'code': mode['code'], 'message': 'x'}})
        n = {'/api/v1/digital-twin': '1', '/api/v1/virtual-fitting': '2'}[self.path]
        polls[JOB + n] = 0
        self.out(201, {'success': True, 'jobId': JOB + n, 'status': 'queued', 'estimatedProcessingTime': 5, 'statusUrl': 'x', 'mode': 'photo'})

    def do_GET(self):
        if self.path.startswith('/api/v1/digital-twin/'):
            return self.out(200, {'success': True, 'digitalTwinId': TWIN, 'valid': mode['valid'], 'expiresAt': '2099-01-02T00:00:00Z'})
        if self.path == '/result':
            return self.out(200 if self.headers.get('X-API-Key') == 'fake-key' else 401, IMG, 'image/webp')
        j = self.path.rsplit('/', 1)[-1]
        if j == JOB + '3':
            return self.out(200, {'id': j, 'status': 'failed', 'error': {'code': 'PROVIDER_ERROR', 'message': 'x', 'retryable': True}})
        if j not in polls:
            return self.out(404, {'success': False, 'error': {'code': 'NOT_FOUND', 'message': 'x'}})
        polls[j] += 1
        if polls[j] < 2:
            return self.out(200, {'id': j, 'status': 'processing'})
        self.out(200, {'id': j, 'status': 'completed', 'digitalTwinId': TWIN, 'results': [{'url': os.environ['WEARFITS_BASE'] + '/result', 'expiresAt': 'x'}]})


lf = {'calls': [], 'event': 'complete', 'url': '', 'uploads': []}


class FakeLeffa(BaseHTTPRequestHandler):  # Gradio /gradio_api/call 흉내
    def log_message(self, *a):
        pass

    def out(self, body, ctype='application/json'):
        body = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(200)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path == '/gradio_api/upload':  # 사진을 먼저 올려요(Qwen·WeShop)
            lf['uploads'].append(self.rfile.read(int(self.headers['Content-Length'])))
            return self.out([f'/tmp/up{len(lf["uploads"])}'])
        lf['calls'].append((self.path, json.loads(self.rfile.read(int(self.headers['Content-Length']))), self.headers.get('Authorization')))
        self.out({'event_id': 'e1'})

    def do_GET(self):
        if self.path == '/file=out.webp':
            return self.out(IMG, 'image/webp')
        url = lf['url'] or f'http://127.0.0.1:{HF}/file=out.webp'
        data = json.dumps([{'url': url}, None, None]) if lf['event'] == 'complete' else '"You have exceeded your GPU quota"'
        self.out(f'event: generating\ndata: null\n\nevent: {lf["event"]}\ndata: {data}\n\n'.encode(), 'text/event-stream')


def ask(path, body=None, **h):
    req = urllib.request.Request(f'http://127.0.0.1:{APP}{path}', data=None if body is None else json.dumps(body).encode(),
                                 headers={'Content-Type': 'application/json', **{k.replace('_', '-'): v for k, v in h.items()}})
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        raw = e.read()
        return e.code, json.loads(raw) if raw.startswith(b'{') else {}


def test():
    pic = 'data:image/png;base64,AAAA'
    g = {'src': 'mens_wardrobe/tops/blue_shirt.webp'}
    c = ask('/api/tryon/config')[1]
    assert c['provider'] == 'wearfits' and c['credits'] == {'avatar': 1, 'fit': 1} and 'fake-key' not in json.dumps(c)
    assert ask('/tryon.env')[0] == ask('/wearfits.py')[0] == 404
    with urllib.request.urlopen(f'http://127.0.0.1:{APP}/', timeout=10) as r:
        assert r.headers['Cache-Control'] == 'no-cache'
    # 과금 요청이 나가면 안 되는 경우
    ok = {'face': pic, 'body': pic, 'consent': True}
    assert ask('/api/avatar', {**ok, 'consent': False})[0] == 400
    assert ask('/api/avatar', {**ok, 'face': ''})[0] == 400
    assert ask('/api/avatar', ok, Content_Type='text/plain')[0] == 403
    assert ask('/api/avatar', ok, Host='evil.test')[0] == 403
    for bad in ({'twin': 'x', 'garments': {'top': g}}, {'twin': TWIN, 'garments': {}}, {'twin': TWIN, 'garments': {'hat': g}},
                {'twin': TWIN, 'garments': {'top': g, 'outer': g}}, {'twin': TWIN, 'garments': {'top': {'src': '../tryon.env'}}}, []):
        assert ask('/api/tryon', bad)[0] == 400, bad
    assert not seen
    # 아바타
    s, r = ask('/api/avatar', ok)
    assert s == 200 and r['job'] == JOB + '1'
    path, body, key = seen.pop()
    assert (path, key) == ('/api/v1/digital-twin', 'fake-key') and body == {'faceImage': pic, 'bodyPhotoUrl': pic, 'poseId': 'standing_arms_down'}
    assert ask('/api/job/' + r['job'])[1]['status'] == 'working'
    d = ask('/api/job/' + r['job'])[1]
    assert d['status'] == 'completed' and d['twin'] == TWIN and d['image'].startswith('data:image/webp;base64,')
    assert ask('/api/avatar/' + TWIN)[1]['valid'] is True
    # 피팅: 한 요청에 여러 벌, 아우터는 상의 칸, 신발만이면 단일 상품
    ask('/api/tryon', {'twin': TWIN, 'garments': {'top': g, 'bottom': g, 'shoes': g}})
    assert {k for k in seen.pop()[1]} == {'digitalTwinId', 'topGarment', 'bottomGarment', 'shoes'}
    ask('/api/tryon', {'twin': TWIN, 'garments': {'outer': g}})
    assert 'topGarment' in seen.pop()[1]
    ask('/api/tryon', {'twin': TWIN, 'garments': {'shoes': g}})
    assert seen.pop()[1]['productCategory'] == 'shoe'
    # 오류: 자동 재시도 없음
    for code, name, word in ((401, '', '권한'), (402, '', '크레딧이 부족'), (429, 'DAILY_QUOTA_EXCEEDED', '오늘'), (503, '', '알 수 없어요')):
        mode.update(post=code, code=name)
        s, r = ask('/api/tryon', {'twin': TWIN, 'garments': {'top': g}})
        assert s == 502 and word in r['error'] and len(seen) == 1, r
        assert ('과금되지 않아요' in r['error']) == (code < 500)
        seen.clear()
    mode.update(post=201)
    assert ask('/api/job/' + JOB + '3')[1]['status'] == 'failed'
    assert ask('/api/job/' + JOB + '9')[0] == 404
    assert ask('/api/job/../x')[0] == 400
    # 다른 주소로 키가 새지 않아요
    for u in ('http://evil.test/a', 'file:///c:/x'):
        try:
            wearfits.download(u)
            assert False
        except RuntimeError as e:
            assert '안전하지' in str(e)
    os.environ['WEARFITS_BASE'] = 'https://evil.test'
    try:
        wearfits.base()
        assert False
    except RuntimeError:
        pass
    # 엔진은 설정으로만 바뀌고, 기본은 기존 Gemini
    os.environ['TRYON_ENGINE'] = 'gemini'
    assert server.config()['provider'] == 'gemini' and server.config()['ready'] is False
    assert ask('/api/avatar', ok)[0] == 404 and ask('/api/job/' + JOB + '1')[0] == 503
    os.environ['TRYON_ENGINE'] = 'wearfits'
    # Gemini 경로도 그대로: 요청이 기존 함수로 전달돼요
    os.environ.update(TRYON_ENGINE='gemini', GEMINI_API_KEY='fake')
    real, server.gemini_edit = server.gemini_edit, lambda p, gg, prompt, cfg: ('image/png', 'BBBB')
    s, r = ask('/api/tryon', {'person': pic, 'mode': 'replace', 'garment': {**g, 'slot': 'top', 'name': 'x'}})
    server.gemini_edit = real
    assert s == 200 and r['image'] == 'data:image/png;base64,BBBB' and not seen
    # 무료 엔진(Leffa): 키 없이 준비되고, 동의·지원하는 옷일 때만 한 번 보내요
    os.environ['TRYON_ENGINE'] = 'leffa'
    c = ask('/api/tryon/config')[1]
    assert c['provider'] == 'leffa' and c['ready'] and c['slots'] == ['top', 'outer', 'bottom']
    req = {'person': pic, 'mode': 'replace', 'consent': True, 'garment': {**g, 'slot': 'top', 'name': 'x'}}
    assert ask('/api/tryon', {**req, 'consent': False})[0] == 400
    assert ask('/api/tryon', {**req, 'garment': {**g, 'slot': 'shoes'}})[0] == 400 and not lf['calls']
    s, r = ask('/api/tryon', req)
    assert s == 200 and r['image'].startswith('data:image/webp;base64,') and len(lf['calls']) == 1, r
    path, body, tok = lf['calls'].pop()
    assert path == '/gradio_api/call/leffa_predict_vt' and tok is None and body['data'][0]['url'] == pic
    assert body['data'][6:8] == ['viton_hd', 'upper_body']
    os.environ['HF_TOKEN'] = 'hf_fake'
    ask('/api/tryon', {**req, 'garment': {**g, 'slot': 'bottom'}})
    path, body, tok = lf['calls'].pop()
    assert body['data'][6:8] == ['dress_code', 'lower_body'] and tok == 'Bearer hf_fake'
    lf['event'] = 'error'
    s, r = ask('/api/tryon', req)
    assert s == 502 and '오늘' in r['error'] and len(lf['calls']) == 1  # 자동 재시도 없음
    lf.update(event='complete', url='http://evil.test/x.webp')
    s, r = ask('/api/tryon', req)
    assert s == 502 and '주소' in r['error'] and 'hf_fake' not in json.dumps(r)
    # 무료 AI(Qwen): 모든 종류의 옷, 동의해야 보내고, 프롬프트·사람·옷 순서로 한 번만 보내요
    lf.update(event='complete', url=''); lf['calls'].clear(); os.environ['HF_TOKEN'] = ''
    os.environ['TRYON_ENGINE'] = 'qwen'
    c = ask('/api/tryon/config')[1]
    assert c['provider'] == 'qwen' and c['ready'] and c['slots'] is None
    shoe = {**req, 'mode': 'replace', 'garment': {**g, 'slot': 'shoes', 'name': '블랙 더비'}}
    assert ask('/api/tryon', {**shoe, 'consent': False})[0] == 400 and not lf['calls']
    s, r = ask('/api/tryon', shoe)
    assert s == 200 and r['image'].startswith('data:image/webp;base64,') and len(lf['calls']) == 1, r
    path, body, tok = lf['calls'].pop()
    assert path == '/gradio_api/call/infer' and [x['image']['path'] for x in body['data'][0]] == ['/tmp/up1', '/tmp/up2'] and len(lf['uploads']) == 2
    assert base64.b64decode(pic.split(',')[1]) in lf['uploads'][0] and 'data:' not in json.dumps(body)
    assert 'shoes' in body['data'][1] and '블랙 더비' in body['data'][1] and body['data'][5] == 4 and body['data'][8] is False
    # 결과 크기는 사람 사진 비율(약 100만 화소)로 고정해요
    import qwen_edit
    assert qwen_edit.out_size((512, 768)) == (1248, 832) and qwen_edit.out_size(None) == (256, 256)
    s, r = ask('/api/tryon', {**shoe, 'size': {'w': 512, 'h': 768}})
    assert s == 200 and lf['calls'].pop()[1]['data'][6:8] == [1248, 832]
    s, r = ask('/api/tryon', {**shoe, 'size': {'w': '9', 'h': 1}})  # 잘못된 크기는 무시하고 자동으로
    assert s == 200 and lf['calls'].pop()[1]['data'][6:8] == [256, 256]
    # 상세 사진: 앞 2장만, data: 형식만 보내고 프롬프트에 알려요
    n = len(lf['uploads'])
    s, r = ask('/api/tryon', {**shoe, 'garment': {**shoe['garment'], 'more': [pic, pic, pic, 'file:///etc/passwd']}})
    body = lf['calls'].pop()[1]
    assert s == 200 and len(body['data'][0]) == 4 and len(lf['uploads']) - n == 4 and 'other angles' in body['data'][1]
    s, r = ask('/api/tryon', {**shoe, 'garment': {**shoe['garment'], 'more': ['nope', 5]}})
    body = lf['calls'].pop()[1]
    assert s == 200 and len(body['data'][0]) == 2 and 'other angles' not in body['data'][1]
    # 360° 돌려보기: 정해진 각도만, 동의해야 보내고, 한 번에 한 각도만 보내요
    os.environ['ANGLES_BASE'] = f'http://127.0.0.1:{HF}'
    turn = {'image': pic, 'deg': 45, 'consent': True, 'size': {'w': 512, 'h': 768}}
    for bad in ({**turn, 'deg': 30}, {**turn, 'deg': '45'}, {**turn, 'deg': True}, {**turn, 'consent': False}, {**turn, 'image': 'file:///x'}):
        assert ask('/api/angles', bad)[0] == 400 and not lf['calls'], bad
    assert ask('/api/angles', turn, Host='evil.test')[0] == 403 and not lf['calls']
    s, r = ask('/api/angles', turn)
    path, body, tok = lf['calls'].pop()
    assert s == 200 and r['image'].startswith('data:image/webp;base64,') and path == '/gradio_api/call/infer_and_show_video_button'
    assert body['data'][1] == 45 and body['data'][8] == 4 and body['data'][9:11] == [1248, 832] and 'path' in body['data'][0]
    with urllib.request.urlopen(f'http://127.0.0.1:{APP}/turntable.js', timeout=10) as r:
        assert r.status == 200 and b'mount' in r.read()
    lf['event'] = 'error'
    s, r = ask('/api/tryon', shoe)
    assert s == 502 and len(lf['calls']) == 1  # 자동 재시도 없음
    lf['calls'].clear(); lf['event'] = 'complete'
    # 무료 예비(WeShop): 상하의만, 동의해야 보내고, 옷·사람 순서로 한 번만 보내요
    os.environ['TRYON_ENGINE'] = 'weshop'
    c = ask('/api/tryon/config')[1]
    assert c['provider'] == 'weshop' and c['ready'] and c['slots'] == ['top', 'outer', 'bottom']
    assert ask('/api/tryon', {**req, 'consent': False})[0] == 400 and not lf['calls']
    assert ask('/api/tryon', shoe)[0] == 400 and not lf['calls']  # 신발은 보내지 않아요
    s, r = ask('/api/tryon', req)
    assert s == 200 and r['image'].startswith('data:image/webp;base64,') and len(lf['calls']) == 1, r
    path, body, tok = lf['calls'].pop()
    assert path == '/gradio_api/call/generate_image' and len(body['data']) == 2 and base64.b64decode(pic.split(',')[1]) in lf['uploads'][-1] and 'data:' not in json.dumps(body)
    lf['event'] = 'error'
    s, r = ask('/api/tryon', req)
    assert s == 502 and 'WeShop' in r['error'] and len(lf['calls']) == 1  # 자동 재시도 없음
    lf['calls'].clear(); lf['event'] = 'complete'
    print('ok')


if __name__ == '__main__':
    threading.Thread(target=ThreadingHTTPServer(('127.0.0.1', FAKE), Fake).serve_forever, daemon=True).start()
    threading.Thread(target=ThreadingHTTPServer(('127.0.0.1', HF), FakeLeffa).serve_forever, daemon=True).start()
    app = ThreadingHTTPServer(('127.0.0.1', APP), server.Handler)
    if '--serve' in sys.argv:
        print(f'http://127.0.0.1:{APP} (가짜 WEARFITS)', flush=True)
        app.serve_forever()
    threading.Thread(target=app.serve_forever, daemon=True).start()
    test()

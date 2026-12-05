"""MY STYLIST 로컬 서버 — 정적 파일 + AI 가상 피팅 중계(API 키는 서버에만 둬요).

실행:  py server.py            (http://127.0.0.1:8770)
설정:  같은 폴더의 tryon.env 또는 환경변수
  GEMINI_API_KEY=...                  # 필수. Google AI Studio에서 발급
  TRYON_MODEL=gemini-2.5-flash-image  # 선택. 이미지 편집이 되는 Gemini 모델 이름
  TRYON_ENGINE=gemini                 # gemini(기본), wearfits, leffa(무료·상하의), qwen(무료 AI·모든 옷), weshop(무료 예비·상하의). 자동으로 바뀌지 않아요
  WEARFITS_API_KEY=...                # TRYON_ENGINE=wearfits일 때 필수

표준 라이브러리만 써요(추가 설치 없음).
"""
import base64, json, os, re, sys, time, urllib.error, urllib.request
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import shop_search
import wearfits
import leffa
import qwen_edit
import weshop

ROOT = Path(__file__).resolve().parent
PORT = int(os.environ.get('PORT', '8770'))
MAX_BODY = 25 * 1024 * 1024
SRC_OK = re.compile(r'^mens_wardrobe/[a-z_]+/[a-z0-9_]+\.webp$')  # index.html의 SRC_OK와 같아요
DATA_OK = re.compile(r'^data:(image/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$')
SLOT_KO = {'outer': '아우터', 'top': '상의', 'bottom': '하의', 'shoes': '신발', 'socks': '양말',
           'bag': '가방', 'hat': '모자', 'acc': '액세서리', 'etc': '소품'}
SLOT_EN = {'outer': 'outerwear (coat or jacket)', 'top': 'top', 'bottom': 'bottoms (pants or shorts)', 'shoes': 'shoes',
           'socks': 'socks', 'bag': 'bag', 'hat': 'hat', 'acc': 'accessory', 'etc': 'accessory'}


def load_env():
    f = ROOT / 'tryon.env'
    if f.exists():
        for line in f.read_text(encoding='utf-8').splitlines():
            line = line.strip()
            if line and not line.startswith('#') and '=' in line:
                k, v = line.split('=', 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"\''))


def config():
    if os.environ.get('TRYON_ENGINE', 'gemini') == 'qwen':  # 무료 AI(모든 종류의 옷), 키가 없어도 돼요
        return {'ready': True, 'provider': 'qwen', 'model': 'Qwen-Image-Edit (Hugging Face 무료)', 'slots': None, 'missing': []}
    if os.environ.get('TRYON_ENGINE', 'gemini') == 'weshop':  # 무료 예비 서버, 키가 없어도 돼요
        return {'ready': True, 'provider': 'weshop', 'model': 'WeShopAI Try-On (Hugging Face 무료)', 'slots': weshop.SLOTS, 'missing': []}
    if os.environ.get('TRYON_ENGINE', 'gemini') == 'leffa':  # 무료 공개 서버라 키가 없어도 돼요
        return {'ready': True, 'provider': 'leffa', 'model': 'Leffa (Hugging Face 무료)', 'slots': leffa.SLOTS, 'missing': []}
    if os.environ.get('TRYON_ENGINE', 'gemini') == 'wearfits':
        ok = bool(os.environ.get('WEARFITS_API_KEY'))
        return {'ready': ok, 'provider': 'wearfits', 'model': 'digital-twin', 'credits': wearfits.CREDITS,
                'missing': [] if ok else ['WEARFITS_API_KEY']}
    key = os.environ.get('GEMINI_API_KEY', '')
    return {'ready': bool(key), 'provider': 'gemini', 'model': os.environ.get('TRYON_MODEL', 'gemini-2.5-flash-image'),
            'missing': [] if key else ['GEMINI_API_KEY']}


def prompt_for(slot, name, mode, wearing):
    what = SLOT_EN.get(slot, 'item')
    keep = ('The person is also wearing: ' + ', '.join(wearing) + '. Keep every one of those exactly as they are. ') if wearing else ''
    if mode == 'layer':  # 아우터: 안의 상의를 남긴 채 위에 걸쳐요
        action = (f'Put the {what} shown in image 2 ("{name}") ON TOP of the current outfit. Do not remove or change the top '
                  'underneath; it should stay naturally visible at the neckline and front opening.')
    elif mode == 'add':  # 소품: 추가만
        action = f'Add the {what} shown in image 2 ("{name}") to the person, worn naturally. Do not change any clothing.'
    else:  # 같은 종류 교체
        action = f'Replace ONLY the {what} the person is currently wearing with the {what} shown in image 2 ("{name}").'
    return ('Image 1 is a full-body photo of a real person. Image 2 is a product photo of a single fashion item. '
            f'{action} {keep}'
            'Strictly preserve the same person: identical face, hairstyle, skin tone, body shape, height, limb proportions, pose, '
            'hands, background, lighting and camera framing. Keep the whole body in frame from the top of the head to the feet; do not crop, zoom or re-frame. '
            'Do not generate a different person. '
            'Reproduce the item faithfully: same color, pattern, material, length and design details; fit it to this body with '
            'natural folds that follow the pose. Photorealistic. Return only the edited image.')


def gemini_edit(person, garment, prompt, cfg):
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{cfg['model']}:generateContent"
    body = {'contents': [{'parts': [
        {'text': prompt},
        {'inline_data': {'mime_type': person[0], 'data': person[1]}},
        {'inline_data': {'mime_type': garment[0], 'data': garment[1]}},
    ]}], 'generationConfig': {'responseModalities': ['IMAGE']}}
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method='POST',
                                 headers={'Content-Type': 'application/json', 'x-goog-api-key': os.environ['GEMINI_API_KEY']})
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            res = json.loads(r.read())
    except urllib.error.HTTPError as e:
        detail = e.read().decode('utf-8', 'replace')
        if e.code == 429 and 'free_tier' in detail and 'limit: 0' in detail:
            raise RuntimeError('이 키의 무료 등급에서는 이미지 생성을 쓸 수 없어요(한도 0). Google AI Studio에서 결제를 설정한 뒤 다시 시도해 주세요.')
        if e.code == 429:
            raise RuntimeError('AI 사용 한도를 넘었어요. 잠시 뒤 다시 시도해 주세요.')
        detail = detail[:400]
        raise RuntimeError(f'AI 서비스 오류 {e.code}: {detail}')
    except urllib.error.URLError as e:
        raise RuntimeError(f'AI 서비스에 연결하지 못했어요: {e.reason}')
    for cand in res.get('candidates', []):
        for part in cand.get('content', {}).get('parts', []):
            d = part.get('inline_data') or part.get('inlineData')
            if d and d.get('data'):
                return d.get('mime_type') or d.get('mimeType') or 'image/png', d['data']
    reason = (res.get('candidates') or [{}])[0].get('finishReason') or res.get('promptFeedback', {}).get('blockReason') or '이미지 없음'
    raise RuntimeError(f'AI가 이미지를 만들지 않았어요({reason})')


def parse_size(req):
    """브라우저가 알려 준 사진 크기(w, h). 이상한 값이면 None(서버가 자동으로 정해요)."""
    sz = req.get('size') or {}
    ok = isinstance(sz, dict) and all(type(sz.get(k)) is int and 64 <= sz[k] <= 8000 for k in 'wh')
    return (sz['w'], sz['h']) if ok else None


def garment_image(g):
    src = g.get('src') or ''
    if SRC_OK.match(src):  # 상품 이미지는 클라이언트가 보낸 바이트가 아니라 서버 폴더에서 직접 읽어요
        p = ROOT / src
        if p.is_file():
            return 'image/webp', base64.b64encode(p.read_bytes()).decode()
    m = DATA_OK.match(g.get('data') or '')  # 사용자가 직접 올린 옷 사진
    if m:
        return m.group(1), m.group(2)
    raise ValueError('옷 이미지가 없거나 허용되지 않는 경로예요')


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def end_headers(self):
        p = self.path.split('?', 1)[0]
        if p in ('/', '/index.html', '/shop.js', '/three_fit.js', '/turntable.js') or p.startswith('/mens_wardrobe/'):  # 예전 화면·옛 상품 사진이 캐시에서 열리지 않게(바뀌지 않았으면 304로 가볍게)
            self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write('%s %s\n' % (self.address_string(), fmt % args))

    def send_json(self, code, obj):
        b = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(b)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(b)

    def local(self):  # 다른 사이트가 이 주소로 우회해 사진을 읽거나 크레딧을 쓰지 못하게
        return self.headers.get('Host') in (f'127.0.0.1:{PORT}', f'localhost:{PORT}')

    def wearfits_get(self, path):
        kind, _, x = path[len('/api/'):].partition('/')
        fn, ok = (wearfits.job, wearfits.JOB_OK) if kind == 'job' else (wearfits.avatar, wearfits.TWIN_OK)
        if not self.local():
            return self.send_json(403, {'error': '허용되지 않는 주소예요'})
        cfg = config()
        if cfg['provider'] != 'wearfits' or not cfg['ready']:
            return self.send_json(503, {'error': 'WEARFITS가 설정되지 않았어요'})
        if not ok.match(x):
            return self.send_json(400, {'error': '번호가 올바르지 않아요'})
        try:
            self.send_json(200, fn(x))
        except LookupError as e:
            self.send_json(404, {'error': str(e)})
        except Exception as e:
            self.send_json(502, {'error': str(e)})

    def wearfits_post(self, req):
        if self.path == '/api/avatar':
            if req.get('consent') is not True:
                raise ValueError('사진 전송에 동의해 주세요')
            if not DATA_OK.match(req.get('face') or '') or not DATA_OK.match(req.get('body') or ''):
                raise ValueError('얼굴 사진과 전신 사진을 모두 등록해 주세요')
            return wearfits.create_avatar(req['face'], req['body'])
        twin, gs = req.get('twin'), req.get('garments')
        if not isinstance(twin, str) or not wearfits.TWIN_OK.match(twin):
            raise ValueError('아바타를 먼저 만들어 주세요')
        if not isinstance(gs, dict):
            raise ValueError('옷을 골라 주세요')
        imgs = {k: 'data:%s;base64,%s' % garment_image(g) for k, g in gs.items() if isinstance(g, dict)}
        return wearfits.fit(twin, imgs)

    def angles_post(self):
        """360° 돌려보기: 피팅 결과 사진 한 장을 한 각도로만 다시 그려요(무료 Space, 버튼을 눌렀을 때만)."""
        if not self.local() or self.headers.get_content_type() != 'application/json':
            return self.send_json(403, {'error': '허용되지 않는 요청이에요'})
        n = int(self.headers.get('Content-Length') or 0)
        if n <= 0 or n > MAX_BODY:
            return self.send_json(413, {'error': '요청이 너무 커요'})
        try:
            req = json.loads(self.rfile.read(n))
            if not isinstance(req, dict):
                raise ValueError('요청 형식이 올바르지 않아요')
            pm = DATA_OK.match(req.get('image') or '')
            if not pm:
                raise ValueError('사진 형식이 올바르지 않아요')
            deg = req.get('deg')
            if type(deg) is not int or deg not in qwen_edit.ANGLES:
                raise ValueError('각도는 -90, -45, 45, 90 중 하나예요')
            if req.get('consent') is not True:
                raise ValueError('사진 전송에 동의해 주세요')
            mime, data = qwen_edit.rotate((pm.group(1), pm.group(2)), deg, size=parse_size(req))
        except ValueError as e:
            return self.send_json(400, {'error': str(e)})
        except RuntimeError as e:
            tlog('angles', '실패', e)
            return self.send_json(502, {'error': str(e)})
        except Exception as e:
            tlog('angles', '서버 오류', repr(e))
            return self.send_json(500, {'error': f'서버 오류: {e}'})
        tlog('angles', '성공', deg)
        self.send_json(200, {'image': f'data:{mime};base64,{data}'})

    def shop_post(self):
        if not self.local() or self.headers.get_content_type() != 'application/json':
            return self.send_json(403, {'error': '허용되지 않는 요청이에요'})
        n = int(self.headers.get('Content-Length') or 0)
        if n <= 0 or n > MAX_BODY:
            return self.send_json(413, {'error': '요청이 너무 커요'})
        try:
            req = json.loads(self.rfile.read(n))
            if not isinstance(req, dict):
                raise ValueError('요청 형식이 올바르지 않아요')
            self.send_json(200, shop_search.handle(req, DATA_OK))
        except LookupError as e:
            self.send_json(503, {'error': str(e)})
        except ValueError as e:
            self.send_json(400, {'error': str(e)})
        except Exception as e:
            self.send_json(502, {'error': str(e)})

    def do_GET(self):
        path = self.path.split('?', 1)[0]
        if path.startswith(('/api/job/', '/api/avatar/')):
            return self.wearfits_get(path)
        if path == '/api/tryon/config':
            return self.send_json(200, config())
        if path == '/api/shop/config':
            return self.send_json(200, shop_search.config()) if self.local() else self.send_json(403, {'error': '허용되지 않는 주소예요'})
        if path in ('/fit_guard.js','/vendor/pose/vision_bundle.mjs','/vendor/pose/lite.task',
                    '/vendor/pose/wasm/vision_wasm_internal.js','/vendor/pose/wasm/vision_wasm_internal.wasm') and self.local():
            return super().do_GET()
        if re.fullmatch(r'/model_views/[0-4]\.jpg', path) and self.local():
            return super().do_GET()
        if path in ('/', '/index.html', '/shop.js', '/three_fit.js', '/turntable.js', '/vendor/three.module.min.js') or SRC_OK.match(path.lstrip('/')):
            return super().do_GET()
        self.send_error(404)

    def do_HEAD(self):
        self.do_GET()

    def do_POST(self):
        if self.path in ('/api/angles','/api/spin-video'):
            return self.send_json(410, {'error':'외부 회전 생성은 꺼져 있어요. 새로고침해 주세요.'})
        if self.path == '/api/stylist':
            if not self.local() or self.headers.get('X-Stylist')!='1' or self.headers.get_content_type()!='application/json' or self.headers.get('Origin') != 'http://'+self.headers.get('Host',''):
                return self.send_json(403, {'error':'로컬 앱에서 요청해 주세요.'})
            try:
                import stylist_ai
                size=int(self.headers.get('Content-Length','0'))
                if not 0<size<=512000:
                    raise ValueError('요청 크기를 확인해 주세요.')
                payload=json.loads(self.rfile.read(size))
                if not isinstance(payload,dict):
                    raise ValueError('요청 형식을 확인해 주세요.')
                return self.send_json(200,stylist_ai.suggest(payload))
            except (LookupError,ValueError) as e:
                return self.send_json(400,{'error':str(e)[:160]})
            except Exception:
                return self.send_json(502,{'error':'Gemini 연결을 확인해 주세요. google-genai 설치, 모델 설정 및 사용량을 확인해 주세요.'})
        if self.path == '/api/codex-fit':
            import codex_fit
            return codex_fit.handle(self, MAX_BODY)
        if self.path == '/api/shop/analyze':
            return self.shop_post()
        cfg = config()
        if self.path != '/api/tryon' and not (self.path == '/api/avatar' and cfg['provider'] == 'wearfits'):
            return self.send_error(404)
        if not self.local() or self.headers.get_content_type() != 'application/json':
            return self.send_json(403, {'error': '허용되지 않는 요청이에요'})
        if not cfg['ready']:
            return self.send_json(503, {'error': 'AI 가상 피팅이 설정되지 않았어요', 'missing': cfg['missing']})
        n = int(self.headers.get('Content-Length') or 0)
        if n <= 0 or n > MAX_BODY:
            return self.send_json(413, {'error': '요청이 너무 커요'})
        try:
            req = json.loads(self.rfile.read(n))
            if not isinstance(req, dict):
                raise ValueError('요청 형식이 올바르지 않아요')
            if cfg['provider'] == 'wearfits':
                return self.send_json(200, self.wearfits_post(req))
            pm = DATA_OK.match(req.get('person') or '')
            if not pm:
                raise ValueError('전신 사진 형식이 올바르지 않아요')
            g = req.get('garment') or {}
            slot = g.get('slot') if g.get('slot') in SLOT_KO else 'etc'
            mode = req.get('mode') if req.get('mode') in ('replace', 'layer', 'add') else 'replace'
            wearing = [str(x)[:60] for x in (req.get('wearing') or [])][:10]
            prompt = prompt_for(slot, str(g.get('name', ''))[:60], mode, wearing)
            if cfg['provider'] in ('leffa', 'qwen', 'weshop') and req.get('consent') is not True:
                raise ValueError('사진 전송에 동의해 주세요')
            if cfg['provider'] == 'qwen':
                size = parse_size(req)
                more = [(m.group(1), m.group(2)) for m in (DATA_OK.match(x) for x in (g.get('more') or [])[:2] if isinstance(x, str)) if m]
                if more:  # 구입한 사이트의 상세 사진(다른 각도·디테일)
                    prompt += (f' Images 3{"-4" if len(more) > 1 else ""} show the same item from other angles and close-up details; '
                               'use them only to reproduce its exact details (logo, buttons, stitching, fabric texture, back side). Do not add them as separate items.')
                mime, data = qwen_edit.tryon((pm.group(1), pm.group(2)), garment_image(g), prompt, size=size, more=more)
            elif cfg['provider'] == 'weshop':
                if slot not in weshop.SLOTS:
                    raise ValueError('WeShop 무료 서버는 상의·아우터·하의만 입혀요')
                mime, data = weshop.tryon((pm.group(1), pm.group(2)), garment_image(g))
            elif cfg['provider'] == 'leffa':
                mime, data = leffa.tryon((pm.group(1), pm.group(2)), garment_image(g), slot)
            else:
                mime, data = gemini_edit((pm.group(1), pm.group(2)), garment_image(g), prompt, cfg)
        except ValueError as e:
            return self.send_json(400, {'error': str(e)})
        except RuntimeError as e:
            tlog(cfg['provider'], '실패', e)
            return self.send_json(502, {'error': str(e)})
        except Exception as e:  # 예상 못 한 오류도 화면에 안내되게
            tlog(cfg['provider'], '서버 오류', repr(e))
            return self.send_json(500, {'error': f'서버 오류: {e}'})
        tlog(cfg['provider'], '성공', slot)
        self.send_json(200, {'image': f'data:{mime};base64,{data}', 'model': cfg['model']})



def tlog(*parts):
    """AI 피팅 결과를 logs/tryon.log에 한 줄씩 남겨요(사진·키는 남기지 않아요)."""
    try:
        os.makedirs(os.path.join(ROOT, 'logs'), exist_ok=True)
        with open(os.path.join(ROOT, 'logs', 'tryon.log'), 'a', encoding='utf-8') as f:
            f.write(time.strftime('%Y-%m-%d %H:%M:%S ') + ' '.join(str(x)[:300] for x in parts) + '\n')
    except OSError:
        pass


if __name__ == '__main__':
    load_env()
    c = config()
    print(f"MY STYLIST → http://127.0.0.1:{PORT}  (AI 피팅: {'사용 가능 · ' + c['provider'] + ' · ' + c['model'] if c['ready'] else '미설정 — tryon.env에 ' + ', '.join(c['missing']) + ' 필요'})")
    ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()

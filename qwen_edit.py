"""무료 AI 가상 피팅 — Qwen-Image-Edit-2511 (Hugging Face 공개 Space, 무료 ZeroGPU).

사람 사진(1번)과 옷 사진(2번)을 함께 보내면, 그 사람에게 그 옷을 입힌 사진을 새로 그려 줘요.
상의·아우터·하의·신발·가방·액세서리 등 종류 제한이 없어요. 프롬프트는 Gemini와 같은 것을 써요.
사용자가 버튼을 눌렀을 때 옷 한 벌마다 한 번만 보내고, 자동으로 다시 보내지 않아요.
보낸 사진은 Space 서버에 임시로 저장돼요. 무료 GPU는 하루 사용량이 있어요(HF_TOKEN을 넣으면 늘어요, 선택).
기본 Space: LPX55/Qwen-Image-Edit-2511-Turbo-Lightning (4단계, /infer, 사진 목록). QWEN_BASE로 바꿀 때는 같은 /infer 형식이어야 해요.
다른 Space를 쓰려면 tryon.env에 QWEN_BASE=https://....hf.space 를 넣어요.
표준 라이브러리만 써요. 호출 방식은 2026-12-04 /gradio_api/info로 확인했어요.
"""
import base64, json, os, time, urllib.error, urllib.request, uuid

from leffa import OPEN, auth, image  # 리디렉트 차단·토큰 헤더·이미지 형식은 Leffa와 같아요

API = '/gradio_api/call/infer'
MAX_RESULT = 15 * 1024 * 1024
NEG = 'different person, changed face, distorted body, extra limbs, deformed hands, blurry, low quality, text, watermark'


def base():
    # 2026-12-04 가짜 사진 시험: akhaliq 2509·linoyts 2511-Fast는 실패, 공식 2511은 GPU 시간 초과, LPX55만 성공했어요
    return os.environ.get('QWEN_BASE', 'https://lpx55-qwen-image-edit-2511-turbo-lightning.hf.space').rstrip('/')


def _fail(msg=''):
    m = msg.lower()
    if 'quota' in m or 'exceeded' in m or 'gpu' in m and 'limit' in m:
        return RuntimeError('무료 AI 서버의 오늘 사용량을 다 썼어요. 내일 다시 시도하거나 tryon.env에 HF_TOKEN을 넣어 주세요.')
    return RuntimeError('무료 AI 서버가 이미지를 만들지 못했어요. 서버가 붐빌 수 있으니 잠시 뒤 다시 시도해 주세요.')


def _raise(host, fail, raw=''):
    """실제 서버 메시지를 logs/tryon_error.log에 남기고 화면 문구에도 붙여요(사진·토큰은 남기지 않아요)."""
    raw = (raw or '').strip().strip('"')[:300]
    try:
        d = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'logs')
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, 'tryon_error.log'), 'a', encoding='utf-8') as f:
            f.write(f"{time.strftime('%Y-%m-%d %H:%M:%S')} {host} {raw or '(내용 없음)'}\n")
    except OSError:
        pass
    e = fail(raw)
    if raw and raw != 'null':
        e.args = (f'{e} (서버 메시지: {raw[:150]})',)
    raise e


def out_size(size):
    """사람 사진 비율 그대로 약 100만 화소(16의 배수). 크기를 안 주면 마지막 사진(정사각 옷)을 따라가 사람을 다시 그려 버려요."""
    if not size:
        return 256, 256  # 256x256 = Space가 자동으로 정해요
    w, h = size
    k = (1024 * 1024 / (w * h)) ** .5
    f = lambda v: max(256, min(2048, round(v * k / 16) * 16))
    return f(h), f(w)


ANGLES = (-90, -45, 45, 90)  # 카메라를 왼쪽(+)·오른쪽(-)으로 돌린 각도. Space가 45° 단위로만 받아요
ANGLE_API = '/gradio_api/call/infer_and_show_video_button'


def angles_base():
    # linoyts/Qwen-Image-Edit-Angles (무료 ZeroGPU, 4단계). 2026-12-04 /gradio_api/info와 app.py로 형식 확인
    return os.environ.get('ANGLES_BASE', 'https://linoyts-qwen-image-edit-angles.hf.space').rstrip('/')


def rotate(img, deg, size=None, seed=42):
    """피팅 결과 사진을 deg만큼 카메라를 돌려 본 모습으로 다시 그려요. (mime, base64)로 돌려줘요."""
    if deg not in ANGLES:
        raise ValueError('각도는 -90, -45, 45, 90 중 하나예요')
    h, w = out_size(size) if size else (1024, 1024)
    # 순서: 사진, 회전, 앞으로, 기울기, 광각, 시드, 랜덤 시드, guidance, 단계, 높이, 너비, 이전 결과
    return call(angles_base(), ANGLE_API, [image(*img), deg, 0, 0, False, seed, False, 1.0, 4, h, w, None])


def tryon(person, garment, prompt, seed=42, size=None, more=()):
    """person·garment: (mime, base64). 결과도 (mime, base64)로 돌려줘요."""
    # /infer: 사진 목록(사람, 옷), 프롬프트, 시드, 랜덤 시드, true_cfg, 단계(4 = Fast), 높이·너비(256 = 자동), 프롬프트 다시쓰기(끔: 토큰 크레딧을 써요)
    pics = [{'image': image(*p), 'caption': None} for p in (person, garment, *more)]  # 3·4번: 같은 옷의 상세 사진
    h, w = out_size(size)
    return call(base(), API, [pics, prompt, seed, False, 1.0, 4, h, w, False, 1])  # 마지막: 이미지 1장


def _uploaded(host, v):
    """data: 주소로 된 사진을 Space의 /gradio_api/upload에 먼저 올리고 path로 바꿔요(Gallery 입력은 data: 주소를 거절해요)."""
    if isinstance(v, list):
        return [_uploaded(host, x) for x in v]
    if isinstance(v, dict) and str(v.get('url', '')).startswith('data:'):
        head, b64 = v['url'].split(',', 1)
        mime = head[5:].split(';')[0]
        bd = uuid.uuid4().hex
        body = (f'--{bd}\r\nContent-Disposition: form-data; name="files"; filename="photo.{mime.split("/")[-1]}"\r\n'
                f'Content-Type: {mime}\r\n\r\n').encode() + base64.b64decode(b64) + f'\r\n--{bd}--\r\n'.encode()
        with OPEN(urllib.request.Request(host + '/gradio_api/upload', body,
                                         {'Content-Type': f'multipart/form-data; boundary={bd}', **auth()}), timeout=60) as r:
            path = json.loads(r.read())[0]
        return {'path': path, 'meta': {'_type': 'gradio.FileData'}}
    if isinstance(v, dict):
        return {k: _uploaded(host, x) for k, x in v.items()}
    return v


def call(host, api, data, fail=_fail):
    """Gradio Space를 한 번 불러 첫 번째 결과 이미지를 (mime, base64)로 받아요. 결과는 같은 Space 주소에서만 받아요."""
    try:
        body = {'data': _uploaded(host, data)}
        with OPEN(urllib.request.Request(host + api, json.dumps(body).encode(),
                                         {'Content-Type': 'application/json', **auth()}), timeout=60) as r:
            event = json.loads(r.read())['event_id']
        out, notes = None, []  # notes: Space가 화면 알림(gr.Warning·로그)으로만 알려 주는 이유
        with OPEN(urllib.request.Request(f'{host}{api}/{event}', headers=auth()), timeout=300) as r:
            ev = ''
            for line in r:
                line = line.decode('utf-8', 'replace').strip()
                if line.startswith('event:'):
                    ev = line[6:].strip()
                elif line.startswith('data:') and ev in ('complete', 'error'):
                    out = (ev, line[5:].strip())
                    break
                elif line.startswith('data:') and ev not in ('generating', 'heartbeat') and line[5:].strip() not in ('', 'null'):
                    notes.append(f'{ev}: {line[5:].strip()}'[:200])
    except urllib.error.HTTPError as e:
        if e.code == 429:
            _raise(host, fail, f'HTTP 429 quota')
        _raise(host, lambda m: RuntimeError(f'무료 AI 서버 오류 {e.code}. 잠시 뒤 다시 시도해 주세요.'), e.read(300).decode('utf-8', 'replace'))
    except (urllib.error.URLError, TimeoutError, KeyError, ValueError) as e:
        raise RuntimeError(f'무료 AI 서버에 연결하지 못했어요: {getattr(e, "reason", e)}')
    if not out or out[0] == 'error':
        _raise(host, fail, out[1] if out else '')
    try:
        res = json.loads(out[1])[0]
        if res is None:  # Space가 경고만 띄우고 이미지를 안 준 경우(한도 등)
            _raise(host, fail, ' | '.join(notes[-2:]) or 'null result')
        if isinstance(res, list):  # 갤러리로 돌려주는 Space도 있어요
            res = res[0]
        if isinstance(res, dict) and isinstance(res.get('image'), dict):
            res = res['image']
        url = res.get('url') or ''
    except (ValueError, IndexError, AttributeError, TypeError):
        raise RuntimeError('무료 AI 서버의 응답을 읽지 못했어요')
    if not url.startswith(host + '/'):  # 결과는 같은 Space에서만 받아요
        raise RuntimeError('무료 AI 결과 주소가 올바르지 않아요')
    try:
        with OPEN(urllib.request.Request(url, headers=auth()), timeout=60) as r:
            mime = (r.headers.get_content_type() or '')
            blob = r.read(MAX_RESULT + 1)
    except (urllib.error.URLError, TimeoutError) as e:
        raise RuntimeError(f'무료 AI 결과를 받지 못했어요: {getattr(e, "reason", e)}')
    if len(blob) > MAX_RESULT or not mime.startswith('image/'):
        raise RuntimeError('무료 AI 결과가 이미지가 아니에요')
    return mime, base64.b64encode(blob).decode()

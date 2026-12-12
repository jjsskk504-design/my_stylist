"""Leffa 무료 가상 피팅 — Hugging Face 공개 Space(franciszzj/Leffa, MIT 라이선스, 무료 ZeroGPU).

사용자가 버튼을 눌렀을 때 옷 한 벌마다 한 번만 보내고, 자동으로 다시 보내지 않아요.
상의·아우터·하의만 입혀요. 보낸 사진은 Space 서버에 임시로 저장돼요.
무료 GPU는 하루 사용량이 있어요. tryon.env에 HF_TOKEN(Hugging Face 읽기 토큰)을 넣으면 사용량이 늘어요(선택).
표준 라이브러리만 써요. 호출 방식: Gradio /gradio_api/call (2026-12-04 /gradio_api/info로 확인).
"""
import base64, json, os, urllib.error, urllib.request

API = '/gradio_api/call/leffa_predict_vt'
KIND = {'top': 'upper_body', 'outer': 'upper_body', 'bottom': 'lower_body'}
SLOTS = list(KIND)
MAX_RESULT = 15 * 1024 * 1024


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a):  # 토큰이 다른 주소로 따라가지 않게
        return None


OPEN = urllib.request.build_opener(NoRedirect).open


def base():
    return os.environ.get('LEFFA_BASE', 'https://franciszzj-leffa.hf.space')


def auth():
    t = os.environ.get('HF_TOKEN', '')
    return {'Authorization': f'Bearer {t}'} if t else {}


def image(mime, data):
    return {'url': f'data:{mime};base64,{data}', 'meta': {'_type': 'gradio.FileData'}}


def tryon(person, garment, slot):
    """person·garment: (mime, base64). 결과도 (mime, base64)로 돌려줘요."""
    kind = KIND.get(slot)
    if not kind:
        raise ValueError('무료 엔진은 상의·아우터·하의만 입힐 수 있어요')
    # 순서: 사람, 옷, 가속, 단계, 강도, 시드, 모델(하의는 dress_code), 옷 종류, 다시 칠하기
    body = {'data': [image(*person), image(*garment), False, 30, 2.5, 42,
                     'dress_code' if kind == 'lower_body' else 'viton_hd', kind, False]}
    try:
        with OPEN(urllib.request.Request(base() + API, json.dumps(body).encode(),
                                         {'Content-Type': 'application/json', **auth()}), timeout=60) as r:
            event = json.loads(r.read())['event_id']
        out = None
        with OPEN(urllib.request.Request(f'{base()}{API}/{event}', headers=auth()), timeout=300) as r:
            ev = ''
            for line in r:
                line = line.decode('utf-8', 'replace').strip()
                if line.startswith('event:'):
                    ev = line[6:].strip()
                elif line.startswith('data:') and ev in ('complete', 'error'):
                    out = (ev, line[5:].strip())
                    break
    except urllib.error.HTTPError as e:
        if e.code == 429:
            raise RuntimeError('무료 피팅 서버의 오늘 사용량을 다 썼어요. 내일 다시 시도해 주세요.')
        raise RuntimeError(f'무료 피팅 서버 오류 {e.code}. 잠시 뒤 다시 시도해 주세요.')
    except (urllib.error.URLError, TimeoutError, KeyError, ValueError) as e:
        raise RuntimeError(f'무료 피팅 서버에 연결하지 못했어요: {getattr(e, "reason", e)}')
    if not out or out[0] == 'error':
        msg = (out[1] if out else '').lower()
        if 'quota' in msg or 'exceeded' in msg:
            raise RuntimeError('무료 피팅 서버의 오늘 사용량을 다 썼어요. 내일 다시 시도해 주세요.')
        raise RuntimeError('무료 피팅 서버가 이미지를 만들지 못했어요. 서버가 붐빌 수 있으니 잠시 뒤 다시 시도해 주세요.')
    try:
        res = json.loads(out[1])[0]
        url = res.get('url') or ''
    except (ValueError, IndexError, AttributeError, TypeError):
        raise RuntimeError('무료 피팅 서버의 응답을 읽지 못했어요')
    if not url.startswith(base() + '/'):  # 결과는 같은 Space에서만 받아요
        raise RuntimeError('무료 피팅 결과 주소가 올바르지 않아요')
    try:
        with OPEN(urllib.request.Request(url, headers=auth()), timeout=60) as r:
            mime = (r.headers.get_content_type() or '')
            data = r.read(MAX_RESULT + 1)
    except (urllib.error.URLError, TimeoutError) as e:
        raise RuntimeError(f'무료 피팅 결과를 받지 못했어요: {getattr(e, "reason", e)}')
    if len(data) > MAX_RESULT or not mime.startswith('image/'):
        raise RuntimeError('무료 피팅 결과가 이미지가 아니에요')
    return mime, base64.b64encode(data).decode()

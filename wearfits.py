"""WEARFITS Digital Twin · Virtual Fitting 연동 (명세: https://api.wearfits.com/docs, OpenAPI 1.2.0 — 2026-12-03 확인)

과금되는 호출은 create_avatar()와 fit() 둘뿐이고, 어떤 경우에도 자동으로 다시 보내지 않아요.
접수 전에 거절되면 과금되지 않고, 접수된 뒤 실패하면 환불되지 않아요(https://wearfits.com/pricing).
"""
import base64, json, os, re, urllib.error, urllib.request
from urllib.parse import urlsplit

OFFICIAL = 'https://api.wearfits.com'
TWIN_OK = re.compile(r'^[a-f0-9]{64}$')
JOB_OK = re.compile(r'^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$')
MAX_RESULT = 25 * 1024 * 1024
CREDITS = {'avatar': 1, 'fit': 1}  # 공개 요금표 기준
FIELD = {'top': 'topGarment', 'outer': 'topGarment', 'bottom': 'bottomGarment', 'shoes': 'shoes'}  # 아우터 전용 칸은 없어요


class Uncertain(RuntimeError):
    """보냈지만 접수됐는지 알 수 없어요. 다시 보내면 두 번 과금될 수 있어요."""


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a):  # API 키가 다른 주소로 따라가지 않게
        return None


OPEN = urllib.request.build_opener(NoRedirect).open
MSG = {
    'DAILY_QUOTA_EXCEEDED': '오늘 사용할 수 있는 횟수를 모두 썼어요.',
    'AI_MONTHLY_LIMIT_EXCEEDED': '이번 달 사용량을 모두 썼어요. 크레딧이나 요금제를 확인해 주세요.',
    'ACCOUNT_CONCURRENCY_LIMIT': '진행 중인 작업이 많아요. 끝난 뒤 다시 눌러 주세요.',
    'KEY_RATE_LIMIT_EXCEEDED': '짧은 시간에 요청이 많았어요. 잠시 뒤 다시 눌러 주세요.',
    'SERVICE_BUSY': 'WEARFITS가 잠시 바빠요. 잠시 뒤 다시 눌러 주세요.',
    'CANCELLED': '작업이 취소됐어요.',
}


def base():
    b = os.environ.get('WEARFITS_BASE', OFFICIAL).rstrip('/')
    if b != OFFICIAL and not re.fullmatch(r'http://127\.0\.0\.1:\d+', b):  # 공식 주소 또는 내 PC의 가짜 서버만
        raise RuntimeError('WEARFITS_BASE 주소가 올바르지 않아요')
    return b


def call(method, path, body=None):
    paid = method == 'POST'
    h = {'X-API-Key': os.environ['WEARFITS_API_KEY'], 'Accept': 'application/json'}
    if body is not None:
        h['Content-Type'] = 'application/json'
    req = urllib.request.Request(base() + path, data=None if body is None else json.dumps(body).encode(), method=method, headers=h)
    try:
        with OPEN(req, timeout=90) as r:
            out = json.loads(r.read())
        if not isinstance(out, dict):
            raise ValueError
        return out
    except urllib.error.HTTPError as e:
        try:
            err = json.loads(e.read()).get('error') or {}
            code, msg = str(err.get('code', '')), str(err.get('message', ''))[:200]
        except Exception:  # 오류 본문이 JSON이 아닐 수 있어요
            code = msg = ''
        if paid and e.code >= 500:
            raise Uncertain(f'WEARFITS 서버 오류({e.code})라 접수됐는지 알 수 없어요. 다시 누르기 전에 WEARFITS 대시보드에서 사용량을 확인해 주세요.')
        tail = ' 접수 전에 거절돼 과금되지 않아요.' if paid else ''
        if e.code in (401, 403):
            raise RuntimeError('WEARFITS API 키가 올바르지 않거나 사용 권한이 없어요.' + tail)
        if e.code == 402:
            raise RuntimeError('WEARFITS 크레딧이 부족해요.' + tail)
        if e.code == 404:
            raise LookupError('작업을 찾을 수 없어요(만료됐거나 다른 API 키로 만든 작업).')
        raise RuntimeError((MSG.get(code) or f'WEARFITS 오류 {e.code} {code}: {msg}') + tail)
    except (OSError, ValueError):  # 시간 초과·연결 끊김·깨진 응답
        if paid:
            raise Uncertain('WEARFITS 응답을 받지 못해 접수됐는지 알 수 없어요. 다시 누르기 전에 WEARFITS 대시보드에서 사용량을 확인해 주세요.')
        raise RuntimeError('WEARFITS에 연결하지 못했어요. 잠시 뒤 다시 확인해 주세요.')


def submitted(r):
    """접수 응답. 캐시에 있으면 바로 완료로 오지만, 결과는 항상 작업 조회로 받아요."""
    job = str(r.get('jobId', ''))
    if not JOB_OK.match(job):
        raise Uncertain('WEARFITS 응답에 작업 번호가 없어요. 대시보드에서 사용량을 확인해 주세요.')
    out = {'job': job}
    if TWIN_OK.match(str(r.get('digitalTwinId', ''))):
        out['twin'] = r['digitalTwinId']
    return out


def create_avatar(face, body):
    return submitted(call('POST', '/api/v1/digital-twin', {'faceImage': face, 'bodyPhotoUrl': body, 'poseId': 'standing_arms_down'}))


def fit(twin, garments):
    """garments: {'top'|'outer'|'bottom'|'shoes': 이미지}"""
    if not garments or set(garments) - set(FIELD):
        raise ValueError('입힐 수 있는 옷(상의·하의·신발·아우터)을 골라 주세요')
    if 'top' in garments and 'outer' in garments:
        raise ValueError('상의와 아우터는 함께 입힐 수 없어요. 하나만 골라 주세요')
    body = {'digitalTwinId': twin}
    if set(garments) == {'shoes'}:  # 신발 칸은 옷에 덧붙이는 용도라 신발만일 때는 단일 상품으로 보내요
        body.update(productImage=garments['shoes'], productCategory='shoe')
    else:
        body.update({FIELD[k]: v for k, v in garments.items()})
    return submitted(call('POST', '/api/v1/virtual-fitting', body))


def avatar(twin):
    r = call('GET', '/api/v1/digital-twin/' + twin)
    return {'valid': r.get('valid') is True, 'expiresAt': r.get('expiresAt')}


def job(job_id):
    r = call('GET', '/api/v1/jobs/' + job_id)
    s = r.get('status')
    if s == 'failed':
        e = r.get('error') or {}
        return {'status': 'failed', 'error': MSG.get(e.get('code')) or f"{e.get('code', '')} {str(e.get('message', ''))[:200]}".strip()}
    if s != 'completed':
        return {'status': 'working', 'stage': s}
    res = (r.get('results') or [{}])[0]
    if not res.get('url'):
        return {'status': 'failed', 'error': '결과 이미지가 없어요'}
    mime, data = download(res['url'])
    twin = r.get('digitalTwinId') or res.get('digitalTwinId') or ''
    return {'status': 'completed', 'image': f'data:{mime};base64,{data}', 'twin': twin if TWIN_OK.match(twin) else None}


def download(url):
    u, b = urlsplit(url), urlsplit(base())
    local = (u.scheme, u.netloc) == (b.scheme, b.netloc)
    host = u.hostname or ''
    ours = local or host == 'wearfits.com' or host.endswith('.wearfits.com')
    if u.scheme != 'https' and not local:
        raise RuntimeError('결과 이미지 주소가 안전하지 않아 받지 않았어요')
    h = {'X-API-Key': os.environ['WEARFITS_API_KEY']} if ours and not u.query else {}  # 서명된 주소에는 키가 필요 없어요
    try:
        with OPEN(urllib.request.Request(url, headers=h), timeout=90) as r:
            data = r.read(MAX_RESULT + 1)
    except OSError:
        raise RuntimeError('결과 이미지를 받지 못했어요. 다시 확인해 주세요.')
    if len(data) > MAX_RESULT:
        raise RuntimeError('결과 이미지가 너무 커요')
    for magic, mime in ((b'\x89PNG', 'image/png'), (b'\xff\xd8\xff', 'image/jpeg'), (b'RIFF', 'image/webp')):
        if data.startswith(magic):
            return mime, base64.b64encode(data).decode()
    raise RuntimeError('결과가 이미지 파일이 아니에요')

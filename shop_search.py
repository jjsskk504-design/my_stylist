"""SHOP 서버 모듈 — 사진 속 옷 자동 분석(Gemini, 공식 google-genai SDK). 키는 서버에만 둬요.

.env (server.py 옆, 저장소·화면에 나가지 않음):
  GEMINI_API_KEY=...
  GEMINI_VISION_MODEL=gemini-3.8-flash   # 생략 가능
.env는 여기서만 읽고 os.environ에 넣지 않아요. 그래서 AI 가상 피팅(tryon.env) 설정은 그대로예요.
쇼핑몰은 공개 상품 검색 API가 없어 서버가 접속하지 않아요(크롤링 안 함). 화면에서 각 쇼핑몰의 검색 결과 페이지를 열어요.
"""
import base64, json, os, re, time
from importlib.util import find_spec
from pathlib import Path

BACKUP_MODEL = 'gemini-3.5-flash-lite'  # 앞 모델이 혼잡하거나 한도를 넘었을 때만 써요
ENV_FILE = Path(__file__).with_name('.env')
# Gemini가 쓰는 이름 → 화면에서 쓰는 이름
CATS = {'outerwear': 'outer', 'top': 'top', 'bottom': 'bottom', 'dress': 'dress', 'shoes': 'shoes', 'bag': 'bag', 'hat': 'hat',
        'accessory': 'acc', 'other': 'other'}
COLORS = ('black charcoal gray white ivory beige camel brown navy denim khaki olive green skyblue blue burgundy red pink purple '
          'yellow orange').split()
SUBS = ('코트', '패딩', '재킷', '블레이저', '바람막이', '가죽 재킷', '가디건', '반팔', '긴팔', '셔츠', '니트', '맨투맨', '후드', '데님', '슬랙스',
        '와이드 팬츠', '조거 팬츠', '쇼츠', '스니커즈', '운동화', '부츠', '로퍼', '구두', '샌들', '가방', '모자', '벨트', '안경', '시계', '머플러', '장갑', '주얼리', '넥타이')
FITS = ('오버핏', '세미오버핏', '정핏', '슬림핏', '와이드', '스트레이트', '테이퍼드')
MATERIALS = ('면', '린넨', '울', '캐시미어', '니트', '데님', '폴리에스터', '나일론', '가죽', '스웨이드', '플리스', '다운', '캔버스')
KEY_HELP = '서버 폴더의 .env 파일에 GEMINI_API_KEY를 넣어 주세요.'

PROMPT = '''Detect every clothing and fashion item that is actually visible on the main outfit in this photo.
Rules:
- Do not identify, name, describe or guess anything about the person (identity, age, ethnicity, body, face).
- One entry per separate item: coat, jacket, knit, shirt, t-shirt, trousers, shoes, bag, hat, belt, glasses, watch, scarf, jewellery. A pair of shoes is ONE item whose box covers BOTH shoes. Also check small items: tie, pocket square, ring, earrings.
- Layering: an open jacket and the knit or shirt under it are separate items. Report an inner garment only when part of it is really visible.
- Never infer items that are outside the frame or completely hidden (e.g. no shoes in a half-body photo). Do not report background objects or printed pictures of clothes.
- If other people are clearly present, report only the most prominent person's outfit.
- box_2d is [ymin, xmin, ymax, xmax] normalized to 0-1000, tightly around the visible part of that item only.
- A garment box must not include the face, hair or bare background: start at the collar or neckline. Never report skin, hair or background as an item.
- The image may be a crop of one garment area: report the garment(s) that fill it.
- confidence (0-1) is how sure you are of both the category and the box. Lower it when the item is occluded, blurred, cropped or ambiguous.
- sub, fit and material: use "" when unsure. Never claim a material you cannot see.
- name, item_type, pattern, description, details and terms are Korean. name is short (e.g. 더블 버튼 울 코트). pattern is e.g. 무지, 스트라이프, 체크.
- item_type: the exact garment noun used as a product name in Korean fashion shops (e.g. 셔츠 자켓, 블루종, 발마칸 코트, 케이블 니트, 와이드 데님 팬츠, 러닝화, 크로스백).
- target: mens, womens or unisex only when the garment shows it, else "". secondary_color: only a clearly visible second color, else "".
- material_certain: true only when the texture makes the material obvious (denim, knit, visible leather grain, puffer). Otherwise false.
- brand: only when a logo or brand text on the item is clearly readable, else "". Never guess a brand.
- details: up to 4 visible design features (포켓, 카라, 지퍼, 버튼, 크롭, 기장 ...). description: one short sentence.
- terms: what a shopper would type in a Korean fashion shop's search box, 2-4 words each, written like product names, no sentences, no 남성/여성:
  core = main color + item_type. synonyms = 2 or 3 other common product names for the same garment (Korean, or English if shops use it), same color when useful.
  detail = color + one distinctive design feature + item_type.
  Never put in terms: people, mood, background, place, an uncertain material, or an unreadable brand.
Return {"items": []} when there are no fashion items.'''

_S = {'type': 'string'}
SCHEMA = {'type': 'object', 'required': ['items'], 'properties': {'items': {'type': 'array', 'items': {
    'type': 'object',
    'required': ['category', 'sub', 'name', 'color', 'material', 'fit', 'pattern', 'description', 'item_type', 'target', 'secondary_color',
                 'material_certain', 'brand', 'details', 'terms', 'box_2d', 'confidence'],
    'properties': {
        'category': {'type': 'string', 'enum': list(CATS)}, 'sub': _S, 'name': _S, 'color': {'type': 'string', 'enum': COLORS},
        'material': _S, 'fit': _S, 'pattern': _S, 'description': _S, 'item_type': _S,
        'target': {'type': 'string', 'enum': ['mens', 'womens', 'unisex', '']}, 'secondary_color': {'type': 'string', 'enum': COLORS + ['']},
        'material_certain': {'type': 'boolean'}, 'brand': _S, 'details': {'type': 'array', 'items': _S},
        'terms': {'type': 'object', 'required': ['core', 'synonyms', 'detail'],
                  'properties': {'core': _S, 'synonyms': {'type': 'array', 'items': _S}, 'detail': _S}},
        'box_2d': {'type': 'array', 'items': {'type': 'integer'}, 'minItems': 4, 'maxItems': 4},
        'confidence': {'type': 'number', 'minimum': 0, 'maximum': 1}}}}}}
PROMPT += '\nsub must be one of %s or "". fit: one of %s or "". material: one of %s or "".' % tuple(' / '.join(x) for x in (SUBS, FITS, MATERIALS))


def env(name, default=''):
    if ENV_FILE.is_file():
        for line in ENV_FILE.read_text('utf-8-sig').splitlines():
            k, _, v = line.partition('=')
            if k.strip() == name and v.strip().strip('"\''):
                return v.strip().strip('"\'')
    return os.environ.get(name) or default


def config():
    """화면에는 준비 여부와 모델 이름만 보내요(키는 보내지 않아요)."""
    miss = []
    if not env('GEMINI_API_KEY'):
        miss.append('.env.txt로 저장돼 있어요. 파일 이름을 .env로 바꿔 주세요.' if ENV_FILE.with_name('.env.txt').exists() and not ENV_FILE.exists() else KEY_HELP)
    if not find_spec('google') or not find_spec('google.genai'):
        miss.append('서버 PC에서 py -m pip install google-genai 를 실행해 주세요.')
    return {'vision': {'ready': not miss, 'provider': 'gemini', 'model': env('GEMINI_VISION_MODEL', 'gemini-3.8-flash'), 'missing': miss}}


# 소재를 확신하지 못하면 검색어에서 빼는 말(종류 이름으로도 쓰는 니트·데님은 빼지 않아요)
MAT_WORDS = {'면': ('면', '코튼'), '린넨': ('린넨', '리넨'), '울': ('울', '모직'), '캐시미어': ('캐시미어',), '폴리에스터': ('폴리에스터',),
             '나일론': ('나일론',), '가죽': ('가죽', '레더'), '스웨이드': ('스웨이드', '세무'), '플리스': ('플리스',), '다운': ('다운', '구스')}
NOISE = {'남성', '남자', '여성', '여자', '남녀공용', '모델', '연예인', '배우', '아이돌', '사진', '배경', '표정', '분위기', '느낌', '스타일', '착용', '옷', '패션'}


NAMES = dict(zip(COLORS, '블랙 차콜 그레이 화이트 아이보리 베이지 카멜 브라운 네이비 블루 카키 올리브 그린 스카이블루 블루 버건디 레드 핑크 퍼플 옐로우 오렌지'.split()))
VAGUE = {'자켓', '재킷', '팬츠', '바지', '하의', '상의', '아우터', '신발', '가방', '모자', '액세서리', '무지', '점퍼'}  # 이 말 하나로는 못 찾아요


PATTERNS = ('체크', '스트라이프', '플로럴', '도트', '페이즐리', '카모')


def core_term(kind, color, sure):
    kind = clean_term(kind, sure)
    if not kind or kind in VAGUE and not color:
        return ''
    skin = {'가죽': '레더', '스웨이드': '스웨이드'}.get(sure, '')
    if skin and not re.search('가죽|레더|스웨이드', kind):
        kind = f'{skin} {kind}'
    name = NAMES.get(color, '')
    if not name or name in kind or color == 'denim' and re.search('데님|청', kind):
        return kind
    return f'{name} {kind}'


def clean_term(v, sure):
    """상품명처럼 짧은 검색어만 남겨요. sure: 검색어에 넣어도 되는(확신한) 소재"""
    if not isinstance(v, str):
        return ''
    bad = {w for m, ws in MAT_WORDS.items() if m != sure for w in ws}
    words = []
    for w in re.sub(r'[^\w가-힣&.\- ]', ' ', v).split():
        w = next((w[len(b):] for b in sorted(bad, key=len, reverse=True) if len(b) > 1 and w.startswith(b)), w)  # 레더자켓 → 자켓
        if w.startswith('청키') or (len(w) > 2 and w.endswith('한')):  # ‘청키한’ 같은 꾸밈말은 상품명이 아니에요
            continue
        if w and w not in bad and w not in NOISE and w not in words:
            words.append(w)
    return ' '.join(words) if len(words) <= 5 and len(' '.join(words)) <= 24 else ' '.join(words[:1] + words[-3:])[:24].strip()


def num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and v == v


def clean_items(raw):
    """AI가 돌려준 값은 믿지 않고 형식·목록·범위를 다시 확인해요."""
    out = []
    items = raw.get('items') if isinstance(raw, dict) else None
    if not isinstance(items, list):
        raise ValueError
    for it in items:
        if not isinstance(it, dict) or not isinstance(it.get('category'), str) or it['category'] not in CATS:
            continue
        box = it.get('box_2d')
        box = [round(min(1000, max(0, v))) for v in box] if isinstance(box, list) and len(box) == 4 and all(map(num, box)) else None
        if box and (box[2] - box[0] < 5 or box[3] - box[1] < 5):
            box = None
        conf = min(1, max(0, it['confidence'])) if num(it.get('confidence')) else 0
        pick = lambda k, allowed: it[k] if isinstance(it.get(k), str) and it[k] in allowed else ''
        text = lambda k, n: re.sub(r'\s+', ' ', it[k]).strip()[:n] if isinstance(it.get(k), str) else ''
        mat, sure = pick('material', MATERIALS), it.get('material_certain') is True
        raw_t = it.get('terms') if isinstance(it.get('terms'), dict) else {}
        syn = raw_t.get('synonyms') if isinstance(raw_t.get('synonyms'), list) else []
        terms = []
        ok = mat if sure else ''
        kind, pat = it.get('item_type'), pick('pattern', PATTERNS)
        if pat and isinstance(kind, str) and pat not in kind:
            kind = f'{pat} {kind}'
        core = core_term(kind, pick('color', COLORS), ok)
        if not core or it['category'] == 'accessory':  # 실버·골드는 색 목록에 없어 AI 표현을 써요
            core = clean_term(raw_t.get('core'), ok) or core
        for t in [core, *(clean_term(x, ok) for x in [*syn[:3], raw_t.get('detail')])]:
            if len(t) > 1 and t not in VAGUE and t not in terms:
                terms.append(t)
        det = it.get('details') if isinstance(it.get('details'), list) else []
        out.append({'cat': CATS[it['category']], 'sub': pick('sub', SUBS), 'color': pick('color', COLORS), 'fit': pick('fit', FITS),
                    'material': mat, 'sure': sure, 'type': text('item_type', 24),
                    'color2': pick('secondary_color', COLORS), 'target': pick('target', ('mens', 'womens', 'unisex')), 'brand': text('brand', 24), 'name': text('name', 40), 'pattern': text('pattern', 20),
                    'description': text('description', 120), 'terms': terms,
                    'details': [d.strip()[:16] for d in det if isinstance(d, str) and d.strip()][:4],
                    'box': box, 'confidence': conf if box else min(conf, .5)})
    merged = []
    for it in out:
        if it['box'] and (it['box'][2] - it['box'][0]) * (it['box'][3] - it['box'][1]) < 10000:  # 사진의 1%보다 작으면 확인을 받아요
            it['confidence'] = min(it['confidence'], .5)
        # 신발 한 켤레를 왼쪽·오른쪽으로 나눠 준 경우 하나로 합쳐요
        twin = next((m for m in merged if it['cat'] == m['cat'] == 'shoes' and it['box'] and m['box']
                     and (it['sub'], it['color'], it['name']) == (m['sub'], m['color'], m['name'])), None)
        if twin:
            a, b = twin['box'], it['box']
            twin['box'] = [min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3])]
        else:
            merged.append(it)
    return merged[:16]


def explain(e):
    """오류 본문에는 키나 내부 주소가 있을 수 있어 정해진 문장만 내보내요."""
    code, text = getattr(e, 'code', 0), str(e).lower()
    code = code if isinstance(code, int) else 0
    if code in (401, 403) or (code == 400 and 'api key' in text):
        return 'Gemini API 키가 올바르지 않거나 권한이 없어요. .env의 GEMINI_API_KEY를 확인해 주세요.'
    if code == 404:
        return 'Gemini 모델을 찾지 못했어요. .env의 GEMINI_VISION_MODEL을 확인해 주세요.'
    if code == 429:
        return 'Gemini 사용 한도를 넘었어요. 잠시 뒤 다시 시도해 주세요.'
    if code == 400:
        return 'Gemini가 이 사진을 처리하지 못했어요. 다른 사진으로 시도해 주세요.'
    if code >= 500:
        return 'Gemini 서버가 혼잡해요. 잠시 뒤 다시 시도해 주세요.'
    return 'Gemini에 연결하지 못했거나 응답이 늦어요. 인터넷 연결을 확인하고 다시 시도해 주세요.'


LOG = Path(__file__).with_name('logs') / 'shop_search.log'


def log(kind, **kw):
    """문제 원인 구분용. 사진·키·오류 본문은 남기지 않아요."""
    try:
        LOG.parent.mkdir(exist_ok=True)
        with LOG.open('a', encoding='utf-8') as f:
            f.write(json.dumps({'time': time.strftime('%Y-%m-%d %H:%M:%S'), 'kind': kind, **kw}, ensure_ascii=False) + '\n')
    except OSError:
        pass


def analyze(mime, data):
    from google import genai
    from google.genai import types
    image = base64.b64decode(data, validate=True)
    models = list(dict.fromkeys((config()['vision']['model'], BACKUP_MODEL)))
    for model in models:
        try:
            client = genai.Client(api_key=env('GEMINI_API_KEY'), vertexai=False, http_options=types.HttpOptions(
                timeout=40000, base_url=os.environ.get('SHOP_VISION_BASE'), retry_options=types.HttpRetryOptions(attempts=1)))
            res = client.models.generate_content(
                model=model, contents=[types.Part.from_bytes(data=image, mime_type=mime), PROMPT],
                config=types.GenerateContentConfig(response_mime_type='application/json', response_json_schema=SCHEMA,
                                                   thinking_config=types.ThinkingConfig(thinking_level='low')))
            break
        except Exception as e:  # SDK마다 연결 오류 종류가 달라요. 로그에는 종류만 남겨요(본문에 키가 있을 수 있음)
            log('api_error', model=model, code=getattr(e, 'code', '') or type(e).__name__)
            print('Gemini 분석 오류:', model, type(e).__name__, getattr(e, 'code', ''), flush=True)
            # 혼잡(503·504)이나 모델별 한도(429)일 때만 더 저렴한 모델로 한 번 넘겨요. 키 오류 등은 다시 부르지 않아요
            if getattr(e, 'code', 0) not in (429, 503, 504) or model == models[-1]:
                raise RuntimeError(explain(e)) from None
    try:
        items = clean_items(json.loads(res.text or ''))
        log('ok' if items else 'no_items', model=model, items=[[i['cat'], i['type'], i['terms']] for i in items])
        if any(not i['terms'] for i in items):
            log('bad_terms', model=model)
        return {'items': items, 'model': model}
    except ValueError:
        log('bad_response', model=model)
        raise RuntimeError('Gemini가 분석 결과를 만들지 못했어요. 다시 시도하거나 다른 사진을 올려 주세요.') from None


def handle(req, data_ok):
    v = config()['vision']
    if not v['ready']:
        raise LookupError(' '.join(v['missing']))
    if req.get('consent') is not True:
        raise ValueError('사진 전송에 동의해 주세요')
    m = data_ok.match(req.get('image') if isinstance(req.get('image'), str) else '')
    if not m:
        raise ValueError('사진 형식이 올바르지 않아요')
    return analyze(m.group(1), m.group(2))

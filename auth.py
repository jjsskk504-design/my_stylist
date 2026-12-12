"""VIFIT 계정 — 회원가입·로그인·세션·비밀번호 재설정·탈퇴, 사용자별 데이터 저장(표준 라이브러리만).

저장 위치: data/mystylist.db (SQLite) + data/users/<User ID>/blobs/ (사진·피팅 결과 원본)
비밀번호: scrypt(N=2^17, r=8, p=1, 솔트 16바이트) — 평문은 어디에도 남기지 않아요.
세션: 무작위 토큰을 HttpOnly·SameSite=Lax 쿠키로, DB에는 토큰의 SHA-256만 저장. COOKIE_SECURE=1이면 Secure.
CSRF: 로그인 후 모든 쓰기 요청은 X-CSRF 헤더(세션별 토큰) + JSON 본문 + 같은 출처(Origin)만 받아요.
비밀번호 재설정 메일: SMTP_HOST·SMTP_USER·SMTP_PASS(·SMTP_PORT=587·SMTP_FROM)가 있으면 실제 발송,
  없으면 logs/auth_mail.log에 링크를 남겨요(개발용 — 메일이 실제로 가지 않아요).
"""
import base64, hashlib, hmac, json, os, re, secrets, shutil, smtplib, sqlite3, threading, time, uuid
from contextlib import contextmanager
from email.message import EmailMessage
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = Path(os.environ.get('AUTH_DATA_DIR') or ROOT / 'data')
COOKIE = 'ms_sid'
STORES = ('kv', 'items', 'looks', 'history', 'wear', 'plan')  # index.html DB의 STORES와 같아요
EMAIL_OK = re.compile(r'^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$')
BLOB_OK = re.compile(r'^[0-9a-f]{64}$')
LONG, SHORT = 30 * 86400, 12 * 3600          # 로그인 유지 30일 / 아니면 12시간(브라우저를 닫으면 끝)
RESET_TTL = 30 * 60
N, R, P = 2 ** 17, 8, 1
_lock = threading.Lock()
_ready = False


class Fail(Exception):
    def __init__(self, code, msg):
        super().__init__(msg)
        self.code = code


@contextmanager
def db():
    """요청마다 연결 → 성공하면 commit, 예외면 rollback, 항상 close."""
    c = _connect()
    try:
        with c:
            yield c
    finally:
        c.close()


def _connect():
    global _ready
    c = sqlite3.connect(DATA / 'mystylist.db', timeout=15)
    c.row_factory = sqlite3.Row
    c.execute('PRAGMA foreign_keys=ON')
    if not _ready:
        with _lock:
            if not _ready:
                c.execute('PRAGMA journal_mode=WAL')
                c.executescript('''
                CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
                  pw TEXT NOT NULL, created REAL NOT NULL);
                CREATE TABLE IF NOT EXISTS sessions(tok TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                  csrf TEXT NOT NULL, expires REAL NOT NULL);
                CREATE TABLE IF NOT EXISTS resets(tok TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                  expires REAL NOT NULL);
                CREATE TABLE IF NOT EXISTS records(uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, store TEXT NOT NULL,
                  k TEXT NOT NULL, v TEXT NOT NULL, PRIMARY KEY(uid, store, k));
                CREATE TABLE IF NOT EXISTS attempts(k TEXT NOT NULL, ts REAL NOT NULL);
                CREATE INDEX IF NOT EXISTS attempts_k ON attempts(k, ts);''')
                try:  # 같은 샘플 사진(src)은 계정마다 한 벌만: 연속 클릭·여러 탭에서 동시에 불러와도 DB가 막아요
                    c.execute("CREATE UNIQUE INDEX IF NOT EXISTS records_sample_src ON records(uid, json_extract(v, '$.src')) "
                              "WHERE store = 'items' AND json_extract(v, '$.sample') IS 1")
                except sqlite3.IntegrityError:
                    print('[auth] 중복 샘플이 남아 있어 records_sample_src 색인을 만들지 못했어요')
                _ready = True
    return c


DATA.mkdir(parents=True, exist_ok=True)


# ---------- 비밀번호 ----------
def hash_pw(pw):
    salt = os.urandom(16)
    h = hashlib.scrypt(pw.encode(), salt=salt, n=N, r=R, p=P, maxmem=2 ** 28, dklen=32)
    return 'scrypt$%d$%d$%d$%s$%s' % (N, R, P, base64.b64encode(salt).decode(), base64.b64encode(h).decode())


def check_pw(pw, stored):
    try:
        _, n, r, p, salt, h = stored.split('$')
        got = hashlib.scrypt(pw.encode(), salt=base64.b64decode(salt), n=int(n), r=int(r), p=int(p), maxmem=2 ** 28, dklen=32)
        return hmac.compare_digest(got, base64.b64decode(h))
    except (ValueError, TypeError):
        return False


DUMMY = hash_pw(secrets.token_hex(8))  # 없는 이메일도 같은 시간이 걸리게(가입 여부 추측 방지)


def valid_email(e):
    e = str(e or '').strip().lower()
    if len(e) > 254 or not EMAIL_OK.match(e):
        raise Fail(400, '이메일 형식이 올바르지 않아요. 예: name@example.com')
    return e


def valid_pw(pw, pw2, email=''):
    if not isinstance(pw, str) or len(pw) < 8:
        raise Fail(400, '비밀번호는 8자 이상으로 입력해 주세요.')
    if len(pw) > 128:
        raise Fail(400, '비밀번호는 128자 이하로 입력해 주세요.')
    if not re.search(r'[A-Za-z]', pw) or not re.search(r'\d', pw):
        raise Fail(400, '비밀번호에 영문과 숫자를 함께 넣어 주세요.')
    if email and pw.lower() == email:
        raise Fail(400, '이메일과 다른 비밀번호를 써 주세요.')
    if pw != pw2:
        raise Fail(400, '비밀번호 확인이 일치하지 않아요.')


# ---------- 무차별 시도 제한 ----------
def limited(c, key, limit, window):
    c.execute('DELETE FROM attempts WHERE ts < ?', (time.time() - 86400,))
    n = c.execute('SELECT COUNT(*) FROM attempts WHERE k=? AND ts>?', (key, time.time() - window)).fetchone()[0]
    return n >= limit


def note(c, key):
    c.execute('INSERT INTO attempts VALUES(?,?)', (key, time.time()))


# ---------- 세션 ----------
def sha(t):
    return hashlib.sha256(t.encode()).hexdigest()


def cookie_of(h):
    for part in (h.headers.get('Cookie') or '').split(';'):
        k, _, v = part.strip().partition('=')
        if k == COOKIE and v:
            return v
    return None


def current(h):
    """요청의 로그인 사용자 {'id','email','name','csrf'} 또는 None."""
    t = cookie_of(h)
    if not t or len(t) > 100:
        return None
    with db() as c:
        row = c.execute('SELECT u.id, u.email, u.name, s.csrf FROM sessions s JOIN users u ON u.id=s.uid '
                        'WHERE s.tok=? AND s.expires>?', (sha(t), time.time())).fetchone()
    return dict(row) if row else None


def set_cookie(h, token, max_age):
    secure = '; Secure' if os.environ.get('COOKIE_SECURE') == '1' or h.headers.get('X-Forwarded-Proto') == 'https' else ''
    age = '' if max_age is None else '; Max-Age=%d' % max_age
    h.cookie = f'{COOKIE}={token}; Path=/; HttpOnly; SameSite=Lax{age}{secure}'


def new_session(h, c, uid, remember):
    t, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(24)
    c.execute('DELETE FROM sessions WHERE expires<?', (time.time(),))
    c.execute('INSERT INTO sessions VALUES(?,?,?,?)', (sha(t), uid, csrf, time.time() + (LONG if remember else SHORT)))
    set_cookie(h, t, LONG if remember else None)
    return csrf


# ---------- 메일 ----------
def smtp_ready():
    return all(os.environ.get(k) for k in ('SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'))


def send_reset(h, email, token):
    base = (os.environ.get('APP_URL') or 'http://' + h.headers.get('Host', '127.0.0.1')).rstrip('/')
    link = f'{base}/#/reset?t={token}'
    body = ('VIFIT 비밀번호 재설정 링크예요. 30분 안에 한 번만 쓸 수 있어요.\n\n'
            f'{link}\n\n직접 요청하지 않았다면 이 메일을 무시해 주세요. 비밀번호는 바뀌지 않아요.')
    host = os.environ.get('SMTP_HOST')
    if smtp_ready():
        m = EmailMessage()
        m['Subject'], m['To'] = 'VIFIT 비밀번호 재설정', email
        m['From'] = os.environ.get('SMTP_FROM') or os.environ['SMTP_USER']
        m.set_content(body)
        with smtplib.SMTP(host, int(os.environ.get('SMTP_PORT', '587')), timeout=20) as s:
            s.starttls()
            s.login(os.environ['SMTP_USER'], os.environ['SMTP_PASS'])
            s.send_message(m)
        return 'smtp'
    (ROOT / 'logs').mkdir(exist_ok=True)
    with open(ROOT / 'logs' / 'auth_mail.log', 'a', encoding='utf-8') as f:  # 개발용: 메일 서버가 없을 때만
        f.write(time.strftime('%Y-%m-%d %H:%M:%S ') + f'[미발송·개발용] to={email} {link}\n')
    return 'log'


# ---------- 사용자 파일 ----------
def blob_dir(uid):
    assert re.fullmatch(r'[0-9a-f]{32}', uid)
    return DATA / 'users' / uid / 'blobs'


def put_blob(uid, raw):
    d = blob_dir(uid)
    d.mkdir(parents=True, exist_ok=True)
    k = hashlib.sha256(raw).hexdigest()
    f = d / k
    if not f.exists():
        tmp = d / (k + '.tmp' + secrets.token_hex(4))
        tmp.write_bytes(raw)
        os.replace(tmp, f)
    return k


def get_blob(uid, k):
    if not BLOB_OK.match(k):
        raise Fail(400, '파일 번호가 올바르지 않아요.')
    f = blob_dir(uid) / k
    if not f.is_file():
        raise Fail(404, '파일을 찾지 못했어요.')
    return f.read_bytes()


def store_of(s):
    if s not in STORES:
        raise Fail(400, '저장소 이름이 올바르지 않아요.')
    return s


# ---------- 요청 처리 ----------
def handle_post(h, path, req):
    """/api/auth/*, /api/data/* (JSON). 반환: (상태 코드, dict)."""
    ip = h.client_address[0]
    if path == '/api/auth/signup':
        name = str(req.get('name') or '').strip()
        if not 1 <= len(name) <= 40:
            raise Fail(400, '이름을 1~40자로 입력해 주세요.')
        email = valid_email(req.get('email'))
        valid_pw(req.get('password'), req.get('password2'), email)
        with db() as c:
            if limited(c, 'signup:' + ip, 10, 3600):
                raise Fail(429, '가입 시도가 너무 많아요. 1시간 뒤 다시 시도해 주세요.')
            note(c, 'signup:' + ip)
            if c.execute('SELECT 1 FROM users WHERE email=?', (email,)).fetchone():
                raise Fail(409, '이미 가입된 이메일이에요. 로그인하거나 비밀번호 재설정을 이용해 주세요.')
            uid = uuid.uuid4().hex
            try:
                c.execute('INSERT INTO users VALUES(?,?,?,?,?)', (uid, email, name, hash_pw(req['password']), time.time()))
            except sqlite3.IntegrityError:
                raise Fail(409, '이미 가입된 이메일이에요. 로그인하거나 비밀번호 재설정을 이용해 주세요.')
            csrf = new_session(h, c, uid, bool(req.get('remember')))
        return 201, {'user': {'id': uid, 'email': email, 'name': name}, 'csrf': csrf}

    if path == '/api/auth/login':
        email = str(req.get('email') or '').strip().lower()[:254]
        pw = req.get('password') if isinstance(req.get('password'), str) else ''
        if not email or not pw:
            raise Fail(400, '이메일과 비밀번호를 입력해 주세요.')
        with db() as c:
            if limited(c, 'login:' + email, 5, 900) or limited(c, 'loginip:' + ip, 30, 900):
                raise Fail(429, '로그인 시도가 너무 많아요. 15분 뒤 다시 시도해 주세요.')
            u = c.execute('SELECT * FROM users WHERE email=?', (email,)).fetchone()
            if not check_pw(pw[:128], u['pw'] if u else DUMMY) or not u:
                note(c, 'login:' + email)
                note(c, 'loginip:' + ip)
                c.commit()
                raise Fail(401, '이메일 또는 비밀번호가 올바르지 않아요.')
            c.execute('DELETE FROM attempts WHERE k=?', ('login:' + email,))
            csrf = new_session(h, c, u['id'], bool(req.get('remember')))
        return 200, {'user': {'id': u['id'], 'email': u['email'], 'name': u['name']}, 'csrf': csrf}

    if path == '/api/auth/forgot':
        email = valid_email(req.get('email'))
        with db() as c:
            if limited(c, 'forgot:' + email, 3, 3600) or limited(c, 'forgotip:' + ip, 10, 3600):
                raise Fail(429, '재설정 요청이 너무 많아요. 1시간 뒤 다시 시도해 주세요.')
            note(c, 'forgot:' + email)
            note(c, 'forgotip:' + ip)
            u = c.execute('SELECT id FROM users WHERE email=?', (email,)).fetchone()
            if u:
                t = secrets.token_urlsafe(32)
                c.execute('DELETE FROM resets WHERE uid=? OR expires<?', (u['id'], time.time()))
                c.execute('INSERT INTO resets VALUES(?,?,?)', (sha(t), u['id'], time.time() + RESET_TTL))
        if u:
            try:
                send_reset(h, email, t)
            except (OSError, smtplib.SMTPException):
                raise Fail(502, '메일을 보내지 못했어요. 잠시 뒤 다시 시도해 주세요.')
        mail = 'smtp' if smtp_ready() else 'log'
        return 200, {'ok': True, 'mail': mail}  # 가입 여부와 상관없이 같은 응답

    if path == '/api/auth/reset':
        t = str(req.get('token') or '')
        with db() as c:
            row = c.execute('SELECT r.uid, u.email FROM resets r JOIN users u ON u.id=r.uid WHERE r.tok=? AND r.expires>?',
                            (sha(t), time.time())).fetchone() if 20 <= len(t) <= 100 else None
            if not row:
                raise Fail(400, '재설정 링크가 만료됐거나 이미 사용됐어요. 비밀번호 찾기를 다시 요청해 주세요.')
            valid_pw(req.get('password'), req.get('password2'), row['email'])
            c.execute('UPDATE users SET pw=? WHERE id=?', (hash_pw(req['password']), row['uid']))
            c.execute('DELETE FROM resets WHERE uid=?', (row['uid'],))
            c.execute('DELETE FROM sessions WHERE uid=?', (row['uid'],))  # 다른 기기의 로그인도 모두 끝내요
            c.execute('DELETE FROM attempts WHERE k=?', ('login:' + row['email'],))
        return 200, {'ok': True}

    # ----- 여기부터는 로그인 + CSRF 토큰이 필요해요 -----
    u = current(h)
    if not u:
        raise Fail(401, '로그인이 필요해요. 다시 로그인해 주세요.')
    if not hmac.compare_digest(h.headers.get('X-CSRF') or '', u['csrf']):
        raise Fail(403, '요청을 확인하지 못했어요. 새로고침한 뒤 다시 시도해 주세요.')
    uid = u['id']

    if path == '/api/auth/logout':
        with db() as c:
            c.execute('DELETE FROM sessions WHERE tok=?', (sha(cookie_of(h)),))
        set_cookie(h, '', 0)
        return 200, {'ok': True}

    if path == '/api/auth/delete':
        with db() as c:
            if limited(c, 'login:' + u['email'], 5, 900):
                raise Fail(429, '시도가 너무 많아요. 15분 뒤 다시 시도해 주세요.')
            row = c.execute('SELECT pw FROM users WHERE id=?', (uid,)).fetchone()
            if not check_pw(str(req.get('password') or '')[:128], row['pw']):
                note(c, 'login:' + u['email'])
                c.commit()
                raise Fail(401, '비밀번호가 올바르지 않아요.')
            c.execute('DELETE FROM users WHERE id=?', (uid,))  # 세션·재설정·데이터는 CASCADE로 함께 지워져요
        shutil.rmtree(DATA / 'users' / uid, ignore_errors=True)
        set_cookie(h, '', 0)
        return 200, {'ok': True}

    if path == '/api/data/put':
        s, k, v = store_of(req.get('s')), req.get('k'), req.get('v')
        if not isinstance(k, str) or not 0 < len(k) <= 200:
            raise Fail(400, '저장 키가 올바르지 않아요.')
        try:
            with db() as c:  # REPLACE는 다른 키의 같은 샘플을 몰래 지우므로, 같은 키만 덮어쓰고 나머지 충돌은 거절해요
                c.execute('INSERT INTO records VALUES(?,?,?,?) ON CONFLICT(uid, store, k) DO UPDATE SET v = excluded.v',
                          (uid, s, k, json.dumps(v, ensure_ascii=False)))
        except sqlite3.IntegrityError:
            raise Fail(409, '같은 샘플 옷이 이미 옷장에 있어요.')
        return 200, {'ok': True}
    if path == '/api/data/del':
        with db() as c:
            c.execute('DELETE FROM records WHERE uid=? AND store=? AND k=?', (uid, store_of(req.get('s')), str(req.get('k'))))
        return 200, {'ok': True}
    if path == '/api/data/clear':
        with db() as c:
            c.execute('DELETE FROM records WHERE uid=? AND store=?', (uid, store_of(req.get('s'))))
        return 200, {'ok': True}
    raise Fail(404, '없는 주소예요.')


def all_records(uid):
    out = {s: [] for s in STORES}
    with db() as c:
        for r in c.execute('SELECT store, k, v FROM records WHERE uid=?', (uid,)):
            out[r['store']].append([r['k'], json.loads(r['v'])])
    return out


if __name__ == '__main__':  # 자체 점검: py auth.py
    h = hash_pw('abc12345')
    assert check_pw('abc12345', h) and not check_pw('abc12346', h) and 'abc12345' not in h
    for bad in ('a@b', 'x', 'a b@c.com', 'a@b.c'):
        try:
            valid_email(bad)
            raise AssertionError(bad)
        except Fail:
            pass
    print('ok')

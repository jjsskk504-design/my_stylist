"""One explicit, anonymous ZeroGPU job. No account or paid fallback."""
import json
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

from leffa import OPEN

HOST = 'https://linoyts-ltx-2-3-first-last-frame.hf.space'
API = '/gradio_api/queue'
BUSY = threading.Lock()
LIMIT = 50 * 1024 * 1024
PROMPT = """A locked tripod full-length studio fashion video, one uninterrupted shot.
The person steadily turns in place one full 360-degree revolution, always in the
same direction. Start facing front, face screen left at 25%, show the entire back
at 50%, face screen right at 75%, return to the original front view at 100%.
Use natural small alternating foot pivots with planted supporting foot. Constant
speed, stable body axis, hands at sides. Keep face, haircut, skin, limb lengths,
height, shoulders, exact outfit, fabric, logo placements, seams and shoes consistent.
Natural cloth movement. Fixed scale, full head and feet visible. Stationary camera,
lighting and background, no orbit, cuts, zoom, reversal, extra people or wardrobe change."""


def request(path, data=None, mime='application/json', timeout=55):
    req = urllib.request.Request(HOST+path, data, {'Content-Type': mime} if data else {})
    return OPEN(req, timeout=timeout)


def generate(jpeg):
    boundary = uuid.uuid4().hex
    upload = (f'--{boundary}\r\nContent-Disposition: form-data; name="files"; '
              'filename="look.jpg"\r\nContent-Type: image/jpeg\r\n\r\n').encode()
    with request('/gradio_api/upload', upload+jpeg+f'\r\n--{boundary}--\r\n'.encode(),
                 'multipart/form-data; boundary='+boundary) as resp:
        ref = {'path': json.load(resp)[0], 'meta': {'_type': 'gradio.FileData'}}
    # Fixed portrait input. Both endpoints use the exact same fitted photo.
    inputs = [ref, ref, None, PROMPT, 10, False, 10, False, 768, 512]
    # Gradio's simple call endpoint hides GPU errors behind 'event: error, data: null'.
    session = uuid.uuid4().hex
    with request('/config') as r:
        config = json.load(r)
    fn = next((dep['id'] for dep in config['dependencies'] if dep.get('api_name')=='generate_video'), None)
    if fn is None:
        raise RuntimeError('무료 서버의 영상 생성 기능이 변경됐어요.')
    payload = {'data':inputs,'fn_index':fn,'session_hash':session}
    with request(API+'/join', json.dumps(payload).encode()) as resp:
        job = json.load(resp)['event_id']
    start = time.monotonic()
    with request(API+'/data?session_hash='+session, timeout=200) as resp:
        for line in resp:
            if time.monotonic()-start > 420:
                raise TimeoutError
            if not line.startswith(b'data:'):
                continue
            event = json.loads(line[5:])
            if event.get('event_id') not in (None,job):
                continue
            if event.get('msg')=='close_stream':
                break
            if event.get('msg')!='process_completed':
                continue
            out = event.get('output') or {}
            if not event.get('success'):
                reason = str(out.get('error','')).lower()
                if 'quota' in reason:
                    raise RuntimeError('무료 GPU 할당량이 부족해요. 나중에 다시 시도해 주세요.')
                if 'sign in' in reason or 'login' in reason or 'authenticated' in reason:
                    raise RuntimeError('서버에서 로그인을 요구해 무료 익명 요청을 중단했어요.')
                if 'duration' in reason or 'timeout' in reason:
                    raise RuntimeError('서버의 GPU 실행 시간 제한으로 생성하지 못했어요.')
                raise RuntimeError('무료 서버에서 영상 생성에 실패했어요. 자동 재시도하지 않았어요.')
            result = out['data'][0]
            if not result:
                raise RuntimeError('영상 모델이 결과를 반환하지 않았어요.')
            url = result.get('video',result)['url']
            if not url.startswith(HOST+'/gradio_api/file='):
                raise ValueError
            with request(url[len(HOST):]) as movie:
                data = movie.read(LIMIT+1)
            if len(data)>LIMIT or data[4:8] != b'ftyp':
                raise ValueError
            return data
    raise RuntimeError('영상 작업의 완료 정보를 받지 못했어요.')


def normalize(movie, ffmpeg):
    # The model emits 10*24+1 frames. Drop the shared endpoint, never duplicate frames.
    with tempfile.TemporaryDirectory(dir=Path(__file__).parent) as tmp:
        src, dst = Path(tmp)/'in.mp4', Path(tmp)/'out.mp4'
        src.write_bytes(movie)
        proc = subprocess.run([ffmpeg,'-v','error','-nostdin','-protocol_whitelist','file',
            '-f','mov','-i',str(src),'-map','0:v:0','-an','-frames:v','240',
            '-vf','settb=1/30,setpts=N','-r','30','-c:v','libx264','-preset','fast',
            '-crf','17','-g','12','-pix_fmt','yuv420p','-movflags','+faststart',
            '-progress','pipe:1',str(dst)],capture_output=True,timeout=100)
        if proc.returncode or b'frame=240' not in proc.stdout.splitlines():
            raise RuntimeError('240프레임을 확보하지 못했어요. 짧은 영상을 반복해 채우지 않았어요.')
        return dst.read_bytes()


def handle(h):
    if (not h.local() or h.headers.get('Origin') != 'http://'+h.headers['Host']
            or h.headers.get_content_type() != 'image/jpeg' or h.headers.get('X-Spin') != 'ltx-consent'):
        return h.send_json(403, {'error':'로컬 화면에서 사진 전송을 확인해 주세요.'})
    if not BUSY.acquire(False):
        return h.send_json(409, {'error':'이미 회전 영상을 만들고 있어요.'})
    try:
        size = int(h.headers.get('Content-Length',0))
        if not 0 < size <= 6*1024**2:
            return h.send_json(413, {'error':'사진 크기를 확인해 주세요.'})
        photo = h.rfile.read(size)
        if not photo.startswith(b'\xff\xd8\xff') or not photo.endswith(b'\xff\xd9'):
            return h.send_json(400, {'error':'사진을 읽지 못했어요.'})
        try:
            import imageio_ffmpeg
            ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
        except (ImportError,RuntimeError):
            return h.send_json(503, {'error':'로컬 변환 도구 imageio-ffmpeg가 필요해요.'})
        data = normalize(generate(photo), ffmpeg)
        h.send_response(200)
        h.send_header('Content-Type','video/mp4')
        h.send_header('Cache-Control','no-store')
        h.send_header('Content-Length',str(len(data)))
        h.end_headers()
        h.wfile.write(data)
    except urllib.error.HTTPError as e:
        h.send_json(503,{'error':'무료 서버 요청 한도에 도달했어요.' if e.code==429 else f'무료 영상 서버 오류 ({e.code})'})
    except RuntimeError as e:
        h.send_json(502,{'error':str(e)})
    except (TimeoutError,subprocess.TimeoutExpired):
        h.send_json(504,{'error':'영상 대기 시간이 초과됐어요. 자동으로 재요청하지 않아요.'})
    except (OSError,KeyError,ValueError,IndexError,TypeError,AttributeError):
        h.send_json(502,{'error':'영상 서버 연결 또는 출력 형식을 확인할 수 없어요.'})
    finally:
        BUSY.release()

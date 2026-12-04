// 3D 합성 피팅: Three.js(WebGL)로 전신 사진 위에 옷 사진을 체형에 맞춰 겹쳐 그려요.
// 브라우저 안에서만 돌고 외부로 아무것도 보내지 않아요. AI가 아니라서 주름·자세까지 바꾸지는 못해요.
import * as THREE from './vendor/three.module.min.js';

const MAX_SIDE = 1600;

function loadImage(url){
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('사진을 읽지 못했어요')); im.src = url });
}

// 사진 가장자리 색을 배경으로 보고, 배경과 다른 픽셀이 사람이에요. 정수리·발끝·어깨 폭을 재요
export function measureBody(im){
  const W = 160, H = Math.max(1, Math.round(im.height * W / im.width));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', {willReadFrequently:true}); g.drawImage(im, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data, px = (x, y) => { const i = (y * W + x) * 4; return [d[i], d[i+1], d[i+2]] };
  const border = []; for (let x = 0; x < W; x += 4) border.push(px(x, 0), px(x, H - 1)); for (let y = 0; y < H; y += 4) border.push(px(0, y), px(W - 1, y));
  const bg = [0, 1, 2].map(k => border.map(p => p[k]).sort((a, b) => a - b)[border.length >> 1]);
  const on = (x, y) => { const [r, gg, b] = px(x, y); return Math.abs(r - bg[0]) + Math.abs(gg - bg[1]) + Math.abs(b - bg[2]) > 70 };
  const rows = []; for (let y = 0; y < H; y++){ const xs = []; for (let x = 2; x < W - 2; x++) if (on(x, y)) xs.push(x); rows.push(xs) }
  const busy = rows.map(xs => xs.length >= 2);
  let top = busy.indexOf(true), bot = busy.lastIndexOf(true);
  if (top < 0 || bot - top < H * 0.3){ top = Math.round(H * 0.05); bot = Math.round(H * 0.97) } // 사람을 못 찾으면 사진 전체 기준
  const h = bot - top, row = f => rows[Math.min(bot, Math.round(top + h * f))] || [];
  const mid = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : W / 2;
  const span = xs => xs.length ? xs[xs.length - 1] - xs[0] : h * 0.25;
  const cx = mid(row(0.3));
  const sw = Math.min(h * 0.3, Math.max(h * 0.18, span(row(0.2))));
  const s = im.width / W; // 원본 픽셀로 되돌려요
  return {top:top * s, h:h * s, cx:cx * s, sw:sw * s};
}

// 옷 사진: 모서리 색(흰 배경 등)을 투명하게 빼고 옷이 있는 부분만 잘라요. 원래 투명한 PNG는 그대로 써요
function cutout(im){
  const k = Math.min(1, 1024 / Math.max(im.width, im.height)), W = Math.max(1, Math.round(im.width * k)), H = Math.max(1, Math.round(im.height * k));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', {willReadFrequently:true}); g.drawImage(im, 0, 0, W, H);
  const id = g.getImageData(0, 0, W, H), d = id.data;
  const hasAlpha = (() => { for (let i = 3; i < d.length; i += 16) if (d[i] < 250) return true; return false })();
  if (!hasAlpha){
    // 가장자리에서 이어진 배경만 지워요(흰 셔츠 안쪽은 윤곽선에 막혀 남아요). 배경 = 모서리 색과 가까운 밝은 무채색
    const cs = [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]].map(([x, y]) => (y * W + x) * 4);
    const key = [0, 1, 2].map(j => cs.reduce((a, i) => a + d[i + j], 0) / 4);
    const isBg = p => { const i = p * 4, mx = Math.max(d[i], d[i+1], d[i+2]), mn = Math.min(d[i], d[i+1], d[i+2]);
      return Math.abs(d[i] - key[0]) + Math.abs(d[i+1] - key[1]) + Math.abs(d[i+2] - key[2]) < 95 && mx - mn < 30 && mn > 185 };
    const seen = new Uint8Array(W * H), q = new Int32Array(W * H); let qh = 0, qt = 0;
    const push = p => { if (!seen[p] && isBg(p)){ seen[p] = 1; q[qt++] = p } };
    for (let x = 0; x < W; x++){ push(x); push((H - 1) * W + x) }
    for (let y = 0; y < H; y++){ push(y * W); push(y * W + W - 1) }
    while (qh < qt){ const p = q[qh++], x = p % W; if (x > 0) push(p - 1); if (x < W - 1) push(p + 1); if (p >= W) push(p - W); if (p < W * (H - 1)) push(p + W) }
    for (let p = 0; p < W * H; p++) if (seen[p]) d[p * 4 + 3] = 0;
    // 경계 1픽셀은 반투명으로 부드럽게
    for (let p = 0; p < W * H; p++) if (!seen[p]){ const x = p % W; if ((x > 0 && seen[p-1]) || (x < W-1 && seen[p+1]) || (p >= W && seen[p-W]) || (p < W*(H-1) && seen[p+W])) d[p * 4 + 3] = 140 }
  }
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 128){ if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  if (x1 < 0) throw new Error('옷 사진에서 옷을 찾지 못했어요');
  g.putImageData(id, 0, 0);
  // 작은 상품 사진은 4배로 부드럽게 키우고 윤곽을 살짝 흐려서 확대해도 계단처럼 보이지 않게 해요
  const sw = x1 - x0 + 1, sh = y1 - y0 + 1, up = Math.max(1, Math.min(4, Math.floor(1024 / Math.max(sw, sh))));
  const o = document.createElement('canvas'); o.width = sw * up; o.height = sh * up;
  const og = o.getContext('2d'); og.imageSmoothingQuality = 'high'; og.filter = up > 1 ? `blur(${up * 0.35}px)` : 'none';
  og.drawImage(c, x0, y0, sw, sh, 0, 0, o.width, o.height);
  return o;
}

// 종류별로 몸의 어느 자리에 얼마나 크게 놓을지: 비율은 정수리~발끝 길이(h)와 어깨 폭(sw) 기준
export function placeFor(slot, name, b, gw, gh){
  const {top, h, cx, sw} = b, head = h * 0.13;
  const byW = (w, y0, x = cx) => ({x, y:y0, w, h:gh * w / gw});
  const byH = (hh, y0, minW, maxW, x = cx) => { const w = Math.min(maxW, Math.max(minW, gw * hh / gh)); return {x, y:y0, w, h:hh} };
  const n = name || '';
  if (slot === 'top') return byH(h * 0.36, top + h * 0.155, sw * 1.2, sw * 1.9);
  if (slot === 'outer'){ const p = byW(sw * 1.6, top + h * 0.145); if (p.h > h * 0.62) Object.assign(p, {h:h * 0.62}); return p }
  if (slot === 'bottom') return byH(h * 0.5, top + h * 0.47, sw * 0.7, sw * 1.25);
  if (slot === 'shoes'){ const p = byW(sw * 0.78, 0); p.y = top + h * 1.005 - p.h; return p }
  if (slot === 'socks'){ const p = byW(sw * 0.8, 0); p.y = top + h * 0.985 - p.h; return p }
  if (slot === 'hat') return {...byW(head * 1.45, top - head * 0.25)};
  if (slot === 'bag') return byW(sw * 0.7, top + h * 0.42, cx + sw * 0.62);
  if (/안경|선글라스/.test(n)) { const p = byW(head * 0.95, 0); p.y = top + h * 0.06 - p.h / 2; return p }
  if (/목걸이|체인/.test(n)) return byW(sw * 0.42, top + h * 0.135);
  if (/귀걸이/.test(n)) { const p = byW(head * 0.9, 0); p.y = top + h * 0.075 - p.h / 2; return p }
  if (/시계|팔찌|브레이슬릿/.test(n)) return byW(sw * 0.2, top + h * 0.5, cx - sw * 0.6);
  if (/반지/.test(n)) return byW(sw * 0.08, top + h * 0.545, cx - sw * 0.6);
  if (/벨트/.test(n)) { const p = byW(sw * 0.82, 0); p.y = top + h * 0.485 - p.h / 2; return p }
  if (/머플러|스카프/.test(n)) return byW(sw * 0.85, top + h * 0.12);
  if (/장갑/.test(n)) return byW(sw * 1.5, top + h * 0.47);
  return byW(sw * 0.5, top + h * 0.3);
}

// 옷 그림자 + 사진의 밝기(주름·조명)를 옷에 곱해서 사진에 붙어 보이게 해요
const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = `uniform sampler2D map; uniform sampler2D person; uniform vec2 res; uniform float meanLum; uniform float shadow; varying vec2 vUv;
void main(){
  vec4 c = texture2D(map, vUv);
  if (shadow > 0.5){ gl_FragColor = vec4(0.0, 0.0, 0.0, c.a * 0.22); return; }
  vec3 p = texture2D(person, gl_FragCoord.xy / res).rgb;
  float lum = dot(p, vec3(0.299, 0.587, 0.114));
  float shade = clamp(lum / max(meanLum, 0.05), 0.82, 1.12);
  gl_FragColor = vec4(c.rgb * mix(1.0, shade, 0.45), c.a);
}`;

/** @param personBlob 전신 사진  @param layers [{slot, name, url}] 안쪽 옷부터 순서대로  @returns Promise<Blob> JPEG */
export async function compose(personBlob, layers){
  const purl = URL.createObjectURL(personBlob);
  try {
    const pim = await loadImage(purl);
    const k = Math.min(1, MAX_SIDE / Math.max(pim.width, pim.height)), W = Math.round(pim.width * k), H = Math.round(pim.height * k);
    const b0 = measureBody(pim), body = {top:b0.top * k, h:b0.h * k, cx:b0.cx * k, sw:b0.sw * k};
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    const renderer = new THREE.WebGLRenderer({canvas, antialias:true, preserveDrawingBuffer:true, alpha:false});
    renderer.setPixelRatio(1); renderer.setSize(W, H, false); renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(0, W, 0, -H, -10, 10); // y는 위에서 아래로 내려가요(-y)
    const ptex = new THREE.Texture(pim); ptex.needsUpdate = true; ptex.colorSpace = THREE.NoColorSpace;
    const bgm = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({map:ptex})); bgm.position.set(W / 2, -H / 2, 0); scene.add(bgm);
    // 사진 평균 밝기(몸 부분): 옷 음영의 기준
    const sc = document.createElement('canvas'); sc.width = 32; sc.height = 32; const sg = sc.getContext('2d'); sg.drawImage(pim, 0, 0, 32, 32);
    const sd = sg.getImageData(0, 0, 32, 32).data; let L = 0; for (let i = 0; i < sd.length; i += 4) L += (0.299 * sd[i] + 0.587 * sd[i+1] + 0.114 * sd[i+2]) / 255; L /= sd.length / 4;
    // 조명 지도: 사진을 아주 작게 줄였다 키워서 배경 무늬는 지우고 밝고 어두운 흐름만 남겨요
    const lc = document.createElement('canvas'); lc.width = 12; lc.height = Math.max(1, Math.round(12 * H / W)); lc.getContext('2d').drawImage(pim, 0, 0, lc.width, lc.height);
    const light = new THREE.CanvasTexture(lc); light.colorSpace = THREE.NoColorSpace;
    const skipped = [];
    let z = 1;
    for (const ly of layers){
      let cut;
      try { cut = cutout(await loadImage(ly.url)) } catch(e){ skipped.push(ly.name); continue }
      const p = placeFor(ly.slot, ly.name, body, cut.width, cut.height);
      const tex = new THREE.CanvasTexture(cut); tex.colorSpace = THREE.NoColorSpace;
      for (const sh of [1, 0]){
        const mat = new THREE.ShaderMaterial({vertexShader:VERT, fragmentShader:FRAG, transparent:true, depthTest:false,
          uniforms:{map:{value:tex}, person:{value:light}, res:{value:new THREE.Vector2(W, H)}, meanLum:{value:L}, shadow:{value:sh}}});
        const m = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.h), mat);
        const off = sh ? Math.max(2, p.w * 0.012) : 0;
        m.position.set(p.x + off, -(p.y + p.h / 2) - off, 0); m.renderOrder = z++; scene.add(m);
      }
    }
    renderer.render(scene, cam);
    const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.92));
    renderer.dispose(); light.dispose(); scene.traverse(o => { o.geometry?.dispose(); o.material?.uniforms?.map?.value?.dispose?.(); o.material?.dispose?.() }); ptex.dispose();
    if (!blob) throw new Error('합성 이미지를 만들지 못했어요');
    return {blob, skipped};
  } finally { URL.revokeObjectURL(purl) }
}

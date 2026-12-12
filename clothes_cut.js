// 옷 사진 등록: 사람이 입은 사진에서 옷 부분만 남겨요. 브라우저 안에서만 돌고 사진은 밖으로 나가지 않아요.
// 모델: MediaPipe selfie_multiclass_256x256 (0 배경, 1 머리카락, 2 몸 피부, 3 얼굴 피부, 4 옷, 5 기타)
import {ImageSegmenter, PoseLandmarker} from './vendor/pose/vision_bundle.mjs';

const FS = {wasmLoaderPath:'/vendor/pose/wasm/vision_wasm_internal.js', wasmBinaryPath:'/vendor/pose/wasm/vision_wasm_internal.wasm'};
let seg, pose;
const segmenter = () => seg ??= ImageSegmenter.createFromOptions(FS, {baseOptions:{modelAssetPath:'/vendor/pose/clothes.tflite'}, runningMode:'IMAGE', outputCategoryMask:false, outputConfidenceMasks:true}).catch(e => { seg = null; throw e });
const poser = () => pose ??= PoseLandmarker.createFromOptions(FS, {baseOptions:{modelAssetPath:'/vendor/pose/lite.task'}, runningMode:'IMAGE', numPoses:1}).catch(e => { pose = null; throw e });
const resetPoser = () => { pose = null }; // cutClothes 안의 지역 변수 pose와 이름이 겹쳐 함수로 비워요
// MediaPipe는 일부 홀수 크기(예: 513×768)에서 WASM이 죽고 탭이 멈춰요: 가로세로를 4의 배수로 맞춘 사본을 넘겨요
const mpSize = cv => { const q = v => Math.max(4, Math.round(v / 4) * 4), w = q(cv.width), h = q(cv.height);
  if (w === cv.width && h === cv.height) return cv;
  const c = Object.assign(document.createElement('canvas'), {width:w, height:h}); c.getContext('2d').drawImage(cv, 0, 0, w, h); return c };

// 위아래를 자를 줄: 자세(어깨·허리·무릎·발목)로 범위를 잡고, 그 안에서 옷 색이 바뀌는 줄(상의↔하의 경계)을 찾아요.
// 사람을 못 찾으면 null이라 옷 영역 전체를 남겨요
async function cutLine(cv, cat, prob, mw, mh, p){
  const H = cv.height;
  const sm = Object.assign(document.createElement('canvas'), {width:mw, height:mh}).getContext('2d');
  sm.drawImage(cv, 0, 0, mw, mh); const px = sm.getImageData(0, 0, mw, mh).data;
  // 한 줄 색은 위아래 2줄씩 묶어 평균해요(가로 줄무늬가 경계로 잡히지 않게)
  const row = Y => { const r0 = Math.floor(Y * mh / H); let c = [0, 0, 0], n = 0;
    for (let r = Math.max(0, r0 - 2); r <= Math.min(mh - 1, r0 + 2); r++) for (let x = 0; x < mw; x++){ const i = r * mw + x; if (prob[i] > .6){ c[0] += px[i*4]; c[1] += px[i*4+1]; c[2] += px[i*4+2]; n++ } }
    return n >= 12 ? c.map(v => v / n) : null };
  const avg = (y0, y1) => { const rs = []; for (let Y = y0; Y < y1; Y += H / mh) { const c = row(Y); if (c) rs.push(c) } return rs.length ? [0, 1, 2].map(k => rs.reduce((s, c) => s + c[k], 0) / rs.length) : null };
  const dist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  // from에서 to 쪽으로 한 줄씩 가며 기준 색과 3줄 연속 다르면 그 자리에서 잘라요
  const edge = (ref, from, to) => { if (!ref) return null; const st = (to > from ? 1 : -1) * H / mh; let k = 0;
    for (let Y = from; st > 0 ? Y < to : Y > to; Y += st){ const c = row(Y); k = c && dist(c, ref) > 50 ? k + 1 : 0; if (k === 3) return Y - 2 * st } return null };
  if (!p){
    // 머리가 잘린 사진·마네킹처럼 사람을 못 찾으면: 옷 영역의 위아래 끝 안에서만 색 경계를 찾아요(없으면 전체 유지)
    const rows = []; for (let Y = 0; Y < H; Y += H / mh) if (row(Y)) rows.push(Y);
    if (rows.length < 4) return null;
    const a = rows[0], b = rows[rows.length - 1], L = b - a;
    if (cat === 'top' || cat === 'outer') return {max: edge(avg(a + L * .15, a + L * .5), a + L * .5, b)};
    if (cat === 'bottom') return {min: edge(avg(a + L * .75, b - L * .05), a + L * .6, a)};
    return null;
  }
  const y = i => p[i].y * H, sh = (y(11) + y(12)) / 2, hip = (y(23) + y(24)) / 2, knee = (y(25) + y(26)) / 2, ankle = (y(27) + y(28)) / 2, t = hip - sh;
  if (!(t > 0)) return null;
  const neck = sh - t * .15; // 어깨 위(머리카락 등)는 옷으로 잘못 잡혀도 빼요
  if (cat === 'top' || cat === 'outer'){
    const ref = avg(sh + t * .25, hip - t * .15), end = cat === 'outer' ? ankle : hip + t * .5;
    return {min: neck, max: edge(ref, hip - t * .2, end) ?? (cat === 'outer' ? knee : hip + t * .2)};
  }
  if (cat === 'bottom') return {min: edge(avg(hip + t * .5, knee), hip + t * .3, hip - t * .6) ?? hip - t * .28};
  return null;
}

// 옷과 떨어진 작은 조각(흰 벽·소품을 옷으로 잘못 본 부분)을 지워요. 가장 큰 덩어리의 35% 이상인 덩어리만 남겨요(신발 한 켤레처럼 나뉜 옷은 유지)
export function keepMain(al, w, h, ratio = .35){
  const lab = new Int32Array(w * h), sizes = [0], st = [];
  for (let s = 0; s < al.length; s++){
    if (!al[s] || lab[s]) continue;
    const id = sizes.length; let n = 0; lab[s] = id; st.push(s);
    while (st.length){ const i = st.pop(), x = i % w; n++;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < al.length && al[j] && !lab[j]){ lab[j] = id; st.push(j) } }
    sizes.push(n);
  }
  const big = Math.max(0, ...sizes);
  for (let i = 0; i < al.length; i++) if (lab[i] && sizes[lab[i]] < big * ratio) al[i] = 0;
  return al;
}

// 옷 가장자리에 붙어 남은 배경(흰 벽 등)을 지워요: 지워진 바깥에서 시작해 배경색과 비슷한 픽셀만 따라 들어가요.
// 옷이 어두운 색이면 바깥과 이어진 거의 흰 픽셀도 배경으로 봐요. 옷 색이 배경과 비슷하면(흰 셔츠·흰 벽) 옷을 지울 수 있어 건너뛰어요
export function cleanEdge(px, org, w, h){
  const cnt = new Map(); let best = 0, bg = null, lum = [];
  for (let i = 0; i < w * h; i++){
    const o = i * 4;
    if (px[o + 3] === 0){ const k = (org[o] >> 4) << 8 | (org[o + 1] >> 4) << 4 | org[o + 2] >> 4, c = (cnt.get(k) || 0) + 1; cnt.set(k, c); if (c > best){ best = c; bg = [org[o], org[o + 1], org[o + 2]] } }
    else if (px[o + 3] > 200 && i % 7 === 0) lum.push(.3 * px[o] + .59 * px[o + 1] + .11 * px[o + 2]);
  }
  if (!bg || !lum.length) return 0;
  lum.sort((a, b) => a - b); const mid = lum[lum.length >> 1], bgLum = .3 * bg[0] + .59 * bg[1] + .11 * bg[2];
  if (Math.abs(mid - bgLum) < 40) return 0;
  const dark = mid < 150, near = o => Math.max(Math.abs(px[o] - bg[0]), Math.abs(px[o + 1] - bg[1]), Math.abs(px[o + 2] - bg[2])) < 40 || dark && Math.min(px[o], px[o + 1], px[o + 2]) > 215;
  const st = [], seen = new Uint8Array(w * h); let n = 0;
  for (let i = 0; i < w * h; i++) if (px[i * 4 + 3] === 0){ seen[i] = 1; st.push(i) }
  while (st.length){ const i = st.pop(), x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !seen[j]){ seen[j] = 1; if (near(j * 4)){ px[j * 4 + 3] = 0; n++; st.push(j) } } }
  return n;
}

// 상의·아우터·하의만 처리해요. 옷이 거의 없으면(사람이 없는 상품 사진 등) null을 돌려줘요
export async function cutClothes(img, cat){
  if (!['top','outer','bottom','all'].includes(cat)) return null; // all: 사람만 지우고 옷 전체(자동 분류용)
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const cv = Object.assign(document.createElement('canvas'), {width:w, height:h}), cx = cv.getContext('2d');
  cx.drawImage(img, 0, 0, w, h);
  const org = cx.getImageData(0, 0, w, h).data;
  const mp = mpSize(cv);
  let r; try { r = (await segmenter()).segment(mp) } catch (e) { seg = null; throw e } // 죽은 모듈은 다음에 새로 만들어요
  const m = r.confidenceMasks[4], mw = m.width, mh = m.height, prob = m.getAsFloat32Array().slice();
  // 사람(자세·피부·머리카락)이 안 보이면 상품 사진이에요: 이 모델은 사람 옷용이라 조각나게 잘라서, 단색 배경 지우기에 맡겨요(null)
  const [hair, body, face] = [1, 2, 3].map(k => r.confidenceMasks[k].getAsFloat32Array());
  let skin = 0; for (let i = 0; i < prob.length; i++) if (Math.max(hair[i], body[i], face[i]) > .5) skin++;
  r.close?.();
  const pose = await poser().then(x => x.detect(mp).landmarks[0]).catch(e => (resetPoser(), console.warn('pose', e), undefined));
  // 자세 모델은 상품 사진(점퍼 등)에서도 사람을 지어내요. 그때는 손목이 거의 안 보여서(가시도 0.5 미만) 손목·피부로 함께 판단해요
  const wrists = pose ? Math.min(pose[15].visibility ?? 0, pose[16].visibility ?? 0) : 0;
  if (!(skin >= prob.length * .01 || wrists >= .5 && skin >= prob.length * .001)) return null;
  // shortcut: 손을 주머니에 넣고 얼굴이 거의 안 보이는 착용 사진은 상품 사진으로 보고 단색 배경 지우기·원본으로 넘어가요
  const line = cat === 'all' ? null : await cutLine(cv, cat, prob, mw, mh, pose).catch(e => (console.warn('cut line', e), null));
  const a = Object.assign(document.createElement('canvas'), {width:mw, height:mh}), ax = a.getContext('2d'), ad = ax.createImageData(mw, mh);
  let n = 0;
  for (let i = 0; i < prob.length; i++){
    const y = (Math.floor(i / mw) + .5) * h / mh;
    if ((line?.max != null && y > line.max) || (line?.min != null && y < line.min)) continue;
    const v = Math.max(0, Math.min(1, (prob[i] - .4) * 5)); // 옷일 확률 0.4~0.6 사이를 부드러운 가장자리로
    ad.data[i*4+3] = Math.round(v * 255);
  }
  const al0 = Uint8Array.from({length:mw * mh}, (_, i) => ad.data[i*4+3]), all = al0.reduce((s, v) => s + (v > 127), 0);
  const al = keepMain(al0.slice(), mw, mh);
  for (let i = 0; i < al.length; i++){ ad.data[i*4+3] = al[i]; if (al[i] > 127) n++ }
  if (n < all * .6) return null; // 여러 조각으로 흩어지면 옷을 제대로 못 찾은 거예요(원본·단색 배경 지우기로)
  if (n < prob.length * .03) return null;
  ax.putImageData(ad, 0, 0);
  // 저해상도 마스크를 부드럽게 늘려 원본에 씌워요
  cx.globalCompositeOperation = 'destination-in'; cx.imageSmoothingQuality = 'high';
  cx.drawImage(a, 0, 0, w, h); cx.globalCompositeOperation = 'source-over';
  const id = cx.getImageData(0, 0, w, h); if (cleanEdge(id.data, org, w, h)) cx.putImageData(id, 0, 0);
  return cv;
}

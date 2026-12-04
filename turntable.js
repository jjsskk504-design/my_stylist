// 360° 돌려보기: AI로 만든 여러 각도의 피팅 사진을 Three.js(WebGL) 위에 놓고, 좌우로 끌면 각도 사이를 부드럽게 이어 보여줘요.
// 브라우저 안에서만 돌아요. 사진 사이의 각도는 두 사진을 겹쳐 보여주는 것이라, 실제 3D 모델은 아니에요.
import * as THREE from './vendor/three.module.min.js';

// frames: [{deg, url}] (deg 오름차순). el 안에 그려요. 돌려받은 객체로 각도를 바꾸거나 정리해요.
export async function mount(el, frames, onAngle){
  const loader = new THREE.TextureLoader();
  const tex = await Promise.all(frames.map(f => loader.loadAsync(f.url)));
  tex.forEach(t => { t.colorSpace = THREE.SRGBColorSpace });
  const degs = frames.map(f => f.deg), lo = degs[0], hi = degs.at(-1);
  const asp = tex[0].image.width / tex[0].image.height;

  const r = new THREE.WebGLRenderer({antialias:true, alpha:true});
  r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  r.domElement.style.touchAction = 'pan-y'; // 세로 스크롤은 페이지로, 가로 끌기는 회전으로
  el.appendChild(r.domElement);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  cam.position.z = 4.2; // 세로 2짜리 판이 화면 높이에 맞아요(tan15° × 4.2 × 2 ≈ 2.25)
  const geo = new THREE.PlaneGeometry(2 * asp, 2);
  const mk = z => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({transparent:true, depthWrite:false})); m.position.z = z; scene.add(m); return m };
  const a = mk(0), b = mk(0.001);

  const fit = () => { const w = el.clientWidth || 300, h = el.clientHeight || 400; r.setSize(w, h, false); cam.aspect = w / h;
    cam.zoom = Math.min(1, (w / h) / asp * 1.1); cam.updateProjectionMatrix() };
  const ro = new ResizeObserver(fit); ro.observe(el); fit();

  let ang = 0, target = 0, seg = -1, drag = null, idle = 0, raf = 0;
  const clamp = v => Math.max(lo, Math.min(hi, v));
  function show(v){
    let i = 0; while (i < degs.length - 2 && v > degs[i + 1]) i++;
    const t = (v - degs[i]) / (degs[i + 1] - degs[i] || 1);
    if (i !== seg){ seg = i; a.material.map = tex[i]; b.material.map = tex[i + 1]; a.material.needsUpdate = b.material.needsUpdate = true }
    b.material.opacity = Math.min(1, Math.max(0, t));
    const tilt = THREE.MathUtils.degToRad((t - 0.5) * 10); // 사진 사이에서 판을 살짝 돌려 입체감만 더해요
    a.rotation.y = b.rotation.y = tilt;
  }
  const down = e => { drag = {x:e.clientX, t:target}; idle = 0; r.domElement.setPointerCapture?.(e.pointerId) };
  const move = e => { if (!drag) return; target = clamp(drag.t - (e.clientX - drag.x) * 0.45) };
  const up = () => { drag = null };
  r.domElement.addEventListener('pointerdown', down);
  r.domElement.addEventListener('pointermove', move);
  r.domElement.addEventListener('pointerup', up);
  r.domElement.addEventListener('pointercancel', up);

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let dir = 1;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    if (!drag && !still && ++idle > 120){ target = clamp(target + dir * 0.6); if (target >= hi || target <= lo) dir = -dir } // 2초 쉬면 천천히 좌우로
    ang += (target - ang) * 0.15;
    show(ang); onAngle?.(Math.round(ang));
    r.render(scene, cam);
  };
  loop();
  return {
    set(v){ target = clamp(+v); idle = 0 },
    dispose(){ cancelAnimationFrame(raf); ro.disconnect(); r.dispose(); geo.dispose(); tex.forEach(t => t.dispose()); a.material.dispose(); b.material.dispose(); r.domElement.remove() },
  };
}

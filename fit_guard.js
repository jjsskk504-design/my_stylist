import {PoseLandmarker} from './vendor/pose/vision_bundle.mjs';

let engine,detectorEngine;
const resetDetector=()=>{engine=null;detectorEngine=null};
function detector(){
  engine ??= PoseLandmarker.createFromOptions({
    wasmLoaderPath:'/vendor/pose/wasm/vision_wasm_internal.js',
    wasmBinaryPath:'/vendor/pose/wasm/vision_wasm_internal.wasm'
  },{baseOptions:{modelAssetPath:'/vendor/pose/lite.task'},runningMode:'IMAGE',numPoses:1,outputSegmentationMasks:true})
    .then(x=>detectorEngine=x).catch(()=>{engine=null;throw Error('신체 보호 모듈을 불러오지 못했어요. 서버를 확인해 주세요.')});
  return engine;
}
// MediaPipe aborts (and stays dead) on some odd sizes such as 513x768, which a 1025x1535 Codex result
// scales to: detect on a sample whose sides are multiples of 4, and rebuild the engine after a failure.
async function detect(src,w,h,max){
  const scale=Math.min(1,max/Math.max(w,h)),q=v=>Math.max(4,Math.round(v*scale/4)*4);
  const sample=canvas(q(w),q(h));
  sample.drawImage(src,0,0,sample.canvas.width,sample.canvas.height);
  const engine=await detector();
  try{return engine.detect(sample.canvas)}
  catch(e){try{engine.close()}catch{} if(detectorEngine===engine)resetDetector(); throw Error('신체 인식에 실패했어요. 다시 시도해 주세요.')}
}
async function pose(image,withSeg=false){
  const result=await detect(image,image.width,image.height,768);
  const p=result.landmarks[0];
  let seg=null;
  try{
    const mk=withSeg&&result.segmentationMasks?.[0];
    if(mk){
      const a=mk.getAsFloat32Array(),c=canvas(mk.width,mk.height),d=c.createImageData(mk.width,mk.height);
      for(let i=0;i<a.length;i++)d.data[i*4+3]=Math.round(a[i]*255);
      c.putImageData(d,0,0);seg=c.canvas;
    }
  }finally{result.close()}
  if(!p || [2,5,11,12,23,24,27,28].some(i=>p[i].visibility<.45))
    throw Error('얼굴과 양발이 모두 보이는 정면 전신 사진이 필요해요.');
  const points=p.map(a=>({x:a.x*image.width,y:a.y*image.height}));
  const mid=i=>({x:(points[i].x+points[i+1].x)/2,y:(points[i].y+points[i+1].y)/2});
  const eye={x:(points[2].x+points[5].x)/2,y:(points[2].y+points[5].y)/2};
  const h=mid(27).y-eye.y;
  if(h<image.height*.45) throw Error('정면 전신 위치를 확인할 수 없어요.');
  return {points,eye,h,visibility:p.map(x=>x.visibility),seg};
}

function canvas(w,h){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  return c.getContext('2d');
}

// Fit a uniform scale and translation, never stretch individual body parts.
// strict=false for the previous result: it was already accepted, so never offer it back as a new result.
async function aligned(blob,ref,w,h,strict=true){
  const im=await createImageBitmap(blob);
  try{
    const q=await pose(im), s=ref.h/q.h;
    const x=ref.eye.x-s*q.eye.x,y=ref.eye.y-s*q.eye.y;
    const drift=i=>Math.hypot(q.points[i].x*s+x-ref.points[i].x,q.points[i].y*s+y-ref.points[i].y)/ref.h;
    if(strict && (Math.abs(s*im.height/h-1)>.1 || [11,12,23,24,25,26,27,28].some(i=>drift(i)>.055)))
      {
      const error=Error('생성된 사진의 자세가 원본과 달라 적용하지 않았어요. 결과를 확인해 주세요.');
      error.generated=blob;
      throw error;
    }
    const out=canvas(w,h);
    out.imageSmoothingQuality='high';
    out.drawImage(im,x,y,im.width*s,im.height*s);
    return out.canvas;
  }finally{im.close()}
}

const bodyRefs=new WeakMap();
// Pose face landmarks can sit ~.03u off on a small full-body face (seen: eyes placed at the nose), which put the
// face masks below the real eyes. Find each pupil as the darkest spot against its surroundings near the pose eye
// and shift all face points (0-10) by the agreed offset. Body points stay as they are for body alignment.
function faceShift(base,ref){
  const {points:p,h:u,w,hPx:h}=ref;
  const r=Math.max(3,Math.round(u*.006)),found=[],mid=(p[2].x+p[5].x)/2;
  for(const i of [2,5]){
    // Stay off the midline and above the nose so a nostril is never taken for a pupil.
    const out=(p[i].x-mid)*.6,lo=p[i].x<mid?p[i].x-.02*u:mid+out,hi=p[i].x<mid?mid+out:p[i].x+.02*u;
    const x0=Math.max(r,Math.round(lo)),x1=Math.min(w-r-1,Math.round(hi));
    const y0=Math.max(r,Math.round(p[i].y-.05*u)),y1=Math.min(h-r-1,Math.round(p[i].y+.006*u));
    if(x1<=x0||y1<=y0)return null;
    const bx=x0-r,by=y0-r,bw=x1-x0+2*r+1,bh=y1-y0+2*r+1,d=base.getImageData(bx,by,bw,bh).data;
    const I=new Float64Array((bw+1)*(bh+1)),g=new Float32Array(bw*bh);
    for(let y=0;y<bh;y++)for(let x=0;x<bw;x++){const j=(y*bw+x)*4,v=.3*d[j]+.59*d[j+1]+.11*d[j+2];g[y*bw+x]=v;I[(y+1)*(bw+1)+x+1]=v+I[y*(bw+1)+x+1]+I[(y+1)*(bw+1)+x]-I[y*(bw+1)+x]}
    const box=(x,y)=>(I[(y+r+1)*(bw+1)+x+r+1]-I[(y-r)*(bw+1)+x+r+1]-I[(y+r+1)*(bw+1)+x-r]+I[(y-r)*(bw+1)+x-r])/(2*r+1)**2;
    let best=0,bxy=null;
    for(let y=r;y<bh-r;y++)for(let x=r;x<bw-r;x++){const sc=g[y*bw+x]-box(x,y);if(sc<best){best=sc;bxy={x:bx+x,y:by+y}}}
    if(!bxy||best>-25)return null;
    found.push({dx:bxy.x-p[i].x,dy:bxy.y-p[i].y});
  }
  // Both pupils must agree, otherwise one of them hit a strand of hair: keep the pose points.
  if(Math.abs(found[0].dy-found[1].dy)>.012*u||Math.abs(found[0].dx-found[1].dx)>.015*u)return null;
  return {dx:(found[0].dx+found[1].dx)/2,dy:(found[0].dy+found[1].dy)/2};
}
const facePoints=ref=>{const f=ref.face;if(!f)return ref.points;return ref.points.map((a,i)=>i<=10?{x:a.x+f.dx,y:a.y+f.dy}:a)};
const faceEye=ref=>{const p=facePoints(ref);return {x:(p[2].x+p[5].x)/2,y:(p[2].y+p[5].y)/2}};

async function bodyRef(original){
  let ref=bodyRefs.get(original);
  if(!ref){
  const src=await createImageBitmap(original,{resizeQuality:'high'});
  const scale=Math.min(1,2048/Math.max(src.width,src.height));
  const w=Math.round(src.width*scale),h=Math.round(src.height*scale);
  const base=canvas(w,h);
  base.imageSmoothingQuality='high';
  try{base.drawImage(src,0,0,w,h)}finally{src.close()}
  ref={...await pose(base.canvas,true),w,hPx:h,base:base.canvas};
  ref.face=faceShift(base,ref);
  // Person silhouette at full size; without one, a head-sized ellipse.
  const seg=canvas(w,h);
  if(ref.seg)seg.drawImage(ref.seg,0,0,w,h);
  else{const e=faceEye(ref);seg.beginPath();seg.ellipse(e.x,e.y-.02*ref.h,.085*ref.h,.12*ref.h,0,0,2*Math.PI);seg.fill()}
  ref.seg=seg;
  bodyRefs.set(original,ref);
  }
  return ref;
}

// Protected areas. Codex (built-in image_gen) takes no edit mask, so the engine keeps the AI result only inside
// the garment areas of the fitted slots and copies the original photo pixel for pixel everywhere it protects:
// the head (face, hair, ears, eyes, nose, mouth, jaw, with a little background around it). Hands are not
// locked: a pose landmark circle also copied the old trousers beside the hand (no hand segmentation here).
// Nothing is regenerated, blended by skin colour or colour-corrected there. A worn hat or glasses open only
// their own band. Used by every fitting path (prepare for Codex fits, restoreFaceOn for the others).
const FACE_PTS=[0,2,5,9,10,7,8]; // nose, eyes, mouth corners, ears

function similarity(src,dst){
  const n=src.length;
  let sx=0,sy=0,dx=0,dy=0;
  for(let i=0;i<n;i++){sx+=src[i].x;sy+=src[i].y;dx+=dst[i].x;dy+=dst[i].y}
  sx/=n;sy/=n;dx/=n;dy/=n;
  let a=0,b=0,ss=0;
  for(let i=0;i<n;i++){
    const x=src[i].x-sx,y=src[i].y-sy,X=dst[i].x-dx,Y=dst[i].y-dy;
    a+=x*X+y*Y;b+=x*Y-y*X;ss+=x*x+y*y;
  }
  const c=a/ss,s=b/ss;
  return {c,s,tx:dx-(c*sx-s*sy),ty:dy-(s*sx+c*sy),scale:Math.hypot(c,s),angle:Math.atan2(s,c)};
}

// Binary dilation by a square of radius r (separable running sums).
function dilate(B,w,h,r){
  const T=new Uint8Array(w*h),O=new Uint8Array(w*h);
  for(let y=0;y<h;y++){let s=0;const row=y*w;
    for(let x=-r;x<w;x++){if(x+r<w)s+=B[row+x+r];if(x-r-1>=0)s-=B[row+x-r-1];if(x>=0)T[row+x]=s>0?1:0}}
  for(let x=0;x<w;x++){let s=0;
    for(let y=-r;y<h;y++){if(y+r<h)s+=T[(y+r)*w+x];if(y-r-1>=0)s-=T[(y-r-1)*w+x];if(y>=0)O[y*w+x]=s>0?1:0}}
  return O;
}

// Alpha mask (original coordinates) of the protected head.
function headLock(ref,worn){
  const {h:u,w,hPx:h,seg,visibility:v}=ref,p=facePoints(ref),e=faceEye(ref);
  const mouth=(p[9].y+p[10].y)/2,chin=mouth+.9*(mouth-e.y);
  // Fully original down to just under the chin, then the AI's neck and collar take over within `fade`.
  const neck=chin+.01*u,fade=.018*u,m=Math.max(2,Math.round(.022*u));
  const x0=Math.max(0,Math.floor(e.x-.22*u)),x1=Math.min(w,Math.ceil(e.x+.22*u)),bw=x1-x0,bh=Math.min(h,Math.ceil(neck+fade));
  if(bw<4||bh<4)return null;
  const S=seg.getImageData(x0,0,bw,bh).data,B=new Uint8Array(bw*bh);
  for(let i=0;i<B.length;i++)B[i]=S[i*4+3]>127?1:0;
  // A margin of the original background around the hair, so a larger AI hairstyle never shows behind it.
  const D=dilate(B,bw,bh,m),dc=canvas(bw,bh),di=dc.createImageData(bw,bh);
  for(let i=0;i<D.length;i++)di.data[i*4+3]=D[i]*255;
  dc.putImageData(di,0,0);
  const out=canvas(w,h);
  // Feather only inside the margin: the head itself stays fully opaque.
  out.filter='blur('+m*.35+'px)';out.drawImage(dc.canvas,x0,0);out.filter='none';
  out.drawImage(seg.canvas,0,0);
  const cut=(y0,y1,down)=>{ // fade the lock out between y0 and y1
    const g=out.createLinearGradient(0,y0,0,y1);
    g.addColorStop(0,down?'rgba(0,0,0,0)':'#000');g.addColorStop(1,down?'#000':'rgba(0,0,0,0)');
    out.globalCompositeOperation='destination-out';out.fillStyle=g;
    out.fillRect(0,down?y0:0,w,down?h-y0:y1);out.globalCompositeOperation='source-over';
  };
  cut(neck,neck+fade,true);
  // Under the chin only the neck: the original shoulders must never land on the new collar.
  const nh=Math.abs(p[2].x-p[5].x)*1.1;
  out.globalCompositeOperation='destination-out';
  out.fillRect(0,chin,e.x-nh,h);out.fillRect(e.x+nh,chin,w,h);
  out.globalCompositeOperation='source-over';
  out.globalCompositeOperation='destination-out';
  if(worn.includes('hat')){
    // The hat (and the hair it covers) is the AI's above the brows; brows, eyes and everything below stay original.
    const brow=e.y-.026*u,g=out.createLinearGradient(0,brow-.008*u,0,brow+.004*u);
    g.addColorStop(0,'#000');g.addColorStop(1,'rgba(0,0,0,0)');out.fillStyle=g;out.fillRect(0,0,w,brow+.004*u);
  }
  if(worn.includes('acc:안경')){
    // Lenses, bridge and temples up to the ears.
    const ear=v[7]>=.5&&v[8]>=.5?Math.abs(p[7].x-p[8].x)/2+.01*u:.075*u;
    // Only over the original head: outside it the band showed the AI's background as white smudges by the ears.
    const b=canvas(w,h);
    b.filter='blur('+Math.max(1,u*.003)+'px)';
    b.beginPath();b.ellipse(e.x,e.y,.068*u,.03*u,0,0,2*Math.PI);b.fill();
    b.fillRect(e.x-ear,e.y-.012*u,2*ear,.022*u);b.filter='none';
    b.globalCompositeOperation='destination-in';b.drawImage(seg.canvas,0,0);
    out.drawImage(b.canvas,0,0);
  }
  out.globalCompositeOperation='source-over';
  return out.canvas;
}

// Where the AI drew the head relative to the original, from the nose and mouth (never under a hat or glasses):
// the best normalized cross-correlation shift within ±.02u.
const lowerFace=ref=>{const p=facePoints(ref),mouth=(p[9].y+p[10].y)/2;return {x:faceEye(ref).x,y:(p[0].y+mouth)/2+.012*ref.h}};
function headShift(src,dst,c,u){
  const w=dst.canvas.width,h=dst.canvas.height;
  // Nose to chin in one patch: a small nose-mouth patch could lock a nostril onto the lip line (seen: 23px off).
  const hw=Math.round(.04*u),hh=Math.round(.045*u),R=Math.round(.02*u);
  const x0=Math.round(c.x-hw),y0=Math.round(c.y-hh),pw=2*hw,ph=2*hh;
  if(x0-R<0||y0-R<0||x0+pw+R>w||y0+ph+R>h||pw<6)return {dx:0,dy:0};
  const gray=(d,i)=>.3*d[i]+.59*d[i+1]+.11*d[i+2];
  const a=src.getImageData(x0,y0,pw,ph).data,b=dst.getImageData(x0-R,y0-R,pw+2*R,ph+2*R).data,bw=pw+2*R;
  const F=[];let ma=0;
  for(let y=0;y<ph;y+=2)for(let x=0;x<pw;x+=2){const v=gray(a,(y*pw+x)*4);F.push([x,y,v]);ma+=v}
  ma/=F.length;
  let best=-2,bx=0,by=0;
  for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){
    let mb=0;for(const [x,y] of F)mb+=gray(b,((y+R+dy)*bw+x+R+dx)*4);mb/=F.length;
    let num=0,vb=0,va=0;
    for(const [x,y,v] of F){const g=gray(b,((y+R+dy)*bw+x+R+dx)*4)-mb,f=v-ma;num+=f*g;vb+=g*g;va+=f*f}
    const ncc=num/Math.sqrt(va*vb+1e-6);
    if(ncc>best){best=ncc;bx=dx;by=dy}
  }
  return best>.5?{dx:bx,dy:by}:{dx:0,dy:0};
}

// Copy the original photo through the lock masks (exact pixels where a mask is opaque).
function lockOriginal(out,ref,masks,T){
  const W=out.canvas.width,H=out.canvas.height;
  for(const m of masks){
    if(!m)continue;
    const t=canvas(W,H);
    if(T)t.setTransform(T.c,T.s,-T.s,T.c,T.tx,T.ty);
    t.drawImage(m,0,0);
    t.globalCompositeOperation='source-in';
    t.drawImage(ref.base,0,0);
    out.drawImage(t.canvas,0,0);
  }
}

const slotSet=list=>[...new Set(list.map(k=>k.replace(/:layer:[2-9]$/, '')))];

// Results applied as they are ('이 결과 적용' after a pose warning, and the free engines): the AI frame is kept,
// and the original head is moved onto the AI head (similarity fit on face landmarks), pixels unchanged.
export async function restoreFaceOn(original,generated,worn){
  worn=slotSet(worn);
  const ref=await bodyRef(original);
  const im=await createImageBitmap(generated);
  const out=canvas(im.width,im.height);
  out.drawImage(im,0,0);im.close();
  let q;
  try{q=await pose(out.canvas)}catch{return generated}
  const v=ref.visibility,idx=FACE_PTS.filter(i=>i<7||(v[i]>=.6&&q.visibility[i]>=.6));
  const T=similarity(idx.map(i=>ref.points[i]),idx.map(i=>q.points[i]));
  // A head far off in size or tilt is not a fitting result to repair.
  const body=q.h/ref.h;
  if(!(T.scale>body*.7&&T.scale<body*1.45)||Math.abs(T.angle)>.35)return generated;
  // Pose face points are only good to ~10px: fine-tune the placement on the nose and mouth pixels.
  const wo=canvas(out.canvas.width,out.canvas.height);
  wo.setTransform(T.c,T.s,-T.s,T.c,T.tx,T.ty);wo.drawImage(ref.base,0,0);
  const c=lowerFace(ref),d=headShift(wo,out,{x:T.c*c.x-T.s*c.y+T.tx,y:T.s*c.x+T.c*c.y+T.ty},ref.h*T.scale);
  T.tx+=d.dx;T.ty+=d.dy;
  lockOriginal(out,ref,[headLock(ref,worn)],T);
  return new Promise((resolve,reject)=>out.canvas.toBlob(b=>b?resolve(b):reject(Error('결과 저장 실패')),'image/png'));
}

export async function prepare(original,previous,slots,worn){
  slots=slotSet(slots);
  worn=slotSet(worn);
  const ref=await bodyRef(original);
  const {points:p,eye:e,h:u,w,hPx:h}=ref;
  const out=canvas(w,h);
  out.imageSmoothingQuality='high';
  if(!previous){
    const src=await createImageBitmap(original);
    try{out.drawImage(src,0,0,w,h)}finally{src.close()}
  }
  if(previous){
    const im=await createImageBitmap(previous);
    const same=im.width===w && im.height===h;
    if(same)out.drawImage(im,0,0);
    im.close();
    if(!same)out.drawImage(await aligned(previous,ref,w,h,false),0,0);
  }
  const mask=canvas(w,h);
  mask.lineCap=mask.lineJoin='round';
  function line(width,...pts){
    mask.lineWidth=width*u;mask.beginPath();
    for(const pt of pts){const a=typeof pt==='number'?p[pt]:pt;mask.lineTo(a.x,a.y)}
    mask.stroke();
  }
  const ellipse=(x,y,a,b)=>{mask.beginPath();mask.ellipse(x,y,a*u,b*u,0,0,2*Math.PI);mask.fill()};
  const has=k=>slots.includes(k);
  const shoulders=(p[11].y+p[12].y)/2,hips=(p[23].y+p[24].y)/2;
  const center=(p[11].x+p[12].x)/2;
  if(has('top')||has('outer')){
    const long=has('outer');
    mask.fillRect(center-.16*u,shoulders-.066*u,.32*u,hips-shoulders+(long?.39:.118)*u);
    // Hoods and high collars rise above the shoulders: take the generated frame there and feather it into the old background.
    const g=mask.createLinearGradient(0,shoulders-.066*u,0,shoulders+.12*u);
    g.addColorStop(0,'#000');g.addColorStop(1,'rgba(0,0,0,0)');
    mask.fillStyle=g;mask.fillRect(0,0,w,shoulders+.12*u);mask.fillStyle='#000';
  }
  // Connect the two leg masks across the waist and crotch.
  if(has('bottom')){
    const left=Math.min(p[23].x,p[24].x)-.06*u;
    const right=Math.max(p[23].x,p[24].x)+.06*u;
    const top=hips-.065*u;
    // Include the negative space between the legs, including a changed stance.
    mask.beginPath();
    mask.moveTo(left,top);mask.lineTo(right,top);
    for(const j of [25,27])mask.lineTo(Math.max(p[j].x,p[j+1].x)+.055*u,Math.max(p[j].y,p[j+1].y));
    for(const j of [27,25])mask.lineTo(Math.min(p[j].x,p[j+1].x)-.055*u,Math.max(p[j].y,p[j+1].y));
    mask.closePath();mask.fill();
  }
  for(const i of [0,1]){
    if(has('top')||has('outer')) {
      line(.124,11+i,13+i,15+i);
      if(!worn.includes('acc:장갑')&&!worn.includes('bag'))line(.068,15+i,17+i,19+i);
    }
    if(has('bottom')) {
      line(.19,23+i,25+i,27+i);
      ellipse(p[27+i].x,p[27+i].y,.095,.061);
    }
    if(has('shoes')||has('socks')) line(.118,27+i,29+i,31+i);
    if(has('acc:장갑')) line(.085,15+i,17+i,19+i);
    if(has('acc:시계')) ellipse(p[15+i].x,p[15+i].y,.037,.037);
  }
  if(has('bag')||has('etc')){
    for(const side of [-1,1]){
      const edge=center+side*.118*u;
      mask.fillRect(edge,shoulders-.05*u,side*w,h);
    }
    mask.fillRect(center-.16*u,shoulders-.05*u,.32*u,hips-shoulders+.12*u);
  }
  if(has('acc:넥타이')) line(.084,{x:e.x,y:shoulders-.01*u},{x:center,y:hips-.045*u});
  if(has('acc:벨트')) ellipse(center,hips-.036*u,.135,.046);
  if(has('acc:주얼리')) ellipse(center,shoulders+.036*u,.085,.086);
  if(has('acc:머플러')) ellipse(center,shoulders+.048*u,.125,.116);
  // A hat or glasses change takes the whole head from the new result, so old and new accessories never mix;
  // the head lock then puts every original pixel back except the accessory band.
  const headAcc=has('hat')||has('acc:안경');
  return async generated=>{
    const next=await aligned(generated,ref,w,h);
    // Keep one continuous generated body when all main garments are being fitted.
    if(!previous && has('top') && has('bottom')){
      // Use the generated frame continuously; the head is locked to the original below.
      mask.fillRect(0,0,w,h);
    }
    const layer=canvas(w,h);
    layer.filter='blur('+Math.max(1,u*.002)+'px)';
    layer.drawImage(mask.canvas,0,0);layer.filter='none';
    if((has('shoes')||has('socks'))&&!has('bottom')&&slots.every(k=>k==='shoes'||k==='socks'))
      layer.clearRect(0,0,w,Math.min(p[27].y,p[28].y)-u*.04);
    // A changed top/outer may repaint the area around the head (hood, collar); the head lock keeps the head.
    if(previous&&!has('hat')&&!has('acc:안경')&&!has('top')&&!has('outer'))
      layer.clearRect(0,0,w,e.y+.045*u);
    layer.globalCompositeOperation='source-in';layer.drawImage(next,0,0);
    out.drawImage(layer.canvas,0,0);
    if(headAcc){
      // Hat or glasses: take the AI head area moved onto the original head (the body fit leaves the AI head a few
      // px off, which showed a second nose inside the glasses band), so the accessory sits on the original face.
      const s=headShift(ref.base.getContext('2d'),next.getContext('2d'),lowerFace(ref),u),hl=canvas(w,h);
      hl.filter='blur('+Math.max(1,u*.008)+'px)';
      hl.beginPath();hl.ellipse(e.x,e.y-.045*u,.1*u,.12*u,0,0,2*Math.PI);hl.fill();hl.filter='none';
      hl.globalCompositeOperation='source-in';hl.drawImage(next,-s.dx,-s.dy);
      out.drawImage(hl.canvas,0,0);
    }
    lockOriginal(out,ref,[headLock(ref,worn)]);
    return new Promise((resolve,reject)=>out.canvas.toBlob(b=>b?resolve(b):reject(Error('결과 저장 실패')),'image/png'));
  };
}

// Home only. Keep the original and the persisted fitting result untouched.

export async function studioPerson(img){
  await img.decode();
  const scale=Math.min(1,1536/Math.max(img.naturalWidth,img.naturalHeight));
  const w=Math.round(img.naturalWidth*scale),h=Math.round(img.naturalHeight*scale);
  const ctx=canvas(w,h);ctx.drawImage(img,0,0,w,h);
  const result=await detect(ctx.canvas,w,h,768);
  try{
    const mask=result.segmentationMasks?.[0];
    if(!mask)throw Error('no mask');
    const prob=mask.getAsFloat32Array(),pixels=ctx.getImageData(0,0,w,h),d=pixels.data;
    const clamp=v=>Math.max(0,Math.min(1,v));
    const ankle=Math.min(...[27,28].map(i=>result.landmarks[0][i].y));
    for(let y=0;y<h;y++){
      const row=y*w, left=(row+Math.floor(w*.08))*4,right=(row+Math.floor(w*.92))*4;
      const bg=[0,1,2].map(k=>(d[left+k]+d[right+k])/2);
      const studio=Math.min(...bg)>185 && Math.max(...bg)-Math.min(...bg)<36;
      for(let x=0;x<w;x++){
        const j=4*(row+x),p=prob[Math.floor(y*mask.height/h)*mask.width+Math.floor(x*mask.width/w)];
        const dist=Math.max(...bg.map((v,k)=>Math.abs(d[j+k]-v)));
        let a=clamp((p-.38)*4);
        if(studio){
          const foot=y/h>ankle-.042;
          const edge=clamp((dist-12)/30);
          a=Math.max(a,edge*clamp((p-.015)*14));
          if(!foot && p<.94)a*=clamp((dist-6)/13);
          if(foot && p<.65)a*=clamp((dist-4)/10);
        }
        d[j+3]=Math.round(d[j+3]*a);
      }
    }
    refineStudioEdges(d,w,h,result.landmarks[0]);
    ctx.putImageData(pixels,0,0);
    return ctx.canvas.toDataURL('image/png');
  }finally{result.close()}
}

// Correct narrow light leaks between two dark cuff fragments, never across shoes.
function refineStudioEdges(d,w,h,pts){
  const gray=i=>d[i*4+1], radius=Math.max(2,Math.round(h*.004));
  for(const leg of [27,28]){
    const x0=Math.round(pts[leg].x*w),y0=Math.round(pts[leg].y*h);
    const nearby=[];
    for(let x=Math.max(0,x0-Math.round(h*.055));x<Math.min(w,x0+h*.055);x++){
      let start=0;
      for(let y=Math.max(0,y0-Math.round(.06*h));y<Math.min(h,y0+.035*h);y++){
        const i=y*w+x;
        if(gray(i)<78 && d[i*4+3]>200){
          if(start && y-start>h*.009 && y-start<h*.033 && gray(Math.floor((start+y)/2)*w+x)>135)
            nearby.push({x,start,y});
          start=y;
        }
      }
    }
    for(const {x,start,y} of nearby){
      if(nearby.filter(a=>Math.abs(a.start-start)<h*.006).length<h*.021)continue;
      const src=(start-radius)*w+x;
      if(gray(src)>78)continue;
      for(let row=start;row<y;row++){
        const i=row*w+x;
        for(let c=0;c<3;c++)d[4*i+c]=d[4*src+c];
        d[4*i+3]=255;
      }
    }
  }
  // Matte decontamination only along the light studio silhouette.
  const src=d.slice();
  const ankles=[27,28].map(k=>pts[k]).sort((a,b)=>a.x-b.x);
  const knees=[25,26].map(k=>pts[k]).sort((a,b)=>a.x-b.x);
  const hipY=(pts[23].y+pts[24].y)*.5;
  const footY=Math.min(...ankles.map(pt=>pt.y));
  const darkLegs=knees.every(pt=>gray(Math.round(pt.y*h)*w+Math.round(pt.x*w))<85);
  const handY=(pts[15].y+pts[16].y)*.5;
  for(let y=radius;y<h-radius;y++){
    if(Math.min(gray(y*w+5),gray((y+1)*w-5))<180)continue;
    for(let x=radius;x<w-radius;x++){
      const i=y*w+x,j=i*4;
      if(!src[j+3])continue;
      let outside=false,inner=i;
      for(const k of [i-radius,i+radius,i-radius*w,i+radius*w]){
        if(src[4*k+3]<70)outside=true;
        if(src[k*4+3]>180 && src[k*4+1]<src[inner*4+1])inner=k;
      }
      const tone=src[j+1], neutral=Math.abs(src[j]-src[j+2])<28;
      const legGap=darkLegs && y>h*(hipY+.09) && y<h*(footY-.016) &&
        x>w*ankles[0].x && x<w*ankles[1].x;
      const hand=y>h*handY && y<h*(handY+.085) &&
        [15,16].some(k=>Math.abs(x-pts[k].x*w)<.039*h);
      if(legGap && neutral && tone>64){
        d[j+3]*=Math.max(0,(113-tone)/49);
      }else if(hand && neutral && tone>195){
        d[j+3]*=Math.max(0,(223-tone)/28);
      }
      if(!outside)continue;
      const diff=src[j+1]-src[inner*4+1];
      if(diff>28){
        const a=Math.max(0,Math.min(1,(218-src[j+1])/Math.max(35,218-src[inner*4+1])));
        d[j+3]*=a*a;
        for(let k=0;k<3;k++)d[j+k]=src[inner*4+k];
      }
    }
  }
}

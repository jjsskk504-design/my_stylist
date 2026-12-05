import {PoseLandmarker} from './vendor/pose/vision_bundle.mjs';

let engine;
async function pose(image){
  engine ??= PoseLandmarker.createFromOptions({
    wasmLoaderPath:'/vendor/pose/wasm/vision_wasm_internal.js',
    wasmBinaryPath:'/vendor/pose/wasm/vision_wasm_internal.wasm'
  },{baseOptions:{modelAssetPath:'/vendor/pose/lite.task'},runningMode:'IMAGE',numPoses:1})
    .catch(()=>{engine=null;throw Error('신체 보호 모듈을 불러오지 못했어요. 서버를 확인해 주세요.')});
  const p=(await engine).detect(image).landmarks[0];
  if(!p || [2,5,11,12,23,24,27,28].some(i=>p[i].visibility<.45))
    throw Error('얼굴과 양발이 모두 보이는 정면 전신 사진이 필요해요.');
  const points=p.map(a=>({x:a.x*image.width,y:a.y*image.height}));
  const mid=i=>({x:(points[i].x+points[i+1].x)/2,y:(points[i].y+points[i+1].y)/2});
  const eye={x:(points[2].x+points[5].x)/2,y:(points[2].y+points[5].y)/2};
  const h=mid(27).y-eye.y;
  if(h<image.height*.45) throw Error('정면 전신 위치를 확인할 수 없어요.');
  return {points,eye,h};
}

function canvas(w,h){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  return c.getContext('2d');
}

// Fit a uniform scale and translation, never stretch individual body parts.
async function aligned(blob,ref,w,h){
  const im=await createImageBitmap(blob);
  try{
    const q=await pose(im), s=ref.h/q.h;
    const x=ref.eye.x-s*q.eye.x,y=ref.eye.y-s*q.eye.y;
    const drift=i=>Math.hypot(q.points[i].x*s+x-ref.points[i].x,q.points[i].y*s+y-ref.points[i].y)/ref.h;
    if(Math.abs(s*im.height/h-1)>.1 || [11,12,23,24,25,26,27,28].some(i=>drift(i)>.055))
      throw Error('체형이나 자세가 크게 달라져 기존 사진을 유지했어요.');
    const out=canvas(w,h);
    out.drawImage(im,x,y,im.width*s,im.height*s);
    return out.canvas;
  }finally{im.close()}
}

export async function prepare(original,previous,slots,worn){
  const src=await createImageBitmap(original,{resizeQuality:'high'});
  const scale=Math.min(1,2048/Math.max(src.width,src.height));
  const w=Math.round(src.width*scale),h=Math.round(src.height*scale);
  const out=canvas(w,h);
  try{out.drawImage(src,0,0,w,h)}finally{src.close()}
  const ref=await pose(out.canvas), {points:p,eye:e,h:u}=ref;
  if(previous){
    const im=await createImageBitmap(previous);
    const same=im.width===w && im.height===h;
    if(same)out.drawImage(im,0,0);
    im.close();
    if(!same)out.drawImage(await aligned(previous,ref,w,h),0,0);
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
  }
  for(const i of [0,1]){
    if(has('top')||has('outer')) line(.124,11+i,13+i,15+i);
    if(has('bottom')) line(.157,23+i,25+i,27+i);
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
  if(!has('shoes')&&!has('socks')){
    for(const i of [0,1]){
      const ankle=p[27+i];
      mask.clearRect(ankle.x-.073*u,ankle.y+.013*u,.146*u,.13*u);
    }
  }
  if(has('acc:벨트')) ellipse(center,hips-.036*u,.135,.046);
  if(has('acc:주얼리')||has('acc:머플러')) ellipse(center,shoulders+.036*u,.133,.155);
  if(has('hat')) ellipse(e.x,e.y-.081*u,.115,.091);
  if(has('acc:안경')) ellipse(e.x,e.y,.075,.024);
  return async generated=>{
    const next=await aligned(generated,ref,w,h);
    const layer=canvas(w,h);
    layer.filter='blur('+Math.max(1,u*.006)+'px)';
    layer.drawImage(mask.canvas,0,0);layer.filter='none';
    layer.globalCompositeOperation='source-in';layer.drawImage(next,0,0);
    out.drawImage(layer.canvas,0,0);
    // Restore original face except where a worn accessory actually overlaps it.
    const face=canvas(w,h);
    face.beginPath();face.ellipse(e.x,e.y+.014*u,.062*u,.065*u,0,0,2*Math.PI);face.fill();
    if(worn.includes('hat'))face.clearRect(0,0,w,e.y-.029*u);
    if(worn.includes('acc:안경'))face.clearRect(0,e.y-.024*u,w,.048*u);
    const soft=canvas(w,h);
    soft.filter='blur('+Math.max(1,u*.006)+'px)';
    soft.drawImage(face.canvas,0,0);
    soft.filter='none';
    soft.globalCompositeOperation='source-in';
    const raw=await createImageBitmap(original);
    soft.drawImage(raw,0,0,w,h);raw.close();
    if(!previous || has('hat') || has('acc:안경') || has('acc:머플러') || has('acc:주얼리') || has('top') || has('outer') || has('bag') || has('etc'))
      out.drawImage(soft.canvas,0,0);
    return new Promise((resolve,reject)=>out.canvas.toBlob(b=>b?resolve(b):reject(Error('결과 저장 실패')),'image/png'));
  };
}

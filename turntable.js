// A turn is a real video timeline. Reference stills are manual only.
export function mount(modal, refs, saved, motionOK, persist){
  const $=s=>modal.querySelector(s);
  const stage=$('.spin-stage'), video=$('video'), still=$('.spin-stage img'), play=$('.spin-play');
  const strip=$('.spin-strip'), controls=$('.spin-controls'), angle=$('output'), range=$('[type=range]');
  const input=$('[type=file]'), speed=$('select'), msg=$('.hint'), film=$('[data-film]');
  const del=$('[data-delete]');
  let position=0;
  for(const ref of refs){
    const btn=document.createElement('button'), img=new Image();
    img.src=ref.url;img.alt='';img.draggable=false;btn.setAttribute('aria-label',ref.name);
    btn.append(img);strip.append(btn);
  }
  let url='', rec=null, drag=null, frame=0, busy=false;
  const length=()=>rec.end-rec.start;
  const wrap=x=>(x%1+1)%1;
  const update=()=>{
    if(!rec || video.hidden) return;
    const deg=Math.min(359,Math.max(0,Math.round((video.currentTime-rec.start)*360/length())));
    range.value=deg;
    angle.textContent=deg+'°';
    range.setAttribute('aria-valuetext',deg+'도');
  };
  function tick(){
    if(video.paused || video.hidden) return;
    if(!video.loop && video.currentTime>=rec.end) video.currentTime=rec.start;
    update(); frame=requestAnimationFrame(tick);
  }
  function sync(){
    cancelAnimationFrame(frame);
    play.textContent=video.paused?'▶':'Ⅱ';
    play.setAttribute('aria-label',video.paused?'자동 회전':'일시정지');
    if(!video.paused) tick();
  }
  function start(){
    if(video.currentTime>=rec.end || video.currentTime<rec.start) video.currentTime=rec.start;
    video.play().catch(()=>{if(modal.isConnected && !video.hidden) msg.textContent='재생 버튼을 눌러 주세요.'});
  }
  // Keep only the newest drag target while Chrome decodes a frame.
  let pending=null;
  function flushSeek(){
    if(pending===null || video.seeking || !rec || video.hidden) return;
    const target=pending;
    pending=null;
    video.currentTime=target;
  }
  function seek(deg){
    if(!rec || video.hidden) return;
    video.pause();
    const fraction=wrap(deg/360);
    pending=rec.start+length()*fraction;
    range.value=Math.min(359,Math.round(360*fraction));
    angle.textContent=range.value+'°';
    flushSeek();
  }
  function configure(){
    video.loop=rec.start===0 && rec.end===video.duration;
    video.playbackRate=length()/Number(speed.value);
    $('.spin-times').textContent=rec.start.toFixed(2)+' – '+rec.end.toFixed(2)+'초';
    msg.textContent=rec.ai ? (speed.value==='8'?'AI 생성 · 30fps · 각도는 시간 기준 추정':'AI 생성 · 느린 재생 시 30fps 미만') : '영상 속도에 따라 실제 각도와 다를 수 있어요.';
  }
  function mode(active){
    if(!active){pending=null;video.pause()}
    stage.classList.toggle('is-film',active);
    video.hidden=controls.hidden=play.hidden=!active;
    still.hidden=active;strip.hidden=active || refs.length===1;
    film.hidden=active || !rec;del.hidden=!rec;

    if(active){configure();update();if(motionOK()) start()}
  }
  function photo(i){
    position=i; mode(false);
    still.src=refs[i].url;still.alt=angle.textContent=refs[i].name;
    [...strip.children].forEach((b,k)=>b.setAttribute('aria-pressed',String(i===k)));
    if(rec) msg.textContent='';
  }
  function release(){
    pending=null;drag=null;
    cancelAnimationFrame(frame); video.pause();video.removeAttribute('src');video.load();
    if(url) URL.revokeObjectURL(url);
    url='';rec=null;
  }
  async function attach(record,saveNew){
    const test=document.createElement('video'), tmp=URL.createObjectURL(record.blob);
    try {
      await new Promise((resolve,reject)=>{
        test.onloadedmetadata=resolve;test.onerror=()=>reject(Error('재생 가능한 MP4 또는 WebM 파일을 선택해 주세요.'));
        test.preload='metadata';test.src=tmp;
      });
      if(!modal.isConnected) return;
      const d=test.duration;
      if(!Number.isFinite(d) || d<1 || d>120) throw Error('1~120초 길이의 영상만 사용할 수 있어요.');
      record.start??=0; record.end??=d;
      if(saveNew && !await persist(record)) return;
      if(!modal.isConnected) return;
      release();url=tmp;rec=record;speed.value=String(rec.seconds||9);
      video.muted=true;video.src=url;
    } finally {
      test.removeAttribute('src');test.load();
      if(tmp!==url) URL.revokeObjectURL(tmp);
    }
  }
  video.onloadedmetadata=()=>{if(rec){video.currentTime=rec.start;mode(true)}};
  video.onplay=video.onpause=sync;
  video.onseeked=()=>pending===null?update():flushSeek();
  video.onended=()=>{if(!video.hidden && rec) start()};
  video.onerror=()=>{if(rec){photo(0);msg.textContent='영상을 재생할 수 없어요. 파일을 교체해 주세요.'}};
  play.onclick=()=>video.paused?start():video.pause();
  film.onclick=()=>mode(true);
  $('[data-preview]').onclick=()=>photo(0);
  [...strip.children].forEach((b,i)=>b.onclick=()=>photo(i));
  $('[data-front]').onclick=()=>seek(0);
  range.oninput=()=>seek(+range.value);
  speed.onchange=()=>{rec.seconds=+speed.value;configure();persist(rec)};
  function trim(a,b){
    if(b-a<1 || b-a>120){msg.textContent='한 바퀴 구간을 1초 이상 지정해 주세요.';return}
    rec.start=a;rec.end=b;configure();seek(0);persist(rec);
  }
  $('[data-start]').onclick=()=>trim(video.currentTime,rec.end);
  $('[data-end]').onclick=()=>trim(rec.start,video.currentTime);
  $('[data-reset]').onclick=()=>trim(0,video.duration);
  modal.onkeydown=e=>{
    if(!video.hidden && e.code==="Space" && !e.target.closest("input,button,select,summary,label")){e.preventDefault();if(!e.repeat) play.click();return}
    if(video.hidden && refs.length>1 && ["ArrowLeft","ArrowRight","Home"].includes(e.key)){e.preventDefault();return photo(e.key==="Home"?0:(position+refs.length+(e.key==="ArrowLeft"?-1:1))%refs.length)}
    if(video.hidden || e.target.matches('input,select')) return;
    if(['ArrowLeft','ArrowRight','Home'].includes(e.key)){
      e.preventDefault();seek(e.key==='Home'?0:+range.value+(e.key==='ArrowLeft'?-5:5));
    }
  };
  stage.onpointerdown=e=>{
    if((video.hidden && refs.length<2) || e.target===play || e.button!==0 || !e.isPrimary) return;
    if(drag) return;
    video.pause();stage.setPointerCapture(e.pointerId);
    drag={pos:position,id:e.pointerId,x:e.clientX,deg:+range.value};
  };
  stage.onpointermove=e=>{
    if(drag?.id!==e.pointerId) return;
    const dx=(drag.x-e.clientX)/stage.clientWidth;
    if(!video.hidden) return seek(drag.deg+360*dx);
    const i=(drag.pos+Math.round(dx*refs.length)%refs.length+refs.length)%refs.length;
    if(i!==position) photo(i);
  };
  stage.onlostpointercapture=e=>{if(drag?.id===e.pointerId) drag=null};
  async function task(fn){
    if(busy) return;
    busy=input.disabled=del.disabled=true;
    try{await fn()}catch(e){msg.textContent=e.message}
    finally{busy=input.disabled=del.disabled=false}
  }
  del.onclick=()=>task(async()=>{
    if(await persist(null)){release();photo(0);msg.textContent=''}
  });
  input.onchange=()=>{
    const file=input.files[0];input.value='';
    if(file) task(()=>attach({blob:file},true));
  };
  photo(0);
  if(saved) task(()=>attach(saved instanceof Blob?{blob:saved}:saved,false));
  return ()=>{video.onended=null;release()};
}

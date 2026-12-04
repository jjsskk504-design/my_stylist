/* SHOP — AI 패션 검색. index.html이 이 파일을 먼저 읽고 SHOP을 라우터·이벤트에 연결해요.
   쇼핑몰의 공개 상품 검색 API를 찾지 못해 각 사이트의 "검색 결과 페이지"를 열어요(크롤링·가짜 상품 없음).
   사진 속 옷 분석만 서버(shop_search.py)를 써요. */
const SHOP = (() => {
  const CAT = {outer:'아우터', top:'상의', bottom:'하의', shoes:'신발', bag:'가방', hat:'모자', acc:'액세서리', dress:'원피스', other:'기타 의류'};
  // 종류: [분류, 옷장 세부 종류, 같은 말]
  const SUB = {
    '가죽 재킷':['outer','가죽 재킷',['가죽재킷','가죽자켓','가죽 자켓','레더 재킷','레더재킷','레더자켓','라이더 재킷','라이더재킷','라이더자켓']],
    '블레이저':['outer','블레이저',['자켓 정장','수트 재킷']], '코트':['outer','코트',['발마칸','체스터필드']],
    '패딩':['outer','패딩',['다운 재킷','푸퍼','다운재킷']], '바람막이':['outer','바람막이',['윈드브레이커']],
    '재킷':['outer','재킷',['자켓','블루종','점퍼']], '가디건':['top','가디건',['카디건']],
    '반팔':['top','반팔',['반팔티','티셔츠','반소매']], '긴팔':['top','긴팔',['긴팔티','롱슬리브']], '셔츠':['top','셔츠',['남방']],
    '니트':['top','니트',['스웨터']], '맨투맨':['top','맨투맨',['스웨트셔츠','스웻셔츠']], '후드':['top','후드',['후디','후드티','후드집업']],
    '데님':['bottom','데님',['청바지','데님팬츠','데님 팬츠','진']], '슬랙스':['bottom','슬랙스',['정장바지']], '와이드 팬츠':['bottom','와이드 팬츠',['와이드팬츠','통바지']],
    '조거 팬츠':['bottom','조거 팬츠',['조거팬츠','트레이닝 팬츠','스웨트팬츠']], '쇼츠':['bottom','쇼츠',['반바지']],
    '스니커즈':['shoes','스니커즈',[]], '운동화':['shoes','운동화',['러닝화']], '부츠':['shoes','부츠',['첼시부츠','워커']], '로퍼':['shoes','로퍼',[]], '구두':['shoes','구두',['더비','옥스포드']], '샌들':['shoes','샌들',[]],
    '가방':['bag','가방',['백팩','토트백','크로스백','숄더백']], '모자':['hat','모자',['볼캡','비니','캡모자','버킷햇']],
    '벨트':['acc','벨트',[]], '안경':['acc','안경',['선글라스']], '시계':['acc','시계',[]], '머플러':['acc','머플러',['목도리','스카프']], '장갑':['acc','장갑',[]], '주얼리':['acc','주얼리',['목걸이','반지','팔찌']], '넥타이':['acc','넥타이',['타이']]};
  const FIT = {'오버핏':['오버사이즈','루즈핏'], '세미오버핏':['세미오버','릴렉스'], '정핏':['레귤러','레귤러핏','스탠다드'], '슬림핏':['슬림'], '와이드':['와이드핏'], '스트레이트':['일자','스트레이트핏'], '테이퍼드':[]};
  const MAT = {'면':['코튼','면소재'], '린넨':['리넨'], '울':['울 혼방','모직'], '캐시미어':[], '니트':[], '데님':[], '폴리에스터':[], '나일론':[], '가죽':['레더'], '스웨이드':['세무'], '플리스':['후리스'], '다운':['구스'], '캔버스':[]};
  const COL = {black:['검정','검은','검은색','흑색'], white:['흰색','하얀','흰'], gray:['회색','그레이'], navy:['남색'], beige:['베이지색'], brown:['갈색','밤색'], denim:['연청','중청','진청'], blue:['파란','파랑','파란색'], red:['빨간','빨강','빨간색'], green:['초록','녹색'], khaki:['카키색'], burgundy:['와인','버건디'], skyblue:['하늘색','소라색'], pink:['분홍'], purple:['보라'], yellow:['노란','노랑'], orange:['주황'], ivory:['아이보리색','크림'], charcoal:['차콜색','먹색'], camel:['카멜색']};
  // 주소와 검색어 변환은 2026-12-03~04에 각 사이트 검색 결과를 보고 정했어요. term: 공통 검색어 → 그 쇼핑몰 검색어. note: 사이트에 전달되는 조건
  const qs = o => new URLSearchParams(o), noBrand = (q, c) => c.brand ? q.replace(c.brand, '').trim() : q, SITE = '가격과 정렬은 사이트에서 골라 주세요';
  // [찾을 말, 바꿀 말] 목록을 차례로 적용하고 겹친 낱말을 없애요
  const swap = (q, list) => [...new Set(list.reduce((t, [a, b]) => t.replace(a, b), ` ${q} `).split(/\s+/).filter(Boolean))].join(' ');
  const JK = [[/재킷|쟈켓/g, '자켓'], [/데님 자켓/g, '데님자켓']];
  const COLWORD = () => new Set([...COLORS.flatMap(c => [c.n, ...(COL[c.k] || [])]), '라이트', '다크', '딥', '라이트블루', '스카이블루', '스카이', '소라', '민트', '크림', '진회색', '연회색', '라이트그레이', '다크그레이', '다크브라운', '인디고', '연한', '진한']);
  const noColor = q => { const w = COLWORD(), t = q.split(' ').filter(x => !w.has(x)).join(' '); return t || q };
  const noFit = q => q.split(' ').filter(x => !['오버핏','세미오버핏','정핏','슬림핏','오버','릴랙스','릴렉스','크롭'].includes(x)).join(' ') || q;
  const SHIRTJK = /셔츠 ?자켓|셔츠 ?재킷|셔켓|오버 ?셔츠/g, WIDEJEAN = /와이드 ?(?:핏 ?)?(?:데님|청바지|진)(?: ?팬츠)?|(?:데님|청) ?와이드 ?팬츠/g;
  const MSS = {outer:'002', top:'001', bottom:'003', shoes:'103', bag:'004', hat:'101', acc:'101'};
  const STORE = {
    musinsa:{n:'무신사', en:'MUSINSA', w:['무신사','musinsa'], note:'남성·분류·가격 범위·가격 정렬까지 전달해요', term:q => swap(q, JK),
      url:(q, c, sort) => 'https://www.musinsa.com/search/goods?' + qs({keyword:q, gf:'M', ...(MSS[c.cat] ? {category:MSS[c.cat]} : {}), ...(c.min || c.max ? {minPrice:c.min || 0, maxPrice:c.max || 9999999} : {}), ...({low:{sortCode:'LOW_PRICE'}, high:{sortCode:'HIGH_PRICE'}}[sort] || {})})},
    '29cm':{n:'29CM', en:'29CM', w:['29cm','이구씨엠'], note:'가격 범위를 전달해요. 정렬은 사이트에서 골라 주세요', term:q => '남성 ' + swap(q, JK),
      url:(q, c) => 'https://www.29cm.co.kr/store/search?' + qs({keyword:q, ...(c.min || c.max ? {minPrice:c.min || 0, maxPrice:c.max || 9999999} : {})})},
    wconcept:{n:'W컨셉', en:'W CONCEPT', w:['w컨셉','더블유컨셉','wconcept'], note:SITE, noPrice:true, term:q => '남성 ' + swap(q, JK), url:q => 'https://display.wconcept.co.kr/search?' + qs({keyword:q, type:'direct'})},
    ssf:{n:'SSF샵', en:'SSF SHOP', w:['ssf샵','ssf','ssf shop'], note:SITE, noPrice:true, term:q => '남성 ' + swap(q, [[SHIRTJK, '셔켓'], ...JK]), url:q => 'https://www.ssfshop.com/search/result?' + qs({keyword:q})},
    zara:{n:'ZARA', en:'ZARA', w:['자라','zara'], note:`맞는 상품이 없으면 다른 상품이 나올 수 있어요. ${SITE}`, noPrice:true,
      term:(q, c) => swap(noFit(noBrand(q, c)), [[SHIRTJK, '오버셔츠'], [/자켓/g, '재킷'], [/가죽/g, '레더'], [WIDEJEAN, '와이드핏 청바지'], [/니트(?! ?스웨터)/g, '니트 스웨터'], [/스웨터 스웨터/g, '스웨터'], [/차콜/g, '그레이'], [/아이보리/g, '크림'], [/스카이 ?블루/g, '하늘색']]),
      url:q => 'https://www.zara.com/kr/ko/search?' + qs({searchTerm:q, section:'MAN'})},
    uniqlo:{n:'유니클로', en:'UNIQLO', w:['유니클로','uniqlo'], note:`색상과 핏을 빼야 검색돼요. 남성은 사이트에서 골라 주세요. ${SITE}`, noPrice:true,
      term:(q, c) => swap(noFit(noColor(noBrand(q, c))), [[SHIRTJK, '커버롤'], [/자켓/g, '재킷'], [/가죽 ?/g, '레더 '], [WIDEJEAN, '와이드진'], [/니트(?! ?비니)/g, '스웨터'], [/맨투맨/g, '스웨트셔츠'], [/차이나|더블 브레스티드|싱글/g, ''], [/레더 (?:라이더|바이커) 재킷/g, '레더 재킷']]),
      url:q => 'https://www.uniqlo.com/kr/ko/search?' + qs({q})},
    hm:{n:'H&M', en:'H&amp;M', w:['h&m','hm','에이치앤엠'], note:`색상과 핏을 빼야 검색돼요. ${SITE}`, noPrice:true,
      term:(q, c) => '남성 ' + swap(noFit(noColor(noBrand(q, c))), [[SHIRTJK, '셔츠 재킷'], [/자켓/g, '재킷'], [/가죽 ?/g, '레더 '], [/데님 셔츠 재킷/g, '데님 재킷'], [/레더 (?:라이더|바이커) 재킷/g, '레더 재킷'], [/라이더 재킷/g, '바이커 재킷'], [WIDEJEAN, '와이드 진'], [/니트(?! ?비니)/g, '니트 스웨터'], [/스웨터 스웨터/g, '스웨터']]),
      url:q => 'https://www2.hm.com/ko_kr/search-results.html?' + qs({q})},
    ably:{n:'에이블리', en:'ABLY', w:['에이블리','ably'], note:SITE, noPrice:true, term:q => '남성 ' + swap(q, JK), url:q => 'https://mobile.a-bly.com/search/search-result?' + qs({query:q, search_type:'DIRECT'})}};
  const EMPTY = {cat:'', sub:'', color:'', fit:'', material:'', min:null, max:null, brand:'', store:'', extra:''};
  // 사진 아래 버튼 → Gemini 분류
  const GROUP = {outer:['outer'], top:['top','dress'], bottom:['bottom'], shoes:['shoes'], bag:['bag'], acc:['acc','hat','other']};
  const groupOf = cat => Object.keys(GROUP).find(g => GROUP[g].includes(cat));
  const FILE_MSG = 'index.html을 파일로 직접 열어서 AI 분석 서버에 연결할 수 없어요. my_stylist 폴더의 START.bat을 더블클릭해 열어 주세요. 서버가 켜져 있다면 아래 버튼으로 바로 열 수 있어요.';
  const SURE = .6; // 이보다 낮으면 ‘확인 필요’
  const F = {q:'', c:{...EMPTY}, photo:null, regs:[], sel:null, busy:'', res:null, tab:'all', sort:'sim', cfg:null, tok:0, drag:false, auto:{}, err:'', done:false, fix:false, draw:false, pick:null, cat:'', list:[]};
  // 사진 칸만 다시 그려서 옆에 입력 중인 검색어를 지우지 않아요. 영역을 끄는 중에는 기다려요
  const redraw = () => {
    if (S.page !== 'find' || F.drag) return;
    const e = $('.fs-photo, .fs-drop'); if (!e) return render();
    const a = document.activeElement, k = e.contains(a) && a.dataset.act && `[data-act="${a.dataset.act}"]` + (a.dataset.k ? `[data-k="${a.dataset.k}"]` : '') + (a.dataset.id ? `[data-id="${a.dataset.id}"]` : '');
    e.outerHTML = photoHTML(); mount(); if (k) $(k)?.focus({preventScroll:true});
  };
  const clearPick = () => { F.sel = null; F.cat = ''; F.list = []; F.pick = null; F.draw = false };

  const norm = s => s.toLowerCase().replace(/\s+/g, ' ').trim();
  const price = n => n.toLocaleString('ko-KR') + '원';
  // ---- 자연어 검색어 → 조건 (서버 없이 동작) ----
  function parse(text){
    let t = ' ' + norm(text).slice(0, 120) + ' '; const c = {};
    const take = re => { const m = t.match(re); if (m) t = t.replace(m[0], ' '); return m };
    const won = (n, u) => Math.round(parseFloat(n.replace(/,/g, '')) * (u === '만' ? 1e4 : u === '천' ? 1e3 : 1));
    const N = '(\\d[\\d,.]*)\\s*(만|천)?\\s*원?';
    let m;
    if (m = take(new RegExp(N + '\\s*(?:~|-|에서|부터)\\s*' + N + '\\s*(?:까지|사이)?'))){ c.min = won(m[1], m[2] || m[4]); c.max = won(m[3], m[4]) }
    else if (m = take(/(\d+)\s*만\s*원?\s*대/)){ c.min = m[1] * 1e4; c.max = (+m[1] + (m[1] >= 10 && m[1] % 10 === 0 ? 10 : 1)) * 1e4 - 1 }
    else {
      if (m = take(new RegExp(N + '\\s*(?:이하|미만|까지|안쪽|아래|안으로)'))) c.max = won(m[1], m[2]);
      if (m = take(new RegExp(N + '\\s*(?:이상|부터|넘는)'))) c.min = won(m[1], m[2]);
    }
    if (c.min && c.max && c.min > c.max) [c.min, c.max] = [c.max, c.min];
    // 긴 말부터 찾아 ‘데님 팬츠’가 ‘데님’보다 먼저 잡히게. 앞뒤가 띄어쓰기인 낱말만 인정해요
    const word = list => { for (const [k, w] of list.flatMap(([k, ws]) => ws.map(w => [k, norm(w)])).sort((a, b) => b[1].length - a[1].length)){ const i = t.indexOf(' ' + w + ' '); if (i >= 0){ t = t.slice(0, i) + ' ' + t.slice(i + w.length + 1); return k } } };
    t = t.replace(new RegExp(`(${Object.values(STORE).flatMap(x => x.w).join('|')})(에서|의)(?= )`, 'g'), '$1');
    c.store = word(Object.entries(STORE).map(([k, x]) => [k, x.w]));
    c.color = word(COLORS.map(x => [x.k, [x.n, x.k, ...(COL[x.k] || [])]]));
    c.sub = word(Object.entries(SUB).map(([k, v]) => [k, [k, ...v[2]]]));
    c.fit = word(Object.entries(FIT).map(([k, v]) => [k, [k, ...v]]));
    c.material = word(Object.entries(MAT).map(([k, v]) => [k, [k, ...v]]));
    c.cat = c.sub ? SUB[c.sub][0] : word(Object.entries(CAT).map(([k, v]) => [k, [v]]));
    c.extra = t.replace(/ (찾아줘|찾아 줘|추천해줘|추천|보여줘|남성|남자|옷|스타일의|느낌의|으로|로|인|의|좀)(?= )/g, ' ').replace(/\s+/g, ' ').trim();
    return Object.fromEntries(Object.entries(c).filter(([, v]) => v !== undefined && v !== ''));
  }
  const colorName = k => COLOR[k]?.n || '';
  // 조건 → 검색어
  function query(c){
    const sub = c.sub || (c.cat !== 'other' && CAT[c.cat]) || '', mat = c.material && !sub.includes(c.material) ? c.material : '';
    return [...new Set([c.brand, colorName(c.color), c.fit, mat, c.extra, sub].filter(Boolean))].join(' ');
  }

  // ---- 사진 ----
  const reg = () => F.regs.find(r => r.id === F.sel);
  async function onPhoto(file){
    try {
      const r = await processImage(file, 1280); if (F.photo) URL.revokeObjectURL(F.photo.url);
      F.photo = {blob:r.blob, src:r.transparent ? r.blob : file, w:r.w, h:r.h, url:URL.createObjectURL(r.blob)}; F.regs = []; clearPick(); F.tok++; F.busy = ''; F.err = ''; F.done = F.fix = false; F.res = null; paintRes(); redraw();
    } catch(e){ return toast(e.message || '사진을 읽지 못했어요', 'err') }
    analyze(); // 올리면 바로 분석해요(첫 전송 전에는 동의를 받아요)
  }
  // 고른 영역 가운데의 대표 색 → 가장 가까운 색 이름 (브라우저 안에서만 계산)
  async function pickColor(r){
    const p = F.photo; if (!p || !r.box) return '';
    const img = await loadImg(p.url), [y0, x0, y1, x1] = r.box, W = x1 - x0, H = y1 - y0, N = 24, cv = Object.assign(document.createElement('canvas'), {width:N, height:N}), cx = cv.getContext('2d');
    cx.drawImage(img, (x0 + W*.25)/1000*p.w, (y0 + H*.25)/1000*p.h, Math.max(1, W*.5/1000*p.w), Math.max(1, H*.5/1000*p.h), 0, 0, N, N);
    const d = cx.getImageData(0, 0, N, N).data, votes = {};
    for (let i = 0; i < d.length; i += 4){
      if (d[i+3] < 128) continue;
      let best = '', bd = 1e9;
      for (const c of COLORS){ const v = parseInt(c.hex.slice(1), 16), dr = d[i] - (v >> 16), dg = d[i+1] - (v >> 8 & 255), db = d[i+2] - (v & 255), q = dr*dr*.3 + dg*dg*.59 + db*db*.11; if (q < bd){ bd = q; best = c.k } }
      votes[best] = (votes[best] || 0) + 1;
    }
    return Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  }
  const agreed = v => { try { return v ? sessionStorage.setItem('shop-ai-ok', '1') : sessionStorage.getItem('shop-ai-ok') } catch(e){ return false } };
  async function analyze(box){
    const p = F.photo; if (!p || F.busy) return;
    const tok = ++F.tok, live = () => tok === F.tok && F.photo === p;
    F.busy = 'ai'; F.err = ''; if (!box){ F.done = false; F.regs = []; clearPick() } redraw();
    try {
      F.cfg = await api('config', null, 8000); if (!live()) return;
      if (!F.cfg.vision.ready) throw new Error(F.cfg.vision.missing.join(' '));
      if (!agreed()){
        if (!await confirmBox('사진을 Google Gemini로 보낼까요?', '옷과 소품만 분석하고 인물이 누구인지는 찾지 않아요. 무료 등급 키를 쓰면 보낸 사진이 Google 서비스 개선에 쓰이고 검토자가 볼 수 있으니, 얼굴이 나온 개인 사진은 얼굴을 잘라 올려 주세요. 키 설정에 따라 요금이 생길 수 있어요. 동의하면 브라우저 탭을 닫을 때까지 다음 사진부터는 바로 분석해요.', '동의하고 분석')){ if (live()) F.err = '사진을 보내지 않아 분석하지 않았어요.'; return }
        agreed(true); if (!live()) return;
      }
      const r = await api('analyze', {image:await blobToData(box ? await crop(p, box) : p.blob), consent:true}, 100000); if (!live()) return;
      const items = r.items.map(x => ({...x, id:uid(), box:x.box && box ? fromCrop(x.box, box) : x.box}));
      for (const x of items) if (!x.color && x.box){ x.color = await pickColor(x).catch(() => ''); if (!live()) return }
      F.done = r.model;
      if (!box) F.regs = items;
      else if (!items.length) F.err = '고른 영역에서 옷을 찾지 못했어요. 옷이 모두 들어오게 다시 지정해 주세요.';
      else {
        // 같은 옷을 다시 분석한 결과면 앞의 결과를 바꿔요
        F.regs = [...F.regs.filter(o => !items.some(n => n.cat === o.cat && o.box && n.box && iou(n.box, o.box) > .5)), ...items];
        F.draw = false; F.pick = null; F.cat = ''; F.list = items.map(x => x.id); F.sel = null;
        if (items.length === 1) pickItem(items[0]);
      }
    } catch(e){ if (live()) F.err = e.message }
    finally { if (live()){ F.busy = ''; redraw() } }
  }
  const iou = (a, b) => { const A = q => (q[2] - q[0])*(q[3] - q[1]), i = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]))*Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])); return i/(A(a) + A(b) - i) };
  const fromCrop = (b, c) => b.map((v, i) => Math.round(c[i % 2] + v/1000*(c[i % 2 + 2] - c[i % 2])));
  // 화면 영역(0~1000)을 원본 사진 픽셀로 바꿔 그 부분만 잘라요
  async function crop(p, [y0, x0, y1, x1]){
    const url = URL.createObjectURL(p.src);
    try {
      const im = await loadImg(url), W = im.naturalWidth, H = im.naturalHeight, w = (x1 - x0)/1000*W, h = (y1 - y0)/1000*H, k = Math.min(1, 1280/Math.max(w, h));
      const cv = Object.assign(document.createElement('canvas'), {width:Math.max(1, Math.round(w*k)), height:Math.max(1, Math.round(h*k))}), cx = cv.getContext('2d');
      cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(im, x0/1000*W, y0/1000*H, w, h, 0, 0, cv.width, cv.height);
      const b = await new Promise(f => cv.toBlob(f, 'image/jpeg', .9)); if (!b) throw new Error('영역을 잘라내지 못했어요'); return b;
    } finally { URL.revokeObjectURL(url) }
  }
  // 옷을 고르면 그 옷만 검색 결과에 담아요
  function pickItem(x){ F.sel = x.id; F.cat = groupOf(x.cat); F.pick = null; F.draw = false; F.err = ''; showItem() }
  function showItem(){ const x = reg(); if (!x) return; const q = bare(regQ(x)); if (!q) return; F.tab = 'all'; F.res = {c:regCond(x), q, from:CAT[x.cat], id:x.id}; paintRes() }
  function paintRes(){ $('#find-res')?.remove(); if (F.res) $('.fs-two')?.insertAdjacentHTML('afterend', resHTML()) }
  function openCat(g){
    clearPick(); F.err = ''; F.cat = g; const hit = F.regs.filter(x => GROUP[g].includes(x.cat)); F.list = hit.map(x => x.id);
    if (hit.length === 1) pickItem(hit[0]); else { F.res = null; paintRes() }
    redraw();
  }
  async function api(path, body, ms){
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
    try {
      const r = await fetch('api/shop/' + path, body ? {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body), signal:ac.signal} : {signal:ac.signal});
      const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `서버 오류 ${r.status}`); return j;
    } catch(e){ throw e.name === 'AbortError' ? new Error('응답이 늦어 중단했어요. 다시 시도해 주세요') : e instanceof TypeError ? new Error(location.protocol === 'file:' ? FILE_MSG : '로컬 서버에 연결하지 못했어요. my_stylist 폴더의 START.bat을 실행한 뒤 다시 시도해 주세요') : e }
    finally { clearTimeout(t) }
  }

  // ---- 검색 ----
  function search(c, from, text){
    const q = text || query(c); if (!q) return toast('찾는 옷을 입력하거나 종류를 골라 주세요', 'err');
    F.c = c; F.tab = STORE[c.store] ? c.store : 'all'; F.res = {c, q, from};
    render(); document.getElementById('find-res')?.scrollIntoView({block:'start', behavior:motionOK() ? 'smooth' : 'auto'});
  }
  function submit(form){
    const fd = new FormData(form), v = k => String(fd.get(k) || '').trim(), n = k => { const x = parseInt(v(k).replace(/[^\d]/g, ''), 10); return Number.isFinite(x) ? Math.min(x, 1e8) : null };
    const q = v('q').slice(0, 120), changed = q !== F.q; F.q = q;
    const c = {...EMPTY, cat:v('cat'), sub:v('sub'), color:v('color'), fit:v('fit'), material:v('material'), min:n('min'), max:n('max'), brand:v('brand').slice(0, 30), store:v('store')}, P = parse(q);
    if (changed) for (const k in F.auto) if (c[k] === F.auto[k]) c[k] = EMPTY[k]; // 앞 검색어에서 저절로 채워진 조건은 새 검색어에 남기지 않아요
    Object.assign(c, P); F.auto = changed ? P : {...F.auto, ...P};
    if (c.sub) c.cat = SUB[c.sub][0];
    if (c.min && c.max && c.min > c.max) [c.min, c.max] = [c.max, c.min];
    search(c, '');
  }
  // 쇼핑몰 주소에 남성 조건이 따로 들어가서 검색어에서는 빼요
  const bare = q => q.replace(/(^|\s)남성(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
  // 추천 검색어: AI가 만든 것(핵심·동의어·상세), 특징을 고치면 고친 값으로 다시 만들어요
  const terms = r => {
    if (!r.edited && r.terms.length) return r.terms;
    const col = colorName(r.color), noun = r.edited ? r.sub || (r.cat === 'other' ? '' : CAT[r.cat]) : r.type || r.sub || CAT[r.cat], mat = r.sure && r.material && !noun.includes(r.material) ? r.material : '', j = (...a) => a.filter(Boolean).join(' ');
    return [...new Set([j(col, mat, noun), ...(SUB[noun]?.[2] || []).slice(0, 2).map(w => j(col, w)), r.fit ? j(col, r.fit, noun) : ''])].filter(Boolean);
  };
  const regQ = r => r.q || terms(r)[0] || r.name;
  const weak = r => !r.ok && r.confidence < SURE;
  const title = r => (!r.edited && r.name) || [colorName(r.color), r.fit, r.material, r.sub || CAT[r.cat]].filter(Boolean).join(' ');
  const regCond = r => ({...EMPTY, cat:r.cat, sub:r.sub, color:r.color, fit:r.fit, material:r.sure ? r.material : ''});

  // ---- 가상 피팅으로 ----
  async function toFit(c){
    if (!await confirmBox('내 사진으로 가상 피팅하기', '쇼핑몰의 상품 사진은 사용 허락이 확인되지 않아 자동으로 가져오지 않아요. 직접 찍었거나 사용할 수 있는 옷 사진을 등록하면 AI 가상 피팅 화면에 바로 담아 드려요. AI 생성은 피팅 화면에서 버튼을 눌러야 시작돼요.', '옷 사진 등록하기')) return;
    openItemForm(); const d = S.draft, w = c.sub ? SUB[c.sub] : null, cat = {bag:'acc', hat:'acc', dress:'top', other:'acc'}[c.cat] || c.cat || 'top', sub = w ? w[1] : {bag:'가방', hat:'모자'}[c.cat];
    d.cat = cat; d.sub = CATS[cat].subs[sub] ? sub : Object.keys(CATS[cat].subs)[0]; applyDefaults(d);
    if (c.color) d.color = c.color; if (MATERIALS[c.material]) d.material = c.material; if (FITS[cat]?.includes(c.fit)) d.fit = c.fit;
    rerenderForm();
    const before = new Set(S.items.map(x => x.id)), m = $$('#modals .modal').pop();
    m._onClose = () => { const it = S.items.find(x => !before.has(x.id)); if (!it) return; if (!hasPhoto(it)) return toast('옷장에 저장했어요. 가상 피팅에는 옷 사진이 필요해요'); setSlots({...S.codi.slots, [keyOf(it)]:it.id}); go('mycodi') };
  }

  // ---- 화면 ----
  const sel = (name, label, list, cur) => `<label class="field"><span>${label}</span><select class="input" name="${name}">${opt('', cur, '전체')}${list.map(([v, l]) => opt(v, cur, l)).join('')}</select></label>`;
  const subList = cat => Object.keys(SUB).filter(k => !cat || SUB[k][0] === cat).map(k => [k, k]);
  const colorList = () => COLORS.map(c => [c.k, c.n]), keys = o => Object.keys(o).map(k => [k, k]);
  function photoHTML(){
    const p = F.photo, r = reg(), list = F.list.map(id => F.regs.find(x => x.id === id)).filter(Boolean), off = F.busy || !F.done ? 'disabled' : '';
    if (!p) return `<label class="fs-drop" tabindex="-1"><input type="file" accept="image/*" class="sr" data-file="find"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h4l1.5-2h5L16 8h4v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"/></svg><b>사진 올리기</b><span>연예인 화보, 모델 착장, 마음에 든 코디 사진을 끌어다 놓거나 골라 주세요</span></label>`;
    const box = F.draw ? F.pick : r?.box, at = ([a, b, c, d]) => `top:${a/10}%;left:${b/10}%;height:${(c-a)/10}%;width:${(d-b)/10}%`;
    const note = F.busy ? [F.draw ? '고른 영역을 분석하고 있어요' : '사진 속 옷을 분석하고 있어요', '보통 5~30초 걸려요.'] : F.err ? ['분석하지 못했어요', F.err] : F.draw ? ['직접 영역 선택', F.pick ? '영역이 맞으면 분석을 눌러 주세요. 다시 끌면 새로 잡혀요.' : '사진 위를 끌어 찾을 옷을 네모로 감싸 주세요.']
      : list.length > 1 && !r ? ['어떤 옷을 찾을까요?', `${list.length}개 중에서 골라 주세요.`] : F.cat && !list.length ? [`${CAT[F.cat]} 종류를 찾지 못했어요`, '사진에 보이면 직접 영역 선택을 이용해 주세요.'] : F.done && !r ? ['AI 분석 완료', F.regs.length ? '찾을 옷의 종류를 눌러 주세요.' : '사진에서 옷을 찾지 못했어요. 직접 영역 선택을 이용하거나 다른 사진을 올려 주세요.'] : null;
    return `<div class="fs-photo${p.w > p.h ? ' wide' : ''}"><div class="fs-main"><div class="fs-img" id="fs-img" style="--ar:${p.w}/${p.h}" ${F.draw && !F.busy ? 'data-draw="1"' : ''}><img src="${p.url}" alt="올린 사진" draggable="false">
        <div class="fs-box on" ${box ? `style="${at(box)}"` : 'hidden'}></div>
        ${F.busy ? '<p class="fs-wait" aria-hidden="true">분석 중</p>' : ''}</div>
        <div class="fs-cats" role="group" aria-label="찾을 옷 종류">${Object.keys(GROUP).map(g => { const n = F.regs.filter(x => GROUP[g].includes(x.cat)).length; return `<button data-act="find-cat" data-k="${g}" aria-pressed="${!F.draw && F.cat === g}" class="${F.done && !n ? 'none' : ''}" ${off}>${CAT[g]}${n > 1 ? `<small>${n}</small>` : ''}</button>` }).join('')}</div>
        <button class="fs-direct" data-act="find-draw" aria-pressed="${F.draw}" ${F.busy ? 'disabled' : ''}>${F.draw ? '직접 선택 그만하기' : '직접 영역 선택'}</button></div>
      <div class="fs-side">
        <div role="status">${note ? `<p class="fs-off"><b>${esc(note[0])}</b>${esc(note[1])}</p>` : ''}</div>
        ${F.draw && F.pick && !F.busy ? '<button class="btn block" data-act="find-pick">이 영역 분석하기</button>' : F.err && !F.busy ? (F.err === FILE_MSG ? '<a class="btn block" href="http://localhost:8770/#/find">서버 주소로 열기</a>' : F.done ? '' : '<button class="btn block" data-act="find-ai">다시 시도하기</button>') : ''}
        ${list.length > 1 && !F.draw && !F.busy ? `<ol class="fs-cards">${list.map((x, i) => `<li><button data-act="find-sel" data-id="${x.id}" aria-pressed="${x.id === F.sel}">${thumb(x)}<span><small>${String(i + 1).padStart(2, '0')}</small><b>${esc(title(x))}</b>${weak(x) ? '<em>확인 필요</em>' : ''}</span></button></li>`).join('')}</ol>` : ''}
        ${r && !F.draw && !F.busy ? `<div class="fs-feat" data-reg="${r.id}"><h3>${esc(title(r))}</h3><p class="fs-shape">${esc([colorName(r.color) + (r.color2 && !r.edited ? `·${colorName(r.color2)}` : ''), r.fit, r.material && r.material + (r.sure ? '' : ' 추정'), r.pattern, ...r.details, r.brand && `${r.brand} 로고`].filter(Boolean).join(', '))}</p>
          ${weak(r) ? `<p class="fs-off"><b>맞게 찾았는지 확인해 주세요</b>작거나 가려져 확실하지 않아요. <button class="tlink" data-act="find-ok">맞아요</button></p>` : ''}
          <div class="fs-terms"><label class="field"><span>AI 추천 검색어</span><input class="input" data-change="find-feat" data-k="q" maxlength="40" enterkeyhint="search" autocomplete="off" value="${esc(regQ(r))}"></label>
          <div class="fs-chips" role="group" aria-label="관련 검색어">${terms(r).map(t => `<button data-act="find-term" data-k="${esc(t)}" aria-pressed="${t === regQ(r)}">${esc(t)}</button>`).join('')}</div></div>
          <button class="btn block" data-act="find-reg">상품 보러 가기</button>
          <details class="more fs-fix" ${F.fix ? 'open' : ''}><summary>특징 고치기</summary><div class="fs-grid"><label class="field"><span>분류</span><select class="input" data-change="find-feat" data-k="cat">${Object.entries(CAT).map(([v, l]) => opt(v, r.cat, l)).join('')}</select></label>${['sub','color','fit','material'].map((k, i) => `<label class="field"><span>${['종류','색상','핏','소재'][i]}</span><select class="input" data-change="find-feat" data-k="${k}">${opt('', r[k], '모름')}${[subList(r.cat), colorList(), keys(FIT), keys(MAT)][i].map(([v, l]) => opt(v, r[k], l)).join('')}</select></label>`).join('')}</div></details></div>` : ''}
        ${F.done && F.cfg && F.done !== F.cfg.vision.model && !F.busy ? `<p class="hint">기본 모델이 혼잡해 ${esc(F.done)}로 분석했어요.</p>` : ''}
        <div class="row"><label class="tlink">다른 사진<input type="file" accept="image/*" class="sr" data-file="find"></label><button class="tlink danger" data-act="find-clear">사진 지우기</button></div>
      </div></div>`;
  }
  // 분석된 영역만 잘라 보여 주는 작은 그림
  function thumb(x){
    if (!x.box) return '<i class="fs-th"></i>';
    const p = F.photo, [a, b, c, d] = x.box, ar = (d - b)*p.w/((c - a)*p.h), w = Math.min(76, 92*ar), h = w/ar;
    return `<i class="fs-th"><u style="width:${w}px;height:${h}px"><img src="${p.url}" alt="" style="width:${1e5/(d - b)}%;height:${1e5/(c - a)}%;left:${-b/(d - b)*100}%;top:${-a/(c - a)*100}%"></u></i>`;
  }
  function textHTML(){
    const c = F.c;
    return `<form class="fs-text" data-form="find" novalidate><label class="fs-q"><span class="sr">찾는 옷</span><input class="input" name="q" value="${esc(F.q)}" maxlength="120" placeholder="20만 원 이하 블랙 가죽 재킷" autocomplete="off" enterkeyhint="search"></label>
      <div class="fs-eg">${['오버핏 네이비 코트','10만 원 이하 와이드 데님','그레이 캐시미어 니트'].map(s => `<button type="button" data-act="find-eg" data-k="${s}">${s}</button>`).join('')}</div>
      <div class="fs-grid">${sel('cat', '카테고리', Object.entries(CAT), c.cat)}${sel('sub', '종류', subList(''), c.sub)}${sel('color', '색상', colorList(), c.color)}${sel('fit', '핏', keys(FIT), c.fit)}${sel('material', '소재', keys(MAT), c.material)}${sel('store', '쇼핑몰', Object.entries(STORE).map(([k, s]) => [k, s.n]), c.store)}
        <label class="field"><span>최저 가격</span><input class="input" name="min" inputmode="numeric" value="${c.min || ''}" placeholder="원"></label><label class="field"><span>최고 가격</span><input class="input" name="max" inputmode="numeric" value="${c.max || ''}" placeholder="원"></label>
        <label class="field fs-brand"><span>브랜드</span><input class="input" name="brand" maxlength="30" value="${esc(c.brand)}" placeholder="선택 사항"></label></div>
      <div class="fs-go"><button class="btn">검색하기</button><button type="button" class="tlink" data-act="find-reset">조건 지우기</button></div></form>`;
  }
  const ext = (url, label) => `<a class="btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}<small>외부 사이트</small></a>`;
  const linkCard = (k, R) => {
    const s = STORE[k], c = R.c, q = s.term(R.q, c), warn = s.noPrice && (c.min || c.max);
    return `<article class="fs-link"><p class="fs-logo" data-store="${k}">${s.en}</p><p class="fs-kind">${esc(q)}</p><p>${s.note}${warn ? `. 원하는 가격은 ${[c.min && price(c.min) + ' 이상', c.max && price(c.max) + ' 이하'].filter(Boolean).join(', ')}이에요` : ''}</p>${ext(s.url(q, c, F.sort), `${esc(s.n)} 검색 결과 보기`)}</article>`;
  };
  function resHTML(){
    const R = F.res; if (!R) return '';
    const tabs = [['all','전체'], ...Object.entries(STORE).map(([k, s]) => [k, s.n])], stores = Object.keys(STORE).filter(s => F.tab === 'all' || F.tab === s);
    return `<section id="find-res" class="wrap fs-res" aria-label="검색 결과"><header class="fs-rh"><div class="fs-rq">${R.id && F.regs.find(x => x.id === R.id)?.box ? thumb(F.regs.find(x => x.id === R.id)) : ''}<div><h2>${esc(R.q)}</h2><p>${R.from ? `사진에서 고른 ${esc(R.from)}예요. 결과와 견줘 보세요. ` : ''}${[R.c.min && price(R.c.min) + ' 이상', R.c.max && price(R.c.max) + ' 이하'].filter(Boolean).join(', ')}</p></div></div><button class="btn line" data-act="find-fit">가상 피팅하기</button></header>
      <div class="fs-bar"><div class="fs-tabs" role="group" aria-label="쇼핑몰">${tabs.map(([k, l]) => `<button data-act="find-tab" data-k="${k}" aria-pressed="${F.tab === k}">${esc(l)}</button>`).join('')}</div><label><span class="sr">정렬</span><select class="input" data-change="find-sort">${[['sim','유사도순'], ['low','낮은 가격순'], ['high','높은 가격순']].map(([v, l]) => opt(v, F.sort, l)).join('')}</select></label></div>
      <p class="fs-off"><b>각 쇼핑몰의 공식 검색 페이지를 열어요</b>공개 상품 API가 없어 상품 사진과 가격은 쇼핑몰에서 볼 수 있어요. 쇼핑몰마다 잘 통하는 말로 바꿔 검색해요.</p>
      <section class="fs-tier"><header><h3>쇼핑몰별 상품 검색</h3><p>쇼핑몰별 검색어로 찾아요</p></header><div class="fs-links">${stores.map(k => linkCard(k, R)).join('')}</div></section></section>`;
  }
  function statusHTML(){
    const C = F.cfg, row = (n, t, on) => `<li><b>${n}</b><span class="${on ? 'ok' : ''}">${on ? '연결됨' : '추가 연동 필요'}</span><p>${t}</p></li>`;
    return `<div class="wrap fs-status"><details class="more"><summary>연결 상태</summary><ul>
      ${Object.values(STORE).map(s => `<li><b>${esc(s.n)}</b><span class="ok">검색 결과 연결</span><p>공개 상품 검색 API를 찾지 못했어요. 상품 카드로 보려면 쇼핑몰과의 제휴 계약이나 상품 피드가 필요해요.</p></li>`).join('')}
      ${C ? row('AI 사진 분석', C.vision.ready ? `${esc(C.vision.model)}. 키가 준비됐어요. 사진을 올리면 동의를 받고 분석해요. 상품 검색은 하지 않아요.` : C.vision.missing.map(esc).join(' '), C.vision.ready) : '<li><b>로컬 서버</b><span>연결 안 됨</span><p>AI 분석을 쓰려면 py server.py로 열어 주세요. 쇼핑몰 검색은 지금도 쓸 수 있어요.</p></li>'}</ul></details></div>`;
  }
  const page = () => `<div class="fs">${phead('Shop', '', '찾고 싶은 옷을 사진이나 말로 알려 주세요. 여러 쇼핑몰에서 비슷한 옷을 찾을 수 있게 이어 드려요.')}
    <div class="wrap fs-two"><section class="fs-a" aria-labelledby="fs-h1"><h2 id="fs-h1">사진으로 옷 찾기</h2>${photoHTML()}<p class="hint fs-priv">인물이 누구인지는 찾지 않아요. 사진을 올리면 동의를 받은 뒤 Google Gemini로 보내 옷을 분석해요. 이 앱은 사진을 저장하지 않아요.</p></section>
    <section class="fs-b" aria-labelledby="fs-h2"><h2 id="fs-h2">원하는 옷 직접 찾기</h2>${textHTML()}</section></div>${resHTML()}${statusHTML()}</div>`;
  function mount(){
    if (!F.cfg) api('config', null, 8000).then(c => { F.cfg = c; if (S.page === 'find' && !F.q && !F.drag && !$('.fs-text :focus')) render(); else if (S.page === 'find'){ const e = $('.fs-status'); if (e) e.outerHTML = statusHTML() } }).catch(() => {});
    const drop = $('.fs-drop'), img = $('#fs-img'), fix = $('.fs-fix');
    if (fix) fix.ontoggle = () => F.fix = fix.open;
    if (!img?.dataset.draw) return;
    // 사진 위를 끌어 다시 분석할 영역을 잡아요(마우스·터치 공통)
    img.onpointerdown = e => {
      if (e.button || F.busy) return;
      const b = img.getBoundingClientRect(), pos = v => [Math.max(0, Math.min(1000, (v.clientX - b.left)/b.width*1000)), Math.max(0, Math.min(1000, (v.clientY - b.top)/b.height*1000))], [x, y] = pos(e); let box = null;
      const on = img.querySelector('.fs-box'); F.drag = true;
      const move = v => { const [X, Y] = pos(v), n = [Math.min(y, Y), Math.min(x, X), Math.max(y, Y), Math.max(x, X)].map(Math.round); if (!box && Math.hypot(X - x, Y - y) < 25) return; box = n; on.hidden = false; Object.assign(on.style, {top:n[0]/10 + '%', left:n[1]/10 + '%', height:(n[2]-n[0])/10 + '%', width:(n[3]-n[1])/10 + '%'}) };
      const end = v => {
        removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
        F.drag = false; if (!box) return;
        if (v.type === 'pointerup' && box[2] - box[0] >= 20 && box[3] - box[1] >= 20){ F.pick = box; F.err = '' }
        redraw();
      };
      addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
    };
  }
  const acts = {
    'find-cat': el => openCat(el.dataset.k),
    'find-sel': el => { const x = F.regs.find(r => r.id === el.dataset.id); if (x){ const l = F.list; pickItem(x); F.list = l; redraw() } },
    'find-ok': () => { const r = reg(); if (r){ r.ok = true; redraw() } },
    'find-draw': () => { const on = !F.draw; clearPick(); F.err = ''; F.draw = on; F.res = null; paintRes(); redraw() },
    'find-term': el => { const x = reg(); if (x){ x.q = el.dataset.k; showItem(); redraw() } },
    'find-pick': () => F.pick && analyze(F.pick),
    'find-ai': () => analyze(),
    'find-reg': () => { showItem(); $('#find-res')?.scrollIntoView({block:'start', behavior:motionOK() ? 'smooth' : 'auto'}) },
    'find-clear': () => { if (F.photo) URL.revokeObjectURL(F.photo.url); F.photo = null; F.regs = []; clearPick(); F.tok++; F.busy = ''; F.err = ''; F.done = false; F.res = null; render() },
    'find-eg': el => { const i = $('.fs-text [name=q]'); i.value = el.dataset.k; i.form.requestSubmit() },
    'find-reset': () => { F.q = ''; F.c = {...EMPTY}; F.auto = {}; F.res = null; render() },
    'find-tab': el => { F.tab = el.dataset.k; paintRes() },
    'find-fit': () => toFit(F.res.c)
  };
  const changes = {
    'find-feat': t => {
      const r = reg(); if (!r) return; const k = t.dataset.k; r[k] = t.value.trim();
      if (k !== 'q'){ r.q = ''; r.ok = r.edited = true; if (k === 'material') r.sure = true; if (k === 'cat'){ if (SUB[r.sub]?.[0] !== r.cat) r.sub = ''; F.cat = groupOf(r.cat) } r.details = []; r.brand = '' }
      showItem(); redraw();
    },
    'find-sort': t => { F.sort = t.value; paintRes() }
  };
  return {page, mount, acts, changes, submit, onPhoto, parse, query};
})();

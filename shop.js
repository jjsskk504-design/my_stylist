/* DISCOVER(예전 이름 SHOP) — AI 패션 검색. index.html이 이 파일을 먼저 읽고 SHOP을 라우터·이벤트에 연결해요.
   쇼핑몰의 공개 상품 검색 API를 찾지 못해 각 사이트의 "검색 결과 페이지"를 열어요(크롤링·가짜 상품 없음).
   사진 속 옷 분석만 서버(shop_search.py)를 써요. */
const SHOP = (() => {
  const CAT = {outer:'아우터', top:'상의', bottom:'하의', shoes:'신발', bag:'가방', hat:'모자', acc:'액세서리', dress:'원피스', other:'기타 의류'};
  // 종류: [분류, 옷장 세부 종류, 같은 말]. 앞쪽 세부 상품명은 사진 분석(shop_search.py TYPES)과 이름이 같아야 해요
  const SUB = {
    '블루종':['outer','재킷',[]], '해링턴 재킷':['outer','재킷',['해링턴','해링턴 자켓']], '봄버 재킷':['outer','재킷',['봄버','항공 점퍼']], '트러커 재킷':['outer','재킷',['트러커']],
    '데님 재킷':['outer','재킷',['청자켓','데님 자켓','데님자켓']], '워크 재킷':['outer','재킷',['워크자켓']], '초어 재킷':['outer','재킷',['초어 코트']], '코치 재킷':['outer','재킷',['코치자켓']],
    '셔츠 재킷':['outer','재킷',['셔켓','오버셔츠','셔츠자켓','셔츠 자켓']], '필드 재킷':['outer','재킷',['야상']], '사파리 재킷':['outer','재킷',[]], '트랙 재킷':['outer','재킷',['트랙탑']],
    '레더 재킷':['outer','가죽재킷',['레더재킷','레더자켓','레더 자켓']], '라이더 재킷':['outer','가죽재킷',['라이더재킷','라이더자켓','바이커 재킷']], '스웨이드 재킷':['outer','가죽재킷',['스웨이드 자켓']], '무스탕':['outer','가죽재킷',['시어링']],
    '수트 재킷':['outer','블레이저',['정장 자켓','수트자켓']], '트렌치 코트':['outer','코트',['트렌치']], '발마칸 코트':['outer','코트',['발마칸']], '체스터 코트':['outer','코트',['체스터필드']],
    '피코트':['outer','코트',['피 코트']], '더플 코트':['outer','코트',['떡볶이 코트']], '숏 패딩':['outer','패딩',['숏패딩','푸퍼']], '롱 패딩':['outer','패딩',['롱패딩']], '패딩 베스트':['outer','패딩',['패딩조끼']],
    '플리스 재킷':['outer','재킷',['후리스']], '아노락':['outer','바람막이',[]], '마운틴 파카':['outer','바람막이',[]], '베스트':['outer','기타',['조끼']],
    '가죽 재킷':['outer','가죽재킷',['가죽재킷','가죽자켓','가죽 자켓']], '블레이저':['outer','블레이저',['자켓 정장']], '코트':['outer','코트',[]],
    '패딩':['outer','패딩',['다운 재킷','다운재킷']], '바람막이':['outer','바람막이',['윈드브레이커']], '재킷':['outer','재킷',['자켓','점퍼']],
    '옥스퍼드 셔츠':['top','셔츠',['옥스포드 셔츠','옥스퍼드셔츠']], '드레스 셔츠':['top','셔츠',['와이셔츠','정장 셔츠']], '데님 셔츠':['top','셔츠',['청셔츠']], '플란넬 셔츠':['top','셔츠',['체크 남방']],
    '린넨 셔츠':['top','셔츠',['리넨 셔츠']], '오픈카라 셔츠':['top','셔츠',['하와이안 셔츠','캠프 칼라 셔츠']], '폴로 셔츠':['top','반팔',['피케 셔츠','카라 티셔츠']], '럭비 셔츠':['top','긴팔',[]],
    '헨리넥 티셔츠':['top','긴팔',['헨리넥']], '반팔 티셔츠':['top','반팔',['반팔티']], '긴팔 티셔츠':['top','긴팔',['긴팔티','롱슬리브']], '민소매 티셔츠':['top','반팔',['나시','슬리브리스']],
    '크루넥 니트':['top','니트',['라운드 니트']], '브이넥 니트':['top','니트',[]], '터틀넥 니트':['top','니트',['폴라 니트','터틀넥']], '케이블 니트':['top','니트',['꽈배기 니트']],
    '니트 폴로':['top','니트',['카라 니트']], '니트 베스트':['top','니트',['니트 조끼']], '후드티':['top','후드',['후디','후드 티셔츠']], '후드 집업':['top','후드',['후드집업']], '블라우스':['top','셔츠',[]],
    '가디건':['top','가디건',['카디건']], '반팔':['top','반팔',['티셔츠','반소매']], '긴팔':['top','긴팔',[]], '셔츠':['top','셔츠',['남방']],
    '니트':['top','니트',['스웨터']], '맨투맨':['top','맨투맨',['스웨트셔츠','스웻셔츠']], '후드':['top','후드',[]],
    '치노 팬츠':['bottom','치노 팬츠',['치노','치노팬츠','면바지','코튼 팬츠']], '슬랙스':['bottom','슬랙스',['정장바지']], '데님 팬츠':['bottom','데님',['청바지','데님팬츠','진']],
    '카고 팬츠':['bottom','카고 팬츠',['카고팬츠','카고']], '카펜터 팬츠':['bottom','기타',['카펜터팬츠']], '퍼티그 팬츠':['bottom','기타',['퍼티그팬츠','베이커 팬츠']],
    '조거 팬츠':['bottom','조거 팬츠',['조거팬츠','트레이닝 팬츠']], '트랙 팬츠':['bottom','트랙 팬츠',['트랙팬츠']], '스웨트 팬츠':['bottom','스웨트 팬츠',['스웨트팬츠']],
    '코듀로이 팬츠':['bottom','기타',['코듀로이팬츠','골덴 바지']], '린넨 팬츠':['bottom','기타',['린넨팬츠','리넨 팬츠']], '나일론 팬츠':['bottom','기타',['나일론팬츠','파라슈트 팬츠']],
    '쇼츠':['bottom','쇼츠',['반바지']], '데님 쇼츠':['bottom','쇼츠',['청반바지']], '스웨트 쇼츠':['bottom','쇼츠',[]], '카고 쇼츠':['bottom','쇼츠',[]], '스커트':['bottom','스커트',['치마']], '오버롤':['bottom','기타',['멜빵바지']],
    '데님':['bottom','데님',[]], '원피스':['dress','기타',[]],
    '레더 스니커즈':['shoes','스니커즈',['가죽 스니커즈']], '캔버스 스니커즈':['shoes','스니커즈',['캔버스화']], '하이탑 스니커즈':['shoes','스니커즈',['하이탑']], '러닝화':['shoes','운동화',['런닝화']], '슬립온':['shoes','스니커즈',[]],
    '더비 슈즈':['shoes','구두',['더비','더비슈즈']], '옥스퍼드 슈즈':['shoes','구두',['옥스포드','옥스포드 슈즈']], '보트 슈즈':['shoes','로퍼',['보트슈즈']], '첼시 부츠':['shoes','부츠',['첼시부츠']],
    '워커 부츠':['shoes','부츠',['워커','워커부츠']], '슬라이드':['shoes','샌들',['슬리퍼']], '스니커즈':['shoes','스니커즈',[]], '운동화':['shoes','운동화',[]], '부츠':['shoes','부츠',[]], '로퍼':['shoes','로퍼',[]], '구두':['shoes','구두',[]], '샌들':['shoes','샌들',[]],
    '백팩':['bag','가방',['배낭']], '토트백':['bag','가방',[]], '크로스백':['bag','가방',[]], '메신저백':['bag','가방',[]], '숄더백':['bag','가방',[]], '웨이스트백':['bag','가방',['힙색']], '클러치':['bag','가방',['클러치백']], '브리프케이스':['bag','가방',['서류가방']], '가방':['bag','가방',[]],
    '볼캡':['hat','모자',['캡모자','야구모자']], '스냅백':['hat','모자',[]], '비니':['hat','모자',[]], '버킷햇':['hat','모자',['벙거지']], '페도라':['hat','모자',[]], '베레모':['hat','모자',[]], '모자':['hat','모자',[]],
    '벨트':['acc','벨트',[]], '넥타이':['acc','기타',['타이']], '머플러':['acc','머플러',['목도리']], '스카프':['acc','머플러',[]], '장갑':['acc','장갑',[]], '안경':['acc','안경',[]], '선글라스':['acc','안경',[]], '시계':['acc','시계',[]],
    '목걸이':['acc','주얼리',[]], '반지':['acc','주얼리',[]], '팔찌':['acc','주얼리',[]], '귀걸이':['acc','주얼리',[]], '양말':['acc','양말',[]], '포켓스퀘어':['acc','기타',['행커치프']], '주얼리':['acc','주얼리',[]]};
  // 핏은 종류와 따로예요(카고 = 종류, 와이드 = 핏). 하의 핏 이름은 index.html FITS.bottom과 같아요
  const FIT = {'오버핏':['오버사이즈','루즈핏'], '세미오버핏':['세미오버','릴렉스'], '정핏':['레귤러핏','스탠다드'], '슬림핏':['슬림'], '스키니':['스키니핏'], '레귤러':[], '스트레이트':['일자','스트레이트핏'], '테이퍼드':['테이퍼드핏'], '세미와이드':['세미 와이드'], '와이드':['와이드핏','와이드팬츠','통바지'], '벌룬':['벌룬핏'], '부츠컷':['부츠 컷']};
  const MAT = {'면':['코튼','면소재'], '린넨':['리넨'], '울':['울 혼방','모직'], '캐시미어':[], '니트':[], '데님':[], '폴리에스터':[], '나일론':[], '가죽':['레더'], '스웨이드':['세무'], '플리스':['후리스'], '다운':['구스'], '캔버스':[], '코듀로이':['골덴']};
  const COL = k => COLOR[k]?.syn || []; // 동의어는 index.html COLORS 한곳에서 관리(올리브 → 카키 등). shop.js가 먼저 읽혀서 쓸 때 찾아요
  // 주소와 검색어 변환은 2026-12-03~04에 각 사이트 검색 결과를 보고 정했어요. term: 공통 검색어 → 그 쇼핑몰 검색어. note: 사이트에 전달되는 조건
  const qs = o => new URLSearchParams(o), noBrand = (q, c) => c.brand ? q.replace(c.brand, '').trim() : q, SITE = '가격과 정렬은 사이트에서 골라 주세요';
  // [찾을 말, 바꿀 말] 목록을 차례로 적용하고 겹친 낱말을 없애요
  const swap = (q, list) => [...new Set(list.reduce((t, [a, b]) => t.replace(a, b), ` ${q} `).split(/\s+/).filter(Boolean))].join(' ');
  const JK = [[/재킷|쟈켓/g, '자켓'], [/데님 자켓/g, '데님자켓']];
  const COLWORD = () => new Set([...COLORS.flatMap(c => [c.n, ...COL(c.k)]), '라이트', '다크', '딥', '라이트블루', '소라', '연한', '진한']);
  const noColor = q => { const w = COLWORD(), t = q.split(' ').filter(x => !w.has(x)).join(' '); return t || q };
  const noFit = q => q.split(' ').filter(x => !['오버핏','세미오버핏','정핏','슬림핏','오버','릴랙스','릴렉스','크롭'].includes(x)).join(' ') || q;
  const SHIRTJK = /셔츠 ?자켓|셔츠 ?재킷|셔켓|오버 ?셔츠/g, WIDEJEAN = /와이드 ?(?:핏 ?)?(?:데님|청바지|진)(?: ?팬츠)?|(?:데님|청) ?와이드 ?팬츠/g;
  const MSS = {outer:'002', top:'001', bottom:'003', shoes:'103', bag:'004', hat:'101', acc:'101'};
  // 무신사 컬러 필터 코드: 2026-12-06 무신사 화면에서 색을 눌렀을 때 주소에 붙은 값(color=…)만 옮겼어요. 여기에 없는 색은 전달하지 않아요
  const MCOL = {black:'BLACK', charcoal:'CHARCOAL', gray:'GRAY', lightgray:'LIGHTGREY', white:'WHITE', ivory:'IVORY', cream:'CREAM', beige:'BEIGE', brown:'BROWN', darkbrown:'DARKBROWN', khaki:'KHAKI',
    green:'GREEN', forest:'DARKGREEN', skyblue:'SKYBLUE', blue:'BLUE', navy:'NAVY', red:'RED', burgundy:'BURGUNDY', denim_light:'LIGHTBLUEDENIM', denim:'MEDIUMBLUEDENIM', denim_dark:'DARKBLUEDENIM', denim_black:'BLACKDENIM'};
  const STORE = {
    musinsa:{n:'무신사', en:'MUSINSA', w:['무신사','musinsa'], sortOK:true, note:'남성·분류·색상·가격 범위·가격 정렬까지 전달해요', term:q => swap(q, JK),
      f:c => ['남성', MSS[c.cat] && '분류 ' + CAT[c.cat], MCOL[c.color] && '색상 ' + colorName(c.color), (c.min || c.max) && '가격 ' + range(c)],
      url:(q, c, sort) => 'https://www.musinsa.com/search/goods?' + qs({keyword:q, gf:'M', ...(MSS[c.cat] ? {category:MSS[c.cat]} : {}), ...(MCOL[c.color] ? {color:MCOL[c.color]} : {}), ...(c.min || c.max ? {minPrice:c.min || 0, maxPrice:c.max || 9999999} : {}), ...({low:{sortCode:'LOW_PRICE'}, high:{sortCode:'HIGH_PRICE'}}[sort] || {})})},
    '29cm':{n:'29CM', en:'29CM', w:['29cm','이구씨엠'], sortOK:true, note:'가격 범위와 가격 정렬을 전달해요', term:q => '남성 ' + swap(q, JK), f:c => [(c.min || c.max) && '가격 ' + range(c)],
      url:(q, c, sort) => 'https://www.29cm.co.kr/store/search?' + qs({keyword:q, ...(c.min || c.max ? {minPrice:c.min || 0, maxPrice:c.max || 9999999} : {}), ...({low:{sort:'LOWEST_PRICE'}, high:{sort:'HIGHEST_PRICE'}}[sort] || {})})},
    wconcept:{n:'W컨셉', en:'W CONCEPT', w:['w컨셉','더블유컨셉','wconcept'], note:SITE, noPrice:true, term:q => '남성 ' + swap(q, JK), url:q => 'https://display.wconcept.co.kr/search?' + qs({keyword:q, type:'direct'})},
    ssf:{n:'SSF샵', en:'SSF SHOP', w:['ssf샵','ssf','ssf shop'], note:SITE, noPrice:true, term:q => '남성 ' + swap(q, [[SHIRTJK, '셔켓'], ...JK]), url:q => 'https://www.ssfshop.com/search/result?' + qs({keyword:q})},
    zara:{n:'ZARA', en:'ZARA', w:['자라','zara'], note:`맞는 상품이 없으면 다른 상품이 나올 수 있어요. ${SITE}`, warn:'맞는 상품이 없으면 다른 상품이 나올 수 있어요', noPrice:true, f:() => ['남성'],
      term:(q, c) => swap(noFit(noBrand(q, c)), [[SHIRTJK, '오버셔츠'], [/자켓/g, '재킷'], [/가죽/g, '레더'], [WIDEJEAN, '와이드핏 청바지'], [/니트(?! ?스웨터)/g, '니트 스웨터'], [/스웨터 스웨터/g, '스웨터'], [/차콜/g, '그레이'], [/아이보리/g, '크림'], [/스카이 ?블루/g, '하늘색']]),
      url:q => 'https://www.zara.com/kr/ko/search?' + qs({searchTerm:q, section:'MAN'})},
    uniqlo:{n:'유니클로', en:'UNIQLO', w:['유니클로','uniqlo'], note:`색상과 핏을 빼야 검색돼요. 남성은 사이트에서 골라 주세요. ${SITE}`, noPrice:true,
      term:(q, c) => swap(noFit(noColor(noBrand(q, c))), [[SHIRTJK, '커버롤'], [/자켓/g, '재킷'], [/가죽 ?/g, '레더 '], [WIDEJEAN, '와이드진'], [/니트(?! ?비니)/g, '스웨터'], [/맨투맨/g, '스웨트셔츠'], [/차이나|더블 브레스티드|싱글/g, ''], [/레더 (?:라이더|바이커) 재킷/g, '레더 재킷']]),
      url:q => 'https://www.uniqlo.com/kr/ko/search?' + qs({q})},
    hm:{n:'H&M', en:'H&amp;M', w:['h&m','hm','에이치앤엠'], note:`색상과 핏을 빼야 검색돼요. ${SITE}`, noPrice:true,
      term:(q, c) => '남성 ' + swap(noFit(noColor(noBrand(q, c))), [[SHIRTJK, '셔츠 재킷'], [/자켓/g, '재킷'], [/가죽 ?/g, '레더 '], [/데님 셔츠 재킷/g, '데님 재킷'], [/레더 (?:라이더|바이커) 재킷/g, '레더 재킷'], [/라이더 재킷/g, '바이커 재킷'], [WIDEJEAN, '와이드 진'], [/니트(?! ?비니)/g, '니트 스웨터'], [/스웨터 스웨터/g, '스웨터']]),
      url:q => 'https://www2.hm.com/ko_kr/search-results.html?' + qs({q})},
    ably:{n:'에이블리', en:'ABLY', w:['에이블리','ably'], note:SITE, noPrice:true, term:q => '남성 ' + swap(q, JK), url:q => 'https://mobile.a-bly.com/search/search-result?' + qs({query:q, search_type:'DIRECT'})}};
  const EMPTY = {cat:'', sub:'', color:'', fit:'', material:'', min:null, max:null, brand:'', store:'', extra:'', len:'', leather:'', pct:null, width:'', height:null, weight:null, meas:{}, exclude:[], season:'', purpose:'', mood:''};
  // 사진 아래 버튼 → Gemini 분류
  const GROUP = {outer:['outer'], top:['top','dress'], bottom:['bottom'], shoes:['shoes'], bag:['bag'], acc:['acc','hat','other']};
  const groupOf = cat => Object.keys(GROUP).find(g => GROUP[g].includes(cat));
  const FILE_MSG = 'index.html을 파일로 직접 열어서 AI 분석 서버에 연결할 수 없어요. my_stylist 폴더의 START.bat을 더블클릭해 열어 주세요. 서버가 켜져 있다면 아래 버튼으로 바로 열 수 있어요.';
  const SURE = .6; // 이보다 낮으면 ‘확인 필요’
  const F = {guess:new Set(), touched:new Set(), ask:[], cmp:new Set(), aiTok:0, cands:[], ref:{}, q:'', c:{...EMPTY}, photo:null, regs:[], sel:null, busy:'', res:null, tab:'all', sort:'sim', cfg:null, tok:0, drag:false, auto:{}, err:'', done:false, fix:false, draw:false, pick:null, cat:'', list:[]};
  // 사진 칸만 다시 그려서 옆에 입력 중인 검색어를 지우지 않아요. 영역을 끄는 중에는 기다려요
  const redraw = () => {
    if (S.page !== 'find' || F.drag) return;
    const e = $('.fs-photo, .fs-up'); if (!e) return render();
    const a = document.activeElement, k = e.contains(a) && a.dataset.act && `[data-act="${a.dataset.act}"]` + (a.dataset.k ? `[data-k="${a.dataset.k}"]` : '') + (a.dataset.id ? `[data-id="${a.dataset.id}"]` : '');
    e.outerHTML = photoHTML(); mount(); if (k) $(k)?.focus({preventScroll:true});
  };
  const clearPick = () => { F.sel = null; F.cat = ''; F.list = []; F.pick = null; F.draw = false };

  const norm = s => s.toLowerCase().replace(/\s+/g, ' ').trim();
  const price = n => n.toLocaleString('ko-KR') + '원';
  // ---- 자연어 검색어 → 조건 (서버 없이 동작) ----
  function parse(text){
    let t = ' ' + norm(text.replace(/[,，.!?~]+(?=\s|$)/g, ' ')).slice(0, 200) + ' '; const c = {}, guess = [], ask = [];
    const take = re => { const m = t.match(re); if (m) t = t.replace(m[0], ' '); return m };
    const won = (n, u) => Math.round(parseFloat(n.replace(/,/g, '')) * (u === '만' ? 1e4 : u === '천' ? 1e3 : 1));
    const N = '(\\d[\\d,.]*)\\s*(만|천)?\\s*원?';
    let m;
    if (m = take(/키\s*(?:가|는|는요)?\s*(\d{3}(?:\.\d)?)\s*(?:cm|센치|센티)?/)) { const h = +m[1]; if (h >= 100 && h <= 230) c.height = h }
    if (m = take(/(?:몸무게|체중)\s*(?:가|는)?\s*(\d{2,3}(?:\.\d)?)\s*(?:kg|킬로)?|(\d{2,3}(?:\.\d)?)\s*(?:kg|킬로)/)) { const w = +(m[1] || m[2]); if (w >= 30 && w <= 200) c.weight = w }
    // 실측: 이름 + 숫자(단위) + 이상·이하·초과·미만 또는 범위. 단위가 없으면 cm(발 사이즈는 mm)
    const MW = [['len',['총기장','총장','기장']],['shoulder',['어깨너비','어깨 너비','어깨단면','어깨']],['chest',['가슴단면','가슴 단면','가슴']],['sleeve',['소매길이','소매 길이','소매기장','소매']],['waist',['허리단면','허리 단면','허리']],['thigh',['허벅지단면','허벅지 단면','허벅지']],['rise',['밑위']],['hem',['밑단단면','밑단 단면','밑단']],['inseam',['인심']],['foot',['발 사이즈','발사이즈','발 크기']],['heel',['굽 높이','굽높이','굽']]]
      .flatMap(([k, ws]) => ws.map(w => [k, w])).sort((a, b) => b[1].length - a[1].length);
    const U = '(cm|센치|센티|mm|밀리|인치|inch|in|")?';
    const conv = (k, v, u) => { v = +v; const mm = /mm|밀리/.test(u || ''), inch = /인치|inch|in|"/.test(u || ''), cm = /cm|센/.test(u || '');
      return k === 'foot' ? (cm ? v * 10 : inch ? v * 25.4 : v < 40 ? null : v) : num1(mm ? v / 10 : inch ? v * 2.54 : v) };
    for (const [k, w] of MW){
      const re = new RegExp(`(?:^|\\s)${w}\\s*(?:이|가|은|는|이고)?\\s*(\\d+(?:\\.\\d+)?)\\s*${U}\\s*(?:(?:~|-|에서|부터)\\s*(\\d+(?:\\.\\d+)?)\\s*${U}\\s*(?:까지|사이)?|(이상|이하|초과|미만|넘는|넘게|까지))?`);
      if (!(m = take(re))) continue;
      const u1 = m[2] || m[4], a = conv(k, m[1], u1), b = m[3] ? conv(k, m[3], m[4] || m[2]) : null;
      if (k === 'waist' && /인치|inch|in|"/.test(u1 || '')){ ask.push({t:`허리 ${m[1]}인치는 둘레 기준 사이즈일 수 있어요. 허리단면(cm)으로 세부 조건에 입력해 주세요.`, kind:'num'}); continue }
      if (a == null){ ask.push({t:`${w} ${m[1]}의 단위를 알 수 없어요. 세부 조건에 직접 입력해 주세요.`, kind:'num'}); continue }
      const op = m[5];
      if (b != null) c.meas = {...c.meas, [k]:{min:Math.min(a, b), max:Math.max(a, b), minEx:false, maxEx:false}};
      else if (op) c.meas = {...c.meas, [k]:/이상|초과|넘/.test(op) ? {min:a, max:null, minEx:op === '초과', maxEx:false} : {min:null, max:a, minEx:false, maxEx:op === '미만'}};
      else ask.push({t:`${MNAME[k]} ${a}${MUNIT(k)} — 이상인지 이하인지 알려 주세요(세부 조건에서 범위를 입력할 수 있어요).`, kind:'num'});
    }
    // 소재 혼용률·가죽 종류(소재 이름은 남겨 종류·소재 찾기에 쓰여요)
    if (m = t.match(/(캐시미어|울|면|코튼|린넨|리넨|폴리에스터|나일론|가죽|실크)\s*(?:혼용률?\s*)?(\d{1,3})\s*%\s*(?:이상)?/)){ c.pct = Math.min(100, +m[2]); t = t.replace(m[0], ' ' + m[1] + ' ') }
    if (/천연\s?가죽|소가죽|양가죽|램스킨|카우하이드/.test(t)){ c.leather = '천연가죽'; t = t.replace(/천연\s?가죽|소가죽|양가죽|램스킨|카우하이드/, '가죽') }
    else if (/인조\s?가죽|합성\s?가죽|(?:비건|페이크|pu)\s?레더/i.test(t)){ c.leather = '인조가죽'; t = t.replace(/인조\s?가죽|합성\s?가죽/, '가죽').replace(/(?:비건|페이크|pu)\s?레더/i, '레더') }
    if (m = take(/발볼\s*(?:이|가)?\s*(넓|좁|보통)\S*/)) c.width = {넓:'넓음', 좁:'좁음', 보통:'보통'}[m[1]];
    if (m = take(new RegExp(N + '\\s*(?:~|-|에서|부터)\\s*' + N + '\\s*(?:까지|사이)?'))){ c.min = won(m[1], m[2] || m[4]); c.max = won(m[3], m[4]) }
    else if (m = take(/(\d+)\s*만\s*원?\s*대/)){ c.min = m[1] * 1e4; c.max = (+m[1] + (m[1] >= 10 && m[1] % 10 === 0 ? 10 : 1)) * 1e4 - 1 }
    else {
      if (m = take(new RegExp(N + '\\s*(이하|미만|까지|안쪽|아래|안으로)'))) c.max = won(m[1], m[2]) - (m[3] === '미만' ? 1 : 0);
      if (m = take(new RegExp(N + '\\s*(이상|초과|부터|넘는)'))) c.min = won(m[1], m[2]) + (m[3] === '초과' ? 1 : 0);
    }
    for (const k of ['min', 'max']) if (c[k] != null && c[k] < 1000){ ask.push({t:`‘${c[k]}’이 가격인지 치수인지 알 수 없어요. 세부 조건에 직접 입력해 주세요.`, kind:'num'}); delete c[k] }
    if (c.min && c.max && c.min > c.max) [c.min, c.max] = [c.max, c.min];
    // 긴 말부터 찾아 ‘데님 팬츠’가 ‘데님’보다 먼저 잡히게. 앞뒤가 띄어쓰기인 낱말만 인정해요
    const word = list => { for (const [k, w] of list.flatMap(([k, ws]) => ws.map(w => [k, norm(w)])).sort((a, b) => b[1].length - a[1].length)){ const i = t.indexOf(' ' + w + ' '); if (i >= 0){ t = t.slice(0, i) + ' ' + t.slice(i + w.length + 1); return k } } };
    t = t.replace(new RegExp(`(${Object.values(STORE).flatMap(x => x.w).join('|')})(에서|의)(?= )`, 'g'), '$1');
    c.store = word(Object.entries(STORE).map(([k, x]) => [k, x.w]));
    c.color = word(COLORS.map(x => [x.k, [x.n, x.k, ...COL(x.k)]]));
    c.sub = word(Object.entries(SUB).map(([k, v]) => [k, [k, ...v[2]]]));
    c.fit = word(Object.entries(FIT).map(([k, v]) => [k, [k, ...v]]));
    c.material = word(Object.entries(MAT).map(([k, v]) => [k, [k, ...v]]));
    c.cat = c.sub ? SUB[c.sub][0] : word(Object.entries(CAT).map(([k, v]) => [k, [v]]));
    if (c.leather && !c.material) c.material = '가죽';
    // 기장: 말한 단어는 필수, 표현에서 읽은 것(신발을 덮는 등)은 추천
    const LW = [['엑스트라 롱',['엑스트라 롱','엑스트라롱']],['풀렝스',['풀렝스','풀 렝스','풀기장']],['앵클',['앵클','발목 기장']],['크롭',['크롭','크롭트']],['레귤러',['레귤러','레귤러 기장']],['숏',['숏','짧은 기장']],['롱',['롱','긴 기장','롱 기장']]];
    c.len = word(LW);
    if (!c.len){ for (const [re, l] of [[/신발을?\s*(?:살짝\s*)?덮는/, '풀렝스'], [/발목이?\s*(?:살짝\s*)?보이는/, '앵클'], [/바닥에?\s*(?:살짝\s*)?끌리는/, '엑스트라 롱'], [/배꼽이?\s*보이는/, '크롭'], [/엉덩이를?\s*덮는/, '롱']]) if (take(re)){ c.len = l; guess.push('len'); break } }
    const ex = []; while ((m = take(/(\S{1,10}?)(?:은|는|이|가|을|를)?\s*(?:말고|빼고|제외|없는|없이|싫어)/)) && ex.length < 5) ex.push(m[1]);
    if (ex.length) c.exclude = ex;
    if (m = take(/(?:^|\s)(봄|여름|가을|겨울|간절기|사계절)(?:용|에|철)?(?=\s)/)) c.season = m[1];
    if (m = take(/(?:^|\s)(출근|오피스|데이트|하객|결혼식|면접|여행|운동|캠핑|데일리|학교|모임)(?:용|룩|할 때|때)?(?:으로|로|에)?(?=\s)/)) c.purpose = m[1];
    if (m = take(/(?:^|\s)(미니멀|클래식|캐주얼|스트릿|댄디|빈티지|모던|시크|포멀|고급스러운|깔끔한)(?:한|하게)?(?=\s)/)) c.mood = m[1];
    const rest = t.replace(/ (찾아줘|찾아 줘|찾고 있어|추천해줘|추천해 줘|추천|보여줘|남성|남자|옷|스타일의|느낌의|으로|로|인|의|좀|인데|이고|이면|면|좋겠어|좋겠어요|좋겠다|싶어|원해|정도|쯤|이랑|하고|그리고|기장의|기장|기장으로|입을|입기|좋은|살짝|이었으면|였으면|있는|되는|하는|게|거|것|이요|요|되면|이상이고|이하이고|은|는|이|가|을|를|에|도)(?= )/g, ' ').replace(/\s+/g, ' ').trim();
    const toks = rest ? rest.split(' ') : [];
    if (toks.length <= 2) c.extra = rest; else ask.push({t:`해석하지 못한 말: “${rest}” — 원하는 조건이면 세부 조건에서 골라 주세요.`, kind:'rest'});
    const out = Object.fromEntries(Object.entries(c).filter(([, v]) => v !== undefined && v !== '' && v !== null));
    return {...out, guess, ask};
  }
  const colorName = k => COLOR[k]?.n || '';
  // 조건 → 검색어
  function query(c){
    const sub = c.sub || (c.cat === 'bottom' ? '팬츠' : c.cat !== 'other' && CAT[c.cat]) || '', mat = c.material && !sub.includes(c.material) ? c.material : '';
    const len = ['크롭','숏','롱','앵클'].includes(c.len) && !sub.includes(c.len) ? c.len : '';
    return [...new Set([c.brand, colorName(c.color), c.fit, mat, c.extra, len, sub].filter(Boolean))].join(' ');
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
  // 외부 AI 전송 동의 — 이 브라우저에 남겨 새로고침·재실행 뒤에도 다시 묻지 않아요(철회 가능)
  // 사용자 결정(2026-12-09): 동의를 기본값으로 — 안내는 '동의 철회'를 눌렀을 때만 다시 보여요
  const agreed = v => { try { if (v !== undefined) return localStorage.setItem('shop-ai-ok', v ? '1' : '0'); return localStorage.getItem('shop-ai-ok') !== '0' } catch(e){ return true } };
  const CONSENT = '옷과 소품만 분석하고 인물이 누구인지는 찾지 않아요. 무료 등급 키를 쓰면 보낸 사진이 Google 서비스 개선에 쓰이고 검토자가 볼 수 있으니, 얼굴이 나온 개인 사진은 얼굴을 잘라 올려 주세요. 키 설정에 따라 요금이 생길 수 있어요. 이 앱에는 사진을 저장하지 않아요.';
  const consentHTML = () => agreed() ? '' : `<div class="fs-consent" role="group" aria-label="외부 AI 전송 안내"><p><b>사진 분석은 Google Gemini에서 해요</b>${CONSENT}</p><button class="btn" data-act="find-agree">동의하고 사용하기</button></div>`;
  async function analyze(box, gpt){ // gpt: '정밀 분석' 버튼 — 서버가 ChatGPT 구독의 Codex로 한 번 분석해요
    const p = F.photo; if (!p || F.busy) return;
    const tok = ++F.tok, live = () => tok === F.tok && F.photo === p;
    F.busy = gpt ? 'gpt' : 'ai'; F.err = ''; F.wait = false; if (!box){ F.done = false; F.regs = []; clearPick() } redraw();
    try {
      if (!gpt){ F.cfg = await api('config', null, 8000); if (!live()) return;
        if (!F.cfg.vision.ready) throw new Error(F.cfg.vision.missing.join(' ')) }
      if (!agreed()){ F.wait = true; return } // 업로드 영역의 안내에서 동의하면 바로 이어서 분석해요
      const r = await api('analyze', {image:await blobToData(box ? await crop(p, box, 1600) : p.blob), consent:true, ...(gpt ? {engine:'codex'} : {})}, gpt ? 320000 : 120000); if (!live()) return;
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
  async function crop(p, [y0, x0, y1, x1], max = 1280){
    const url = URL.createObjectURL(p.src);
    try {
      const im = await loadImg(url), W = im.naturalWidth, H = im.naturalHeight, w = (x1 - x0)/1000*W, h = (y1 - y0)/1000*H, k = Math.min(1, max/Math.max(w, h));
      const cv = Object.assign(document.createElement('canvas'), {width:Math.max(1, Math.round(w*k)), height:Math.max(1, Math.round(h*k))}), cx = cv.getContext('2d');
      cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(im, x0/1000*W, y0/1000*H, w, h, 0, 0, cv.width, cv.height);
      const b = await new Promise(f => cv.toBlob(f, 'image/jpeg', .9)); if (!b) throw new Error('영역을 잘라내지 못했어요'); return b;
    } finally { URL.revokeObjectURL(url) }
  }
  // 옷을 고르면 그 옷만 검색 결과에 담아요
  function pickItem(x){ F.sel = x.id; F.cat = groupOf(x.cat); F.pick = null; F.draw = false; F.err = ''; showItem() } // 첫 분석 한 번으로 끝내요(옷마다 다시 부르지 않아요)
  function showItem(){ const x = reg(); if (!x) return; const q = bare(regQ(x)); if (!q) return; F.tab = 'all'; F.res = {c:regCond(x), q, from:CAT[x.cat], id:x.id}; paintRes() }
  function paintRes(){ $('#find-res')?.remove(); if (F.res) $('.fs-b')?.insertAdjacentHTML('beforeend', resHTML()) }
  function openCat(g){
    clearPick(); F.err = ''; F.cat = g; const hit = F.regs.filter(x => GROUP[g].includes(x.cat)); F.list = hit.map(x => x.id);
    if (hit.length === 1) pickItem(hit[0]); else { F.res = null; paintRes() }
    redraw();
  }
  async function api(path, body, ms){
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
    try {
      const r = await fetch('api/shop/' + path, body ? {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body), signal:ac.signal} : {signal:ac.signal});
      const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(!j.error || /\.env|[A-Z_]{6,}/.test(j.error) ? 'AI 분석을 쓸 수 없어요. 잠시 뒤 다시 시도해 주세요.' : j.error); return j;
    } catch(e){ throw e.name === 'AbortError' ? new Error('응답이 늦어 중단했어요. 다시 시도해 주세요') : e instanceof TypeError ? new Error(location.protocol === 'file:' ? FILE_MSG : '로컬 서버에 연결하지 못했어요. my_stylist 폴더의 START.bat을 실행한 뒤 다시 시도해 주세요') : e }
    finally { clearTimeout(t) }
  }

  // ---- 검색 ----
  function search(c, from, text){
    const q = text || query(c); F.c = c;
    if (!q){ F.res = null; render(); if (!F.ask.length) toast('찾는 옷을 입력하거나 종류를 골라 주세요', 'err'); return }
    F.tab = STORE[c.store] ? c.store : 'all'; F.res = {c, q, from};
    render(); if (from) document.getElementById('find-res')?.scrollIntoView({block:'start', behavior:motionOK() ? 'smooth' : 'auto'}); // 문장 검색은 분석 태그가 화면에 남게 스크롤하지 않아요
  }
  function submit(form){
    if (F.edit) return applyEdit($('.fs-chip.editing'));
    if (F.aiBusy) return;
    const q = String(new FormData(form).get('q') || '').trim().slice(0, 200), changed = q !== F.q;
    let c = readForm(form);
    if (changed){
      F.q = q;
      for (const k in F.auto) if (JSON.stringify(c[k]) === JSON.stringify(F.auto[k])) c[k] = EMPTY[k]; // 앞 검색어에서 저절로 채워진 조건은 새 검색어에 남기지 않아요
      if (F.auto.meas) for (const k in F.auto.meas) if (JSON.stringify(c.meas[k]) === JSON.stringify(F.auto.meas[k])){ const m = {...c.meas}; delete m[k]; c.meas = m }
      F.touched = new Set(); F.edit = null; for (const k of SOFT) c[k] = '';
      if (q){ const {guess, ask, ...P} = parse(q); return aiParse(q, c, {P, guess, ask}) }
      F.auto = {}; F.guess = new Set(); F.ask = []; F.src = '';
    }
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
  const regQ = r => { const t = terms(r)[0] || r.name || ''; return r.q || (r.brand && !t.toLowerCase().includes(r.brand.toLowerCase()) ? r.brand + ' ' + t : t) }; // 옷에 적힌 브랜드를 앞에(단일 브랜드 몰은 noBrand가 빼요)
  const weak = r => !r.ok && r.confidence < SURE;
  const title = r => (!r.edited && r.name) || [colorName(r.color), r.fit, r.material, r.sub || CAT[r.cat]].filter(Boolean).join(' ');
  const regCond = r => ({...EMPTY, cat:r.cat, sub:r.sub, color:r.color, fit:r.fit, material:r.sure ? r.material : '', brand:r.brand || ''}); // 옷에 또렷이 적힌 브랜드는 검색어에도 넣어요

  // ---- 가상 피팅으로 ----
  async function toFit(c){
    if (!await confirmBox('내 사진으로 가상 피팅하기', '쇼핑몰의 상품 사진은 사용 허락이 확인되지 않아 자동으로 가져오지 않아요. 직접 찍었거나 사용할 수 있는 옷 사진을 등록하면 AI 가상 피팅 화면에 바로 담아 드려요. AI 생성은 피팅 화면에서 버튼을 눌러야 시작돼요.', '옷 사진 등록하기')) return;
    openItemForm(); const d = S.draft, w = c.sub ? SUB[c.sub] : null, cat = {bag:'acc', hat:'acc', dress:'top', other:'acc'}[c.cat] || c.cat || 'top', sub = w ? w[1] : {bag:'가방', hat:'모자'}[c.cat];
    d.cat = cat; d.sub = CATS[cat].subs[sub] ? sub : Object.keys(CATS[cat].subs)[0]; applyDefaults(d);
    if (c.color) d.color = c.color; if (MATERIALS[c.material]) d.material = c.material; if (FITS[cat]?.includes(c.fit)){ d.fit = c.fit; d.fitSure = true } // 분석·조건에서 온 핏은 이름에 넣어도 돼요
    rerenderForm();
    const before = new Set(S.items.map(x => x.id)), m = $$('#modals .modal').pop();
    m._onClose = () => { const it = S.items.find(x => !before.has(x.id)); if (!it) return; if (!hasPhoto(it)) return toast('옷장에 저장했어요. 가상 피팅에는 옷 사진이 필요해요'); setSlots({...S.codi.slots, [keyOf(it)]:it.id}); go('mycodi') };
  }


  // ===== STYLE SEARCH 확장: 실측·기장·소재·신체 조건, AI 조건 분석, 후보 상품 검증·비교 =====
  // 실측 항목(단위 cm, 발 사이즈만 mm) — 카테고리를 고르면 그 옷에 필요한 것만 보여요
  const MEAS = {top:[['len','총기장'],['shoulder','어깨너비'],['chest','가슴단면'],['sleeve','소매길이']],
    bottom:[['len','총기장'],['waist','허리단면'],['thigh','허벅지단면'],['rise','밑위'],['hem','밑단단면'],['inseam','인심']],
    shoes:[['foot','발 사이즈'],['heel','굽 높이']]};
  MEAS.outer = MEAS.top;
  const MNAME = Object.fromEntries(Object.values(MEAS).flat());
  const MUNIT = k => k === 'foot' ? 'mm' : 'cm';
  const mgroup = cat => ({outer:'outer', top:'top', dress:'top', bottom:'bottom', shoes:'shoes'})[cat] || '';
  const LENS = {top:['크롭','숏','레귤러','롱'], outer:['크롭','숏','레귤러','롱'], bottom:['크롭','앵클','풀렝스','엑스트라 롱']};
  const ALL_LENS = ['크롭','숏','레귤러','롱','앵클','풀렝스','엑스트라 롱'];
  const WIDTHS = ['좁음','보통','넓음'];
  const SOFT = ['season','purpose','mood'];
  const SHOP_HOSTS = {musinsa:['musinsa.com'], '29cm':['29cm.co.kr'], wconcept:['wconcept.co.kr'], ssf:['ssfshop.com'], zara:['zara.com'], uniqlo:['uniqlo.com'], hm:['hm.com'], ably:['a-bly.com']};
  const num1 = v => Math.round(v * 10) / 10;
  const mrange = (k, m) => { const u = MUNIT(k); return m.min && m.max ? `${m.min}~${m.max}${u}` : m.min ? `${m.min}${u} ${m.minEx ? '초과' : '이상'}` : `${m.max}${u} ${m.maxEx ? '미만' : '이하'}` };

  // 조건 칩 목록: [키, 이름, 값, 종류(need·guess·soft)]
  function chipList(c){
    const L = [], add = (k, n, v, g = k) => v && L.push([k, n, v, SOFT.includes(k) || k === 'height' || k === 'weight' ? 'soft' : F.guess.has(g) ? 'guess' : 'need']);
    add('height', '키', c.height && c.height + 'cm'); add('weight', '몸무게', c.weight && c.weight + 'kg');
    add('cat', '카테고리', !c.sub && CAT[c.cat]); add('sub', '종류', c.sub); add('color', '색상', colorName(c.color)); add('fit', '핏', c.fit); add('len', '기장', c.len);
    add('material', '소재', c.material); add('leather', '가죽', c.leather); add('pct', '혼용률', c.pct && `${c.material || '주소재'} ${c.pct}% 이상`);
    for (const [k, m] of Object.entries(c.meas || {})) add('m_' + k, MNAME[k] || k, mrange(k, m), F.guess.has('m_' + k) ? 'm_' + k : 'meas');
    add('price', '가격', (c.min || c.max) && range(c), 'min'); add('width', '발볼', c.width); add('brand', '브랜드', c.brand); add('store', '쇼핑몰', STORE[c.store]?.n);
    (c.exclude || []).forEach((x, i) => add('ex' + i, '제외', x, 'exclude'));
    add('season', '계절', c.season); add('purpose', '목적', c.purpose); add('mood', '분위기', c.mood);
    return L;
  }
  // 태그를 눌렀을 때 그 자리에서 고치는 입력칸
  function editor(k){
    const c = F.c, g = mgroup(c.cat);
    const se = (f, list, cur) => `<select class="input" data-f="${f}" data-change="find-chip-set" aria-label="새 값">${opt('', cur, '선택')}${list.map(([v, l]) => opt(v, cur, l)).join('')}</select>`;
    const ne = (f, v, ph) => `<input class="input" data-f="${f}" inputmode="decimal" value="${v ?? ''}" placeholder="${ph}" aria-label="${ph}">`;
    const te = (f, v) => `<input class="input" data-f="${f}" maxlength="30" value="${esc(v || '')}" aria-label="새 값">`;
    if (k.startsWith('m_')){ const m = c.meas?.[k.slice(2)] || {}; return `${ne(k + '_min', m.min, '최소')}<i>~</i>${ne(k + '_max', m.max, '최대')}<i>${MUNIT(k.slice(2))}</i>` }
    if (k.startsWith('ex')) return te('ex', c.exclude?.[+k.slice(2)]);
    const E = {cat:() => se('cat', Object.entries(CAT), c.cat), sub:() => se('sub', subList(c.cat), c.sub), color:() => se('color', colorList(), c.color), fit:() => se('fit', keys(FIT), c.fit),
      len:() => se('len', (LENS[g] || ALL_LENS).map(x => [x, x]), c.len), material:() => se('material', keys(MAT), c.material), leather:() => se('leather', [['천연가죽','천연가죽'], ['인조가죽','인조가죽']], c.leather),
      width:() => se('width', WIDTHS.map(w => [w, w]), c.width), store:() => se('store', Object.entries(STORE).map(([x, v]) => [x, v.n]), c.store),
      height:() => ne('height', c.height, 'cm'), weight:() => ne('weight', c.weight, 'kg'), pct:() => ne('pct', c.pct, '%'), price:() => `${ne('min', c.min, '최저 원')}<i>~</i>${ne('max', c.max, '최고 원')}`};
    return E[k] ? E[k]() : te(k, c[k]);
  }
  // 태그 수정 → 세부 조건 칸에 같은 값을 넣고 같은 반영 경로(applyField)를 써요. 상태는 F.c 하나뿐이에요
  function applyEdit(li){
    const k = F.edit, form = li?.closest('form'); if (!k || !form) return;
    const vals = [...li.querySelectorAll('[data-f]')].map(e => [e.dataset.f, e.value.trim()]), num = v => { const x = parseFloat(v); return x > 0 ? x : null };
    F.edit = null; F.guess.delete(k === 'price' ? 'min' : k);
    const done = c => { F.c = c; if (F.res) F.res = {...F.res, c, q:query(c) || F.res.q}; render() };
    if (SOFT.includes(k)){ F.touched.add(k); return done({...F.c, [k]:vals[0][1].slice(0, 20)}) }
    if (k.startsWith('ex')){ const ex = [...(F.c.exclude || [])], v = vals[0][1].slice(0, 20); if (v) ex[+k.slice(2)] = v; else ex.splice(+k.slice(2), 1); F.touched.add('exclude'); return done({...F.c, exclude:ex}) }
    if (k.startsWith('m_') && !form.elements[k + '_min']){ const m = {...F.c.meas}, a = num(vals[0][1]), b = num(vals[1][1]); if (a || b) m[k.slice(2)] = {min:a, max:b, minEx:false, maxEx:false}; else delete m[k.slice(2)]; F.touched.add(k); return done({...F.c, meas:m}) }
    let first;
    for (const [f, v] of vals){ const el = form.elements[f]; if (!el) continue; el.value = v; first ??= form.querySelector(`[name="${f}"]`) }
    if (first) return applyField(first);
    const v = vals[0]?.[1] || ''; F.touched.add(k); done({...F.c, [k]:k === 'pct' ? (num(v) && Math.min(100, num(v))) : v});
  }
  const isEmpty = v => v === '' || v == null || (typeof v === 'object' && !Object.keys(v).length);
  function aiHTML(){
    return F.aiBusy ? '<div class="fs-ai" id="fs-ai" aria-live="polite"><span class="fs-dots" role="status">문장을 분석하고 있어요<i></i><i></i><i></i></span></div>' : '<div class="fs-ai" id="fs-ai" hidden></div>';
  }
  const paintAI = () => { const e = $('#fs-ai'); if (e) e.outerHTML = aiHTML() };
  // Gemini가 먼저 분석하고, 호출이 실패했을 때만 규칙 기반 결과(L)를 써요
  async function aiParse(q, base, L){
    const tok = ++F.aiTok; F.aiBusy = true; F.src = ''; F.aiErr = ''; F.aiModel = ''; F.res = null; F.c = base; render();
    let c, guess, ask;
    try {
      if (!F.cfg) F.cfg = await api('config', null, 8000);
      if (!F.cfg?.vision?.ready) throw new Error('AI 분석 설정이 준비되지 않았어요');
      const r = await api('parse', {text:q, consent:true}, 60000); if (tok !== F.aiTok) return;
      const {guess:gs = [], unclear = [], meas = {}, ...g} = r.cond || {};
      c = {...base, meas:{...base.meas, ...meas}};
      for (const [k, v] of Object.entries(g)) if (k in EMPTY && k !== 'meas' && !(k === 'color' && !COLOR[v]) && !(k === 'sub' && !SUB[v])) c[k] = v;
      // 문장에 그 단어가 그대로 있으면(규칙 분석이 같은 값을 직접 찾았으면) 추천이 아니라 필수예요 — 모델의 추론 표시가 틀릴 때가 있어요
      const lp = L.P, lg = new Set(L.guess), said = k => !lg.has(k) && k in lp && JSON.stringify(lp[k]) === JSON.stringify(c[k]);
      guess = gs.flatMap(k => k === 'meas' ? Object.keys(meas).map(m => 'm_' + m) : [k]).filter(k => !said(k) && !(k === 'cat' && c.sub && said('sub')));
      const MRE = {len:/기장|총장/, shoulder:/어깨/, chest:/가슴/, sleeve:/소매/, waist:/허리/, thigh:/허벅지/, rise:/밑위/, hem:/밑단/, inseam:/인심/, foot:/발/, heel:/굽/};
      for (const k of Object.keys(meas)) if (!L.P.meas?.[k] && !(MRE[k]?.test(q) && /\d/.test(q))){ const m = {...c.meas}; delete m[k]; c.meas = m; guess = guess.filter(x => x !== 'm_' + k) }
      if (c.len && !said('len') && !guess.includes('len') && !/풀\s?렝스|풀기장|앵클|크롭|레귤러|숏|롱/.test(q)) guess.push('len');
      ask = unclear.map(t => ({t:`AI가 이해하지 못한 표현: “${t}” — 원하는 조건이면 태그나 세부 조건에서 직접 골라 주세요.`, kind:'rest'}));
      F.src = 'ai'; F.aiModel = r.model || 'Gemini';
    } catch(e){
      if (tok !== F.aiTok) return;
      c = {...base, ...L.P, meas:{...base.meas, ...(L.P.meas || {})}}; guess = L.guess; ask = L.ask; F.src = 'rule'; F.aiErr = e.message;
    }
    if (c.sub && SUB[c.sub]) c.cat = SUB[c.sub][0];
    if (c.leather && !c.material) c.material = '가죽';
    if (c.min && c.max && c.min > c.max) [c.min, c.max] = [c.max, c.min];
    F.auto = {}; for (const k in c) if (k !== 'meas' && JSON.stringify(c[k]) !== JSON.stringify(base[k])) F.auto[k] = c[k];
    F.auto.meas = Object.fromEntries(Object.entries(c.meas).filter(([m, v]) => JSON.stringify(v) !== JSON.stringify(base.meas?.[m])));
    F.guess = new Set(guess); F.ask = ask; F.aiBusy = false;
    search(c, '');
  }

  // ---- 세부 조건 화면 ----
  const fld = (name, label, val, ph = '', extra = '') => `<label class="field"><span>${label}</span><input class="input" name="${name}" data-change="find-field" inputmode="decimal" value="${val ?? ''}" placeholder="${ph}" ${extra}></label>`;
  const csel = (name, label, list, cur) => `<label class="field"><span>${label}</span><select class="input" name="${name}" data-change="find-field">${opt('', cur, '전체')}${list.map(([v, l]) => opt(v, cur, l)).join('')}</select></label>`;
  const seg = (name, label, list, cur) => `<fieldset class="field fs-seg"><legend>${label}</legend><div>${[['', '전체'], ...list].map(([v, l]) => `<label><input type="radio" class="sr" name="${name}" value="${esc(v)}" data-change="find-field" ${v === (cur || '') ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div></fieldset>`;
  function measHTML(c){
    const g = mgroup(c.cat), rows = MEAS[g] || [], ref = F.ref?.[g], pf = S.profile || {};
    const mm = rows.map(([k, n]) => { const m = c.meas?.[k] || {}; return `<div class="field fs-mm"><span>${n} <em class="sub">${MUNIT(k)}</em></span><div><input class="input" name="m_${k}_min" data-change="find-field" inputmode="decimal" value="${m.min ?? ''}" placeholder="최소" aria-label="${n} 최소"><i>~</i><input class="input" name="m_${k}_max" data-change="find-field" inputmode="decimal" value="${m.max ?? ''}" placeholder="최대" aria-label="${n} 최대"></div></div>` }).join('');
    const hNote = c.height || pf.height ? `키 ${c.height || pf.height}cm${c.height ? '' : '(프로필)'} — 키로 기장을 추측하지 않고, 입력한 실측 조건과 내 기준 실측으로만 확인해요.` : '키 정보가 없어요. 기장은 직접 입력한 총기장 조건으로만 확인해요. 사이즈 추천을 받으려면 아래 ‘내 기준 실측’을 입력해 주세요.';
    return `<div class="fs-meas">${g ? `<h4 class="fs-subh">${CAT[g]} 실측 <small>최소~최대 · 구매 가능한 같은 사이즈가 모두 충족해야 해요</small></h4>` : ''}
      ${g ? `<div class="fs-grid fs-mgrid">${mm}</div>${g === 'shoes' ? `<div class="fs-grid">${seg('width', '발볼', WIDTHS.map(w => [w, w]), c.width)}</div>` : ''}` : ''}
      <div class="fs-body"><b>체형 기준</b><div class="fs-grid">${fld('height', '키(cm)', c.height, pf.height ? `프로필 ${pf.height}` : '')}${fld('weight', '몸무게(kg)', c.weight, pf.weight ? `프로필 ${pf.weight}` : '')}</div>
        <p class="hint">${hNote}</p>
        ${g ? `<p class="hint">${ref ? `내 기준 실측(${CAT[g]}): ${esc(Object.entries(ref).map(([k, v]) => `${MNAME[k]} ${v}${MUNIT(k)}`).join(' · '))}` : `가장 잘 맞는 ${CAT[g]}의 실측을 저장해 두면 그 기준으로 범위를 채우고 사이즈를 추천해요.`}</p>
        <div class="row">${ref ? '<button type="button" class="btn sm line" data-act="find-ref-fill">내 기준 실측으로 채우기 (±2cm)</button>' : ''}<button type="button" class="tlink" data-act="find-ref-edit">${ref ? '내 기준 실측 수정' : '내 기준 실측 입력'}</button></div>` : ''}</div>
    </div>`;
  }
  function readForm(form){
    const fd = new FormData(form), v = k => String(fd.get(k) || '').trim(), n = k => { const x = parseFloat(v(k).replace(/[^\d.]/g, '')); return Number.isFinite(x) && x > 0 ? Math.min(x, 1e8) : null };
    const c = {...EMPTY, cat:v('cat'), sub:v('sub'), color:v('color'), fit:v('fit'), material:v('material'), min:n('min') && Math.round(n('min')), max:n('max') && Math.round(n('max')), brand:v('brand').slice(0, 30), store:v('store'),
      len:v('len'), leather:F.c.leather || '', pct:F.c.pct ?? null, width:v('width'), height:n('height'), weight:n('weight'),
      exclude:[...(F.c.exclude || [])], meas:{}};
    if (c.sub && SUB[c.sub]) c.cat = SUB[c.sub][0];
    for (const [k] of MEAS[mgroup(c.cat)] || []){
      const a = n(`m_${k}_min`), b = n(`m_${k}_max`), o = F.c.meas?.[k] || {};
      if (a || b) c.meas[k] = {min:a, max:b, minEx:!!o.minEx && a === o.min, maxEx:!!o.maxEx && b === o.max};
    }
    for (const k of SOFT) c[k] = F.c[k] || '';
    return c;
  }
  // 세부 조건을 바꾸면 바로 결과에 반영해요(검색어는 다시 해석하지 않아요 — 직접 고른 최신 조건이 우선)
  function applyField(t){
    const form = t.form; if (!form || t.name === 'q') return;
    if (t.name === 'cat' && form.sub.value && SUB[form.sub.value]?.[0] !== t.value) form.sub.value = '';
    const c = readForm(form), before = F.c;
    for (const k of Object.keys(c)) if (JSON.stringify(c[k]) !== JSON.stringify(before[k])){ F.touched.add(k); F.guess.delete(k); if (k === 'meas') for (const mk of new Set([...Object.keys(c.meas), ...Object.keys(before.meas || {})])) if (JSON.stringify(c.meas[mk]) !== JSON.stringify(before.meas?.[mk])){ F.touched.add('m_' + mk); F.guess.delete('m_' + mk) } }
    F.c = c; if (F.res) F.res = {...F.res, c, q:query(c) || F.res.q};
    const name = document.activeElement?.name; render(); if (name) ($(`.fs-text [name="${name}"]:checked`) || $(`.fs-text [name="${name}"]`))?.focus();
  }
  function chipDel(k){
    const c = {...F.c};
    if (k === 'price'){ c.min = c.max = null; F.touched.add('min'); F.touched.add('max') }
    else if (k.startsWith('m_')){ const m = {...c.meas}; delete m[k.slice(2)]; c.meas = m; F.touched.add(k) }
    else if (k.startsWith('ex')){ c.exclude = c.exclude.filter((_, i) => i !== +k.slice(2)); F.touched.add('exclude') }
    else { c[k] = EMPTY[k]; F.touched.add(k); if (k === 'cat') c.sub = '' }
    F.guess.delete(k); F.c = c; if (F.res) F.res = {...F.res, c, q:query(c) || F.res.q}; render();
  }

  // ---- 후보 상품: 상세페이지에서 본 정보를 사용자가 입력 → 조건 검증·비교 (추측·자동 수집 없음) ----
  const matHas = (t, m) => [m, ...(MAT[m] || [])].some(w => t.includes(w));
  const leatherOf = t => /인조|합성|PU|폴리우레탄|비건|페이크/i.test(t) ? '인조가죽' : /천연|소가죽|양가죽|램|카우|염소가죽|돼지가죽|가죽\s*100/.test(t) ? '천연가죽' : '';
  const pctOf = (t, m) => { for (const w of [m, ...(MAT[m] || [])].filter(Boolean)){ const x = t.match(new RegExp(w + '[^\\d%]{0,8}(\\d{1,3})\\s*%')); if (x) return +x[1] } return null };
  const inRange = (v, m) => (m.min == null || (m.minEx ? v > m.min : v >= m.min)) && (m.max == null || (m.maxEx ? v < m.max : v <= m.max));
  function verify(p, c){
    const fails = [], unks = [], gs = [0, 0], soft = [];
    const chk = (k, label, res) => { if (F.guess.has(k)){ gs[1]++; if (res === true) gs[0]++; else soft.push(label); return } if (res === false) fails.push(label); else if (res !== true) unks.push(label) };
    if (c.min || c.max) chk('min', p.price == null ? '가격 미입력' : `가격 ${price(p.price)} (조건 ${range(c)})`, p.price == null ? null : (!c.min || p.price >= c.min) && (!c.max || p.price <= c.max));
    if (c.sub) chk('sub', `종류 ${p.sub || '미입력'} (조건 ${c.sub})`, p.sub ? p.sub === c.sub : null);
    // 색은 정확히 같아야 ‘조건 충족’. 비슷한 색(colSim ≥ .8, 예: 연청↔중청)은 탈락시키지 않고 ‘유사 색상’으로 따로 보여 줘요
    const simCol = c.color && p.color && p.color !== c.color && colSim(p.color, c.color) >= .8;
    if (c.color && !simCol) chk('color', `색상 ${colorName(p.color) || '미입력'}`, p.color ? p.color === c.color : null);
    if (c.fit) chk('fit', `핏 ${p.fit || '미입력'}`, p.fit ? p.fit === c.fit : null);
    if (c.len) chk('len', `기장 ${p.len || '미입력'} (조건 ${c.len})`, p.len ? p.len === c.len : null);
    if (c.store) chk('store', '쇼핑몰', p.store === c.store);
    if (c.brand) chk('brand', `브랜드 ${p.brand || '미입력'}`, p.brand ? p.brand.toLowerCase().includes(c.brand.toLowerCase()) : null);
    if (c.material) chk('material', `소재 ${p.mat ? '' : '미입력'}${c.material}`, p.mat ? matHas(p.mat, c.material) : null);
    if (c.leather) chk('leather', `가죽 종류 ${p.mat && leatherOf(p.mat) || '확인 불가'}`, p.mat && leatherOf(p.mat) ? leatherOf(p.mat) === c.leather : null);
    if (c.pct){ const v = p.mat ? pctOf(p.mat, c.material || '') : null; chk('pct', `혼용률 ${v == null ? '확인 불가' : v + '%'} (조건 ${c.pct}% 이상)`, v == null ? null : v >= c.pct) }
    if (c.width) chk('width', `발볼 ${p.width || '미입력'}`, p.width ? p.width === c.width : null);
    for (const w of c.exclude || []) chk('exclude', `제외 조건 ‘${w}’ 포함`, !(`${p.name} ${p.mat || ''}`.includes(w)));
    const sizes = p.sizes || [], avail = sizes.filter(s => s.avail), mc = Object.entries(c.meas || {}), need = mc.filter(([k]) => !F.guess.has('m_' + k));
    let ok = [], unk = [];
    if (sizes.length && !avail.length) fails.push('구매 가능한 사이즈 없음(품절로 입력됨)');
    else if (need.length){
      if (!avail.length) unks.push('실측표 미입력 — 실측 미확인');
      for (const s of avail){ const r = need.map(([k, m]) => s.m?.[k] == null ? null : inRange(s.m[k], m)); if (r.every(x => x === true)) ok.push(s); else if (!r.includes(false)) unk.push(s) }
      if (avail.length && !ok.length) (unk.length ? unks : fails).push(unk.length ? `실측 미확인: ${unk.map(s => s.name).join(', ')} 사이즈에 필요한 실측 값이 없어요` : `구매 가능한 모든 사이즈가 실측 조건(${need.map(([k, m]) => `${MNAME[k]} ${mrange(k, m)}`).join(', ')})을 충족하지 않아요`);
    } else ok = avail;
    const ref = F.ref?.[mgroup(p.cat)], best = ref && ok.length > 1 ? ok.map(s => [s, Object.entries(ref).reduce((d, [k, v]) => d + (s.m?.[k] == null ? 99 : Math.abs(s.m[k] - v)), 0)]).sort((a, b) => a[1] - b[1])[0][0] : ok.length === 1 ? ok[0] : null;
    if (simCol) soft.push(`색상 ${colorName(p.color)} (조건 ${colorName(c.color)}과 비슷한 색)`);
    return {st:fails.length ? 'no' : simCol ? 'sim' : unks.length ? 'unk' : 'ok', fails, unks, ok, best, gs, soft};
  }
  function candHTML(R){
    const g = mgroup(R.c.cat), all = F.cands || [], list = all.filter(p => (F.tab==='all'||p.store===F.tab) && (!g || mgroup(p.cat) === g)), hid = all.length - list.length;
    const V = list.map(p => [p, verify(p, R.c)]), by = st => V.filter(([, v]) => v.st === st);
    const sorter = ([a, va], [b, vb]) => F.sort === 'low' ? (a.price ?? 1e12) - (b.price ?? 1e12) : F.sort === 'high' ? (b.price ?? -1) - (a.price ?? -1) : (vb.gs[0] - va.gs[0]) || (va.unks.length - vb.unks.length) || (b.at - a.at);
    const grp = (st, h, p, open = true) => { const x = by(st).sort(sorter); return x.length ? `<details class="fs-cgrp" ${open ? 'open' : ''}><summary>${h} <small>${x.length}</small></summary><p class="hint">${p}</p><div class="fs-clist">${x.map(([q, v]) => candCard(q, v)).join('')}</div></details>` : '' };
    const cmp = [...F.cmp].map(id => V.find(([p]) => p.id === id)).filter(Boolean);
    return `<section class="fs-tier fs-cands" id="fs-cands"><header><h3>후보 상품 확인·비교</h3><p>상세페이지에서 본 판매가·소재·실측표를 입력하면 같은 구매 가능 사이즈가 모든 조건을 충족하는지 확인해요. 입력한 정보만 쓰고 추측하지 않아요.</p><button class="btn sm line" data-act="find-cand-add">상품 정보 입력</button></header>
      ${!list.length ? `<p class="fs-empty">${all.length ? `이 카테고리에 입력한 후보가 없어요(다른 조건의 후보 ${hid}개).` : '아직 입력한 후보 상품이 없어요. 쇼핑몰 상세페이지에서 마음에 드는 상품을 찾으면 정보를 입력해 조건을 확인해 보세요.'}</p>` : `
      <p class="hint">전체 ${list.length}개 · 조건 충족 ${by('ok').length}${by('sim').length ? ` · 유사 색상 ${by('sim').length}` : ''} · 확인 필요 ${by('unk').length} · 미충족 ${by('no').length}${hid ? ` · 다른 조건의 후보 ${hid}개 숨김` : ''} · 정렬: ${SORTN[F.sort]}(입력한 판매가 기준)</p>
      ${cmp.length ? cmpHTML(cmp, R.c) : ''}
      ${grp('ok', '조건 충족', '필수 조건과 실측 조건을 모두 충족하는 구매 가능 사이즈가 있어요.')}
      ${grp('sim', '유사 색상 상품', '색상이 조건과 정확히 같지 않은 비슷한 색이에요. 다른 조건은 충족하거나 확인이 필요해요.')}
      ${grp('unk', '확인 필요', '입력하지 않은 정보가 있어 충족 여부를 판단하지 않았어요. 상세페이지에서 확인해 채워 주세요.')}
      ${grp('no', '조건 미충족', '필수 조건을 하나 이상 충족하지 않아 결과에서 제외했어요. 조건을 임의로 완화하지 않아요.', false)}`}
    </section>`;
  }
  function candCard(p, v){
    const s = STORE[p.store], d = new Date(p.at), g = mgroup(p.cat);
    return `<article class="fs-cand ${v.st}"><div class="fs-ctop"><p class="fs-logo">${s ? s.en : ''}</p><button type="button" class="tlink" data-act="find-cmp" data-id="${p.id}" aria-pressed="${F.cmp.has(p.id)}">${F.cmp.has(p.id) ? '비교 중' : '비교하기'}</button></div>
      <h4>${esc(p.name)}</h4><p class="fs-cmeta">${esc([p.brand, p.price != null ? price(p.price) : '가격 미입력', p.sub, colorName(p.color), p.fit].filter(Boolean).join(' · '))}</p>
      <p class="fs-cdate">입력 ${ymd(d)} 기준 · 가격·재고는 바뀔 수 있어요</p>
      <p class="fs-verdict">${v.st === 'ok' ? `<b>조건 충족</b> 맞는 사이즈: ${esc(v.ok.map(x => x.name).join(', ') || '사이즈 정보 없음')}${v.best ? ` · 추천 사이즈 <b>${esc(v.best.name)}</b>${F.ref?.[g] ? '(내 기준 실측에 가장 가까움)' : ''}` : ''}` : v.st === 'sim' ? `<b>유사 색상</b> ${esc([...v.soft.filter(x => x.startsWith('색상')), ...v.unks].join(' / '))}` : v.st === 'unk' ? `<b>확인 필요</b> ${esc(v.unks.join(' / '))}` : `<b>미충족</b> ${esc(v.fails.join(' / '))}`}</p>
      ${v.gs[1] ? `<p class="hint">추천 조건 일치 ${v.gs[0]}/${v.gs[1]}${v.soft.length ? ` (${esc(v.soft.join(', '))})` : ''}</p>` : ''}
      <div class="fs-cact"><a class="btn sm line" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">상세페이지</a><button type="button" class="btn sm line" data-act="find-cand-fit" data-id="${p.id}">가상 피팅</button><button type="button" class="btn sm line" data-act="find-cand-mix" data-id="${p.id}" aria-pressed="${F.mix === p.id}">옷장 코디 궁합</button><button type="button" class="tlink" data-act="find-cand-edit" data-id="${p.id}">수정</button><button type="button" class="tlink danger" data-act="find-cand-del" data-id="${p.id}">삭제</button></div>
      ${F.mix === p.id ? mixHTML(p) : ''}</article>`;
  }
  function cmpHTML(rows, c){
    const g = mgroup(c.cat) || mgroup(rows[0][0].cat), mk = (MEAS[g] || []).map(([k]) => k), sz = ([p, v]) => v.best || v.ok[0] || (p.sizes || []).find(s => s.avail);
    const line = (h, f) => `<tr><th scope="row">${h}</th>${rows.map(r => `<td>${f(r)}</td>`).join('')}</tr>`;
    return `<div class="fs-cmp"><table><caption>상품 비교 (최대 3개)</caption><thead><tr><th></th>${rows.map(([p]) => `<th scope="col">${esc(p.name)}</th>`).join('')}</tr></thead><tbody>
      ${line('쇼핑몰', ([p]) => esc(STORE[p.store]?.n || ''))}${line('판매가', ([p]) => p.price != null ? price(p.price) : '미입력')}${line('소재', ([p]) => esc(p.mat || '미입력'))}${line('핏', ([p]) => esc(p.fit || '미입력'))}
      ${line('비교 사이즈', r => esc(sz(r)?.name || '없음'))}${mk.map(k => line(`${MNAME[k]}(${MUNIT(k)})`, r => sz(r)?.m?.[k] ?? '미확인')).join('')}
      ${line('재고', ([p]) => (p.sizes || []).length ? `구매 가능 ${(p.sizes || []).filter(s => s.avail).length}/${p.sizes.length} 사이즈` : '미입력')}${line('판정', ([, v]) => ({ok:'조건 충족', sim:'유사 색상', unk:'확인 필요', no:'미충족'})[v.st])}
    </tbody></table></div>`;
  }
  // 옷장 코디 궁합: 색 조화(뉴트럴·유사색·대비)만으로 보는 간단한 판단
  function mixHTML(p){
    const g = mgroup(p.cat) || groupOf(p.cat), pairs = {outer:['top','bottom','shoes'], top:['bottom','outer','shoes'], bottom:['top','outer','shoes'], shoes:['bottom','top']}[g] || [];
    const a = COLOR[p.color]; if (!a) return '<p class="hint fs-mix">색상을 입력하면 내 옷장과의 색 조화를 볼 수 있어요.</p>';
    const hd = (x, y) => { const d = Math.abs(x - y) % 360; return d > 180 ? 360 - d : d };
    const rate = b => a.neutral || b.neutral ? [2, '뉴트럴 조합'] : hd(a.h, b.h) < 40 ? [1, '유사색 조화'] : [0, '대비 — 포인트로 쓸 때만'];
    const col = pairs.map(pg => { const xs = S.items.filter(it => groupOf(it.cat) === pg && COLOR[it.color]).map(it => [it, ...rate(COLOR[it.color])]).sort((x, y) => y[1] - x[1]).slice(0, 3); return [pg, xs] });
    return `<div class="fs-mix"><p class="hint">${colorName(p.color)} ${esc(p.sub || CAT[p.cat] || '')}와 내 옷장의 색 조화예요. 색만 본 간단한 판단이라 자세한 코디는 ‘맞춤 코디’에서 확인해 주세요.</p>
      ${col.map(([pg, xs]) => `<div><b>${CAT[pg]}</b>${xs.length ? `<ul>${xs.map(([it, , l]) => `<li>${hasPhoto(it) ? `<img src="${imgOf(it)}" alt="" loading="lazy">` : ''}<span>${esc(it.name)}</span><small>${l}</small></li>`).join('')}</ul>` : '<p class="hint">옷장에 없어요</p>'}</div>`).join('')}</div>`;
  }
  // 상품 정보 입력 창
  function candForm(p){
    const cat = p.cat || mgroup(F.res?.c.cat) || 'top', g = mgroup(cat), mk = MEAS[g] || [], rows = Math.max(F.candRows || 3, (p.sizes || []).length);
    const sizes = Array.from({length:rows}, (_, i) => (p.sizes || [])[i] || {name:'', avail:true, m:{}});
    const so = (n, l, list, cur) => `<label class="field"><span>${l}</span><select class="input" name="${n}" ${n === 'cat' ? 'data-change="find-cand-cat"' : ''}>${opt('', cur, '선택')}${list.map(([v, t]) => opt(v, cur, t)).join('')}</select></label>`;
    return `<div class="sheet fs-cform" tabindex="-1" aria-labelledby="fs-cf-t"><div class="spin-top"><h2 id="fs-cf-t">상품 정보 입력</h2><button class="x" data-act="close" aria-label="닫기">×</button></div>
      <p class="hint">쇼핑몰 상세페이지에 적힌 내용을 그대로 옮겨 주세요. VIFIT이 상품 정보를 가져오거나 만들지 않아요.</p>
      <form data-form="find-cand" novalidate><input type="hidden" name="id" value="${esc(p.id || '')}">
        <div class="fs-grid">${so('store', '쇼핑몰', Object.entries(STORE).map(([k, s]) => [k, s.n]), p.store)}<label class="field fs-wide"><span>상세페이지 주소</span><input class="input" name="url" type="url" required value="${esc(p.url || '')}" placeholder="https://..."></label>
          <label class="field fs-wide"><span>상품명</span><input class="input" name="name" required maxlength="80" value="${esc(p.name || '')}"></label><label class="field"><span>브랜드</span><input class="input" name="brand" maxlength="30" value="${esc(p.brand || '')}"></label>
          <label class="field"><span>현재 판매가(원)</span><input class="input" name="price" inputmode="numeric" value="${p.price ?? ''}" placeholder="할인 적용된 실제 가격"></label>
          ${so('cat', '카테고리', ['outer','top','bottom','shoes'].map(k => [k, CAT[k]]), cat)}${so('sub', '종류', subList(cat), p.sub)}${so('color', '색상', colorList(), p.color)}${so('fit', '핏', keys(FIT), p.fit)}${so('len', '기장', (LENS[g] || []).map(x => [x, x]), p.len)}${g === 'shoes' ? so('width', '발볼', WIDTHS.map(w => [w, w]), p.width) : ''}
          <label class="field fs-wide"><span>소재·혼용률 표기</span><input class="input" name="mat" maxlength="120" value="${esc(p.mat || '')}" placeholder="예: 겉감 천연가죽(양가죽) 100%, 안감 폴리에스터 100%"></label></div>
        <table class="fs-stbl"><caption>사이즈별 실측 (${mk.map(([, n]) => n).join(', ') || '항목 없음'}) — 모르는 칸은 비워 두세요</caption><thead><tr><th>사이즈</th><th>구매 가능</th>${mk.map(([k, n]) => `<th>${n}<small>${MUNIT(k)}</small></th>`).join('')}</tr></thead><tbody>
          ${sizes.map((s, i) => `<tr><td><input class="input" name="s${i}_name" maxlength="12" value="${esc(s.name)}" aria-label="${i + 1}번째 사이즈 이름"></td><td><input type="checkbox" name="s${i}_avail" ${s.avail ? 'checked' : ''} aria-label="${i + 1}번째 사이즈 구매 가능"></td>${mk.map(([k, n]) => `<td><input class="input" name="s${i}_${k}" inputmode="decimal" value="${s.m?.[k] ?? ''}" aria-label="${i + 1}번째 사이즈 ${n}"></td>`).join('')}</tr>`).join('')}
        </tbody></table>
        <p class="auth-err" role="alert"></p>
        <div class="row"><button type="button" class="tlink" data-act="find-cand-row">사이즈 행 추가</button><button class="btn">저장하고 확인하기</button></div></form></div>`;
  }
  function readCand(form){
    const fd = new FormData(form), v = k => String(fd.get(k) || '').trim(), n = k => { const x = parseFloat(v(k).replace(/[^\d.]/g, '')); return Number.isFinite(x) && x > 0 ? x : null };
    const cat = v('cat'), mk = MEAS[mgroup(cat)] || [], sizes = [];
    for (let i = 0; fd.has(`s${i}_name`); i++){ const name = v(`s${i}_name`).slice(0, 12); if (!name) continue; const m = {}; for (const [k] of mk){ const x = n(`s${i}_${k}`); if (x != null) m[k] = num1(x) } sizes.push({name, avail:fd.get(`s${i}_avail`) === 'on', m}) }
    return {id:v('id'), store:v('store'), url:v('url'), name:v('name').slice(0, 80), brand:v('brand').slice(0, 30), price:n('price') && Math.round(n('price')), cat, sub:v('sub'), color:v('color'), fit:v('fit'), len:v('len'), width:v('width'), mat:v('mat').slice(0, 120), sizes};
  }
  function candErr(p){
    if (!STORE[p.store]) return '쇼핑몰을 골라 주세요.';
    let u; try { u = new URL(p.url) } catch(e){ return '상세페이지 주소를 https://로 시작하는 전체 주소로 넣어 주세요.' }
    if (u.protocol !== 'https:') return '상세페이지 주소는 https://로 시작해야 해요.';
    if (!SHOP_HOSTS[p.store].some(h => u.hostname === h || u.hostname.endsWith('.' + h))) return `${STORE[p.store].n} 주소가 아니에요. 고른 쇼핑몰의 상세페이지 주소를 넣어 주세요.`;
    if (/search/i.test(u.pathname) || ['keyword','searchTerm','q','query'].some(k => u.searchParams.has(k))) return '검색 결과 페이지 주소예요. 상품 하나의 상세페이지 주소를 넣어 주세요.';
    if (!p.name) return '상품명을 입력해 주세요.';
    if (!mgroup(p.cat)) return '카테고리를 골라 주세요.';
    return '';
  }
  async function saveCand(form){
    const p = readCand(form), err = candErr(p), e = $('.auth-err', form);
    if (err){ e.textContent = err; return }
    const old = (F.cands || []).find(x => x.id === p.id), rec = {...p, id:p.id || uid(), at:Date.now()};
    const next = old ? F.cands.map(x => x.id === p.id ? rec : x) : [rec, ...(F.cands || [])].slice(0, 30);
    if (!await save('kv', next, 'findCands')) return;
    F.cands = next; F.candRows = 3; closeModal(); toast('후보 상품을 저장하고 조건을 확인했어요'); paintRes(); $('#fs-cands')?.scrollIntoView({block:'start'});
  }
  const candModal = p => { F.candRows = 3; openModal(candForm(p || {}), 'center', 'find-cand') };
  const redrawCand = form => { const m = form.closest('.modal'), p = readCand(form); m.innerHTML = candForm(p) };
  function refForm(){
    const g = mgroup(F.c.cat), mk = MEAS[g] || [], ref = F.ref?.[g] || {};
    return `<div class="sheet fs-cform" tabindex="-1"><div class="spin-top"><h2>내 기준 실측 · ${CAT[g]}</h2><button class="x" data-act="close" aria-label="닫기">×</button></div>
      <p class="hint">가장 잘 맞는 ${CAT[g]}을(를) 바닥에 펴고 잰 값을 넣어 주세요. 이 값 ±2cm 범위로 실측 조건을 채우고, 후보 상품의 추천 사이즈를 고를 때 써요.</p>
      <form data-form="find-ref" novalidate><div class="fs-grid">${mk.map(([k, n]) => `<label class="field"><span>${n}(${MUNIT(k)})</span><input class="input" name="${k}" inputmode="decimal" value="${ref[k] ?? ''}"></label>`).join('')}</div>
      <div class="row"><button class="btn">저장</button></div></form></div>`;
  }
  async function saveRef(form){
    const g = mgroup(F.c.cat), fd = new FormData(form), r = {};
    for (const [k] of MEAS[g] || []){ const x = parseFloat(String(fd.get(k) || '').replace(/[^\d.]/g, '')); if (Number.isFinite(x) && x > 0) r[k] = num1(x) }
    const next = {...(F.ref || {}), [g]:r}; if (!Object.keys(r).length) delete next[g];
    if (!await save('kv', next, 'fitRef')) return;
    F.ref = next; closeModal(); toast('내 기준 실측을 저장했어요'); render();
  }
  function refFill(){
    const g = mgroup(F.c.cat), ref = F.ref?.[g]; if (!ref) return;
    const m = {...F.c.meas}; for (const [k, v] of Object.entries(ref)){ const t = k === 'foot' ? 5 : k === 'heel' ? 1 : 2; m[k] = {min:num1(v - t), max:num1(v + t), minEx:false, maxEx:false}; F.touched.add('m_' + k); F.guess.delete('m_' + k) }
    F.c = {...F.c, meas:m}; if (F.res) F.res = {...F.res, c:F.c}; F.more = true; render();
  }

  // ---- 화면 ----
  const sel = (name, label, list, cur) => `<label class="field"><span>${label}</span><select class="input" name="${name}" data-change="find-field">${opt('', cur, '전체')}${list.map(([v, l]) => opt(v, cur, l)).join('')}</select></label>`;
  const subList = cat => Object.keys(SUB).filter(k => !cat || SUB[k][0] === cat).map(k => [k, k]);
  const colorList = () => COLORS.map(c => [c.k, c.n]), keys = o => Object.keys(o).map(k => [k, k]);
  function photoHTML(){
    const p = F.photo, r = reg(), list = F.list.map(id => F.regs.find(x => x.id === id)).filter(Boolean), off = F.busy || !F.done ? 'disabled' : '';
    if (!p) return `<div class="fs-up"><label class="fs-drop" tabindex="-1"><input type="file" accept="image/jpeg,image/png,image/webp" class="sr" data-file="find"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 4H5v16h14v-7M5 16l4.5-4.5 3.5 3.5 2-2 4 4M18 3v7M15 6l3-3 3 3"/></svg><b>사진 올리기</b><span>마음에 드는 착장 사진을 끌어다 놓으세요.</span><span class="fs-pickbtn">사진 선택</span><small>JPG · PNG · WEBP · 25MB 이하</small></label>${consentHTML()}</div>`;
    const box = F.draw ? F.pick : r?.box, at = ([a, b, c, d]) => `top:${a/10}%;left:${b/10}%;height:${(c-a)/10}%;width:${(d-b)/10}%`;
    const note = F.busy === 'gpt' ? ['AI가 의상을 정밀 분석하고 있습니다', '보통 30초~2분 걸려요.'] : F.busy ? [F.draw ? '고른 영역을 분석하고 있어요' : 'AI가 의상을 분석하고 있습니다', '보통 5~30초 걸려요.'] : F.wait ? ['동의하면 바로 분석해요', '외부 AI 전송 안내를 확인하고 동의해 주세요.'] : F.err ? ['분석하지 못했어요', F.err] : F.draw ? ['직접 영역 선택', F.pick ? '영역이 맞으면 분석을 눌러 주세요. 다시 끌면 새로 잡혀요.' : '사진 위를 끌어 찾을 옷을 네모로 감싸 주세요.']
      : list.length > 1 && !r ? ['어떤 옷을 찾을까요?', `${list.length}개 중에서 골라 주세요.`] : F.cat && !list.length ? [`${CAT[F.cat]} 종류를 찾지 못했어요`, '사진에 보이면 직접 영역 선택을 이용해 주세요.'] : F.done && !r ? ['AI 분석 완료', F.regs.length ? '찾을 옷의 종류를 눌러 주세요.' : '사진에서 옷을 찾지 못했어요. 직접 영역 선택을 이용하거나 다른 사진을 올려 주세요.'] : null;
    return `<div class="fs-photo${p.w > p.h ? ' wide' : ''}"><div class="fs-main"><div class="fs-img" id="fs-img" style="--ar:${p.w}/${p.h}" ${F.draw && !F.busy ? 'data-draw="1"' : ''}><img src="${p.url}" alt="올린 사진" draggable="false">
        <div class="fs-box on" ${box ? `style="${at(box)}"` : 'hidden'}></div>
        ${F.busy ? '<i class="fs-scan" aria-hidden="true"></i><p class="fs-wait" aria-hidden="true">AI가 의상을 분석하고 있습니다</p>' : ''}</div>
        <div class="fs-cats" role="group" aria-label="찾을 옷 종류">${Object.keys(GROUP).map(g => { const n = F.regs.filter(x => GROUP[g].includes(x.cat)).length; return `<button data-act="find-cat" data-k="${g}" aria-pressed="${!F.draw && F.cat === g}" class="${F.done && !n ? 'none' : ''}" ${off}>${CAT[g]}${n > 1 ? `<small>${n}</small>` : ''}</button>` }).join('')}</div>
        <div class="fs-ptools"><label class="tlink">사진 변경<input type="file" accept="image/jpeg,image/png,image/webp" class="sr" data-file="find"></label><button class="tlink danger" data-act="find-clear">삭제</button></div>
        <button class="fs-direct" data-act="find-draw" aria-pressed="${F.draw}" ${F.busy ? 'disabled' : ''}>${F.draw ? '직접 선택 그만하기' : '직접 영역 선택'}</button></div>
      <div class="fs-side">${consentHTML()}
        <div role="status">${note ? `<p class="fs-off"><b>${esc(note[0])}</b>${esc(note[1])}</p>` : ''}</div>
        ${F.draw && F.pick && !F.busy ? '<button class="btn block" data-act="find-pick">이 영역 분석하기</button>' : F.err && !F.busy ? (F.err === FILE_MSG ? '<a class="btn block" href="http://localhost:8770/#/find">서버 주소로 열기</a>' : F.done ? '' : '<button class="btn block" data-act="find-ai">다시 시도하기</button>') : ''}
        ${(F.done || F.err) && F.err !== FILE_MSG && !F.busy && !F.draw && !F.wait ? '<button class="btn block line" data-act="find-gpt">정밀 분석</button>' : ''}
        ${list.length > 1 && !F.draw && !F.busy ? `<ol class="fs-cards">${list.map((x, i) => `<li><button data-act="find-sel" data-id="${x.id}" aria-pressed="${x.id === F.sel}">${thumb(x)}<span><small>${String(i + 1).padStart(2, '0')}</small><b>${esc(title(x))}</b>${weak(x) ? '<em>확인 필요</em>' : ''}</span></button></li>`).join('')}</ol>` : ''}
        ${r && !F.draw && !F.busy ? `<div class="fs-feat" data-reg="${r.id}"><h3>${esc(title(r))}</h3>
          ${weak(r) ? `<p class="fs-off"><b>맞게 찾았는지 확인해 주세요</b>작거나 가려져 확실하지 않아요. <button class="tlink" data-act="find-ok">맞아요</button></p>` : ''}
          <button class="btn block" data-act="find-reg">상품 보러 가기</button>
          <details class="more fs-fix" ${F.fix ? 'open' : ''}><summary>특징 고치기</summary><div class="fs-grid"><label class="field"><span>분류</span><select class="input" data-change="find-feat" data-k="cat">${Object.entries(CAT).map(([v, l]) => opt(v, r.cat, l)).join('')}</select></label>${['sub','color','fit','material'].map((k, i) => `<label class="field"><span>${['종류','색상','핏','소재'][i]}</span><select class="input" data-change="find-feat" data-k="${k}">${opt('', r[k], '모름')}${[subList(r.cat), colorList(), keys(FIT), keys(MAT)][i].map(([v, l]) => opt(v, r[k], l)).join('')}</select></label>`).join('')}</div></details></div>` : ''}
      </div></div>`;
  }
  // 분석된 영역만 잘라 보여 주는 작은 그림
  function thumb(x){
    if (!x.box) return '<i class="fs-th"></i>';
    const p = F.photo, [a, b, c, d] = x.box, ar = (d - b)*p.w/((c - a)*p.h), w = Math.min(76, 92*ar), h = w/ar;
    return `<i class="fs-th"><u style="width:${w}px;height:${h}px"><img src="${p.url}" alt="" style="width:${1e5/(d - b)}%;height:${1e5/(c - a)}%;left:${-b/(d - b)*100}%;top:${-a/(c - a)*100}%"></u></i>`;
  }
  const EG = [['오버핏 차콜 코트','outerwear/charcoal_overcoat'], ['그레이 캐시미어 니트','tops/gray_sweater'], ['10만 원 이하 와이드 데님','bottoms/light_blue_jeans'], ['화이트 레더 스니커즈','shoes/white_sneakers']];
  function textHTML(){
    const c = F.c, n = ['cat','sub','color','fit','material','store','brand','min','max','len','leather','pct','width'].filter(k => c[k]).length + Object.keys(c.meas || {}).length + (c.exclude?.length ? 1 : 0), g = mgroup(c.cat);
    return `<form class="fs-text" data-form="find" novalidate><label class="fs-q"><span class="sr">찾는 스타일</span><input class="input" name="q" value="${esc(F.q)}" maxlength="120" placeholder="예: 슬랙스, 데님 팬츠" autocomplete="off" enterkeyhint="search"><button class="fs-qgo" aria-label="검색하기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM16 16l5 5"/></svg></button></label>
      ${aiHTML()}
      ${F.res || F.aiBusy || F.src ? '' : `<div class="fs-eg" role="group" aria-label="추천 스타일">${EG.map(([s, p]) => `<button type="button" data-act="find-eg" data-k="${s}"><i><img src="mens_wardrobe/${p}.webp" alt="" loading="lazy"></i><span>${s}</span></button>`).join('')}</div>`}
      <details class="fs-more" ${F.more ? 'open' : ''}><summary>세부 조건${n ? ` <small>${n}</small>` : ''}</summary><div class="fs-grid">${sel('cat', '카테고리', Object.entries(CAT), c.cat)}${sel('sub', '종류', subList(''), c.sub)}${sel('color', '색상', colorList(), c.color)}${sel('material', '소재', keys(MAT), c.material)}${sel('store', '쇼핑몰', Object.entries(STORE).map(([k, s]) => [k, s.n]), c.store)}
        <label class="field"><span>최저 가격</span><input class="input" name="min" data-change="find-field" inputmode="numeric" value="${c.min || ''}" placeholder="원"></label><label class="field"><span>최고 가격</span><input class="input" name="max" data-change="find-field" inputmode="numeric" value="${c.max || ''}" placeholder="원"></label>
        <label class="field fs-brand"><span>브랜드</span><input class="input" name="brand" data-change="find-field" maxlength="30" value="${esc(c.brand)}" placeholder="선택 사항"></label>
        ${seg('fit', '핏', keys(FIT), c.fit)}${seg('len', '기장 스타일', (LENS[g] || ALL_LENS).map(x => [x, x]), c.len)}</div>${measHTML(c)}</details>
      <div class="fs-go"><button class="btn">검색하기</button><button type="button" class="tlink" data-act="find-reset">조건 지우기</button></div></form>`;
  }
  const ext = (url, label) => `<a class="btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}<small>외부 사이트</small></a>`;
  const range = c => [c.min && price(c.min) + ' 이상', c.max && price(c.max) + ' 이하'].filter(Boolean).join(' ');
  const SORTN = {sim:'유사도순', low:'낮은 가격순', high:'높은 가격순'};
  // 이 쇼핑몰 주소로 전달할 수 없는 조건(가격·정렬). 빈 배열이면 모두 전달돼요
  const missing = (k, c) => [...(STORE[k].noPrice && (c.min || c.max) ? ['가격 ' + range(c)] : []), ...(F.sort !== 'sim' && !STORE[k].sortOK ? [SORTN[F.sort]] : [])];
  // 쇼핑몰로 넘길 수 없는(또는 넘길 수 있는지 확인하지 못한) 조건 — 모든 쇼핑몰 공통
  const checkList = c => [...Object.entries(c.meas || {}).map(([k, m]) => `${MNAME[k]} ${mrange(k, m)}`), c.len && !query(c).includes(c.len) && '기장 ' + c.len + (F.guess.has('len') ? '(AI 추정)' : ''), c.leather, c.pct && `혼용률 ${c.pct}% 이상`, c.width && '발볼 ' + c.width, ...(c.exclude || []).map(x => `‘${x}’ 제외`), c.height && `사이즈(키 ${c.height}cm 참고)`].filter(Boolean);
  const linkCard = (k, R) => {
    const s = STORE[k], c = R.c, q = s.term(R.q, c), miss = missing(k, c), on = (s.f?.(c) || []).filter(Boolean);
    if (s.sortOK && F.sort !== 'sim') on.push(SORTN[F.sort]);
    const has = w => q.split(' ').includes(w) || on.some(x => x.endsWith(' ' + w));
    const lost = [['색상', colorName(c.color)], ['핏', c.fit], ['소재', c.material], ['브랜드', c.brand]].filter(([, v]) => v && !has(v)).map(([n, v]) => `${n} ${v}`); // 이 쇼핑몰 검색어에서 빠진 조건
    const chk = [...miss, ...lost, ...checkList(c)];
    return `<article class="fs-link${miss.length ? ' fs-limited' : ''}"><p class="fs-logo" data-store="${k}">${s.en}</p>
      <dl class="fs-dl"><dt>검색어</dt><dd>${esc(q)}</dd>${chk.length ? `<dt>이동 후 확인</dt><dd class="fs-chk">${esc(chk.join(' · '))}</dd>` : ''}</dl>
      ${s.warn ? `<p>${s.warn}</p>` : ''}${ext(s.url(q, c, F.sort), `${esc(s.n)} 검색 결과 보기`)}</article>`;
  };
  // 적용된 검색 조건
  const condChips = c => [c.cat && CAT[c.cat] && ['분류', CAT[c.cat]], c.sub && ['종류', c.sub], c.color && ['색상', colorName(c.color)], c.fit && ['핏', c.fit], c.material && ['소재', c.material], c.brand && ['브랜드', c.brand], (c.min || c.max) && ['가격', range(c)], c.store && STORE[c.store] && ['쇼핑몰', STORE[c.store].n]].filter(Boolean)
    .map(([k, v]) => `<li><small>${k}</small>${esc(v)}</li>`).join('');
  function resHTML(){
    const R = F.res; if (!R) return '';
    const tabs = [['all','전체'], ...Object.entries(STORE).map(([k, s]) => [k, s.n])], stores = Object.keys(STORE).filter(s => F.tab === 'all' || F.tab === s);
    const ok = stores.filter(k => !missing(k, R.c).length), lim = stores.filter(k => missing(k, R.c).length), chips = condChips(R.c);
    return `<section id="find-res" class="fs-res" aria-label="검색 결과"><header class="fs-rh"><div class="fs-rq">${R.id && F.regs.find(x => x.id === R.id)?.box ? thumb(F.regs.find(x => x.id === R.id)) : ''}<div><h2>${esc(R.q)}</h2><p>${R.from ? `사진에서 고른 ${esc(R.from)}예요. 결과와 견줘 보세요.` : ''}</p>${chips ? `<ul class="fs-cond" aria-label="분석한 검색 조건">${chips}</ul>` : ''}</div></div><button class="btn line" data-act="find-fit">가상 피팅하기</button></header>
      <div class="fs-bar"><div class="fs-tabs" role="group" aria-label="쇼핑몰">${tabs.map(([k, l]) => `<button data-act="find-tab" data-k="${k}" aria-pressed="${F.tab === k}">${esc(l)}</button>`).join('')}</div><label><span class="sr">정렬</span><select class="input" data-change="find-sort" title="후보 상품은 입력된 판매가·조건 일치로 정렬해요. 쇼핑몰 링크는 무신사·29CM에만 정렬이 전달돼요">${[['sim','유사도순'], ['low','낮은 가격순'], ['high','높은 가격순']].map(([v, l]) => opt(v, F.sort, l)).join('')}</select></label></div>
      ${mineHTML(R)}
      ${(() => { const np = checkList(R.c);
        return np.length ? `<p class="fs-note fs-np"><b>직접 확인할 조건</b> ${esc(np.join(' · '))} — 어느 쇼핑몰 검색에도 이 조건은 걸러지지 않아요. 상품마다 사이즈별 실측이 달라서 상품 상세의 실측표에서 확인해야 해요. 위 ‘후보 상품 확인’에 실측을 입력하면 조건과 비교해 드려요.</p>` : '' })()}
      ${ok.length ? `<section class="fs-tier"><header><h3>조건이 적용되는 쇼핑몰</h3><p>${R.c.min || R.c.max || F.sort !== 'sim' ? '가격·정렬 조건이 쇼핑몰 검색에 그대로 전달돼요' : '상품 사진과 가격은 각 쇼핑몰 공식 검색 페이지에서 볼 수 있어요'}</p></header><div class="fs-links">${ok.map(k => linkCard(k, R)).join('')}</div></section>` : ''}
      ${lim.length ? `<section class="fs-tier"><header><h3>조건을 전달할 수 없는 쇼핑몰</h3><p>검색어만 전달돼요. 다른 가격대의 상품이 섞여 나올 수 있어요</p></header><div class="fs-links">${lim.map(k => linkCard(k, R)).join('')}</div></section>` : ''}
      </section>`;
  }
  // 내 옷장에서 같은 종류(·색) 옷 — 실제 등록 사진만 보여 줘요(가짜 상품 없음)
  function mineHTML(R){
    const c = R.c; if (!c.cat && !c.sub) return '';
    const list = S.items.filter(it => hasPhoto(it) && (c.sub ? it.sub === (SUB[c.sub]?.[1] || c.sub) : groupOf(it.cat) === groupOf(c.cat)) && (!c.color || it.color === c.color)).slice(0, 8);
    return list.length ? `<section class="fs-tier fs-mine"><header><h3>내 옷장에서</h3><p>이미 가진 비슷한 옷이에요</p></header><ul>${list.map(it => `<li><button data-act="edit-item" data-id="${esc(it.id)}"><i><img src="${imgOf(it)}" alt="" loading="lazy"></i><span>${esc(it.name)}</span></button></li>`).join('')}</ul></section>` : '';
  }
  const page = () => `<div class="fs">${phead('스타일 탐색', '', '당신의 취향에 맞는 새로운 스타일을 발견하세요.', '', 'fs-head ko')}
    <div class="wrap fs-two"><section class="fs-a" aria-labelledby="fs-h1"><header class="fs-sh"><p>VISUAL SEARCH</p><h2 id="fs-h1">사진으로 옷 찾기</h2></header>${photoHTML()}</section>
    <section class="fs-b" aria-label="검색 결과">${resHTML()}</section></div></div>`; // 문장 검색 칸은 빼고(사용자 요청 2026-12-08) 그 자리에 사진 검색 결과를 보여요
  function mount(){
    if (!F.loaded){ F.loaded = true; Promise.all([DB.get('kv', 'findCands'), DB.get('kv', 'fitRef')]).then(([a, b]) => { F.cands = Array.isArray(a) ? a : []; F.ref = b && typeof b === 'object' ? b : {}; if (S.page === 'find' && (F.cands.length || Object.keys(F.ref).length)) render() }).catch(() => {}) }
    if (!F.cfg) api('config', null, 8000).then(c => { F.cfg = c; if (S.page === 'find' && !F.q && !F.drag && !$('.fs-text :focus')) render(); }).catch(() => {});
    const drop = $('.fs-drop'), img = $('#fs-img'), fix = $('.fs-fix');
    if (fix) fix.ontoggle = () => F.fix = fix.open;
    const more = $('.fs-more'); if (more) more.ontoggle = () => F.more = more.open;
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
    'find-alt': el => { const r = reg(), a = r?.alts.find(a => a.type === el.dataset.k); if (!a) return; [r.type, a.type] = [a.type, r.type]; [r.confidence, a.confidence] = [a.confidence, r.confidence]; r.sub = r.type; r.cat = SUB[r.type]?.[0] || r.cat; r.q = ''; r.prev = ''; r.ok = r.edited = true; F.cat = groupOf(r.cat); showItem(); redraw() },
    'find-draw': () => { const on = !F.draw; clearPick(); F.err = ''; F.draw = on; F.res = null; paintRes(); redraw() },
    'find-term': el => { const x = reg(); if (x){ x.q = el.dataset.k; showItem(); redraw() } },
    'find-pick': () => F.pick && analyze(F.pick),
    'find-ai': () => analyze(),
    'find-gpt': () => analyze(null, true),
    'find-agree': () => { agreed(true); F.wait = false; if (F.photo && !F.done && !F.busy) analyze(); else redraw() },
    'find-revoke': () => { agreed(false); redraw() },
    'find-reg': () => { showItem(); $('#find-res')?.scrollIntoView({block:'start', behavior:motionOK() ? 'smooth' : 'auto'}) },
    'find-clear': () => { if (F.photo) URL.revokeObjectURL(F.photo.url); F.photo = null; F.regs = []; clearPick(); F.tok++; F.busy = ''; F.err = ''; F.done = false; F.res = null; render() },
    'find-eg': el => { const i = $('.fs-text [name=q]'); i.value = el.dataset.k; i.form.requestSubmit() },
    'find-reset': () => { F.q = ''; F.c = {...EMPTY}; F.auto = {}; F.res = null; F.guess = new Set(); F.ask = []; F.src = ''; F.edit = null; F.touched = new Set(); F.aiTok++; F.aiBusy = false; render() },
    'find-tab': el => { F.tab = el.dataset.k; paintRes() },
    'find-fit': () => toFit(F.res.c),
    'find-chip': el => { F.edit = el.dataset.k; paintAI(); $('.fs-chip.editing [data-f]')?.focus() },
    'find-chip-apply': el => applyEdit(el.closest('.fs-chip')),
    'find-chip-cancel': () => { F.edit = null; paintAI() },
    'find-chip-del': el => chipDel(el.dataset.k),
    'find-ask-del': el => { F.ask = F.ask.filter((_, i) => i !== +el.dataset.k); paintAI() },
    'find-ref-edit': () => mgroup(F.c.cat) && openModal(refForm(), 'center', 'find-ref'),
    'find-ref-fill': () => refFill(),
    'find-cand-add': () => candModal({store:F.c.store || '', cat:mgroup(F.c.cat), sub:F.c.sub, color:F.c.color, fit:F.c.fit}),
    'find-cand-edit': el => candModal(F.cands.find(p => p.id === el.dataset.id)),
    'find-cand-row': el => { const f = el.closest('form'); F.candRows = (F.candRows || 3) + 1; const p = readCand(f); p.sizes = [...p.sizes]; const m = f.closest('.modal'); const rows = Math.max(F.candRows, p.sizes.length + 1); F.candRows = rows; m.innerHTML = candForm(p) },
    'find-cand-del': async el => { if (!await confirmBox('후보 상품을 삭제할까요?', '입력한 상품 정보가 지워져요.', '삭제')) return; const next = F.cands.filter(p => p.id !== el.dataset.id); if (!await save('kv', next, 'findCands')) return; F.cands = next; F.cmp.delete(el.dataset.id); paintRes() },
    'find-cmp': el => { const id = el.dataset.id; if (F.cmp.has(id)) F.cmp.delete(id); else if (F.cmp.size >= 3) return toast('비교는 최대 3개까지 할 수 있어요', 'err'); else F.cmp.add(id); paintRes() },
    'find-cand-fit': el => { const p = F.cands.find(x => x.id === el.dataset.id); if (p) toFit({...EMPTY, cat:p.cat, sub:p.sub, color:p.color, fit:p.fit, material:Object.keys(MAT).find(k => p.mat && matHas(p.mat, k)) || ''}) },
    'find-cand-mix': el => { F.mix = F.mix === el.dataset.id ? null : el.dataset.id; paintRes() }
  };
  const changes = {
    'find-feat': t => {
      const r = reg(); if (!r) return; const k = t.dataset.k; r[k] = t.value.trim();
      if (k !== 'q'){ r.q = ''; r.ok = r.edited = true; if (k === 'material') r.sure = true; if (k === 'cat'){ if (SUB[r.sub]?.[0] !== r.cat) r.sub = ''; F.cat = groupOf(r.cat) } if (k === 'sub' || k === 'cat'){ r.type = r.sub; r.alts = []; r.prev = '' } r.details = [] } // 옷에 적힌 브랜드는 특징을 고쳐도 그대로예요
      showItem(); redraw();
    },
    'find-sort': t => { F.sort = t.value; paintRes() },
    'find-field': t => setTimeout(() => applyField(t), 0),
    'find-cand-cat': t => redrawCand(t.form),
    'find-chip-set': t => applyEdit(t.closest('.fs-chip'))
  };
  return {page, mount, acts, changes, submit, onPhoto, parse, query, saveCand, saveRef, verify, chipList, readForm, api, agreed, CONSENT, SUB, _F:F}; // api·agreed·CONSENT: 맞춤 코디의 레퍼런스 스타일링이 같은 분석·동의를 써요
})();

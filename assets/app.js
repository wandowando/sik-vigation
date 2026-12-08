/* 식비게이션 앱 코드 (네이버·카카오 버전 공용)
   두 가지 핵심: ① 위치 기반 1인분 최저가 지도  ② 보완재(짝꿍 재료)로 완성하는 한 끼 */
{
const CFG = window.SIK_CFG || {};
const MK = window.MAPKIT;
const D = window.SIK_DATA;
const $ = s => document.querySelector(s);
const won = n => (n < 0 ? '−' : '') + Math.abs(Math.round(n)).toLocaleString('ko-KR') + '원';
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- 재료와 요리 ---------- */
const norm = t => String(t).replace(/\s+/g, '').toLowerCase();
const ING = {}, ALIAS = {}, CAT = {};
D.ING.forEach(([n, c, u, ss, sp, ls, lp, lu, cv, al]) => {
  ING[n] = {n, c, u, sm: [ss, sp], lg: [ls, lp], lu, cv: !!cv};
  (CAT[c] = CAT[c] || []).push(n);
  ALIAS[norm(n)] = n;
  al.split(',').filter(Boolean).forEach(a => { if (!ALIAS[norm(a)]) ALIAS[norm(a)] = n; });
});
const CATS = Object.keys(CAT);
const RECIPES = D.RECIPES.map(([n, d, need, sauce, extra]) => ({n, d, need, sauce, extra}));
const hasDish = k => RECIPES.some(r => r.need.includes(k));
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xAC00; return (c >= 0 && c < 11172 && c % 28) ? a : b; };

/* ---------- 매장과 예시 가격 ---------- */
const SCHOOL = CFG.school || {lat: 37.059946, lng: 127.357543};
const ME = {lat: SCHOOL.lat, lng: SCHOOL.lng};
let S = {};
const TYPE = {
  cvs: {label: '편의점', mul: 1.15, hours: '24시간'},
  super: {label: '슈퍼마켓', mul: 1.0, hours: '~22:00'},
  mart: {label: '마트', mul: 0.92, hours: '~22:00'},
  veg: {label: '청과', mul: 0.9, cats: ['채소', '과일'], hours: '~20:00'},
  meat: {label: '정육점', mul: 0.95, cats: ['육류'], hours: '~21:00'},
  fish: {label: '수산', mul: 0.95, cats: ['수산'], hours: '~20:00'}
};
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }
const r10 = v => Math.max(100, Math.round(v / 10) * 10);
const sizeTxt = (n, u) => u === 'g' ? (n >= 1000 ? n / 1000 + 'kg' : n + 'g') : u === 'ml' ? (n >= 1000 ? n / 1000 + 'L' : n + 'ml') : n + '개';
let OC = {};
/* 매장 종류마다 파는 재료와 가격 수준이 다른 예시 가격 (같은 매장·재료는 늘 같은 값) */
function offers(sid, k) {
  const ck = sid + '|' + k;
  if (OC[ck]) return OC[ck];
  const s = S[sid], ing = ING[k], T = TYPE[s && s.t] || TYPE.super;
  const out = [];
  if (s && ing && !(T.cats && !T.cats.includes(ing.c)) && !(s.t === 'cvs' && !ing.cv) && hash(sid + k + 'stock') >= (s.t === 'cvs' ? 0.18 : 0.08)) {
    const j = 0.92 + hash(sid + k) * 0.16;
    /* 소포장은 큰 포장보다 그램당 최대 1.6배까지 비싼 것으로 가정 */
    const smP = Math.max(500, Math.min(ing.sm[1], ing.lg[1] / ing.lg[0] * ing.sm[0] * 1.6));
    out.push({s: sid, k, n: ing.n + ' 소포장', size: ing.sm[0], u: ing.u, price: r10(smP * T.mul * j), use: 1});
    if (s.t !== 'cvs') out.push({s: sid, k, n: ing.n, size: ing.lg[0], u: ing.u, price: r10(ing.lg[1] * T.mul * j * 0.97), use: ing.lu});
  }
  return (OC[ck] = out);
}
function distM(a, b) {
  const R = 6371000, t = Math.PI / 180;
  const dl = (b.lat - a.lat) * t, dn = (b.lng - a.lng) * t;
  const x = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(dn / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
/* 직선거리 × 1.3 을 걷는 거리로, 분당 67m(시속 4km)로 계산 */
const walkM = s => Math.round(distM(ME, S[s]) * 1.3 / 10) * 10;
const walkMin = s => { const m = Math.max(1, Math.round(walkM(s) / 67)); return m > 40 ? '차로 ' + Math.max(1, Math.round(walkM(s) / 500)) + '분' : '도보 ' + m + '분'; };
const walkTxt = s => walkMin(s) + ' · ' + (walkM(s) >= 1000 ? (walkM(s) / 1000).toFixed(1) + 'km' : walkM(s) + 'm');

/* ---------- 날짜 ---------- */
const now = new Date();
const dow = (now.getDay() + 6) % 7;
const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow);
const dayDate = i => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
const md = d => (d.getMonth() + 1) + '.' + d.getDate();
const WD = ['월','화','수','목','금','토','일'];
const WEEK = monday.getFullYear() + '-' + (monday.getMonth() + 1) + '-' + monday.getDate();
const daysLeft = () => 7 - dow;

/* ---------- 상태 ---------- */
function fresh() {
  return {
    mode: 'home', q: null, tab: 'price', view: 'list', store: null, opt: 0, real: true, snap: 'mid', from: null, more: false,
    budget: null, tx: [], recent: [], cat: CATS[0],
    home: [{k: '대파', a: '반 단', d: 3}, {k: '계란', a: '3개', d: 6}, {k: '양파', a: '1개', d: 2}],
    kits: D.KITS.map(k => ({...k, done: false, s: null})),
    added: {}
  };
}
let st = fresh();
const KEY = 'sikvigation.v3';
function save() {
  try { localStorage.setItem(KEY, JSON.stringify({week: WEEK, budget: st.budget, tx: st.tx, home: st.home, kits: st.kits.map(k => ({id: k.id, done: k.done, left: k.left})), added: st.added, recent: st.recent})); } catch (e) {}
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!d) return;
    st.budget = d.budget; st.recent = d.recent || [];
    if (d.week === WEEK) {
      st.tx = d.tx || []; st.home = d.home || st.home; st.added = d.added || {};
      (d.kits || []).forEach(x => { const k = st.kits.find(y => y.id === x.id); if (k) { k.done = x.done; k.left = x.left; } });
    }
  } catch (e) {}
}
load();

const eff = p => p.u === '개' ? p.price / (p.size * p.use) : p.price / (p.size * p.use) * 100;
const effTxt = p => (p.u === '개' ? '먹는 1개당 ' : '먹는 양 100' + p.u + '당 ') + '<b class="num">' + won(eff(p)) + '</b>';
const key = p => st.real ? eff(p) : p.price;
const CHECK = '<svg width="12" height="12" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const noteHtml = p => p.use >= .95
  ? '<span class="note ok">' + CHECK + '기한 안에 다 먹을 수 있어요</span>'
  : '<span class="note no">약 ' + Math.round((1 - p.use) * 100) + '% 남아 버릴 수 있어요 · 약 ' + won(Math.round(p.price * (1 - p.use) / 10) * 10) + '</span>';
const spent = () => st.tx.reduce((a, t) => a - t.v, 0);
const remain = () => (st.budget || 0) - spent();
const atHome = k => st.home.find(h => h.k === k);
function storeRows(k) {
  const rows = [];
  Object.keys(S).forEach(sid => {
    const os = offers(sid, k);
    if (os.length) rows.push(os.slice().sort((a, b) => key(a) - key(b))[0]);
  });
  return rows.sort((a, b) => key(a) - key(b) || distM(ME, S[a.s]) - distM(ME, S[b.s]));
}
function bestAt(k, only) {
  if (only) return offers(only, k).slice().sort((a, b) => key(a) - key(b))[0];
  return storeRows(k)[0];
}
const kitsFor = k => st.kits.filter(x => x.s && S[x.s] && (!k || x.keys.includes(k)));
function assignKits() {
  const cvs = Object.keys(S).filter(id => S[id].t === 'cvs').sort((a, b) => distM(ME, S[a]) - distM(ME, S[b]));
  st.kits.forEach((k, i) => { k.s = S[k.pref] ? k.pref : (cvs[i] || null); });
}
const toBuy = (r, q) => r.need.filter(k => k !== q && !atHome(k));
const dishesFor = q => RECIPES.filter(r => r.need.includes(q)).sort((a, b) => toBuy(a, q).length - toBuy(b, q).length || a.need.length - b.need.length);

/* ---------- 그리기 ---------- */
const MARK = '<svg width="14" height="14" viewBox="0 0 24 24"><path d="M12 2c-4 0-7 3-7 7 0 5 7 13 7 13s7-8 7-13c0-4-3-7-7-7z" fill="#fff"/><circle cx="12" cy="9" r="2.6" fill="#03C75A"/></svg>';
const ICON = {
  mart: '<svg width="13" height="13" viewBox="0 0 24 24"><path d="M3 4h2.5l2.2 10.5h10.6L20.5 7H7" fill="none" stroke="CUR" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9" cy="19" r="1.7" fill="CUR"/><circle cx="17" cy="19" r="1.7" fill="CUR"/></svg>',
  cvs: '<svg width="13" height="13" viewBox="0 0 24 24"><path d="M4 9l1.5-5h13L20 9M4 9h16v11H4z" fill="none" stroke="CUR" stroke-width="2.2" stroke-linejoin="round"/><path d="M10 20v-6h4v6" fill="none" stroke="CUR" stroke-width="2"/></svg>',
  veg: '<svg width="13" height="13" viewBox="0 0 24 24"><path d="M6 20c-1-5 2-10 9-13-1 7-4 11-9 13z" fill="CUR"/><path d="M15 7c1.5-2 3.5-3 5-3-.3 2-1.8 3.6-3.6 4.2" fill="none" stroke="CUR" stroke-width="1.8" stroke-linecap="round"/></svg>',
  meat: '<svg width="13" height="13" viewBox="0 0 24 24"><path d="M14 4c4 0 7 3 6 7-1 5-7 9-11 9-3 0-5-2-5-5 0-6 4-11 10-11z" fill="none" stroke="CUR" stroke-width="2.2"/><circle cx="14" cy="10" r="2.2" fill="CUR"/></svg>',
  fish: '<svg width="13" height="13" viewBox="0 0 24 24"><path d="M3 12c3-4 7-6 11-6 3 0 5 2 7 6-2 4-4 6-7 6-4 0-8-2-11-6z" fill="none" stroke="CUR" stroke-width="2.2" stroke-linejoin="round"/><circle cx="16" cy="11" r="1.4" fill="CUR"/></svg>'
};
ICON.super = ICON.mart;
function renderChips() {
  $('#chips').innerHTML = '<button class="chip brand" data-act="home"><span class="mark">' + MARK + '</span>식비게이션</button>' +
    '<button class="chip' + (st.mode === 'kit' ? ' on' : '') + '" data-act="kit"><span class="pc">%</span>마감 짝꿍 키트</button>';
}
function pinHtml(s, label, o) {
  const st0 = S[s];
  const cls = ['pin', o.best ? 'best' : '', st.store === s && st.view === 'store' ? 'sel' : ''].join(' ');
  const ic = (ICON[st0.t] || ICON.mart).replace(/CUR/g, o.best ? '#fff' : '#4B515A');
  return '<button class="' + cls + '" data-s="' + s + '"><span class="b"><span class="ic">' + ic + '</span><span class="p num">' + esc(label) + '</span>' + (o.tag ? '<span class="tag">' + o.tag + '</span>' : '') + '</span><span class="t"></span><span class="n">' + esc(st0.n) + '</span></button>';
}
const dotHtml = s => '<button class="spin t-' + S[s].t + '" data-s="' + s + '" aria-label="' + esc(S[s].n) + '">' + (ICON[S[s].t] || ICON.mart).replace(/CUR/g, '#fff') + '</button>';
let mapReady = false, markers = [], meMarker = null, pinList = [], pinSig = '', viewSig = '', pinView = '';
function drawMarkers() {
  if (!mapReady) return;
  const sig = JSON.stringify(pinList) + st.view + st.store;
  if (sig !== pinSig) {
    pinSig = sig;
    markers.forEach(m => m.remove());
    const fresh = (st.mode + '|' + st.q + '|' + st.tab) !== pinView; pinView = st.mode + '|' + st.q + '|' + st.tab;
    markers = pinList.map(([s, label, o], i) => MK.addMarker(S[s], (o.dot ? dotHtml(s) : pinHtml(s, label, o)).replace('<button class="', fresh ? '<button style="--i:' + Math.min(i, 14) + '" class="' : '<button class="still '), o.best ? 100 : 10, () => pinClick(s)));
  }
  const vs = st.mode + '|' + st.q + '|' + st.tab;
  if (vs !== viewSig) {
    viewSig = vs;
    if (st.mode === 'home') return;
    const pts = pinList.map(([s]) => S[s]).concat([ME]);
    if (pts.length > 1) MK.fit(pts, {top: 190, right: 50, bottom: appH() - snapTop('mid') + 30, left: 50});
  }
}
function pinClick(s) {
  if (st.mode === 'home') { toast(S[s].n + ' · 재료를 검색하면 1인분 가격이 보여요', '검색', openSearch); return; }
  if (st.mode === 'kit' || st.tab === 'pair') { if (st.snap === 'peek') st.snap = 'mid'; render(); return; }
  st.view = 'store'; st.store = s; st.opt = 0; render(); $('#sc').scrollTop = 0;
}
function renderPins() {
  let list = [];
  if (st.mode === 'home') {
    list = Object.keys(S).map(s => [s, '', {dot: true}]);
  } else if (st.mode === 'kit') {
    list = kitsFor().map(k => [k.s, won(k.price), {tag: '키트'}]);
  } else if (st.tab === 'pair') {
    const by = {};
    dishesFor(st.q).slice(0, 6).forEach(r => toBuy(r, st.q).forEach(k => {
      const p = bestAt(k); if (!p) return;
      const v = by[p.s] = by[p.s] || {ks: [], sum: 0};
      if (!v.ks.includes(k)) { v.ks.push(k); v.sum += p.price; }
    }));
    list = Object.keys(by).map(s => [s, by[s].ks.slice(0, 2).join('·') + (by[s].ks.length > 2 ? ' 외' : '') + ' ' + won(by[s].sum), {tag: '짝꿍'}]);
  } else {
    list = storeRows(st.q).slice(0, 15).map((p, i) => {
      const hasKit = kitsFor(st.q).some(k => k.s === p.s);
      return [p.s, won(p.price), {best: i === 0, tag: i === 0 ? '최저' : (hasKit ? '키트' : '')}];
    });
  }
  pinList = list;
  drawMarkers();
}
function kitHtml(k) {
  const pair = atHome(k.pair);
  return '<div class="kit"><div class="kt"><span class="lbl kl">마감 짝꿍 키트</span>' + esc(S[k.s].n) + ' · ' + walkMin(k.s) + '</div>' +
    '<div class="kn"><b>' + esc(k.n) + '</b><span class="pr num"><s>' + won(k.sep) + '</s>' + won(k.price) + '</span></div>' +
    '<div class="ki">' + esc(k.items) + '</div>' +
    '<div class="kmeta">제휴 가정 예시 · 마감 임박 재고로 구성 · 오늘 <b>' + k.until + '</b>까지 · 남은 키트 ' + k.left + '개</div>' +
    '<div class="kf">' + (pair ? '<span class="note ok">' + CHECK + '집에 남은 ' + pair.k + josa(pair.k, '과', '와') + ' 짝꿍이에요</span>' : '<span></span>') +
    '<button class="add' + (k.done ? ' done' : '') + '" data-kit="' + k.id + '">' + (k.done ? '예약됨' : '픽업 예약') + '</button></div></div>';
}
function dishHtml(r, q, only) {
  const miss = toBuy(r, q);
  let sum = 0;
  const rows = miss.map(k => {
    const p = bestAt(k, only);
    if (!p) return '<div class="drow"><div><div class="w">' + k + '</div><div class="s">' + (only ? '이 매장에는 없어요' : '주변 매장에 가격 정보가 없어요') + '</div></div><span></span></div>';
    sum += p.price;
    const id = k + '|' + p.s + '|' + p.n + '|' + p.size;
    const done = st.added[id];
    return '<div class="drow"><div><div class="w">' + k + ' 사기</div><div class="s">' + (only ? '' : esc(S[p.s].n) + ' · ') + sizeTxt(p.size, p.u) + ' · <b class="num">' + won(p.price) + '</b></div></div><button class="add' + (done ? ' done' : '') + '" data-add="' + esc(id) + '">' + (done ? '담았어요' : '담기') + '</button></div>';
  }).join('');
  const chips = r.need.map(k => {
    const h = atHome(k);
    return '<span class="ing ' + (h ? 'home' : k === q ? 'base' : '') + '">' + k + (h ? ' (집)' : '') + '</span>';
  }).join('<span class="plus">+</span>') +
    r.sauce.map(k => '<span class="plus">+</span><span class="ing ext">' + k + '</span>').join('') +
    (r.extra ? '<span class="plus">+</span><span class="ing ext">' + r.extra + '</span>' : '');
  const right = miss.length ? '더 살 재료<b class="num">' + won(sum) + '</b>'
    : (atHome(q) ? '<b class="ok">바로 가능</b>집에 다 있어요' : '<b class="ok">추가 재료 없음</b>' + q + '만 사면 돼요');
  return '<div class="dish' + (miss.length ? '' : ' ready') + '"><div class="dh"><div><div class="dn">' + r.n + '<small>1인분</small></div><div class="dd">' + r.d + '</div></div><div class="dc">' + right + '</div></div>' +
    '<div class="dformula">' + chips + '<span class="plus">=</span><span class="ing base">' + r.n + '</span></div>' + rows + '</div>';
}
const rowHtml = (p, i, tag) => '<button class="row' + (i === 0 ? ' best' : '') + '" data-open="' + p.s + '"><span class="rk">' + (i + 1) + '</span><span><span class="rst">' + esc(S[p.s].n) + (i === 0 ? '<span class="lbl">' + tag + '</span>' : '') + '</span><span class="rpd" style="display:block">' + esc(p.n) + ' ' + sizeTxt(p.size, p.u) + ' · ' + walkMin(p.s) + '</span>' + noteHtml(p) + '</span><span class="rr"><span class="pr num" style="display:block">' + won(p.price) + '</span><span class="unit" style="display:block">' + effTxt(p) + '</span></span></button>';
const FOOT = '<p class="foot">매장 위치는 실제 · 가격, 상품, 남김 비율, 키트는 제휴를 가정한 예시이며 실제 매장의 가격이 아닙니다</p>';
function renderSheet() {
  const sc = $('#sc');
  if (st.mode === 'kit') {
    const ks = kitsFor();
    sc.innerHTML = '<div class="sh"><h2>마감 짝꿍 키트<small>' + ks.length + '곳</small></h2></div>' +
      '<div class="ssub">버려질 마감 임박 재고를 함께 쓰는 재료끼리 묶은 1인분 키트</div>' +
      '<div style="margin-top:12px">' + (ks.length ? ks.map(kitHtml).join('') : '<div class="nodish">주변에 키트를 등록한 매장이 아직 없어요.</div>') + '</div>' + FOOT;
    return;
  }
  if (st.mode !== 'res') { sc.innerHTML = ''; return; }
  const q = st.q;
  if (st.view === 'store') { sc.innerHTML = storeHtml(q, st.store); return; }
  const rows = storeRows(q), h = atHome(q), kits = kitsFor(q), dishes = dishesFor(q);
  const tabs = '<div class="tabs ' + (st.tab === 'pair' ? 't2' : 't1') + (tabFrom && tabFrom !== st.tab ? ' moved' : '') + '"><button class="' + (st.tab === 'price' ? 'on' : '') + '" data-tab="price">최저가 매장<small>' + rows.length + '</small></button><button class="' + (st.tab === 'pair' ? 'on' : '') + '" data-tab="pair">짝꿍 요리<small>' + dishes.length + '</small></button></div>';
  const head = (st.from === 'budget' ? '<button class="back" id="toBudget">‹ 예산 통장으로</button>' : '') +
    '<div class="sh"><div><h2>' + esc(q) + '<small>' + ING[q].c + '</small></h2></div>' +
    (st.tab === 'price' ? '<button class="sw' + (st.real ? ' on' : '') + '" id="realSw" aria-pressed="' + st.real + '">1인분 실질가<i></i></button>' : '') + '</div>';
  if (st.tab === 'pair') {
    sc.innerHTML = head + tabs +
      '<div class="ssub" style="margin:-2px 0 12px">' + (h ? '집에 <b>' + q + ' ' + h.a + '</b> · 기한 D-' + h.d + ' · ' : '') + q + josa(q, '과', '와') + ' 함께 쓰면 한 끼가 되는 짝꿍 재료예요</div>' +
      (dishes.length ? dishes.map(r => dishHtml(r, q)).join('')
        : '<div class="nodish">' + esc(q) + josa(q, '이', '가') + ' 들어가는 짝꿍 요리는 아직 준비 중이에요.<br>대신 자주 쓰는 재료로 찾아보세요.<div class="o" style="display:flex;flex-wrap:wrap;gap:7px;margin-top:10px">' +
          ['대파', '두부', '계란', '양파', '배추김치'].map(k => '<button class="add" data-q="' + k + '" data-tab2="pair">' + k + '</button>').join('') + '</div></div>') +
      (kits.length ? '<div class="sec">' + q + josa(q, '이', '가') + ' 들어간 마감 짝꿍 키트<span>오늘만</span></div>' + kits.map(kitHtml).join('') : '') + FOOT;
    return;
  }
  const show = st.more ? rows : rows.slice(0, 5);
  sc.innerHTML = head + tabs +
    (st.real ? '<div class="explain" style="margin-top:0">1인분 실질가 = 혼자 소비기한 안에 먹을 수 있는 양을 기준으로 다시 계산한 가격이에요. 싸도 남아서 버리면 비싼 장보기예요.</div>' : '<div class="explain" style="margin-top:0">판매가 기준이에요. 큰 묶음이 싸 보여도 혼자 다 먹기 어려울 수 있어요.</div>') +
    (h ? '<div class="banner"><span class="mark">' + MARK + '</span><span>집에 <b>' + q + ' ' + h.a + '</b>' + josa(h.a, '이', '가') + ' 있어요 (기한 D-' + h.d + '). 먼저 쓰고, 부족할 때 사세요.</span></div>' : '') +
    (rows.length ? '<div>' + show.map((p, i) => rowHtml(p, i, '최저')).join('') + '</div>' +
      (rows.length > 5 ? '<button class="more" id="moreStores">' + (st.more ? '접기' : '다른 매장 ' + (rows.length - 5) + '곳 더보기') + '</button>' : '')
      : '<div class="nodish" style="margin-top:12px">주변 매장에서 ' + esc(q) + '의 가격 정보를 찾지 못했어요. 지도를 옮겨 다른 지역에서 찾아보세요.</div>') +
    (dishes.length ? '<button class="more" data-tab="pair" style="background:var(--accent-soft);color:var(--accent-d)">' + q + josa(q, '으로', '로') + ' 만들 수 있는 짝꿍 요리 ' + dishes.length + '개 보기 ›</button>' : '') + FOOT;
}
function storeHtml(q, s) {
  const opts = offers(s, q).slice().sort((a, b) => key(a) - key(b));
  const back = '<button class="back" data-back="1">‹ ' + esc(q) + ' 목록</button>';
  if (!opts.length) return back + '<div class="sh"><h2>' + esc(S[s].n) + '</h2></div><div class="ssub">' + S[s].kind + ' · ' + walkTxt(s) + '</div><div class="empty">이 매장에는 ' + esc(q) + ' 가격 정보가 없어요</div>';
  const sel = opts[Math.min(st.opt, opts.length - 1)];
  const rows = storeRows(q);
  const isBest = rows.length && rows[0].s === s;
  const r = remain();
  const kits = kitsFor(q).filter(k => k.s === s);
  const ds = dishesFor(q).slice(0, 3);
  return back +
    '<div class="sh"><h2>' + esc(S[s].n) + (isBest ? ' <span class="lbl" style="vertical-align:4px">최저</span>' : '') + '</h2></div>' +
    '<div class="ssub">' + S[s].kind + ' · ' + walkTxt(s) + '</div>' +
    (S[s].addr ? '<div class="srcnote">' + esc(S[s].addr) + '</div>' : '') +
    '<div class="q">' + esc(q) + ', 어떤 걸 살까요?<span>예시 가격 · 1인 기준</span></div>' +
    opts.map((p, i) => '<button class="opt' + (p === sel ? ' on' : '') + '" data-opt="' + i + '"><span class="nm">' + esc(p.n) + ' ' + sizeTxt(p.size, p.u) + '</span><span class="pr num" style="text-align:right">' + won(p.price) + '</span>' + noteHtml(p) + '<span class="unit">' + effTxt(p) + '</span></button>').join('') +
    (st.budget === null ? '<div class="budget"><span>이번 주 예산을 정하면 남는 금액을 보여 드려요</span><button class="hm" id="setBudget2">예산 정하기</button></div>'
      : '<div class="budget"><span>담으면 이번 주 예산</span><span><b class="num">' + won(r) + '</b> <span class="ar">→</span> <b class="num" style="color:' + (r - sel.price < 0 ? 'var(--warn)' : 'var(--accent-d)') + '">' + won(r - sel.price) + '</b></span></div>') +
    '<div class="acts"><button class="btn line" data-toast="길찾기는 제휴 이후 실제 경로 안내로 연결돼요">길찾기</button><button class="btn acc" id="buyBtn">예산에 담기</button></div>' +
    (ds.length ? '<div class="sec">' + esc(q) + josa(q, '과', '와') + ' 함께 사면 좋은 짝꿍<span>이 매장 기준</span></div>' + ds.map(d => dishHtml(d, q, s)).join('') : '') +
    kits.map(kitHtml).join('') +
    '<p class="foot">이 매장의 실제 가격이 아닌 제휴 가정 예시 가격입니다</p>';
}
function renderWidget() {
  $('#wcard').innerHTML = st.budget === null
    ? '<span class="wpill"><span class="mark">' + MARK + '</span>이번 주 식비 예산<span class="go">정하기 ›</span></span>'
    : '<span class="wpill"><span class="mark">' + MARK + '</span>식비<b class="num' + (remain() < 0 ? ' over' : '') + '">' + (remain() < 0 ? won(-remain()) + ' 초과' : won(remain())) + '</b>' + (remain() < 0 ? '' : '남음') + '<span class="go">›</span></span>';
}
/* ---------- 장보기 등급 (올리브영 등급제 형식 · 기준은 '현명한 장보기') ----------
   콘셉트 예시: 등급 이름·기준·적립률은 팀 확정 전 예시값 */
const TIERS = [
  {n: 'WHITE', c: '#F1F3F5', f: '#1D2228', s: '가입하면 바로 시작해요', rate: '0.5%', add: ['기본 포인트 적립', '잊기 전 리마인드 알림']},
  {n: 'MINT', c: '#2EC4B6', f: '#fff', s: '최근 3개월 제휴 매장 구매 중 1인분·소포장 60% 이상', rate: '1%', add: ['매월 1인분 할인 쿠폰']},
  {n: 'GREEN', c: '#12A150', f: '#fff', s: '+ 최근 12주 중 6주 이상 주간 예산 지키기', rate: '1.5%', add: ['주간 예산 보너스 2배']},
  {n: 'NAVY', c: '#23356B', f: '#fff', s: '+ 최근 3개월 짝꿍 재료로 다 먹기 6회 이상', rate: '2%', add: ['마감 짝꿍 키트 할인', '짝꿍 키트 먼저 알림']},
  {n: 'GOLD', c: '#C99A2E', f: '#fff', s: '+ 모든 항목 상위 기준 달성', rate: '3%', add: ['등급 보호 · 기준에 못 미쳐도 한 단계씩만 내려가요']}
];
const MYT = {lv: 3, saved: 12400, point: 620, items: [
  {k: '1인분·소포장 구매 비율', v: '78%', goal: '60% 이상', ok: true},
  {k: '주간 예산을 지킨 주', v: '7주 / 12주', goal: '6주 이상', ok: true},
  {k: '짝꿍 재료로 다 먹기', v: '4회', goal: '6회 이상 → NAVY', ok: false, left: '2번 더'}
]};
const GOLDSTAR = '<svg width="58%" height="58%" viewBox="0 0 24 24"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z" fill="currentColor"/></svg>';
function tierBadge(lv, cls) {
  const t = TIERS[lv - 1];
  return '<span class="' + cls + (lv === 1 ? ' white' : '') + '" style="background:' + t.c + ';color:' + (lv === 1 ? '#1D2228' : t.c) + '"><i style="color:' + t.f + '">' + (lv === 5 ? GOLDSTAR : t.n[0]) + '</i></span>';
}
let tierSel = MYT.lv;
function tierCard() {
  const t = TIERS[MYT.lv - 1], nx = TIERS[MYT.lv];
  return '<button class="card tcard" id="tierOpen"><div class="tc-top">' + tierBadge(MYT.lv, 'tc-badge') + '<div class="tc-t"><small>이번 달 나의 장보기 등급</small><b>' + t.n + '</b></div><span class="tc-rate">적립 ' + t.rate + '<i>›</i></span></div>' +
    '<div class="tc-next">짝꿍 재료로 <b>' + MYT.items[2].left + '</b> 다 먹으면 <b style="color:' + nx.c + '">' + nx.n + '</b></div>' +
    '<div class="tc-bar"><i style="width:' + (4 / 6 * 100) + '%;background:' + t.c + '"></i></div></button>';
}
function renderTier(swap) {
  const prev = $('#tierPane .tp-scroll'), y = prev ? prev.scrollTop : 0;
  const cur = TIERS[MYT.lv - 1], sel = TIERS[tierSel - 1];
  const fill = ((MYT.lv - 1) + 4 / 6) / (TIERS.length - 1) * 100;
  const bens = [];
  TIERS.slice(0, tierSel).forEach((t, i) => t.add.forEach(b => bens.push({b, nw: i === tierSel - 1 && tierSel > 1})));
  $('#tierPane').innerHTML =
    '<div class="tp-hdr"><button id="tierBack" aria-label="예산 통장으로"><svg width="24" height="24" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="#1D2228" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button><b>장보기 등급</b><span style="width:40px"></span></div>' +
    '<div class="tp-scroll">' +
    '<div class="tp-banner" style="background:linear-gradient(135deg,rgba(255,255,255,.2),rgba(0,0,0,.08)),' + cur.c + ';color:' + cur.f + '"><div><small>이번 달 나의 등급</small><div class="big">' + cur.n + '</div><p>등급은 매월 1일 오전에 업데이트돼요</p></div>' + tierBadge(MYT.lv, 'tp-badge') + '</div>' +
    '<div class="tp-card">' +
      '<div class="tp-next"><b>다음 달 예상 ' + cur.n + '</b><span>짝꿍 재료로 <em>' + MYT.items[2].left + '</em> 다 먹으면 ' + TIERS[MYT.lv].n + '</span></div>' +
      '<div class="tp-bar"><i style="width:' + fill + '%;background:' + cur.c + '"></i></div>' +
      '<div class="tp-lbl">' + TIERS.map((t, i) => '<span class="' + (i < MYT.lv ? 'on' : '') + '">' + t.n + '</span>').join('') + '</div>' +
    '</div>' +
    '<div class="tp-save"><div><small>이번 달 아낀 식비</small><b class="num" data-count="' + MYT.saved + '" data-suf="원">' + won(MYT.saved) + '</b></div><div><small>이번 달 받은 포인트</small><b class="num" data-count="' + MYT.point + '" data-suf="P">' + MYT.point.toLocaleString() + 'P</b></div></div>' +
    '<div class="tp-sec"><h3>등급별 혜택</h3><button class="tp-link" id="tierRule">등급 선정 기준 보기</button></div>' +
    '<div class="tp-steps' + (swap ? ' swap' : '') + '">' + TIERS.map((t, i) => '<button class="tp-step' + (i + 1 === tierSel ? ' sel' : '') + '" data-tier="' + (i + 1) + '" style="height:' + (48 + i * 12) + 'px;' + (i + 1 === tierSel ? 'background:' + t.c + ';color:' + t.f + (i === 0 ? ';box-shadow:inset 0 0 0 1.5px #C9CED4' : '') : '') + '">' + (i + 1 === MYT.lv ? '<em>이번 달</em>' : '') + '<b>' + t.n + '</b></button>').join('') + '</div>' +
    '<p class="tp-cond' + (swap ? ' swap' : '') + '">' + sel.s + '</p>' +
    '<div class="tp-ben' + (swap ? ' swap' : '') + '"><div class="tp-rate"><span class="num">' + sel.rate + '</span><div><b>' + sel.n + ' 등급 적립</b><small>제휴 매장 결제 금액의 ' + sel.rate + '를 포인트로</small></div></div>' +
      '<ul>' + bens.map(x => '<li>' + esc(x.b) + (x.nw ? '<em>NEW</em>' : '') + '</li>').join('') + '</ul></div>' +
    '<div class="tp-rules" id="tierRules"><h3>내 등급 점수<small>최근 3개월 기준</small></h3>' +
      MYT.items.map(it => '<div class="tp-row"><span class="ck' + (it.ok ? ' ok' : '') + '">' + (it.ok ? '✓' : '') + '</span><div><b>' + it.k + '</b><small>기준 ' + it.goal + '</small></div><span class="v num">' + it.v + '</span></div>').join('') +
      '<p>많이 살수록 오르는 등급이 아니에요. 필요한 만큼 사고, 예산을 지키고, 남김없이 먹을수록 올라가요.</p></div>' +
    '<p class="foot">콘셉트 예시 화면 · 등급 이름, 기준, 적립률은 확정 전 예시예요</p>' +
    '</div>';
  if (swap) $('#tierPane .tp-scroll').scrollTop = y;
}
function openTier() { tierSel = MYT.lv; renderTier(); const p = $('#tierPane'); p.style.transform = ''; p.classList.add('open'); p.setAttribute('aria-hidden', 'false'); p.querySelector('.tp-scroll').scrollTop = 0; $('#app').classList.add('tier-on'); countUp(p); }
function closeTier() { const p = $('#tierPane'); if (!p) return; p.style.transform = ''; p.classList.remove('open'); p.setAttribute('aria-hidden', 'true'); $('#app').classList.remove('tier-on'); }

function renderBudget() {
  const r = remain(), sp = spent(), dl = daysLeft();
  const over = st.budget !== null && r < 0;
  const days = {};
  st.tx.forEach(t => { (days[t.d] = days[t.d] || []).push(t); });
  let bal = st.budget || 0;
  const balMap = new Map();
  st.tx.slice().reverse().forEach(t => { bal += t.v; balMap.set(t, bal); });
  const order = Object.keys(days).map(Number).sort((a, b) => b - a);
  const hero = st.budget === null
    ? '<div class="card setup"><div class="k" style="justify-content:center;font-size:13px;color:var(--sub);font-weight:600">' + md(dayDate(0)) + ' – ' + md(dayDate(6)) + '</div><div class="big">이번 주 식비 예산을 정해 주세요</div><p>한 주 동안 장보기에 쓸 금액을 직접 입력하면, 남은 금액과 하루에 쓸 수 있는 돈을 계산해 드려요.</p><button class="btn acc" id="setBudget">예산 정하기</button></div>'
    : '<div class="card hero"><div class="k">이번 주 식비 예산<span style="margin-left:auto;font-size:12px">' + md(dayDate(0)) + ' – ' + md(dayDate(6)) + '</span><button class="editlink" id="editBudget">수정</button></div>' +
      '<div class="big num' + (over ? ' over' : '') + '"' + (over ? '' : ' data-count="' + r + '" data-suf="원"') + '>' + (over ? won(-r) + ' 초과' : won(r)) + '</div>' +
      '<div class="of num">' + won(st.budget) + ' 중 ' + won(sp) + ' 사용</div>' +
      '<div class="bar' + (over ? ' over' : '') + '"><i style="width:' + Math.min(100, sp / st.budget * 100) + '%"></i></div>' +
      (over ? '<div class="info over"><span>이번 주 예산을 넘었어요</span><span><b class="num">' + won(-r) + '</b> 초과</span></div>'
            : '<div class="info"><span>일요일까지 ' + dl + '일</span><span>하루 약 <b class="num">' + won(Math.floor(r / dl / 10) * 10) + '</b> 쓸 수 있어요</span></div>') + '</div>';
  $('#bscroll').innerHTML =
    '<div class="hdr"><span style="width:23px"></span><div class="t"><span class="mark">' + MARK + '</span>식재료 예산 통장</div><button id="gear" aria-label="설정"><svg width="23" height="23" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2" fill="none" stroke="#1D2228" stroke-width="2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" stroke="#1D2228" stroke-width="2" stroke-linecap="round"/></svg></button></div>' +
    hero + tierCard() +
    '<div class="card stock" style="margin-top:10px"><div class="tt">집에 남은 재료<span>예시 · 누르면 짝꿍 요리</span></div><div class="sgrid">' +
    st.home.map(h => '<button class="schip" data-pairof="' + esc(h.k) + '">' + esc(h.k) + ' <small>' + esc(h.a) + '</small><em class="' + (h.d <= 2 ? 'hot' : '') + '">D-' + h.d + '</em></button>').join('') + '</div></div>' +
    '<div class="waste"><div class="ico"><svg width="20" height="20" viewBox="0 0 24 24"><path d="M5 7h14l-1.2 12.2A2 2 0 0 1 15.8 21H8.2a2 2 0 0 1-2-1.8z" fill="none" stroke="#029E48" stroke-width="2" stroke-linejoin="round"/><path d="M3.5 7h17M9 7V4.5h6V7" fill="none" stroke="#029E48" stroke-width="2" stroke-linecap="round"/></svg></div>' +
    '<div><div class="a">이번 주 버린 식재료 0건</div><div class="b">버린 재료가 생기면 다음 장보기 땐 <b>소포장 상품</b>을 먼저 보여 드려요</div></div></div>' +
    '<div class="card list">' + (order.length ? order.map(d => '<div class="day">' + md(dayDate(d)) + ' (' + WD[d] + ')' + (d === dow ? ' · 오늘' : '') + '</div>' +
      days[d].map(t => '<div class="tx' + (t.isNew ? ' new' : '') + '"><div><div class="m">' + esc(t.m) + (t.tag ? '<span class="tag2">' + esc(t.tag) + '</span>' : '') + '</div><div class="s">' + esc(t.s) + '</div></div><div class="r"><div class="v num">' + won(t.v) + '</div>' + (st.budget !== null ? '<div class="bal num">' + won(balMap.get(t)) + '</div>' : '') + '</div></div>').join('')).join('')
      : '<div class="empty2">아직 담은 재료가 없어요.<br>지도에서 재료를 검색해 담아 보세요.</div>') + '</div>' +
    '<p class="foot" style="margin-bottom:10px">예산과 담은 내역은 이 휴대폰에만 저장돼요 · 가격은 제휴 가정 예시</p>';
  st.tx.forEach(t => { t.isNew = false; });
}
let sheetSig = '', tabFrom = null;
function render() {
  const app = $('#app');
  app.classList.toggle('res', st.mode !== 'home');
  app.classList.toggle('up', st.snap === 'full');
  const q = $('#searchOpen');
  if (st.mode === 'res') { q.className = 'q'; q.innerHTML = esc(st.q) + '<small>· ' + (st.tab === 'pair' ? '짝꿍 요리' : '1인분 최저가') + '</small>'; }
  else if (st.mode === 'kit') { q.className = 'q'; q.innerHTML = '짝꿍 키트<small>· 마감 임박</small>'; }
  else { q.className = 'q ph'; q.textContent = '먹고 싶은 재료를 검색해 보세요'; }
  $('#searchClear').hidden = st.mode === 'home';
  $('#grab').setAttribute('aria-label', st.snap === 'full' ? '목록 접기' : '목록 펼치기');
  const sig = st.mode + '|' + st.q + '|' + st.tab + '|' + st.view + '|' + st.store;
  placeSheet(); renderChips(); renderPins(); renderSheet(); renderWidget(); renderBudget();
  if (sig !== sheetSig && st.mode !== 'home' && !RM) {
    const sc = $('#sc'), pv = sheetSig.split('|')[3];
    const cls = pv === 'list' && st.view === 'store' ? 'enter-r' : pv === 'store' && st.view === 'list' ? 'enter-l' : 'enter';
    sc.classList.remove('enter', 'enter-r', 'enter-l'); void sc.offsetWidth; sc.classList.add(cls);
    clearTimeout(sc._t); sc._t = setTimeout(() => sc.classList.remove(cls), 800);
  }
  sheetSig = sig; tabFrom = st.tab;
  save();
}

/* ---------- 검색: 모든 재료 · 초성 · 오타 추천 ---------- */
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ', JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
function jamo(s) { let o = ''; for (const ch of s) { const c = ch.charCodeAt(0) - 0xAC00; o += (c >= 0 && c < 11172) ? CHO[Math.floor(c / 588)] + JUNG[Math.floor(c % 588 / 28)] + JONG[c % 28] : ch; } return o; }
function chos(s) { let o = ''; for (const ch of s) { const c = ch.charCodeAt(0) - 0xAC00; o += (c >= 0 && c < 11172) ? CHO[Math.floor(c / 588)] : ch; } return o; }
function lev(a, b) {
  const m = a.length, n = b.length, d = Array.from({length: m + 1}, (_, i) => [i]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}
const TERMS = Object.keys(ALIAS);
function findMatches(text) {
  const t = norm(text); if (!t) return [];
  const isCho = /^[ㄱ-ㅎ]+$/.test(t);
  const sc = new Map();
  TERMS.forEach(a => {
    const n = ALIAS[a]; let v = null;
    if (a === t) v = 0; else if (a.startsWith(t)) v = 1; else if (isCho && chos(a).startsWith(t)) v = 1.5; else if (a.includes(t)) v = 2; else if (t.length >= 2 && t.includes(a) && a.length >= 2) v = 2.5;
    if (v !== null && (!sc.has(n) || sc.get(n) > v)) sc.set(n, v);
  });
  return [...sc.entries()].sort((x, y) => x[1] - y[1] || x[0].length - y[0].length).map(e => e[0]);
}
function fuzzy(text) {
  const jt = jamo(norm(text)); if (!jt) return [];
  const sc = new Map();
  TERMS.forEach(a => {
    const ja = jamo(a), dd = lev(jt, ja) / Math.max(jt.length, ja.length), n = ALIAS[a];
    if (dd <= 0.45 && (!sc.has(n) || sc.get(n) > dd)) sc.set(n, dd);
  });
  return [...sc.entries()].sort((x, y) => x[1] - y[1]).slice(0, 3).map(e => e[0]);
}
function openSearch() {
  showEl($('#sov')); const i = $('#sinput'); i.value = ''; renderSug(''); const sl = $('#sov'); sl.classList.add('enter'); setTimeout(() => sl.classList.remove('enter'), 600);
  setTimeout(() => i.focus(), 30);
}
function closeSearch() { hideEl($('#sov'), 220); $('#sinput').blur(); }
function sugRow(k, t) {
  const p = bestAt(k), h = atHome(k);
  const name = t && k.includes(t) ? esc(k).replace(esc(t), '<mark>' + esc(t) + '</mark>') : esc(k);
  return '<button class="sug" data-q="' + esc(k) + '"><span class="pico">' + esc(k.slice(0, 2)) + '</span><span><span class="a" style="display:block">' + name + '</span><span class="b">' + (p ? '1인분 최저 ' + won(p.price) + ' · ' + esc(S[p.s].n) : ING[k].c + ' · 주변 매장 가격 정보 없음') + '</span></span>' + (h ? '<span class="hm">집에 있어요</span>' : (hasDish(k) ? '<span class="hm" style="color:var(--sub)">짝꿍 요리</span>' : '<span></span>')) + '</button>';
}
const catBrowse = () => '<div class="sh3">분류별로 찾기 · 재료 ' + Object.keys(ING).length + '가지</div><div class="cats">' + CATS.map(c => '<button class="' + (c === st.cat ? 'on' : '') + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>').join('') + '</div>' + CAT[st.cat].map(k => sugRow(k)).join('');
function renderSug(text, submitted) {
  const t = text.trim(), b = $('#sbody');
  if (!t) {
    b.innerHTML = (st.recent.length ? '<div class="sh3">최근 검색</div><div class="recent">' + st.recent.map(k => '<button data-q="' + esc(k) + '">' + esc(k) + '</button>').join('') + '</div>' : '') +
      catBrowse() + '<p class="foot">가격은 제휴를 가정한 예시예요</p>';
    return;
  }
  const hits = findMatches(t);
  if (hits.length) { b.innerHTML = hits.slice(0, 12).map(k => sugRow(k, t)).join(''); return; }
  const fz = fuzzy(t);
  b.innerHTML = fz.length
    ? '<div class="dym"><div class="t">‘' + esc(t) + '’' + (submitted ? '에 맞는 재료가 없어요.' : '') + ' 혹시 <b>이 재료</b>를 찾으셨나요?</div><div class="o">' + fz.map(k => '<button data-q="' + esc(k) + '">' + esc(k) + '</button>').join('') + '</div></div>' + fz.map(k => sugRow(k)).join('')
    : '<div class="empty"><b>‘' + esc(t) + '’ 재료를 찾지 못했어요</b>철자를 확인하거나 아래 분류에서 찾아보세요.</div>' + catBrowse();
}
function searchSubmit() {
  const v = $('#sinput').value, t = norm(v);
  if (!t) return;
  if (ALIAS[t]) { closeSearch(); openResults(ALIAS[t]); return; }
  const hits = findMatches(v);
  if (hits.length === 1) { closeSearch(); openResults(hits[0]); return; }
  renderSug(v, true);
}

/* ---------- 모션 도우미 ----------
   hidden 속성으로 뚝 나타나던 화면을 부드럽게: 보일 때 .in, 사라질 때 .leaving 후 hidden */
const RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
function showEl(el) {
  clearTimeout(el._t); el.classList.remove('leaving');
  if (!el.hidden && el.classList.contains('in')) return;
  el.hidden = false; el.classList.remove('in'); void el.offsetWidth; el.classList.add('in');
}
function hideEl(el, ms) {
  if (el.hidden) return;
  el.classList.remove('in'); el.classList.add('leaving'); clearTimeout(el._t);
  el._t = setTimeout(() => { el.hidden = true; el.classList.remove('leaving'); }, RM ? 0 : (ms || 260));
}
const isShown = el => !el.hidden && !el.classList.contains('leaving');
function ty(el) { const m = getComputedStyle(el).transform; return m && m !== 'none' ? new DOMMatrixReadOnly(m).m42 : 0; }
/* 숫자가 0부터 차오르는 효과 (예산·아낀 식비·포인트) */
function countUp(root) {
  if (RM) return;
  root.querySelectorAll('[data-count]').forEach(el => {
    const to = +el.dataset.count, suf = el.dataset.suf || '', t0 = performance.now(), dur = 720;
    const step = now => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(to * e).toLocaleString('ko-KR') + suf;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

/* ---------- 동작 ---------- */
let tt;
function toast(msg, actLabel, act) {
  $('#toastMsg').textContent = msg;
  const b = $('#toastAct');
  b.hidden = !actLabel;
  if (actLabel) { b.textContent = actLabel; b.onclick = () => { act(); hideToast(); }; }
  $('#toast').classList.add('show');
  clearTimeout(tt); tt = setTimeout(hideToast, 3200);
}
function hideToast() { $('#toast').classList.remove('show'); }
function openBudget() {
  closeSearch();
  $('#budgetPane').classList.add('open'); $('#budgetPane').setAttribute('aria-hidden', 'false');
  $('#dim').classList.add('on'); $('#bscroll').scrollTop = 0; countUp($('#bscroll'));
}
function closeBudget() {
  closeTier();
  $('#budgetPane').classList.remove('open'); $('#budgetPane').setAttribute('aria-hidden', 'true');
  $('#dim').classList.remove('on');
}
const budgetOpen = () => $('#budgetPane').classList.contains('open');
function needBudget() {
  if (st.budget !== null) return false;
  modal('budget', '먼저 이번 주 식비 예산을 정해 주세요');
  return true;
}
function openResults(q, o) {
  o = o || {};
  st.mode = 'res'; st.q = q; st.view = 'list'; st.store = null; st.opt = 0; st.snap = o.up ? 'full' : 'mid';
  st.tab = o.tab || 'price'; st.from = o.from || null; st.more = false;
  st.recent = [q].concat(st.recent.filter(x => x !== q)).slice(0, 6);
  render(); $('#sc').scrollTop = 0;
}
function goHome() {
  st.mode = 'home'; st.q = null; st.view = 'list'; st.store = null; st.snap = 'mid'; st.from = null; st.more = false; st.tab = 'price';
  viewSig = 'home|null|price';
  render();
}
function addTx(m, s, v, tag) { st.tx.unshift({d: dow, m, s, v: -v, tag, isNew: true}); }
function addStock(k, a) { const h = atHome(k); if (h) { h.a = a; h.d = 5; } else st.home.push({k, a, d: 5}); }

/* 위치와 매장 불러오기 */
function setMe(lat, lng) { ME.lat = lat; ME.lng = lng; if (meMarker) meMarker.setPos(lat, lng); }
let lastSearch = null;
function showLoading(t) { const l = $('#loading'); l.textContent = t; l.hidden = false; }
function hideLoading() { $('#loading').hidden = true; }
function classify(d) {
  const c = d.category_name || '';
  if (d.category_group_code === 'CS2' || c.includes('편의점')) return 'cvs';
  if (c.includes('정육')) return 'meat';
  if (c.includes('수산') || c.includes('생선')) return 'fish';
  if (c.includes('청과') || c.includes('과일') || c.includes('채소')) return 'veg';
  if (d.category_group_code === 'MT1' || c.includes('대형마트') || c.includes('식자재') || c.includes('하나로') || c.includes('농협')) return 'mart';
  return 'super';
}
const KEEP = ['편의점', '마트', '슈퍼', '식품', '청과', '정육', '과일', '채소', '수산', '농협', '생선'];
function searchHere(c, radius, quiet) {
  if (!mapReady || !MK.searchStores) return;
  showLoading('주변 식료품점을 찾고 있어요');
  $('#rescan').hidden = true;
  MK.searchStores(c, radius, list => {
    hideLoading();
    S = {}; OC = {};
    list.forEach(d => {
      const cat = d.category_name || '';
      if (!(d.category_group_code === 'CS2' || d.category_group_code === 'MT1' || KEEP.some(w => cat.includes(w)))) return;
      const t = classify(d);
      S['k' + d.id] = {id: 'k' + d.id, n: d.place_name, addr: d.road_address_name || d.address_name, lat: +d.y, lng: +d.x, t, kind: TYPE[t].label, hours: TYPE[t].hours};
    });
    lastSearch = {lat: c.lat, lng: c.lng};
    assignKits(); pinSig = ''; viewSig = st.mode === 'home' ? 'home|null|price' : '';
    render();
    const n = Object.keys(S).length;
    if (!quiet || !n) toast(n ? '반경 ' + (radius >= 1000 ? (radius / 1000).toFixed(1) + 'km' : radius + 'm') + ' 안 식료품점 ' + n + '곳을 찾았어요' : '이 근처에서 식료품점을 찾지 못했어요');
  });
}
function loadFixedStores() {
  S = {}; OC = {};
  (CFG.stores || []).forEach(x => { S[x.id] = {...x, kind: TYPE[x.t].label, hours: TYPE[x.t].hours}; });
  assignKits(); render();
  if (mapReady && MK.geocode) (CFG.stores || []).forEach(x => MK.geocode(x.addr, ll => {
    if (!ll || !S[x.id]) return;
    S[x.id].lat = ll.lat; S[x.id].lng = ll.lng; pinSig = ''; render();
  }));
}
/* 내 위치: 카카오는 어디서든 그 주변 매장을 찾고, 네이버는 등록 매장이 있는 학교 반경 3km 안에서만 실제 위치를 씀 */
function locate(first) {
  const fallback = msg => {
    setMe(SCHOOL.lat, SCHOOL.lng);
    if (mapReady) MK.view(ME, 17);
    if (MK.hasPlaceSearch) searchHere(ME, 2000, first);
    render(); if (msg) toast(msg);
  };
  if (!navigator.geolocation) { fallback(first ? '' : '위치를 알 수 없어 학교 주변을 보여 드려요'); return; }
  navigator.geolocation.getCurrentPosition(pos => {
    const here = {lat: pos.coords.latitude, lng: pos.coords.longitude};
    if (!MK.hasPlaceSearch && distM(here, SCHOOL) > 3000) { fallback('등록된 매장이 있는 학교 주변을 보여 드려요'); return; }
    setMe(here.lat, here.lng);
    if (mapReady && st.mode === 'home') MK.view(ME, 17);
    if (MK.hasPlaceSearch) searchHere(ME, 2000, first);
    render();
    if (!first) toast('내 위치로 이동했어요');
  }, () => fallback(first ? '' : '위치 권한이 없어 학교 주변을 보여 드려요'), {enableHighAccuracy: true, timeout: 8000, maximumAge: 60000});
}

document.addEventListener('click', e => {
  const el = e.target.closest('button, [data-s]');
  if (!el) return;
  const d = el.dataset;
  if (d.toast) { toast(d.toast); return; }
  if (el.id === 'tierOpen') { openTier(); return; }
  if (el.id === 'tierBack') { closeTier(); return; }
  if (d.tier) { if (+d.tier !== tierSel) { tierSel = +d.tier; renderTier(true); } return; }
  if (el.id === 'tierRule') { const r = $('#tierRules'); r.scrollIntoView({behavior: 'smooth', block: 'start'}); r.classList.add('flash'); setTimeout(() => r.classList.remove('flash'), 1200); return; }
  if (el.id === 'searchOpen') { openSearch(); return; }
  if (el.id === 'searchClear') { goHome(); return; }
  if (el.id === 'sovBack') { closeSearch(); return; }
  if (el.id === 'wcard') { if (st.budget === null) modal('budget'); else openBudget(); return; }
  if (el.id === 'toBudget') { goHome(); openBudget(); return; }
  if (el.id === 'moreStores') { st.more = !st.more; render(); return; }
  if (el.id === 'onbSkip') { endOnb(); return; }
  if (el.id === 'onbNext') { nextOnb(); return; }
  if (el.id === 'rescan') { const c = MK.center(); searchHere(c, 2000); return; }
  if (el.id === 'setBudget' || el.id === 'setBudget2' || el.id === 'editBudget') { modal('budget'); return; }
  if (d.bsave) { saveBudget(); return; }
  if (el.id === 'realSw') { st.real = !st.real; render(); return; }
  if (d.cat) { st.cat = d.cat; renderSug(''); return; }
  if (d.tab) { st.tab = d.tab; st.view = 'list'; st.store = null; render(); $('#sc').scrollTop = 0; return; }
  if (d.act === 'home') { closeSearch(); closeBudget(); goHome(); return; }
  if (d.act === 'kit') { st.mode = 'kit'; st.q = null; st.view = 'list'; st.snap = 'mid'; render(); return; }
  if (d.q) { closeSearch(); openResults(d.q, {tab: d.tab2 || 'price'}); return; }
  if (d.pairof) { closeBudget(); setTimeout(() => openResults(d.pairof, {up: true, tab: 'pair', from: 'budget'}), 250); return; }
  if (el.classList.contains('pin') || el.classList.contains('spin')) { if (!mapReady) pinClick(d.s); return; }
  if (el.id === 'locBtn') { locate(false); return; }
  if (d.open) { st.view = 'store'; st.store = d.open; st.opt = 0; render(); $('#sc').scrollTop = 0; return; }
  if (d.back) { st.view = 'list'; st.store = null; render(); return; }
  if (d.opt !== undefined) { st.opt = +d.opt; render(); return; }
  if (d.m === 'onb') { closeModal(); closeBudget(); openOnb(); return; }
  if (el.id === 'buyBtn') {
    if (needBudget()) return;
    const opts = offers(st.store, st.q).slice().sort((a, b) => key(a) - key(b));
    const p = opts[Math.min(st.opt, opts.length - 1)];
    addTx(S[p.s].n, p.n + ' ' + sizeTxt(p.size, p.u), p.price, '지도에서 담음');
    addStock(st.q, sizeTxt(p.size, p.u));
    render();
    toast('예산 통장에 담았어요 · 남은 예산 ' + won(remain()), '통장 보기', openBudget);
    return;
  }
  if (d.add !== undefined && el.classList.contains('add')) {
    if (needBudget()) return;
    const [k, s, n, size] = d.add.split('|');
    const p = offers(s, k).find(x => x.n === n && String(x.size) === size);
    if (!p) return;
    st.added[d.add] = true;
    addTx(S[s].n, p.n + ' ' + sizeTxt(p.size, p.u), p.price, '짝꿍 재료');
    addStock(k, sizeTxt(p.size, p.u));
    render();
    toast(k + josa(k, '을', '를') + ' 담았어요 · 남은 예산 ' + won(remain()), '통장 보기', openBudget);
    return;
  }
  if (d.kit) {
    const k = st.kits.find(x => x.id === d.kit);
    if (k.done) { toast('이미 예약한 키트예요 · ' + k.until + '까지 ' + S[k.s].n + '에서 픽업'); return; }
    if (needBudget()) return;
    k.done = true; k.left = Math.max(0, k.left - 1);
    addTx(S[k.s].n, k.n, k.price, '짝꿍 키트 예약');
    render();
    toast(k.n + ' 예약 · 오늘 ' + k.until + '까지 픽업', '통장 보기', openBudget);
    return;
  }
  if (el.id === 'gear') { modal('settings'); return; }
  if (d.preset) { $('#binput').value = (+d.preset).toLocaleString('ko-KR'); $('#berr').textContent = ''; return; }
  if (d.m === 'close') { closeModal(); return; }
  if (d.m === 'reset') { st = fresh(); assignKits(); try { localStorage.removeItem(KEY); localStorage.removeItem(ONB); } catch (e) {} closeModal(); closeBudget(); goHome(); openOnb(); return; }
});
function modal(kind, lead) {
  const b = $('#mbox');
  if (kind === 'budget') {
    b.innerHTML = '<h3>이번 주 식비 예산</h3><p>' + (lead ? '<b style="color:var(--accent-d)">' + lead + '</b><br>' : '') + '한 주 동안 장보기에 쓸 금액을 직접 입력해요.</p>' +
      '<form id="bform" class="binput"><input id="binput" inputmode="numeric" autocomplete="off" placeholder="예: 30,000" value="' + (st.budget ? st.budget.toLocaleString('ko-KR') : '') + '" aria-label="이번 주 식비 예산(원)"><span>원</span></form>' +
      '<div class="berr" id="berr"></div>' +
      '<div class="presets">' + [20000, 30000, 40000, 50000].map(v => '<button type="button" data-preset="' + v + '">' + (v / 10000) + '만 원</button>').join('') + '</div>' +
      '<div class="mrow"><button class="btn line" data-m="close">취소</button><button class="btn acc" data-bsave="1">저장</button></div>';
    showEl($('#modal'));
    const i = $('#binput');
    i.addEventListener('input', () => { const n = i.value.replace(/[^0-9]/g, ''); i.value = n ? (+n).toLocaleString('ko-KR') : ''; $('#berr').textContent = ''; });
    $('#bform').addEventListener('submit', e => { e.preventDefault(); saveBudget(); });
    setTimeout(() => i.focus(), 50);
    return;
  }
  b.innerHTML = '<h3>설정</h3><p>지금은 <b>' + MK.label + '</b> 버전이에요.</p>' +
    '<button class="btn line" data-m="onb" style="width:100%;margin-bottom:8px">사용법 다시 보기</button>' +
    (CFG.other ? '<a class="btn line" href="' + CFG.other + '" style="width:100%;margin-bottom:8px;text-decoration:none;color:var(--ink)">' + (MK.name === 'naver' ? '카카오맵' : '네이버 지도') + ' 버전으로 보기</a>' : '') +
    '<p style="margin:10px 0 8px">데모 처음으로: 예산, 담은 재료, 예약한 키트를 모두 지워요.</p><div class="mrow"><button class="btn line" data-m="close">닫기</button><button class="btn acc" data-m="reset">처음으로</button></div>';
  showEl($('#modal'));
}
function saveBudget() {
  const v = +($('#binput').value || '').replace(/[^0-9]/g, '');
  if (!v || v < 1000) { $('#berr').textContent = '1,000원 이상으로 입력해 주세요'; return; }
  if (v > 1000000) { $('#berr').textContent = '100만 원 이하로 입력해 주세요'; return; }
  const first = st.budget === null;
  st.budget = v; closeModal(); render();
  toast('이번 주 예산을 ' + won(v) + '으로 정했어요', first ? '통장 보기' : null, first ? openBudget : null);
}
function closeModal() { hideEl($('#modal'), 360); }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
$('#sform').addEventListener('submit', e => { e.preventDefault(); searchSubmit(); });
$('#sinput').addEventListener('input', e => renderSug(e.target.value));

/* 시트 끌기: 작게(제목·탭만) · 중간 · 크게 3단계, 끌어서 올리고 내림. 내려도 검색은 유지(초기화는 검색창 ✕) */
const sheetEl = $('#sheet');
const appH = () => $('#app').clientHeight || 844;
function snapTop(s) {
  const H = appH();
  if (s === 'full') return $('#searchBar').offsetTop + 106;
  if (s === 'peek') return H - 152;
  return H - Math.round(Math.min(360, Math.max(250, H * 0.4)));
}
/* 시트 위치는 top으로 정하고, 움직임은 transform으로만 보여 줌(FLIP) → 프레임이 끊기지 않음 */
const pxScale = () => ($('#app').getBoundingClientRect().height / appH()) || 1;
function placeSheet() {
  if (!['peek', 'mid', 'full'].includes(st.snap)) st.snap = 'mid';
  const target = st.mode === 'home' ? appH() : snapTop(st.snap);
  const had = sheetEl.style.top !== '';
  const cur = sheetEl.offsetTop + ty(sheetEl);
  sheetEl.style.transition = 'none';
  sheetEl.style.top = target + 'px';
  const off = had && !RM ? cur - target : 0;
  if (Math.abs(off) < 1) { sheetEl.style.transform = ''; void sheetEl.offsetHeight; sheetEl.style.transition = ''; return; }
  sheetEl.style.transform = 'translateY(' + off + 'px)';
  void sheetEl.offsetHeight;
  sheetEl.style.transition = ''; sheetEl.style.transform = '';
}
/* 끝을 넘으면 고무줄처럼 덜 따라오게 */
const rubber = (v, min, max) => v < min ? min - (min - v) * 0.28 : v > max ? max + (v - max) * 0.28 : v;
let drag = null;
sheetEl.addEventListener('pointerdown', e => {
  if (st.mode === 'home') return;
  const onGrab = !!e.target.closest('.grab');
  if (!onGrab && (!e.target.closest('.sh') || e.target.closest('button, input, label, a'))) return;
  drag = {y: e.clientY, top: sheetEl.offsetTop + ty(sheetEl), grab: onGrab, moved: false, k: pxScale(), pts: [[performance.now(), e.clientY]]};
  sheetEl.setPointerCapture(e.pointerId);
});
sheetEl.addEventListener('pointermove', e => {
  if (!drag) return;
  const dy = (e.clientY - drag.y) / drag.k;
  if (!drag.moved && Math.abs(dy) < 6) return;
  if (!drag.moved) { drag.moved = true; sheetEl.classList.add('drag'); }
  drag.pts.push([performance.now(), e.clientY]); if (drag.pts.length > 6) drag.pts.shift();
  const pos = rubber(drag.top + dy, snapTop('full'), snapTop('peek'));
  sheetEl.style.transform = 'translateY(' + (pos - sheetEl.offsetTop) + 'px)';
});
function endDrag(e) {
  if (!drag) return;
  const d = drag; drag = null;
  const order = ['full', 'mid', 'peek'];
  if (!d.moved) {
    sheetEl.classList.remove('drag');
    if (d.grab) { st.snap = st.snap === 'peek' ? 'mid' : st.snap === 'mid' ? 'full' : 'mid'; render(); }
    return;
  }
  /* 손을 뗄 때의 속도로 다음 위치를 예측 (빠르게 튕기면 한 단계 더) */
  const a = d.pts[0], b = d.pts[d.pts.length - 1];
  const v = (b[1] - a[1]) / d.k / Math.max(16, b[0] - a[0]);
  const now = sheetEl.offsetTop + ty(sheetEl), proj = now + v * 220;
  let best = order.reduce((x, s) => Math.abs(snapTop(s) - proj) < Math.abs(snapTop(x) - proj) ? s : x, 'mid');
  if (best === st.snap && Math.abs(v) > 0.45) {
    const i = order.indexOf(st.snap) + (v > 0 ? 1 : -1);
    if (i >= 0 && i < order.length) best = order[i];
  }
  sheetEl.classList.remove('drag');
  st.snap = best; render();
}
sheetEl.addEventListener('pointerup', endDrag);
sheetEl.addEventListener('pointercancel', endDrag);
$('#dim').addEventListener('click', closeBudget);

/* 예산 통장: 손잡이를 잡고 내리면 손가락을 따라오고, 충분히 내리거나 빠르게 튕기면 닫힘 */
const bp = $('#budgetPane'), bgrab = $('#bgrab');
let bd = null;
bgrab.addEventListener('pointerdown', e => { bd = {y: e.clientY, k: pxScale(), t: performance.now(), moved: false}; bgrab.setPointerCapture(e.pointerId); });
bgrab.addEventListener('pointermove', e => {
  if (!bd) return;
  const dy = (e.clientY - bd.y) / bd.k;
  if (!bd.moved && Math.abs(dy) < 5) return;
  bd.moved = true; bp.classList.add('drag');
  bp.style.transform = 'translateY(' + (dy > 0 ? dy : dy * 0.2) + 'px)';
  $('#dim').style.opacity = String(Math.max(0, 1 - dy / 500));
});
function endBDrag(e) {
  if (!bd) return;
  const d = bd; bd = null;
  const dy = (e.clientY - d.y) / d.k, v = dy / Math.max(16, performance.now() - d.t);
  bp.classList.remove('drag'); bp.style.transform = ''; $('#dim').style.opacity = '';
  if (!d.moved || dy > 110 || v > 0.6) closeBudget();
}
bgrab.addEventListener('pointerup', endBDrag);
bgrab.addEventListener('pointercancel', endBDrag);

/* 등급 화면: 왼쪽 가장자리에서 오른쪽으로 밀면 뒤로 (iOS 뒤로가기 제스처) */
const tp = $('#tierPane');
let td = null;
tp.addEventListener('pointerdown', e => {
  const r = tp.getBoundingClientRect();
  if (e.clientX - r.left > 28 * pxScale()) return;
  td = {x: e.clientX, k: pxScale(), t: performance.now(), w: tp.clientWidth}; tp.setPointerCapture(e.pointerId);
});
tp.addEventListener('pointermove', e => {
  if (!td) return;
  const dx = Math.max(0, (e.clientX - td.x) / td.k);
  tp.classList.add('drag'); tp.style.transform = 'translateX(' + dx + 'px)';
});
function endTDrag(e) {
  if (!td) return;
  const d = td; td = null;
  const dx = (e.clientX - d.x) / d.k, v = dx / Math.max(16, performance.now() - d.t);
  tp.classList.remove('drag');
  if (dx > d.w * 0.33 || v > 0.5) closeTier(); else tp.style.transform = '';
}
tp.addEventListener('pointerup', endTDrag);
tp.addEventListener('pointercancel', endTDrag);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (isShown($('#modal'))) closeModal(); else if (isShown($('#sov'))) closeSearch(); else if ($('#tierPane').classList.contains('open')) closeTier(); else if (budgetOpen()) closeBudget(); }
});

/* 사용법 슬라이드 */
const ONB = 'sikvigation.onb3';
const onbTrack = $('#onbTrack');
const onbIdx = () => Math.round(onbTrack.scrollLeft / Math.max(1, onbTrack.clientWidth));
function openOnb() { showEl($('#onb')); onbTrack.scrollLeft = 0; syncOnb(); }
function endOnb() { hideEl($('#onb'), 320); try { localStorage.setItem(ONB, '1'); } catch (e) {} }
function syncOnb() {
  const i = onbIdx(), n = onbTrack.children.length;
  [...$('#onbDots').children].forEach((x, j) => x.classList.toggle('on', j === i));
  [...onbTrack.children].forEach((x, j) => x.classList.toggle('act', j === i));
  $('#onbNext').textContent = i >= n - 1 ? '시작하기' : '다음';
}
function nextOnb() {
  const i = onbIdx(), n = onbTrack.children.length;
  if (i >= n - 1) { endOnb(); return; }
  onbTrack.scrollTo({left: (i + 1) * onbTrack.clientWidth, behavior: 'smooth'});
}
onbTrack.addEventListener('scroll', syncOnb, {passive: true});

/* 입점 콘셉트 홈 ↔ 식비게이션 미니 서비스 */
const appEl = $('#app');
$('#hostTag').textContent = '입점 콘셉트 시안 · 실제 ' + (MK.name === 'kakao' ? '카카오맵' : '네이버 지도') + ' 화면 아님';
function enterSvc(quiet) {
  appEl.classList.remove('host-on'); appEl.classList.add('svc');
  let seen = false;
  try { seen = !!localStorage.getItem(ONB); } catch (e) {}
  if (!seen && !quiet) setTimeout(openOnb, 280);
}
function exitSvc() {
  closeTier(); closeModal(); closeBudget(); $('#sov').hidden = true; $('#onb').hidden = true; goHome();
  appEl.classList.remove('svc'); appEl.classList.add('host-on');
}
['#hostSvc', '#hostSvc2', '#hostSvc3'].forEach(s => $(s).addEventListener('click', e => { e.stopPropagation(); enterSvc(); }));
$('#svcBack').addEventListener('click', e => { e.stopPropagation(); exitSvc(); });

/* 화면 크기 */
function fit() {
  const W = innerWidth, H = innerHeight;
  const phone = W < 560;
  document.body.classList.toggle('phone', phone);
  const w = phone ? W : 390, h = phone ? H : Math.min(844, H - 70);
  const r = document.documentElement.style;
  r.setProperty('--w', w); r.setProperty('--h', Math.round(h));
  if (mapReady) MK.resize(w, Math.round(h));
  if (typeof placeSheet === 'function') requestAnimationFrame(placeSheet);
}
new ResizeObserver(fit).observe(document.documentElement);
fit();

/* 시작 */
MK.load(ok => {
  if (ok) {
    MK.create($('#nmap'), ME, 17);
    mapReady = true;
    meMarker = MK.addMarker(ME, '<div class="me" style="--tc:' + TIERS[MYT.lv - 1].c + '" title="내 장보기 등급 ' + TIERS[MYT.lv - 1].n + '"></div>', 1, null);
    viewSig = 'home|null|price';
    if (MK.hasPlaceSearch) MK.onIdle(() => {
      if (st.mode !== 'home' || !lastSearch) return;
      $('#rescan').hidden = distM(MK.center(), lastSearch) < 600;
    });
  } else {
    $('#mapErr').hidden = false;
    if (MK.name === 'kakao') $('#mapErr').innerHTML = '<b>카카오맵을 불러오지 못했어요</b>' + (CFG.kakaoKey ? '카카오 개발자 콘솔에서 사이트 도메인 <b style="display:inline;font-size:13.5px">https://wandowando.github.io</b> 가 등록되어 있는지 확인해 주세요.' : '카카오 앱 키(JavaScript 키)를 등록하면 지도가 보여요.') + ' 지도 없이도 검색과 예산 통장은 작동해요.';
  }
  if (CFG.stores) loadFixedStores();
  else if (!ok) { S = {}; render(); }
  render();
  locate(true);
  if (/[?&]svc\b/.test(location.search)) enterSvc();
});
}

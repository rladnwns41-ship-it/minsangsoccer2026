import { dispClub } from './career.js';
import { badClub, badCode } from './filter.js';
import { career, cardHTML, myLogo, loadLogo, SLOT_POS, ME_SLOT, posGroup, tierOf, clubCrest, smName, STAT_KEYS, STAT_KO } from './career.js';
import * as UT from './ut.js';
import { IC } from './icons.js';
import { FORMS, FORM_POS } from './sim.js';

const $ = (id) => document.getElementById(id);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const fmt = (n) => Math.round(n || 0).toLocaleString();
const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const coinI = '<i class="ci"></i>';
const ICO = IC;
const ART = (g, i = 0) => `assets/cards/${g}_${i}.webp`;
const DIV_COL = (d) => d.elite ? '#d4ff00' : d.div <= 3 ? '#f6dd8a' : d.div <= 6 ? '#e4e9ee' : '#c9925a';

let tfSync = () => {};
let O = {};
let page = 'home';
const S = {
  play: { tab: 'foryou', ev: null, mode: 'rivals', oi: 0 },
  squad: { sel: -1, f: 'all' },
  market: { sub: 'search', f: { quality: 'all', pos: 'all', nat: 'all', lg: 'all', q: '', minB: 0, maxB: 0 }, res: null, pg: 0, sel: null, list: null },
  store: { tab: 'packs' },
  sbc: { cat: '전체', open: null, pick: [] },
  obj: { tab: 'daily' },
  club: { pos: 'all', q: 'all', sort: 'ovr', sel: null },
};

const TOAST_IC = {
  ok: '<path d="M20 6 9 17l-5-5"/>',
  bad: '<path d="M12 8v5"/><path d="M12 16.5v.5"/><circle cx="12" cy="12" r="9"/>',
  '': '<path d="M12 11v5"/><path d="M12 7.5v.5"/><circle cx="12" cy="12" r="9"/>',
};
const TOAST_T = { ok: '완료', bad: '알림', '': '안내' };
export function toast(msg, kind = '') {
  const k = TOAST_IC[kind] ? kind : '', box = $('toasts');
  while (box.children.length >= 3) box.firstElementChild.remove();
  const t = document.createElement('div'); t.className = 'toast ' + k;
  t.innerHTML = `<i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${TOAST_IC[k]}</svg></i><div><small>${TOAST_T[k]}</small><p>${msg}</p></div><span class="tb"></span>`;
  box.appendChild(t);
  requestAnimationFrame(() => t.classList.add('in'));
  setTimeout(() => { t.classList.remove('in'); t.classList.add('out'); setTimeout(() => t.remove(), 350); }, 3200);
}

const name = () => O.name ? O.name() : '선수';
const divBadge = (d, big) => `<div class="divb${big ? ' big' : ''}" style="--dc:${DIV_COL(d)}"><span>${d.elite ? 'ELITE' : 'DIV'}</span><b>${d.elite ? '★' : d.div}</b></div>`;
const chemDia = (n) => `<span class="dia">${[0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
const bar = (v, max, cls = '') => `<div class="pbar ${cls}"><i style="width:${Math.max(0, Math.min(100, v / max * 100)).toFixed(1)}%"></i></div>`;
const tLeft = (until) => { const s = Math.max(0, Math.round((until - Date.now()) / 1000)); return s >= 86400 ? `${Math.floor(s / 86400)}일 ${Math.floor(s % 86400 / 3600)}시간` : s >= 3600 ? `${Math.floor(s / 3600)}시간 ${Math.floor(s % 3600 / 60)}분` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const timeEl = (until) => `<span class="tleft" data-until="${until}">${tLeft(until)}</span>`;
const timeI = (until) => IC.timer + timeEl(until);
const metaLine = (c) => c.me ? '대한민국 · 내 클럽' : `${UT.NATIONS[c.nat] ? UT.NATIONS[c.nat].n : ''} · ${UT.LEAGUES[c.lg] ? UT.LEAGUES[c.lg].n : ''} · ${UT.CLUBS[c.club] ? UT.CLUBS[c.club].n : ''}`;
const PACK_IMG = { bronze: 1, silver: 1, gold: 1, rare: 1, jumbo: 1, icon: 1, promo: 1 };
const packArt = (id, big) => { const p = career.packs.find(x => x.id === id) || { name: id }; return PACK_IMG[id] ? `<div class="pk pkimg${big ? ' big' : ''}" title="${esc(p.name)}"><img src="assets/packs/${id}.webp" alt="${esc(p.name)}"><i class="pk-sh" style="--m:url('assets/packs/${id}.webp')"></i></div>` : `<div class="pk pk-${id}${big ? ' big' : ''}"><div class="pk-in"><span class="pk-fc">FC</span><b>${esc(p.name)}</b></div></div>`; };
const ring = (k, label) => `<svg viewBox="0 0 100 100" class="rg"><circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,.1)" stroke-width="8"/><circle cx="50" cy="50" r="42" fill="none" stroke="url(#rgG)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(264 * Math.max(0.001, Math.min(1, k))).toFixed(1)} 264" transform="rotate(-90 50 50)"/><defs><linearGradient id="rgG"><stop offset="0" stop-color="#2aa6c8"/><stop offset="1" stop-color="#3fd9cf"/></linearGradient></defs><text x="50" y="58" text-anchor="middle" font-size="26" font-weight="800" fill="#fff" font-family="Noto Sans KR">${label}</text></svg>`;
const CELEBS = [
  { id: 'auto', name: '자동 (랜덤)', sub: '골마다 다른 세리머니', desc: '골을 넣을 때마다 환호 동작이 랜덤한 박자로 나와요.' },
  { id: 'celebrate', name: '환호', sub: '손을 들고 기뻐하기', desc: '두 손을 머리 위로 올렸다 내리며 골을 기뻐해요.' },
  { id: 'juggle', name: '볼 리프팅', sub: '여유롭게 공 튀기기', desc: '골을 넣고 아무렇지 않게 발로 공을 튀기며 여유를 부려요.' },
  { id: 'kickUp', name: '공 차올리기', sub: '공을 하늘로 뻥', desc: '공을 하늘 높이 차올리며 기분을 내요.' },
  { id: 'slide', name: '무릎 슬라이딩', sub: '잔디 위로 미끄러지기', desc: '몸을 던져 잔디 위를 미끄러지며 골을 즐겨요.' },
  { id: 'dive', name: '다이빙', sub: '앞으로 몸 날리기', desc: '팔을 쭉 뻗고 앞으로 몸을 날려 착지해요.' },
  { id: 'bicycle', name: '오버헤드 킥', sub: '공중에서 한 바퀴', desc: '골 넣은 기쁨에 오버헤드 킥 동작을 한 번 더 보여줘요.' },
  { id: 'idle2', name: '쿨하게 서 있기', sub: '아무 일 없다는 듯', desc: '골을 넣고도 아무 일 없었다는 듯 담담하게 서 있어요.' },
  { id: 'clap', name: '박수', sub: '동료들에게 박수', desc: '골을 만들어 준 동료들에게 크게 박수를 쳐줘요.', price: 2000, img: 'celebrate' },
  { id: 'fistPump', name: '주먹 불끈', sub: '짧고 굵게', desc: '주먹을 꽉 쥐고 힘차게 당기며 포효해요.', price: 3000, img: 'celebrate' },
  { id: 'cheer', name: '관중 유도', sub: '더 크게 소리 질러!', desc: '양팔을 흔들며 관중석을 향해 더 큰 함성을 요구해요.', price: 4500, img: 'celebrate' },
  { id: 'celebrate2', name: '두 팔 활짝', sub: '세상을 다 가진 듯', desc: '두 팔을 활짝 벌리고 천천히 돌며 골의 순간을 만끽해요.', price: 6000, img: 'celebrate' },
  { id: 'headShake', name: '노노노', sub: '고개를 저으며', desc: '말도 안 된다는 듯 고개를 저으며 여유를 부려요.', price: 7000, img: 'idle2' },
  { id: 'excited', name: '방방 뛰기', sub: '참을 수 없는 흥분', desc: '제자리에서 방방 뛰며 온몸으로 기쁨을 표현해요.', price: 8000, img: 'kickUp' },
  { id: 'victory', name: '승리 포즈', sub: '두 주먹 하늘로', desc: '두 주먹을 하늘로 치켜들고 승리를 선언해요.', price: 10000, img: 'celebrate' },
  { id: 'conductor', name: '지휘자', sub: '경기장은 내가 지휘한다', desc: '오케스트라 지휘자처럼 손짓하며 경기장을 지휘해요.', price: 12000, img: 'idle2' },
  { id: 'stumble', name: '꽈당', sub: '기뻐하다 넘어지기', desc: '너무 기쁜 나머지 휘청거리다 넘어지는 코믹 세리머니예요.', price: 15000, img: 'dive' },
  { id: 'runSlide', name: '질주 슬라이딩', sub: '전력 질주 후 미끄러지기', desc: '전력으로 달려가 잔디 위로 길게 미끄러져요.', price: 20000, img: 'slide' },
];
const celebOwned = (c) => !c.price || ((career.data.celebOwned || []).includes(c.id));
const celebImg = (c) => `<img src="assets/celeb/${c.img || c.id}.webp" alt="${c.name}" loading="lazy">`;
const rewardCard = (x) => Object.assign({ stats: { pac: 88, sho: 88, pas: 88, dri: 88, def: 88, phy: 88 }, special: true }, x.reward.card);
const sbcIcon = (x) => x.reward.pack ? packArt(x.reward.pack) : x.reward.card ? cardHTML(rewardCard(x), { xs: true }) : `<div style="width:54px;height:54px;opacity:.45">${ICO.trophy}</div>`;
const POS_COL = { GK: '#f2b53a', DF: '#3d8bff', MF: '#2fcf5f', FW: '#ff4b4b' };
const posCell = (pos) => `<span class="pc" style="--pc:${POS_COL[pos === 'GK' ? 'GK' : posGroup(pos)] || '#888'}">${esc(pos)}</span>`;
const TIER_KO = { bronze: ['브론즈', '#b87333'], silver: ['실버', '#9aa3ad'], gold: ['골드', '#d4a72c'], totw: ['TOTW', '#e8c15a'], icon: ['스페셜', '#7d4dff'] };
const tierChip = (c) => { const t = TIER_KO[tierOf(c.ovr, c.special)] || ['', '#666']; return `<i class="tch" style="--tc:${t[1]}">${t[0]}</i>`; };
const sel = (k, val, opts) => `<select data-f="${k}">${Object.entries(opts).map(([v, t]) => `<option value="${v}"${String(val) === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
const POSF = { all: '전체 포지션', GK: '골키퍼', DF: '수비수', MF: '미드필더', FW: '공격수' };
const natOpts = () => Object.assign({ all: '전체 국적' }, Object.fromEntries(Object.entries(UT.NATIONS).map(([k, v]) => [k, v.n])));
const lgOpts = () => Object.assign({ all: '전체 리그' }, Object.fromEntries(Object.entries(UT.LEAGUES).map(([k, v]) => [k, v.n])));
const head = (t, sub, right = '', tag = '', desc = '') => `<div class="ph"><div>${sub && sub !== t ? `<div class="ph-k">${sub}</div>` : ''}<h1>${t}</h1>${tag ? `<div class="tagl">${tag}</div>` : ''}${desc ? `<p class="desc">${desc}</p>` : ''}</div><div class="ph-r">${right}</div></div>`;

const PAGES = {
  home() {
    const C = career.data, nm = name(), rv = UT.rivals(), d = UT.divOf(rv.rp), me = career.meCard(nm);
    const objN = UT.objClaimable(), open = UT.champsOpen(), evs = UT.EVENTS.filter(e => UT.evTime(e).live);
    $('heroDiv').innerHTML = `${divBadge(d)}<div><b>디비전 ${d.name}</b><span>${d.elite ? '최고 디비전' : `${d.stage} / ${d.of} 점`} · 이번 주 ${rv.wm}경기 ${rv.ww}승</span></div>`;
    const fm = (act, attrs, title, tags, sub, lock) => `<button class="fm${lock ? ' lock' : ''}" data-act="${act}" ${attrs}><b>${title}</b>${tags.map(t => `<span class="tg2">${t}</span>`).join('')}${sub ? `<small>${sub}</small>` : ''}</button>`;
    $('homeDyn').innerHTML =
      fm('playmode', 'data-m="friendly"', '친선 경기', ['VS USER'], '랭크 없이 친구와 · 11 vs 11 / 1 vs 1') +
      fm('playmode', `data-m="champs" ${open ? '' : 'disabled'}`, '챔피언스', ['VS USER', open ? '주말 리그' : '디비전 3 필요'], '', !open) +
      fm('go', 'data-p="play" data-tab="events"', '라이브 이벤트', ['VS USER', `${evs.length}개 진행 중`], evs[0] ? `${evs[0].name} · ${tLeft(UT.evTime(evs[0]).en)} 남음` : '') +
      fm('train', '', '훈련장', ['연습'], '골키퍼 상대로 슈팅 · 감아차기 연습') +
      fm('go', 'data-p="sbc"', '스쿼드 빌딩 챌린지', ['SBC'], '') +
      fm('go', 'data-p="obj"', '도전 과제', [objN ? `보상 ${objN}` : '일일 · 시즌'], '');
    const pack = UT.myPacks()[0];
    $('homeBan').innerHTML = `
      <button class="ban b1" data-act="go" data-p="play" data-tab="events"><span class="bk2">라이브 이벤트</span><b>${esc(evs[0] ? evs[0].name : '이번 주 이벤트')}</b><small>${esc(evs[0] ? evs[0].desc : '곧 새 이벤트가 열려요')}</small>${evs[0] ? packArt(evs[0].prize.pack) : ''}</button>
      <button class="ban b2" data-act="go" data-p="store"><span class="bk2">상점</span><b>${pack ? `내 팩 ${UT.myPacks().length}개` : '프로모 팩'}</b><small>${pack ? '열어서 선수를 영입하세요' : '85~90 OVR · 35% 특급 선수'}</small>${packArt(pack || 'promo')}</button>
      <button class="ban b3" data-act="go" data-p="market"><span class="bk2">이적시장</span><b>이적시장 검색</b><small>입찰 · 즉시 구매 · 판매 (세금 5%)</small><div class="ban-c">${UT.search({ quality: 'gold' }).sort((a, b) => b.card.ovr - a.card.ovr).slice(0, 2).map(l => cardHTML(l.card, { xs: true })).join('')}</div></button>`;
    $('homeMe').innerHTML = `<span class="pos">${me.pos}</span><span class="mo">${me.ovr}</span>${C.level ? `<span class="lv">+${C.level}</span>` : ''}<b>${esc(smName(nm))}</b>`;
  },

  play() {
    if (S.play.ev) return eventDetail(UT.EVENTS.find(e => e.id === S.play.ev));
    const t = S.play.tab, live = O.live && O.live();
    let body = '';
    if (t === 'foryou') {
      const cont = [];
      if (live) cont.push(`<button class="mt t-resume2" data-act="resume"><div class="mt-art"></div><span class="chip-s live">LIVE</span><div class="mt-b"><h3>경기 계속하기</h3><p>진행 중인 경기로 돌아가기</p></div></button>`);
      const last = UT.lastMode();
      if (last && last.startsWith('ev:')) { const e = UT.EVENTS.find(x => 'ev:' + x.id === last); if (e && !UT.evTime(e).ended) cont.push(evTile(e)); } else if (last) cont.push(modeTile(last));
      if (!cont.length) cont.push(modeTile('rivals'));
      const now = UT.EVENTS.filter(e => UT.evTime(e).live), up = UT.EVENTS.filter(e => UT.evTime(e).upcoming);
      body = row('이어하기', 'CONTINUE PLAYING', cont.concat(['duel', 'season', 'cup'].map(modeTile))) + row('새로 열림 · 진행 중', 'NEW', now.map(evTile), '지금 열린 이벤트가 없어요') + row('곧 시작', 'UPCOMING', up.map(evTile), '이번 주 남은 이벤트가 없어요');
    } else if (t === 'online') {
      return modeScreen(S.play.mode);
    } else {
      body = row('라이브 이벤트', 'LIVE EVENTS', UT.EVENTS.map(evTile));
    }
    const H = t === 'foryou' ? head('추천', '플레이', '', '나를 위한 새 이벤트 · 이어하기 · 곧 시작', '최근에 한 모드와 지금 열린 라이브 이벤트를 한눈에 보고 바로 들어가세요.') : head('라이브 이벤트', '플레이', '', '기간 한정 · 참가 조건 · 승리 보상', '이벤트마다 스쿼드 조건이 달라요. 조건을 맞추고 이겨서 보상을 받으세요.');
    return H + `<div class="pm"><div class="pm-main">${body}</div><aside class="pm-side">${objSide()}</aside></div>`;
  },

  squad() {
    const nm = name(), sq = career.squadCards(nm), ch = career.chem(nm), st = S.squad, C = career.data;
    const FF = FORMS[C.form], FP = FORM_POS[C.form] || SLOT_POS;
    const XY = FF ? FF.map(([fx, fz]) => [50 - fz * 1.67, 15 + (-4 - fx) / 46 * 73]) : [[50, 88], [85, 68], [62, 72], [38, 72], [15, 68], [72, 46], [50, 54], [28, 46], [82, 22], [50, 15], [18, 22]];
    const un = (c) => { const u = c && c.id ? career.unavail(c.id) : ''; return u === 'inj' ? '<em class="unv">부상</em>' : u === 'ban' ? '<em class="unv">정지</em>' : ''; };
    let bench = career.bench();
    if (st.sel >= 0) { const g = SLOT_POS[st.sel]; bench = bench.sort((a, b) => ((posGroup(b.pos) === posGroup(g)) - (posGroup(a.pos) === posGroup(g))) || b.ovr - a.ovr); }
    if (st.f !== 'all') bench = bench.filter(c => st.f === 'GK' ? c.pos === 'GK' : posGroup(c.pos) === st.f);
    const cur = sq[st.sel >= 0 ? st.sel : (st.view ?? ME_SLOT)] || sq[ME_SLOT];
    const val = sq.filter(c => !c.me).reduce((a, c) => a + UT.marketValue(c), 0);
    const SK = [['pac', '스피드'], ['sho', '슛'], ['pas', '패스'], ['dri', '드리블'], ['def', '수비'], ['phy', '피지컬']];
    const pay = (c) => Math.max(4, Math.round((c.ovr - 45) / 2)), payT = sq.reduce((a, c) => a + pay(c), 0);
    const scol = (v) => v >= 88 ? '#3ee07a' : v >= 80 ? '#f2d24b' : v >= 70 ? '#f29a4a' : '#a98cff';
    const row = (c, i, slot) => `<div class="sqr${slot === st.sel ? ' sel' : ''}" data-act="${slot >= 0 ? 'slot' : 'bench'}" ${slot >= 0 ? `data-i="${slot}"` : `data-id="${c.id}"`}>${posCell(slot >= 0 ? FP[slot] : c.pos)}<span class="nm">${tierChip(c)}<b>${esc(smName(c.name))}</b>${un(c)}</span><span>${slot >= 0 ? chemDia(ch.per[slot]) : ''}</span><span class="py">${pay(c)}</span><span class="ovc">${c.ovr}</span><span>${c.me && C.level ? `<i class="enhc">${C.level}</i>` : '<i class="enhc e0">1</i>'}</span></div>`;
    return `<div class="sqm">
      <div class="sqm-l">
        <div class="sqm-top">
          <div class="g"><small>스쿼드</small><div class="abc"><button class="on">A</button><button disabled>B</button><button disabled>C</button></div></div>
          <div class="g"><small>클럽</small><div class="dd"><img src="${myLogo()}" alt="">${esc(dispClub(C.club.name, name()))}</div></div>
          <div class="g r"><small>클럽 선수 가치</small><b>${fmt(val)}</b></div>
          <div class="g r"><small>총 급여</small><b>${payT}<em class="cap"> / 250</em></b></div>
          <div class="g r"><small>팀 OVR</small><b>${career.teamOvr(nm)}</b></div>
        </div>
        <div class="pitch2"><div class="pf"></div>${sq.map((c, i) => `<div class="slot2${i === st.sel ? ' sel' : ''}${i === ME_SLOT ? ' me' : ''}" data-act="slot" data-i="${i}" style="left:${(50 + (XY[i][0] - 50) * (0.62 + 0.3 * XY[i][1] / 100)).toFixed(1)}%;top:${(29 + (XY[i][1] - 15) / 73 * 57).toFixed(1)}%">${cardHTML(c, { xs: true })}<div class="sl-b"><span class="sp${ch.inPos[i] ? '' : ' off'}">${SLOT_POS[i]}</span>${chemDia(ch.per[i])}</div><div class="sl-n">${esc(smName(c.name))}</div></div>`).join('')}
          <button class="btn sqauto" data-act="autobuild">${IC.refresh}자동 편성</button></div>
        <div class="sqm-bot">
          <div class="mg"><img src="${myLogo()}" alt=""><div><small>감독</small><b>${esc(smName(nm))}</b></div></div>
          <div class="tc"><small>팀컬러</small><div><span>${IC.club}<b>${ch.total}</b></span><span>${IC.squad}<b>${ch.inPos.filter(Boolean).length}</b></span><span>${IC.star}<b>${sq.filter(c => c.special).length}</b></span></div></div>
          <div class="fmn fmb"><button data-act="form"><small>포메이션</small><b>${esc(C.form)}</b></button><button data-act="tacA"><small>공격 성향</small><b>${['수비적', '균형', '공격적'][C.tac.att + 1]}</b></button><button data-act="tacP"><small>압박</small><b>${['물러서기', '보통', '강한 압박'][C.tac.press + 1]}</b></button></div>
        </div>
      </div>
      <aside class="sqm-r">
        <div class="pd">
          <div class="pd-h">${tierChip(cur)}<b>${esc(smName(cur.name))}</b></div>
          <div class="pd-o"><span class="ps">${esc(cur.pos)}</span><b>${cur.ovr}</b></div>
          <div class="pd-m">${esc(metaLine(cur))}</div>
          <div class="pd-c">${cardHTML(cur, { xs: true })}</div>
          <div class="pd-s">${SK.map(([k, t]) => `<div><small>${t}</small><b style="color:${scol(cur.stats[k])}">${cur.stats[k]}</b></div>`).join('')}</div>
        </div>
        <div class="sqt">
          <div class="sqh"><span>포지션</span><span>선수명</span><span>케미</span><span>급여</span><span>능력치</span><span>강화</span></div>
          <div class="sqb">${sq.map((c, i) => row(c, i, i)).join('')}
            <div class="sqsep">교체 · 클럽 선수 ${bench.length}명${st.sel >= 0 ? ` <em>· ${SLOT_POS[st.sel]} 자리에 넣을 선수를 누르세요</em>` : ''}</div>
            ${bench.length ? bench.map(c => row(c, -1, -1)).join('') : '<div class="sqe">남는 선수가 없어요 · 상점이나 이적시장에서 영입하세요</div>'}
          </div>
        </div>
      </aside></div>`;
  },

  market() {
    const m = S.market;
    if (m.sub === 'search') return marketSearch();
    if (m.sub === 'tl') return marketTL();
    if (m.sub === 'wl') return marketWL();
    const tl = UT.transferList(), wl = UT.watchList();
    const act = tl.filter(l => l.status === 'active').length, sold = tl.filter(l => l.status === 'sold').length, exp = tl.filter(l => l.status === 'expired').length;
    const top = wl.filter(w => w.status === 'top').length, ob = wl.filter(w => w.status === 'outbid').length, won = wl.filter(w => w.status === 'won').length;
    return head('이적시장', '이적시장', '', '커뮤니티 이적시장 · 입찰 · 즉시 구매', '다른 유저와 선수를 사고팔아 클럽을 키우세요. 내 선수를 올려 코인을 벌 수 있어요 (판매 세금 5%).') + `<div class="mk-grid">
      <button class="tl t-search" data-act="msub" data-s="search"><span class="tg">${IC.search}TRANSFER MARKET</span><div class="tl-ic">${ICO.search}</div><div class="tl-b"><h3>이적시장 검색</h3><p>원하는 선수를 찾아 입찰하거나 즉시 구매</p></div></button>
      <button class="tl" data-act="msub" data-s="tl"><span class="tg">${IC.tag}TRANSFER LIST</span><div class="kv"><div><small>판매 중</small><b>${act}</b></div><div><small>판매 완료</small><b class="acc">${sold}</b></div><div><small>유찰</small><b>${exp}</b></div></div><div class="tl-b"><h3>판매 목록</h3><p>내 선수를 올려서 코인 벌기 (세금 5%)</p></div>${sold ? `<span class="nb">${sold}</span>` : ''}</button>
      <button class="tl" data-act="msub" data-s="wl"><span class="tg">${IC.eye}TRANSFER TARGETS</span><div class="kv"><div><small>최고 입찰</small><b>${top}</b></div><div><small>밀림</small><b style="color:#ff6b6b">${ob}</b></div><div><small>낙찰</small><b class="acc">${won}</b></div></div><div class="tl-b"><h3>관심 목록</h3><p>입찰한 선수 · 관심 선수</p></div>${ob ? `<span class="nb red">${ob}</span>` : ''}</button>
      <div class="panel feed"><h4>최근 거래</h4>${UT.activity().slice(0, 8).map(a => `<div class="fd ${a.kind}"><span>${esc(a.msg)}</span><small>${new Date(a.t).toLocaleTimeString().slice(0, -3)}</small></div>`).join('') || '<div class="empty">아직 거래가 없어요</div>'}</div>
    </div>`;
  },

  store() {
    const t = S.store.tab, mp = UT.myPacks(), C = career.data;
    const tabs = '';
    if (t === 'mine') return head('내 팩', '상점', '', '보유한 팩', '가지고 있는 팩을 열어 선수를 받으세요.') + tabs + `<div class="pk-grid">${mp.length ? mp.map((id, i) => `<div class="pkc">${packArt(id, true)}<h4>${esc(UT.PACK_NAME[id])}</h4><button class="btn acc" data-act="openmine" data-i="${i}">열기</button></div>`).join('') : '<div class="empty wide">갖고 있는 팩이 없어요. 목표 · SBC · 주간 보상으로 받을 수 있어요.</div>'}</div>`;
    return head('상점', '상점', '', '팩 · 선수 · 보상', '코인으로 팩을 사서 새 선수를 영입하세요.') + tabs + `<div class="pk-grid">${career.packs.map(p => `<div class="pkc">${packArt(p.id, true)}<h4>${esc(p.name)}</h4><p>선수 ${p.n}명 · OVR ${p.lo}~${p.hi}${p.rare ? `<br>${Math.round(p.rare * 100)}% 확률로 특급 선수` : ''}</p><button class="btn acc" data-act="buypack" data-id="${p.id}" ${C.coins < p.price ? 'disabled' : ''}>${coinI}${fmt(p.price)}</button></div>`).join('')}</div>`;
  },

  sbc() {
    const s = S.sbc;
    if (s.open) return sbcDetail(UT.SBCS.find(x => x.id === s.open));
    const cats = ['전체', '업그레이드', '선수', '도전'];
    const list = UT.SBCS.filter(x => s.cat === '전체' || x.cat === s.cat);
    void cats; return head('스쿼드 빌딩 챌린지', 'SBC', '', '선수를 모아 제출 · 팩과 특급 선수 보상', '조건에 맞게 선수를 모아 제출하면 보상을 받아요. 제출한 선수는 사라져요.') + `
      <div class="sbc-grid">${list.map(x => { const av = UT.sbcAvailable(x), n = UT.sbcDone(x); return `<button class="tl sbct a-${x.art}${av ? '' : ' done'}" data-act="sbcopen" data-id="${x.id}" ${av ? '' : 'disabled'}>${av ? `<div class="sbc-ic">${sbcIcon(x)}</div>` : ''}<span class="tg">${esc(x.cat)}${x.rep ? ' · 반복 가능' : x.dailyRep ? ' · 매일' : ''}</span>${!av ? `<span class="okb">${ICO.check} 완료</span>` : n ? `<span class="okb dim">${n}회 완료</span>` : ''}<div class="tl-b"><h3>${esc(x.name)}</h3><p>${esc(x.desc)}</p><div class="rw">${x.reward.pack ? packArt(x.reward.pack) : ''}<span>${esc(UT.rewardText(x.reward))}</span></div><small class="mut">선수 ${x.n}명 · 평균 ${x.req.avg}+</small></div></button>`; }).join('')}</div>`;
  },

  obj() {
    const t = S.obj.tab;
    const tabs = '';
    if (t === 'season') {
      const lv = UT.seasonLv(), xp = career.data.ut.xp, cl = career.data.ut.lvClaimed;
      return head('목표', '목표', '', '일일 · 마일스톤 · 시즌 진행', '목표를 달성하고 코인, 팩, 시즌 XP를 받으세요.') + tabs + `<div class="panel ss-h"><div class="ss-lv"><small>시즌 레벨</small><b>${lv}</b></div><div style="flex:1">${bar(lv >= UT.MAX_SLV ? 1 : xp % UT.XP_LV, lv >= UT.MAX_SLV ? 1 : UT.XP_LV, 'acc big')}<span class="mut">${lv >= UT.MAX_SLV ? '최고 레벨 달성!' : `${xp % UT.XP_LV} / ${UT.XP_LV} XP · 경기(승 300 · 무 150 · 패 100 · 골 50)와 목표로 XP를 얻어요`}</span></div>${UT.seasonClaimable().length ? `<button class="btn acc" data-act="claimall">전부 받기 (${UT.seasonClaimable().length})</button>` : ''}</div>
        <div class="ss-track">${Array.from({ length: UT.MAX_SLV - 1 }, (_, i) => i + 2).map(l => { const r = UT.seasonReward(l), got = cl[l], can = l <= lv && !got; return `<div class="ssi${got ? ' got' : can ? ' can' : l > lv ? ' lock' : ''}"><span class="n">${l}</span>${r.pack ? packArt(r.pack) : `<div class="cw">${coinI}<b>${fmt(r.coins)}</b></div>`}<small>${esc(UT.rewardText(r))}</small>${can ? `<button class="btn acc sm" data-act="claimlv" data-l="${l}">받기</button>` : got ? `<span class="okb">${ICO.check}</span>` : ''}</div>`; }).join('')}</div>`;
    }
    const list = UT.OBJECTIVES[t];
    return head('목표', '목표', '', '일일 · 마일스톤 · 시즌 진행', '목표를 달성하고 코인, 팩, 시즌 XP를 받으세요.') + tabs + `<div class="ob-list">${t === 'daily' ? '<p class="mut">매일 자정에 새로 바뀌어요</p>' : ''}${list.map(o => { const s = UT.objState(o, t); return `<div class="obi${s.claimed ? ' got' : s.done ? ' can' : ''}"><div class="ob-t"><b>${esc(o.name)}</b><span class="rw">${o.reward.pack ? packArt(o.reward.pack) : ''}${esc(UT.rewardText(o.reward))}</span></div><div class="ob-p">${bar(s.v, o.goal, 'acc')}<span>${o.show ? esc(o.show()) : `${s.v}/${o.goal}`}</span></div>${s.claimed ? `<span class="okb">${ICO.check} 받음</span>` : `<button class="btn acc sm" data-act="claimobj" data-g="${t}" data-id="${o.id}" ${s.done ? '' : 'disabled'}>받기</button>`}</div>`; }).join('')}</div>`;
  },

  club() {
    const C = career.data, st = S.club, sqSet = new Set(C.squad);
    $('sqLogo').src = myLogo(); if (document.activeElement !== $('clubNameIn')) $('clubNameIn').value = C.club.name; if (document.activeElement !== $('clubCodeIn')) $('clubCodeIn').value = C.club.code;
    $('clubRec').innerHTML = `<div><small>경기</small><b>${C.matches}</b></div><div><small>승리</small><b>${C.wins}</b></div><div><small>골</small><b>${C.goals}</b></div><div><small>승률</small><b>${C.matches ? Math.round(C.wins / C.matches * 100) : 0}%</b></div><div><small>선수</small><b>${C.cards.length + 1}</b></div><div><small>구단 가치</small><b>${UT.fmtValue(UT.clubValue())}</b></div><div><small>최고 디비전</small><b>${UT.divOf(career.data.ut.rv.best).name}</b></div>`;
    let cards = [...C.cards];
    if (st.pos !== 'all') cards = cards.filter(c => st.pos === 'GK' ? c.pos === 'GK' : posGroup(c.pos) === st.pos);
    if (st.q !== 'all') cards = cards.filter(c => { const t = tierOf(c.ovr, c.special); return st.q === 'special' ? t === 'icon' : st.q === 'gold' ? t === 'gold' || t === 'totw' : t === st.q; });
    cards.sort(st.sort === 'ovr' ? (a, b) => b.ovr - a.ovr : st.sort === 'low' ? (a, b) => a.ovr - b.ovr : (a, b) => (a.name > b.name ? 1 : -1));
    const s = st.sel && career.card(st.sel);
    $('clubBody').innerHTML = `<div class="cl-f">${sel('cpos', st.pos, POSF)}${sel('cq', st.q, UT.QUALITY)}${sel('csort', st.sort, { ovr: 'OVR 높은 순', low: 'OVR 낮은 순', name: '이름 순' })}<span class="mut">${cards.length}명</span></div>
      <div class="cl-body"><div class="cl-grid">${cards.map(c => `<div class="cli${st.sel === c.id ? ' sel' : ''}" data-act="clsel" data-id="${c.id}">${cardHTML(c, { small: true })}${sqSet.has(c.id) ? '<span class="insq">스쿼드</span>' : ''}</div>`).join('') || '<div class="empty">선수가 없어요</div>'}</div>
      <aside class="panel cl-d">${s ? `${cardHTML(s)}<h4>${esc(smName(s.name))}</h4><p class="mut">${esc(metaLine(s))}</p><div class="kv sm"><div><small>시세</small><b>${fmt(UT.marketValue(s))}</b></div><div><small>빠른 판매</small><b>${fmt(career.sellValue(s))}</b></div></div>
        ${sqSet.has(s.id) ? '<p class="mut sm">스쿼드에 있는 선수는 팔 수 없어요</p>' : `<button class="btn acc" data-act="tolist" data-id="${s.id}">이적시장에 올리기</button><button class="btn" data-act="qsell" data-id="${s.id}">빠른 판매 ${coinI}${fmt(career.sellValue(s))}</button>`}` : '<div class="empty">선수를 누르면 자세히 볼 수 있어요</div>'}</aside></div>`;
    return null;
  },
  player() { return null; },
  celeb() {
    const cur = CELEBS.some(c => c.id === career.data.celeb && celebOwned(c)) ? career.data.celeb : 'auto', sel = CELEBS.find(c => c.id === (S.cbPrev || cur)) || CELEBS[0], own = celebOwned(sel), coins = career.data.coins;
    return `<div class="cb">
      <section class="cb-list">${CELEBS.map(c => { const o = celebOwned(c); return `<button class="cb-it${c.id === cur ? ' on' : ''}${o ? '' : ' lk'}${c.id === sel.id && c.id !== cur ? ' pv' : ''}" data-act="celeb" data-id="${c.id}"><i>${celebImg(c)}</i><div><b>${c.name}</b><small>${c.sub}</small></div>${c.id === cur ? '<em>사용 중</em>' : o ? '' : `<em class="pr"><span class="ci"></span>${fmt(c.price)}</em>`}</button>`; }).join('')}</section>
      <aside class="cb-prev"><div class="cb-stage"><i class="cb-big">${celebImg(sel)}</i><div class="cb-glow"></div></div><h3>${sel.name}</h3><p>${sel.desc}</p>
        ${own ? (sel.id === cur ? '<div class="cb-buy"><button class="btn" disabled>사용 중</button></div>' : `<div class="cb-buy"><button class="btn acc" data-act="celebUse" data-id="${sel.id}">사용하기</button></div>`) : `<div class="cb-buy"><div class="cb-price"><small>가격</small><b><i class="ci"></i>${fmt(sel.price)}</b><span>보유 ${fmt(coins)}</span></div><button class="btn acc" data-act="celebBuy" data-id="${sel.id}" ${coins < sel.price ? 'disabled' : ''}>${coins < sel.price ? `코인 ${fmt(sel.price - coins)} 부족` : '구매하고 사용하기'}</button></div>`}
        <div class="cb-kv"><div><small>언제</small><b>내가 골을 넣었을 때</b></div><div><small>시점</small><b>3인칭(V)에서 잘 보여요</b></div></div>
        <p class="mut">골을 넣고 멈추면 고른 세리머니가 나와요. 달리면 멈춰요.</p></aside></div>`;
  },
  team() {
    const C = career.data, nm = name(), rec = `<div><small>경기</small><b>${C.matches}</b></div><div><small>승리</small><b>${C.wins}</b></div><div><small>골</small><b>${C.goals}</b></div><div><small>승률</small><b>${C.matches ? Math.round(C.wins / C.matches * 100) : 0}%</b></div>`;
    $('sqLogo').src = myLogo(); $('tmName').textContent = dispClub(C.club.name, name()); $('tmSub').textContent = `${C.club.code || 'MYC'} · 감독 ${smName(nm)} · 팀 OVR ${career.teamOvr(nm)}`;
    for (const [id, v] of [['clubNameIn', C.club.name], ['clubCodeIn', C.club.code], ['tmMgr', nm]]) if (document.activeElement !== $(id)) $(id).value = v || '';
    $('tmRec').innerHTML = rec;
    $('tmRec2').innerHTML = rec + `<div><small>선수</small><b>${C.cards.length + 1}</b></div><div><small>구단 가치</small><b>${UT.fmtValue(UT.clubValue())}</b></div><div><small>최고 디비전</small><b>${UT.divOf(C.ut.rv.best).name}</b></div><div><small>시즌 레벨</small><b>${UT.seasonLv()}</b></div>`;
    const PAL = ['#c8102e', '#e35205', '#f2b53a', '#d4ff00', '#2fd36b', '#00843d', '#00a3e0', '#0b4ea2', '#1d2a5c', '#6a1b9a', '#111111', '#ffffff'];
    const sw = (k, cur) => PAL.map(c => `<button class="${c === cur ? 'on' : ''}" data-act="tcol" data-k="${k}" data-c="${c}" style="--c:${c}" aria-label="${c}"></button>`).join('');
    $('tmC1').innerHTML = sw('c1', C.club.c1 || '#c8102e'); $('tmC2').innerHTML = sw('c2', C.club.c2 || '#d4ff00'); tfSync();
    return null;
  },
  settings() { return null; },
};

const row = (t, k, tiles, empty) => `<section class="prow"><div class="prow-h"><span class="ph-k">${k}</span><h2>${t}</h2></div><div class="prow-t">${tiles.length ? tiles.join('') : `<div class="empty">${empty || ''}</div>`}</div></section>`;
const rstrip = (r, label) => `<div class="rstrip">${r.pack ? packArt(r.pack) : `<i class="ci"></i>`}<div><small>${label}</small><b>${esc(UT.rewardText(r))}</b></div></div>`;
function modeTile(m) {
  const rv = UT.rivals(), d = UT.divOf(rv.rp);
  if (m === 'rivals') return `<button class="mt a-gold" data-act="playmode" data-m="rivals"><div class="mt-art"><img src="${ART('gold')}" alt=""></div><span class="chip-s">랭크</span><div class="mt-b">${divBadge(d)}<h3>디비전 라이벌스</h3><p>디비전 ${d.name}${d.elite ? '' : ` · ${d.stage}/${d.of}점`} · 이번 주 ${rv.wm}경기</p><div class="pips">${Array.from({ length: d.of / 3 }, (_, i) => `<i class="${d.stage >= (i + 1) * 3 ? 'on' : ''}"></i>`).join('')}</div></div>${rstrip(UT.weeklyReward(d.div), '주간 보상 (3경기)')}</button>`;
  if (m === 'champs') { const open = UT.champsOpen(); return `<button class="mt a-toty${open ? '' : ' lock'}" data-act="playmode" data-m="champs" ${open ? '' : 'disabled'}><div class="mt-art"><img src="${ART('toty')}" alt=""></div><span class="chip-s">${open ? '참가 가능' : '디비전 3 필요'}</span><div class="mt-b"><h3>챔피언스</h3><p>${open ? '최상위 유저들의 주말 리그' : '라이벌스에서 디비전 3에 오르면 열려요'}</p></div>${rstrip({ coins: 2500, xp: 200 }, '승리할 때마다')}</button>`; }
  if (m === 'duel' || m === 'season' || m === 'cup') { const X = { duel: ['a-gold', 'gold', 'AI', 'AI 1대1', '공격수 vs 공격수 · 개인기·슈팅 연습', 'duel1'], season: ['a-totw', 'totw', '리그', '시즌 리그', '8팀 리그 · 우승 20,000 코인', 'season'], cup: ['a-toty', 'toty', '토너먼트', '컵 대회', '8강 녹아웃 · 우승 15,000 코인', 'cup'] }[m];
    return `<button class="mt ${X[0]}" data-act="playmode" data-m="${X[5]}"><div class="mt-art"><img src="${ART(X[1])}" alt=""></div><span class="chip-s">${X[2]}</span><div class="mt-b"><h3>${X[3]}</h3><p>${X[4]}</p></div></button>`; }
  return `<button class="mt a-special" data-act="playmode" data-m="friendly"><div class="mt-art"><img src="${ART('totw')}" alt=""></div><span class="chip-s">캐주얼</span><div class="mt-b"><h3>온라인 친선전</h3><p>랭크 포인트 없이 친구와 · 11 vs 11 / 1 vs 1</p></div>${rstrip({ xp: 100 }, '경기마다 시즌 XP')}</button>`;
}
function evTile(e) {
  const tm = UT.evTime(e), p = UT.evProgress(e), ok = UT.evCheck(e).every(r => r.ok);
  const chip = tm.upcoming ? `<span class="chip-s">${IC.lock}${tLeft(tm.st)} 후 시작</span>` : tm.ended ? '<span class="chip-s">종료</span>' : `<span class="chip-s ${tm.isNew ? 'new' : ''}">${tm.isNew ? 'NEW · ' : IC.timer}${timeEl(tm.en)} 남음</span>`;
  return `<button class="mt a-${e.art}${tm.upcoming || tm.ended ? ' lock' : ''}" data-act="evopen" data-id="${e.id}"><div class="mt-art"><img src="${ART(e.art)}" alt=""></div>${chip}<div class="mt-b"><h3>${esc(e.name)}</h3><p>${esc(e.desc)}</p>
    <div class="req2 ${ok ? 'ok' : ''}"><i>${ok ? ICO.check : ICO.x}</i>${esc(e.reqTxt)}</div><div class="pips">${Array.from({ length: e.goal }, (_, i) => `<i class="${p.w > i ? 'on' : ''}"></i>`).join('')}</div><small class="mut">${p.w}/${e.goal}승${p.claimed ? ' · 보상 받음' : ''}</small></div>${rstrip(e.prize, `${e.goal}승 보상 · 승리마다 ${fmt(e.win.coins)}코인`)}</button>`;
}
function weeklyPanel() {
  const rv = UT.rivals(), d = UT.divOf(rv.rp), wr = UT.weeklyReward(d.div);
  return `<div class="panel wk2"><div><h4>라이벌스 주간 보상</h4><p class="mut">이번 주 라이벌스 ${Math.min(3, rv.wm)}/3 경기</p>${bar(Math.min(3, rv.wm), 3, 'acc')}</div><div class="wk-r">${packArt(wr.pack)}<div><b>${fmt(wr.coins)} 코인</b><span>+ ${esc(UT.PACK_NAME[wr.pack])}</span><small class="mut">디비전 ${d.name} 기준</small></div></div><button class="btn acc" data-act="weekly" ${UT.weeklyReady() ? '' : 'disabled'}>${rv.claimed === rv.week ? '이번 주 보상 받음' : '주간 보상 받기'}</button></div>`;
}
function objSide() {
  const lv = UT.seasonLv(), xp = career.data.ut.xp;
  const ob = UT.OBJECTIVES.daily.map(o => { const st = UT.objState(o, 'daily'); return `<div class="so${st.done ? ' done' : ''}"><div><b>${esc(o.name)}</b><small>${esc(UT.rewardText(o.reward))}</small></div>${st.claimed ? `<span class="okb">${ICO.check}</span>` : st.done ? `<button class="btn acc sm" data-act="claimobj" data-g="daily" data-id="${o.id}">받기</button>` : `<span class="so-v">${st.v}/${o.goal}</span>`}</div>`; }).join('');
  return `<div class="panel side"><h4>추천 목표</h4>${ob}<button class="btn ghost sm" data-act="go" data-p="obj">목표 전체 보기 ${ICO.chev}</button></div>
    <div class="panel side"><h4>시즌 진행</h4><div class="sl"><b>${lv}</b><div>${bar(lv >= UT.MAX_SLV ? 1 : xp % UT.XP_LV, lv >= UT.MAX_SLV ? 1 : UT.XP_LV, 'acc')}<small class="mut">${lv >= UT.MAX_SLV ? '최고 레벨' : `${xp % UT.XP_LV}/${UT.XP_LV} XP`}</small></div></div></div>`;
}
function eventDetail(e) {
  const tm = UT.evTime(e), p = UT.evProgress(e), chk = UT.evCheck(e), ok = chk.every(r => r.ok), nm = name();
  const sq = career.squadCards(nm), r = e.req;
  const bad = (c) => !c.me && ((r.minEach && c.ovr < r.minEach));
  return head(esc(e.name), `<button class="bk" data-act="evback">${ICO.back} 라이브 이벤트</button>`, tm.live ? `<span class="chip-s ${tm.isNew ? 'new' : ''}" style="position:static">${timeEl(tm.en)} 남음</span>` : `<span class="chip-s" style="position:static">${tm.upcoming ? tLeft(tm.st) + ' 후 시작' : '종료'}</span>`) + `
  <div class="evd">
    <aside class="panel"><h4>이벤트 정보</h4><p>${esc(e.desc)}</p><h4 style="margin-top:14px">참가 조건</h4>${chk.map(x => `<div class="req${x.ok ? ' ok' : ''}"><i>${x.ok ? ICO.check : ''}</i><span>${esc(x.txt)}</span><b>${x.v}</b></div>`).join('')}
      <h4 style="margin-top:14px">진행</h4><div class="pips big">${Array.from({ length: e.goal }, (_, i) => `<i class="${p.w > i ? 'on' : ''}"></i>`).join('')}</div><p class="mut sm">${p.m}경기 · ${p.w}승 / 목표 ${e.goal}승</p></aside>
    <div class="evd-c panel"><h4>내 스쿼드 <small class="mut">${ok ? '조건 충족' : '조건에 안 맞아요 — 스쿼드를 바꿔 주세요'}</small></h4>
      <div class="evd-sq">${sq.map(c => `<div class="evs${bad(c) ? ' bad' : ''}">${cardHTML(c, { xs: true })}</div>`).join('')}</div>
      <div class="row"><button class="btn" data-act="go" data-p="squad">스쿼드 바꾸기</button><button class="btn acc big" data-act="playmode" data-m="ev:${e.id}" ${tm.live && ok ? '' : 'disabled'}>${tm.live ? IC.play + '플레이' : tm.upcoming ? IC.lock + '아직 안 열렸어요' : '종료된 이벤트'}</button></div></div>
    <aside class="panel"><h4>보상</h4>${rstrip(e.win, '승리할 때마다')}<div class="rw big">${packArt(e.prize.pack, true)}<span>${e.goal}승 달성 보상<br><b>${esc(UT.rewardText(e.prize))}</b></span></div>
      <button class="btn acc" data-act="evclaim" data-id="${e.id}" ${p.w >= e.goal && !p.claimed ? '' : 'disabled'}>${p.claimed ? '보상 받음' : '보상 받기'}</button></aside>
  </div>`;
}

const MODES = {
  rivals: { name: '디비전 라이벌스', tag: '랭크 · 온라인 · 친구와 대결', desc: '라이벌스 경기로 포인트를 모아 디비전을 올리고 주간 보상을 받으세요. 디비전이 높을수록 보상이 커지고, 디비전 3부터 챔피언스에 참가할 수 있어요.', g: 'radial-gradient(80% 120% at 90% 10%,rgba(230,140,40,.75),transparent 60%),linear-gradient(135deg,#3a2414,#120c08)' },
  champs: { name: '챔피언스', tag: '최상위 · 주말 리그 · 디비전 3 이상', desc: '라이벌스 상위 유저만 들어올 수 있는 주말 리그. 이길 때마다 큰 보상을 받아요.', g: 'radial-gradient(80% 120% at 90% 10%,rgba(80,120,255,.8),transparent 60%),linear-gradient(135deg,#141c3c,#080a16)' },
  duel: { name: 'AI 1대1', tag: '공격수 vs 공격수 · 골키퍼 1명씩', desc: '넓은 경기장에서 AI 공격수와 1대1로 붙어요. 개인기와 슈팅 연습에 딱 좋아요. 난이도를 골라 시작하세요.', g: 'radial-gradient(80% 120% at 90% 10%,rgba(90,200,250,.75),transparent 60%),linear-gradient(135deg,#071a2a,#04080c)' },
  season: { name: '시즌 리그', tag: 'AI 클럽 8팀 · 7라운드 리그', desc: '내 클럽으로 AI 클럽들과 리그를 치러요. 승 3점 · 무 1점, 최종 순위에 따라 코인 보상을 받아요. 경고 누적 · 부상 선수는 다음 경기에 못 나와요.', g: 'radial-gradient(80% 120% at 90% 10%,rgba(255,170,60,.75),transparent 60%),linear-gradient(135deg,#2a1a08,#0c0805)' },
  cup: { name: '컵 대회', tag: '8강 토너먼트 · 연장 · 승부차기', desc: '지면 바로 탈락! 비기면 연장전과 승부차기로 승자를 가려요. 우승하면 15,000 코인.', g: 'radial-gradient(80% 120% at 90% 10%,rgba(230,60,90,.75),transparent 60%),linear-gradient(135deg,#2a0812,#0c0508)' },
  friendly: { name: '온라인 친선전', tag: '캐주얼 · 랭크 없음 · 11 vs 11 / 1 vs 1', desc: '랭크 포인트 걱정 없이 친구와 자유롭게. 방을 만들거나 친구 방에 들어가 바로 대결하세요.', g: 'radial-gradient(80% 120% at 90% 10%,rgba(60,220,170,.7),transparent 60%),linear-gradient(135deg,#0e2e2a,#06100e)' },
};
function divTrack(rp) {
  const cur = UT.divOf(rp), all = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0], ci = all.indexOf(cur.div);
  const a = Math.max(0, Math.min(all.length - 7, ci - 3)), win = all.slice(a, a + 7);
  return `<div class="dtrack">${win.map(d => { const c = d === cur.div, done = d > cur.div; return `<div class="dn${c ? ' cur' : done ? ' done' : ''}${d === 0 ? ' big' : ''}">${c ? '<span class="mk" style="left:50%;top:-14px"></span>' : ''}${d === 0 ? '★' : d}</div>`; }).join('')}</div>`;
}
function objCard() {
  const list = [...UT.OBJECTIVES.daily.map(o => [o, 'daily']), ...UT.OBJECTIVES.mile.map(o => [o, 'mile'])].filter(([o, g]) => !UT.objState(o, g).claimed);
  if (!list.length) return `<div class="panel objc"><h4>목표</h4><p class="sub">받을 보상을 모두 받았어요</p></div>`;
  const i = S.play.oi % list.length, [o, g] = list[i], st = UT.objState(o, g);
  return `<div class="panel objc"><h4>목표</h4><div class="sub">${g === 'daily' ? '일일 목표' : '마일스톤'}</div>${o.reward.pack ? packArt(o.reward.pack, true) : `<div style="height:110px;display:grid;place-items:center"><i class="ci" style="width:64px;height:64px"></i></div>`}
    <div>${esc(UT.rewardText(o.reward))}</div><div class="gl">${esc(o.name)}</div><div class="pv">${o.show ? esc(o.show()) : `${st.v} / ${o.goal}`}</div>
    ${st.done ? `<button class="btn acc sm" data-act="claimobj" data-g="${g}" data-id="${o.id}">보상 받기</button>` : ''}
    <div class="ft"><button class="btn ghost sm" data-act="go" data-p="obj">보기</button><div class="dots"><button data-act="objcyc" data-d="-1">‹</button>${list.slice(0, 8).map((_, k) => `<i class="${k === i % 8 ? 'on' : ''}"></i>`).join('')}<button data-act="objcyc" data-d="1">›</button></div></div></div>`;
}
function modeScreen(m) {
  const M = MODES[m], rv = UT.rivals(), d = UT.divOf(rv.rp), wr = UT.weeklyReward(d.div), open = UT.champsOpen();
  let stats = '', mid = '', btn = '';
  if (m === 'rivals') {
    stats = `<div class="ms-st"><div>${divBadge(d)}</div><div><small>현재 디비전</small><b>디비전 ${d.name}</b></div><div><small>포인트</small><b>${d.elite ? '-' : `${d.stage} / ${d.of}`}</b></div><div><small>보상까지</small><b>${IC.timer}${tLeft((UT.weekNo() * 7 + 4) * 864e5)}</b></div></div>`;
    mid = divTrack(rv.rp) + `<div class="panel wkp">${packArt(wr.pack)}<div><b>주간 보상</b><div class="pts"><i class="ci"></i>${Math.min(3, rv.wm)}/3 경기</div><p>${fmt(wr.coins)} 코인 + ${esc(UT.PACK_NAME[wr.pack])} · 디비전 ${d.name} 기준</p>${UT.weeklyReady() ? '<button class="btn acc sm" data-act="weekly" style="margin-top:8px">주간 보상 받기</button>' : ''}</div></div>`;
    btn = `<button class="btn acc" data-act="playmode" data-m="rivals">${IC.play}라이벌스 플레이</button>`;
  } else if (m === 'champs') {
    stats = `<div class="ms-st"><div><small>참가 조건</small><b>디비전 3 이상</b></div><div><small>내 디비전</small><b>${d.name}</b></div><div><small>승리 보상</small><b>2,500 코인 + 200 XP</b></div></div>`;
    btn = `<button class="btn acc" data-act="playmode" data-m="champs" ${open ? '' : 'disabled'}>${open ? IC.play + '챔피언스 플레이' : IC.lock + '아직 참가할 수 없어요'}</button>`;
  } else if (m === 'duel') {
    stats = `<div class="ms-st"><div><small>방식</small><b>1 vs 1 + 골키퍼</b></div><div><small>상대</small><b>AI 공격수</b></div><div><small>보상</small><b>일반 경기 코인</b></div></div>`;
    btn = `<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-act="playmode" data-m="duel0">${IC.play}쉬움</button><button class="btn" data-act="playmode" data-m="duel1">${IC.play}보통</button><button class="btn acc" data-act="playmode" data-m="duel2">${IC.play}어려움</button></div>`;
  } else if (m === 'season' || m === 'cup') {
    const X = career.data[m];
    stats = m === 'season' ? `<div class="ms-st"><div><small>방식</small><b>8팀 리그 · 7라운드</b></div><div><small>진행</small><b>${X ? (X.done ? '시즌 종료' : `${X.r}/7 라운드`) : '새 시즌'}</b></div><div><small>우승 보상</small><b>20,000 코인</b></div></div>`
      : `<div class="ms-st"><div><small>방식</small><b>8강 토너먼트</b></div><div><small>진행</small><b>${X ? (X.done ? (X.champ ? '우승' : '탈락') : ['8강', '4강', '결승'][X.round]) : '새 대회'}</b></div><div><small>우승 보상</small><b>15,000 코인</b></div></div>`;
    btn = `<button class="btn acc" data-act="playmode" data-m="${m}">${IC.play}${m === 'season' ? '시즌 열기' : '컵 대회 열기'}</button>`;
  } else {
    stats = `<div class="ms-st"><div><small>방식</small><b>11 vs 11 · 1 vs 1</b></div><div><small>보상</small><b>코인 + 시즌 XP</b></div><div><small>랭크</small><b>영향 없음</b></div></div>`;
    btn = `<button class="btn acc" data-act="playmode" data-m="friendly">${IC.play}친선전 시작</button>`;
  }
  const tiles = Object.entries(MODES).map(([k, x]) => `<button class="mtile${k === m ? ' on' : ''}${k === 'champs' && !open ? ' lock' : ''}" data-act="pmode" data-m="${k}" style="--g:${x.g}"><small>${k === 'champs' && !open ? IC.lock + '잠김' : k === 'rivals' ? `디비전 ${d.name}` : k === 'season' || k === 'cup' || k === 'duel' ? 'AI 대전' : '온라인'}</small><img class="mtile-art" src="${ART({ rivals: 'gold', champs: 'toty', duel: 'special', season: 'totw', cup: 'tots', friendly: 'bronze' }[k] || 'gold')}" alt=""><i>${k === 'friendly' ? IC.bolt : k === 'champs' ? IC.crown : IC.swords}</i><span>${x.name}</span></button>`).join('');
  return `<div class="ms"><div class="ms-l">${head(M.name, '플레이 · 경기 모드', '', esc(M.tag), esc(M.desc))}${stats}${mid}<div class="ms-btns">${btn}<button class="btn" data-act="sub" data-v="events">라이브 이벤트 보기</button></div><div class="ms-tiles">${tiles}</div></div><aside>${objCard()}</aside></div>`;
}

const SUBS = {
  home: () => [['home', '허브']],
  play: () => [['foryou', '추천'], ['online', '경기 모드'], ['events', '라이브 이벤트', UT.eventsClaimable()]],
  squad: () => [['squad', '스쿼드 관리'], ['club', '라커룸 (클럽 선수)'], ['player', '선수 강화'], ['team', '구단 설정'], ['celeb', '세리머니']],
  player: () => [['squad', '스쿼드 관리'], ['club', '라커룸 (클럽 선수)'], ['player', '선수 강화'], ['team', '구단 설정'], ['celeb', '세리머니']],
  market: () => [['search', '이적시장 검색'], ['tl', '판매 목록', UT.transferList().filter(l => l.status === 'sold').length], ['wl', '관심 목록', UT.watchList().filter(w => w.status === 'outbid').length]],
  store: () => [['packs', '팩 상점'], ['mine', '내 팩', UT.myPacks().length]],
  sbc: () => ['전체', '업그레이드', '선수', '도전'].map(c => [c, c]),
  obj: () => [['daily', '일일 목표'], ['mile', '마일스톤'], ['season', '시즌 진행', UT.seasonClaimable().length]],
  club: () => [['squad', '스쿼드 관리'], ['club', '라커룸 (클럽 선수)'], ['player', '선수 강화'], ['team', '구단 설정'], ['celeb', '세리머니']],
  settings: () => [['settings', '설정']],
  celeb: () => [['squad', '스쿼드 관리'], ['club', '라커룸 (클럽 선수)'], ['player', '선수 강화'], ['team', '구단 설정'], ['celeb', '세리머니']],
  team: () => [['squad', '스쿼드 관리'], ['club', '라커룸 (클럽 선수)'], ['player', '선수 강화'], ['team', '구단 설정'], ['celeb', '세리머니']],
};
const SUBGET = { play: () => S.play.ev ? '' : S.play.tab, market: () => S.market.sub, store: () => S.store.tab, sbc: () => S.sbc.open ? '' : S.sbc.cat, obj: () => S.obj.tab };
const SUBSET = {
  play: (v) => { S.play.tab = v; S.play.ev = null; },
  market: (v) => { const m = S.market; m.sub = v; m.sel = null; m.list = null; if (v === 'search') m.res = null; },
  store: (v) => { S.store.tab = v; }, sbc: (v) => { S.sbc.cat = v; S.sbc.open = null; }, obj: (v) => { S.obj.tab = v; },
};
function subbar() {
  const list = SUBS[page](), cur = SUBGET[page] ? SUBGET[page]() : page;
  $('fcSub').innerHTML = (list.length > 1 ? '<kbd>Z</kbd>' : '') + list.map(([v, t, n]) => `<button class="${v === cur ? 'on' : ''}" data-act="sub" data-v="${esc(v)}">${esc(t)}${n ? `<em>${n}</em>` : ''}</button>`).join('') + (list.length > 1 ? '<kbd>C</kbd>' : '');
}

function marketSearch() {
  const m = S.market, f = m.f;
  if (!m.res) m.res = UT.search(f);
  const per = 15, pages = Math.max(1, Math.ceil(m.res.length / per)); m.pg = Math.min(m.pg, pages - 1);
  const items = m.res.slice(m.pg * per, m.pg * per + per);
  const L = m.sel && (m.res.find(l => l.lid === m.sel));
  return `
    <div class="filt"><input data-f="q" placeholder="선수 이름" value="${esc(f.q)}">${sel('quality', f.quality, UT.QUALITY)}${sel('pos', f.pos, POSF)}${sel('nat', f.nat, natOpts())}${sel('lg', f.lg, lgOpts())}
      <input data-f="minB" type="number" min="0" step="50" placeholder="최소 즉시구매" value="${f.minB || ''}"><input data-f="maxB" type="number" min="0" step="50" placeholder="최대 즉시구매" value="${f.maxB || ''}">
      <button class="btn acc" data-act="msearch">${ICO.search} 검색</button><button class="btn" data-act="mreset">초기화</button></div>
    <div class="mk-body"><div class="mk-res"><div class="ftab"><div class="fth"><span>포지션</span><span>선수명</span><span>능력치</span><span>국적</span><span>현재 입찰</span><span>즉시 구매</span><span>남은 시간</span></div><div class="mk-cards ftb">${items.map(l => `<div class="ftr${m.sel === l.lid ? ' sel' : ''}${l.status ? ' st-' + l.status : ''}" data-act="msel" data-lid="${l.lid}">${posCell(l.card.pos)}<span class="nm">${tierChip(l.card)}<b>${esc(smName(l.card.name))}</b></span><span class="ovc">${l.card.ovr}</span><span>${esc(UT.NATIONS[l.card.nat] ? UT.NATIONS[l.card.nat].n : '')}</span><span>${l.cur ? fmt(l.cur) : '-'}</span><span class="bin">${coinI}${fmt(l.bin)}</span><span>${timeEl(l.until)}</span></div>`).join('') || '<div class="empty wide">조건에 맞는 선수가 없어요. 필터를 바꿔 보세요.</div>'}</div></div>
      <div class="pager"><button class="btn sm" data-act="mpg" data-d="-1" ${m.pg ? '' : 'disabled'}>${ICO.back} 이전</button><span>${m.pg + 1} / ${pages} · ${m.res.length}명</span><button class="btn sm" data-act="mpg" data-d="1" ${m.pg < pages - 1 ? '' : 'disabled'}>다음 ${ICO.chev}</button></div></div>
      <aside class="panel mk-d">${L ? listingDetail(L) : '<div class="empty">선수를 고르면 입찰하거나 바로 살 수 있어요</div>'}</aside></div>`;
}
function listingDetail(L) {
  const min = L.cur ? UT.nextBid(L.cur) : L.start, mine = L.status === 'top';
  return `${cardHTML(L.card)}<h4>${esc(smName(L.card.name))}</h4><p class="mut">${esc(metaLine(L.card))}</p>
    <div class="kv sm"><div><small>현재 입찰</small><b>${L.cur ? fmt(L.cur) : '없음'}</b></div><div><small>즉시 구매</small><b class="acc">${fmt(L.bin)}</b></div><div><small>남은 시간</small><b>${timeEl(L.until)}</b></div></div>
    ${mine ? `<p class="okline">${ICO.check} 내가 최고 입찰자 (${fmt(L.mine)})</p>` : L.status === 'outbid' ? '<p class="badline">다른 유저가 더 높게 불렀어요</p>' : ''}
    <div class="bidrow"><button class="btn sm" data-act="bidstep" data-d="-1">−</button><input id="bidIn" type="number" value="${min}" step="50" min="${min}"><button class="btn sm" data-act="bidstep" data-d="1">+</button></div>
    <button class="btn" data-act="bid" data-lid="${L.lid}">입찰하기</button>
    <button class="btn acc" data-act="buynow" data-lid="${L.lid}" ${career.data.coins < L.bin ? 'disabled' : ''}>즉시 구매 ${coinI}${fmt(L.bin)}</button>
    <button class="btn ghost" data-act="watch" data-lid="${L.lid}">${ICO.eye} 관심 목록에 추가</button>`;
}
function marketTL() {
  const m = S.market, tl = UT.transferList();
  const stTxt = { active: '판매 중', sold: '판매 완료', expired: '안 팔림' };
  const lp = m.list && career.card(m.list.id);
  let picker = '';
  if (m.list && m.list.pick) picker = `<div class="panel pick"><h4>올릴 선수 고르기</h4><div class="pick-g">${career.bench().map(c => `<div class="cli" data-act="tlpick" data-id="${c.id}">${cardHTML(c, { small: true })}</div>`).join('') || '<div class="empty">스쿼드 밖의 선수가 없어요</div>'}</div><button class="btn" data-act="tlcancel">닫기</button></div>`;
  else if (lp) {
    const [lo, hi] = UT.priceRange(lp), v = UT.marketValue(lp);
    picker = `<div class="panel pick lst">${cardHTML(lp)}<div class="lst-f"><h4>${esc(smName(lp.name))} 올리기</h4><p class="mut">시세 약 ${fmt(v)} · 가격 범위 ${fmt(lo)} ~ ${fmt(hi)} · 팔리면 세금 5%</p>
      <label>시작 가격<input id="lsStart" type="number" step="50" value="${UT.roundP(v * 0.85)}"></label><label>즉시 구매가<input id="lsBin" type="number" step="50" value="${v}"></label>
      <label>기간<div class="seg2" id="lsDur">${UT.DURATIONS.map(([ms, t], i) => `<button data-act="lsdur" data-ms="${ms}" class="${(m.list.dur || UT.DURATIONS[1][0]) === ms ? 'on' : ''}">${t}</button>`).join('')}</div></label>
      <p class="mut sm">즉시 구매가가 시세보다 낮을수록 빨리 팔려요.</p><div class="row"><button class="btn" data-act="tlcancel">취소</button><button class="btn acc" data-act="tlgo">이적시장에 올리기</button></div></div></div>`;
  }
  return head('판매 목록', `<button class="bk" data-act="msub" data-s="hub">${ICO.back} 이적시장</button>`, `<button class="btn acc" data-act="tlnew">+ 선수 올리기</button>${tl.some(l => l.status === 'sold') ? '<button class="btn" data-act="tlclear">판매 완료 정리</button>' : ''}`) + picker + `
    <div class="rows">${tl.length ? tl.map(L => { const b = UT.tlBid(L); return `<div class="rw2 st-${L.status}">${cardHTML(L.card, { xs: true })}<div class="rw-n"><b>${esc(smName(L.card.name))}</b><span>${L.card.pos} · ${L.card.ovr}</span></div>
      <div class="rw-c"><small>시작</small><b>${fmt(L.start)}</b></div><div class="rw-c"><small>즉시 구매</small><b>${fmt(L.bin)}</b></div><div class="rw-c"><small>${L.status === 'sold' ? '판매가' : '현재 입찰'}</small><b>${L.status === 'sold' ? fmt(L.soldFor) : b ? fmt(b) : '-'}</b></div>
      <div class="rw-c"><small>상태</small><b class="stt">${L.status === 'active' ? timeEl(L.until) : stTxt[L.status]}</b></div>
      <div class="rw-a">${L.status === 'sold' ? `<span class="acc">+${fmt(L.got)}</span>` : L.status === 'expired' ? `<button class="btn sm acc" data-act="relist" data-id="${L.id}">다시 올리기</button><button class="btn sm" data-act="unlist" data-id="${L.id}">클럽으로</button>` : b ? '<span class="mut sm">입찰 진행 중</span>' : `<button class="btn sm" data-act="unlist" data-id="${L.id}">내리기</button>`}</div></div>`; }).join('') : '<div class="empty wide">올린 선수가 없어요. 위의 "선수 올리기"를 누르세요.</div>'}</div>`;
}
function marketWL() {
  const wl = UT.watchList();
  const st = { top: ['최고 입찰', 'ok'], outbid: ['입찰 밀림', 'bad'], won: ['낙찰', 'ok'], lost: ['유찰', 'dim'], watch: ['관심', ''], expired: ['종료', 'dim'] };
  return head('관심 목록', `<button class="bk" data-act="msub" data-s="hub">${ICO.back} 이적시장</button>`, `<span class="coins big">${coinI}${fmt(career.data.coins)}</span><button class="btn" data-act="wlclear">끝난 항목 정리</button>`) + `
    <div class="rows">${wl.length ? wl.map(w => { const [t, k] = st[w.status] || ['', '']; const live = w.status === 'top' || w.status === 'outbid' || w.status === 'watch'; return `<div class="rw2">${cardHTML(w.card, { xs: true })}<div class="rw-n"><b>${esc(smName(w.card.name))}</b><span>${w.card.pos} · ${w.card.ovr}</span></div>
      <div class="rw-c"><small>현재 입찰</small><b>${w.cur ? fmt(w.cur) : '-'}</b></div><div class="rw-c"><small>내 입찰</small><b>${w.mine ? fmt(w.mine) : '-'}</b></div><div class="rw-c"><small>즉시 구매</small><b>${fmt(w.bin)}</b></div>
      <div class="rw-c"><small>${live ? '남은 시간' : '결과'}</small><b>${live ? timeEl(w.until) : ''}<span class="pill ${k}">${t}</span></b></div>
      <div class="rw-a">${live ? `<button class="btn sm" data-act="wlbid" data-lid="${w.lid}">${w.status === 'top' ? '보기' : '입찰'}</button><button class="btn sm acc" data-act="buynow" data-lid="${w.lid}" ${career.data.coins < w.bin ? 'disabled' : ''}>즉시 구매</button>` : ''}${w.status !== 'top' ? `<button class="btn sm ghost" data-act="unwatch" data-lid="${w.lid}">${ICO.x}</button>` : ''}</div></div>`; }).join('') : '<div class="empty wide">입찰하거나 관심 목록에 넣은 선수가 여기에 보여요.</div>'}</div>`;
}
function sbcDetail(x) {
  const s = S.sbc, cards = s.pick.map(id => career.card(id)).filter(Boolean), chk = UT.sbcCheck(x, cards), ok = chk.every(r => r.ok);
  const pool = UT.sbcPool().filter(c => !s.pick.includes(c.id)).sort((a, b) => a.ovr - b.ovr);
  return head(esc(x.name), `<button class="bk" data-act="sbcback">${ICO.back} SBC</button>`) + `<div class="sbd">
    <aside class="panel sbd-l"><h4>조건</h4>${chk.map(r => `<div class="req${r.ok ? ' ok' : ''}"><i>${r.ok ? ICO.check : ''}</i><span>${esc(r.txt)}</span><b>${r.v}</b></div>`).join('')}
      <h4 style="margin-top:14px">보상</h4><div class="rw big">${x.reward.pack ? packArt(x.reward.pack, true) : x.reward.card ? `<div class="sbd-card">${cardHTML(rewardCard(x), { small: true })}</div>` : ''}<span>${esc(UT.rewardText(x.reward))}</span></div>
      <p class="mut sm">제출한 선수는 사라져요. 스쿼드에 있는 선수는 쓸 수 없어요.</p></aside>
    <div class="sbd-c"><div class="sbd-slots" style="--n:${Math.min(x.n, 5)}">${Array.from({ length: x.n }, (_, i) => cards[i] ? `<div class="sbs on" data-act="sbcrm" data-id="${cards[i].id}">${cardHTML(cards[i], { small: true })}</div>` : '<div class="sbs"><span>+</span></div>').join('')}</div>
      <div class="row"><button class="btn" data-act="sbcauto">자동 채우기</button><button class="btn" data-act="sbcclear">비우기</button><button class="btn acc big" data-act="sbcsubmit" ${ok ? '' : 'disabled'}>제출하기</button></div></div>
    <aside class="panel sbd-r"><h4>내 선수 <small class="mut">${pool.length}명</small></h4><div class="blist">${pool.map(c => `<div class="bitem can" data-act="sbcadd" data-id="${c.id}">${cardHTML(c, { xs: true })}<div><b>${esc(smName(c.name))}</b><span>${c.pos} · ${c.ovr}</span><small>${esc(metaLine(c))}</small></div></div>`).join('') || '<div class="empty">남는 선수가 없어요</div>'}</div></aside></div>`;
}

const PG_EL = { player: 'cardView' };
const elOf = (p) => $(PG_EL[p] || 'pg-' + p);
export function show(p, opt = {}) {
  if (!PAGES[p]) p = 'home';
  if (p === 'obj' && opt.tab) S.obj.tab = opt.tab;
  page = p;
  $$('.page').forEach(e => e.classList.toggle('on', e === elOf(p)));
  $$('#fcNav button').forEach(b => b.classList.toggle('on', b.dataset.p === p));
  if (p === 'player' && O.onPlayer) O.onPlayer();
  render();
  const m = $('fcMain'); if (m) m.scrollTop = 0;
}
export function render() {
  top();
  const el = elOf(page); if (!el) return;
  const html = PAGES[page]();
  if (html != null) { const sc = el.querySelector('.blist, .mk-cards, .rows'); const y = sc ? sc.scrollTop : 0; el.innerHTML = html; const sc2 = el.querySelector('.blist, .mk-cards, .rows'); if (sc2) sc2.scrollTop = y; }
}
function top() {
  const nb = $$('#fcBot button').find(b => b.dataset.p === page) || $$('#fcNav button').find(b => b.dataset.p === page); $('secName').textContent = nb ? (nb.textContent || nb.title) : '홈'; $('menu').dataset.pg = page;
  const C = career.data, d = UT.divOf(UT.rivals().rp);
  $('clubLogo').src = myLogo(); $('clubName').textContent = dispClub(C.club.name, name()); $('clubOvr').textContent = `팀 OVR ${career.teamOvr(name())} · 케미 ${career.chem(name()).total} · 가치 ${UT.fmtValue(UT.clubValue())}`;
  $('mypCoins').textContent = fmt(C.coins); $('mypTV').textContent = UT.fmtValue(UT.clubValue());
  $('topDiv').innerHTML = `<span class="dv" style="--dc:${DIV_COL(d)}">${d.elite ? 'ELITE' : 'DIV ' + d.div}</span>`;
  const n = UT.objClaimable(), sold = UT.transferList().filter(l => l.status === 'sold').length, mp = UT.myPacks().length;
  const dots = { obj: n, market: sold, store: mp };
  dots.play = UT.eventsClaimable();
  $$('#fcNav button').forEach(b => { const v = dots[b.dataset.p]; b.dataset.n = v || ''; });
  $$('#fcBot button[data-p]').forEach(b => { if (!b.classList.contains('ib')) b.classList.toggle('on', b.dataset.p === page); const v = dots[b.dataset.p]; b.dataset.n = v || ''; });
  subbar();
  $('hintR').innerHTML = `시즌 레벨 <b>${UT.seasonLv()}</b> · 디비전 <b>${d.name}</b> · 선수 <b>${C.cards.length + 1}</b>명`;
}
export function refresh() {
  const a = document.activeElement, el = elOf(page);
  if (a && el && el.contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) { top(); return; }
  render();
}

const TIER_COL = { bronze: '#c9925a', silver: '#e4e9ee', gold: '#f6dd8a', totw: '#f3d27a', icon: '#d4ff00' };
let poTimers = [];
function showPack(cards, pid) {
  if (!cards || !cards.length) return;
  poTimers.forEach(clearTimeout); poTimers = [];
  const T = (ms, f) => poTimers.push(setTimeout(f, ms));
  const best = cards.reduce((a, c) => c.ovr > a.ovr ? c : a, cards[0]), tier = tierOf(best.ovr, best.special), col = TIER_COL[tier];
  const P = career.packs.find(x => x.id === pid), el = $('packOpen');
  el.style.setProperty('--pc', col); el.className = 'ov po2 on st-pack t-' + tier; $('poDone').classList.remove('on');
  $('poTitle').textContent = `[${P ? P.name : '선수팩'}] 개봉`; $('poCount').innerHTML = `획득 <b>${cards.length}</b>명`;
  $('poPack').innerHTML = pid ? packArt(pid, true) : `<div class="pk pk-gold big"><div class="pk-in"><span class="pk-fc">FC</span><b>보상</b></div></div>`;
  const N = UT.NATIONS[best.nat], CL = UT.CLUBS[best.club], st = best.stats || {};
  $('poFeat').innerHTML = `
    <div class="pf-l"><img class="pf-cr" src="${clubCrest(best.club)}" alt=""><b class="pf-o">${best.ovr}</b><small>선수 가치</small><b class="pf-v">${fmt(UT.marketValue(best))}</b><span>${CL ? esc(CL.n) : ''}</span></div>
    <div class="pf-c">${cardHTML(best)}<h3>${esc(smName(best.name))}</h3><p>${esc(best.pos)} · ${N ? esc(N.n) : ''}</p></div>
    <div class="pf-r"><b class="pf-o">${best.ovr}</b><div class="pf-s">${STAT_KEYS.map(k => `<div><small>${STAT_KO[k]}</small><b>${st[k] ?? '-'}</b></div>`).join('')}</div></div>
    <div class="pf-podium"></div>`;
  $('poCards').innerHTML = cards.slice().sort((a, b) => b.ovr - a.ovr).map(c => cardHTML(c)).join('');
  const walk = $('poWalk'); walk.classList.remove('on'); walk.innerHTML = '';
  const stage = (c) => { el.classList.remove('st-pack', 'st-open', 'st-walk', 'st-feat', 'st-res'); el.classList.add(c); };
  const big = best.ovr >= 84 || best.special;
  T(900, () => stage('st-open'));
  let t = 1700;
  if (big) {
    T(t, () => { stage('st-walk'); walk.innerHTML = `<i class="wk-flag" style="background:${N ? N.f : '#888'}"></i><small>${N ? esc(N.n) : ''}</small>`; walk.classList.add('on'); });
    T(t + 1000, () => { walk.innerHTML = `<b>${esc(best.pos)}</b><small>POSITION</small>`; });
    T(t + 1900, () => { walk.innerHTML = `<img class="wk-crest" src="${clubCrest(best.club)}" alt=""><small>${CL ? esc(CL.n) : ''}</small>`; });
    T(t + 2800, () => walk.classList.remove('on')); t += 3000;
  }
  T(t, () => stage('st-feat'));
  const res = t + (big ? 3200 : 2000);
  T(res, () => { stage('st-res'); $$('#poCards .fcard').forEach((c, i) => T(i * 160, () => c.classList.add('in'))); T(cards.length * 160 + 300, () => $('poDone').classList.add('on')); });
  el.onclick = (e) => { if (e.target.closest('#poDone')) return; if (el.classList.contains('st-res')) return; poTimers.forEach(clearTimeout); poTimers = []; walk.classList.remove('on'); stage('st-res'); $$('#poCards .fcard').forEach(c => c.classList.add('in')); $('poDone').classList.add('on'); };
}

const ACT = {
  train: () => { O.train && O.train(); },
  go: (b) => { if (b.dataset.p === 'play' && b.dataset.tab) { S.play.tab = b.dataset.tab; S.play.ev = null; } show(b.dataset.p, { tab: b.dataset.tab }); },
  resume: () => O.resume && O.resume(),
  sub: (b) => { if (!SUBSET[page] && PAGES[b.dataset.v]) { show(b.dataset.v); return; } if (SUBSET[page]) { SUBSET[page](b.dataset.v); render(); const m = $('fcMain'); if (m) m.scrollTop = 0; } },
  evopen: (b) => { S.play.ev = b.dataset.id; if (page !== 'play') show('play'); else render(); },
  evback: () => { S.play.ev = null; render(); },
  pmode: (b) => { S.play.mode = b.dataset.m; render(); },
  objcyc: (b) => { S.play.oi = Math.max(0, S.play.oi + +b.dataset.d + 20); render(); },
  evclaim: (b) => { const e = UT.EVENTS.find(x => x.id === b.dataset.id); if (UT.claimEvent(e)) toast(`이벤트 보상: ${esc(UT.rewardText(e.prize))}`, 'ok'); render(); O.changed && O.changed(); },
  playmode: (b) => { const m = b.dataset.m; const ev = m.startsWith('ev:') && UT.EVENTS.find(e => 'ev:' + e.id === m); if (ev && !UT.evReady(ev)) { toast('참가 조건을 먼저 맞춰 주세요', 'bad'); return; }
    const M = ev ? { name: ev.name, tag: `라이브 이벤트 · ${ev.reqTxt}`, desc: ev.desc + ' — 이 방에서 이기면 이벤트 승리로 기록돼요.' } : MODES[m] || MODES.friendly;
    $('rmTitle').textContent = M.name; $('rmTag').textContent = M.tag; $('rmDesc').textContent = M.desc;
    UT.setMode(m); O.play && O.play(m); },
  weekly: () => { const g = UT.claimWeekly(); if (g) toast('주간 보상을 받았어요!', 'ok'); render(); },
  ctrls: () => $('ctrls').classList.add('on'),
  slot: (b) => {
    const i = +b.dataset.i, st = S.squad;
    if (i === ME_SLOT) { if (st.view === ME_SLOT && st.sel < 0) { show('player'); return; } st.view = ME_SLOT; st.sel = -1; render(); return; }
    st.view = i;
    if (st.sel >= 0 && st.sel !== i) { career.swapSlots(st.sel, i); st.sel = -1; } else st.sel = st.sel === i ? -1 : i;
    render();
  },
  bench: (b) => { const st = S.squad; if (st.sel < 0) { toast('먼저 경기장에서 바꿀 자리를 누르세요'); return; } career.setSlot(st.sel, b.dataset.id); st.sel = -1; render(); O.changed && O.changed(); },
  sqf: (b) => { S.squad.f = b.dataset.v; render(); },
  form: () => { const ks = Object.keys(FORMS), f = ks[(ks.indexOf(career.data.form) + 1) % ks.length]; career.setForm(f); toast(`포메이션 ${f}`, 'ok'); render(); },
  tacA: () => { const t = career.data.tac; career.setTac({ att: t.att >= 1 ? -1 : t.att + 1 }); render(); },
  tacP: () => { const t = career.data.tac; career.setTac({ press: t.press >= 1 ? -1 : t.press + 1 }); render(); },
  autobuild: () => { career.autoBuild(); S.squad.sel = -1; toast('가장 좋은 선수들로 편성했어요', 'ok'); render(); O.changed && O.changed(); },
  msub: (b) => { const m = S.market; m.sub = b.dataset.s; m.sel = null; m.list = null; if (m.sub === 'search') m.res = null; render(); },
  msearch: () => { readFilters(); S.market.res = UT.search(S.market.f); S.market.pg = 0; S.market.sel = null; render(); },
  mreset: () => { S.market.f = { quality: 'all', pos: 'all', nat: 'all', lg: 'all', q: '', minB: 0, maxB: 0 }; S.market.res = null; S.market.pg = 0; render(); },
  mpg: (b) => { S.market.pg += +b.dataset.d; render(); },
  msel: (b) => { S.market.sel = b.dataset.lid; render(); },
  bidstep: (b) => { const i = $('bidIn'); let v = +i.value || 0; v = +b.dataset.d > 0 ? UT.nextBid(v) : Math.max(+i.min || 0, UT.roundP(v - UT.priceStep(v - 1))); i.value = v; },
  bid: (b) => { const r = UT.placeBid(b.dataset.lid, +$('bidIn').value || 0); if (r.err) toast(r.err, 'bad'); else toast(r.card ? `${esc(r.card.name)} 영입!` : '입찰했어요. 관심 목록에서 확인하세요', 'ok'); afterMarket(); },
  buynow: (b) => { const r = UT.buyNow(b.dataset.lid); if (r.err) toast(r.err, 'bad'); else { toast(`${esc(smName(r.card.name))} 영입! 클럽에 추가됐어요`, 'ok'); S.market.sel = null; } afterMarket(); },
  watch: (b) => { UT.watch(b.dataset.lid); toast('관심 목록에 추가했어요'); },
  unwatch: (b) => { UT.unwatch(b.dataset.lid); render(); },
  wlclear: () => { UT.clearWatch(); render(); },
  wlbid: (b) => { const m = S.market; m.sub = 'search'; m.res = UT.search({}); const i = m.res.findIndex(l => l.lid === b.dataset.lid); m.pg = i >= 0 ? Math.floor(i / 15) : 0; m.sel = b.dataset.lid; render(); },
  tlnew: () => { S.market.list = { pick: true }; render(); },
  tlpick: (b) => { S.market.list = { id: b.dataset.id, dur: UT.DURATIONS[1][0] }; render(); },
  tolist: (b) => { S.market.sub = 'tl'; S.market.list = { id: b.dataset.id, dur: UT.DURATIONS[1][0] }; show('market'); },
  tlcancel: () => { S.market.list = null; render(); },
  lsdur: (b) => { S.market.list.dur = +b.dataset.ms; $$('#lsDur button').forEach(x => x.classList.toggle('on', x === b)); },
  tlgo: () => { const L = S.market.list; const r = UT.listCard(L.id, +$('lsStart').value, +$('lsBin').value, L.dur); if (r.err) { toast(r.err, 'bad'); return; } toast('이적시장에 올렸어요', 'ok'); S.market.list = null; render(); O.changed && O.changed(); },
  relist: (b) => { const r = UT.relist(b.dataset.id); if (r.err) toast(r.err, 'bad'); render(); },
  unlist: (b) => { UT.unlist(b.dataset.id); render(); },
  tlclear: () => { UT.clearSold(); render(); },
  stab: (b) => { S.store.tab = b.dataset.t; render(); },
  buypack: (b) => { const got = career.openPack(b.dataset.id); if (got) { render(); O.changed && O.changed(); showPack(got, b.dataset.id); } },
  openmine: (b) => { const mp = UT.myPacks()[+b.dataset.i], got = UT.openMyPack(+b.dataset.i); if (got) { render(); O.changed && O.changed(); showPack(got, mp && (mp.id || mp)); } },
  sbccat: (b) => { S.sbc.cat = b.dataset.c; render(); },
  sbcopen: (b) => { S.sbc.open = b.dataset.id; S.sbc.pick = []; render(); },
  sbcback: () => { S.sbc.open = null; render(); },
  sbcadd: (b) => { const x = UT.SBCS.find(s => s.id === S.sbc.open); if (S.sbc.pick.length >= x.n) { toast(`선수는 ${x.n}명까지예요`); return; } S.sbc.pick.push(b.dataset.id); render(); },
  sbcrm: (b) => { S.sbc.pick = S.sbc.pick.filter(id => id !== b.dataset.id); render(); },
  sbcauto: () => { const x = UT.SBCS.find(s => s.id === S.sbc.open); S.sbc.pick = UT.sbcAuto(x); render(); },
  sbcclear: () => { S.sbc.pick = []; render(); },
  sbcsubmit: () => {
    const x = UT.SBCS.find(s => s.id === S.sbc.open), r = UT.sbcSubmit(x, S.sbc.pick);
    if (r.err) { toast(r.err, 'bad'); return; }
    S.sbc.pick = []; S.sbc.open = UT.sbcAvailable(x) ? x.id : null; render(); O.changed && O.changed();
    if (r.got.cards.length) showPack(r.got.cards, x.reward.pack); else toast(`SBC 완료! ${esc(UT.rewardText(x.reward))}`, 'ok');
  },
  otab: (b) => { S.obj.tab = b.dataset.t; render(); },
  claimobj: (b) => { const o = UT.OBJECTIVES[b.dataset.g].find(x => x.id === b.dataset.id); if (UT.claimObj(o, b.dataset.g)) toast(`보상: ${esc(UT.rewardText(o.reward))}`, 'ok'); render(); O.changed && O.changed(); },
  claimlv: (b) => { const l = +b.dataset.l; if (UT.claimSeason(l)) toast(`레벨 ${l} 보상: ${esc(UT.rewardText(UT.seasonReward(l)))}`, 'ok'); render(); O.changed && O.changed(); },
  claimall: () => { const ls = UT.seasonClaimable(); ls.forEach(l => UT.claimSeason(l)); toast(`시즌 보상 ${ls.length}개를 받았어요`, 'ok'); render(); O.changed && O.changed(); },
  celeb: (b) => { const c = CELEBS.find(x => x.id === b.dataset.id); if (!c) return; if (!celebOwned(c)) { S.cbPrev = c.id; render(); return; } S.cbPrev = null; career.data.celeb = c.id; career.persist(); render(); toast('세리머니를 바꿨어요', 'ok'); },
  celebUse: (b) => { const c = CELEBS.find(x => x.id === b.dataset.id); if (!c || !celebOwned(c)) return; S.cbPrev = null; career.data.celeb = c.id; career.persist(); render(); toast('세리머니를 바꿨어요', 'ok'); },
  celebBuy: (b) => { const c = CELEBS.find(x => x.id === b.dataset.id), C = career.data; if (!c || celebOwned(c)) return; if (C.coins < c.price) { toast('코인이 부족해요', 'bad'); return; } C.coins -= c.price; C.celebOwned = [...(C.celebOwned || []), c.id]; C.celeb = c.id; S.cbPrev = null; career.persist(); render(); O.changed && O.changed(); toast(`${c.name} 세리머니를 샀어요`, 'ok'); },
  tcol: (b) => { career.setClub({ [b.dataset.k]: b.dataset.c }); render(); O.changed && O.changed(); },
  logoreset: () => { career.setClub({ logo: null }); render(); O.changed && O.changed(); },
  clsel: (b) => { S.club.sel = b.dataset.id; render(); },
  qsell: (b) => { const v = career.sell(b.dataset.id); if (v) { toast(`빠른 판매 +${fmt(v)} 코인`, 'ok'); S.club.sel = null; render(); O.changed && O.changed(); } },
};
function readFilters() {
  const f = S.market.f, root = $('pg-market');
  $$('[data-f]', root).forEach(e => { const k = e.dataset.f; f[k] = e.type === 'number' ? (+e.value || 0) : e.value; });
}
function afterMarket() { const m = S.market; if (m.sub === 'search') m.res = UT.search(m.f); render(); O.changed && O.changed(); }

function enhanceSelect(sel) {
  if (sel.dataset.dd) return; sel.dataset.dd = '1';
  const dd = document.createElement('div'); dd.className = 'dd';
  dd.innerHTML = '<button type="button" class="dd-b"><span></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></button><div class="dd-l" role="listbox"></div>';
  sel.parentNode.insertBefore(dd, sel); dd.appendChild(sel); sel.classList.add('dd-src');
  const btn = dd.querySelector('.dd-b'), lab = btn.querySelector('span'), list = dd.querySelector('.dd-l');
  const sync = () => { const o = sel.options[sel.selectedIndex]; lab.textContent = o ? o.textContent : ''; };
  const build = () => { list.innerHTML = [...sel.options].map((o, i) => `<div class="dd-o${i === sel.selectedIndex ? ' on' : ''}" data-i="${i}" role="option">${esc(o.textContent)}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></div>`).join(''); };
  const close = () => { dd.classList.remove('open'); };
  btn.addEventListener('click', (e) => { e.stopPropagation(); const was = dd.classList.contains('open'); document.querySelectorAll('.dd.open').forEach(x => x.classList.remove('open')); if (!was) { build(); dd.classList.add('open'); const on = list.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest' }); } });
  list.addEventListener('click', (e) => { const o = e.target.closest('.dd-o'); if (!o) return; e.stopPropagation(); sel.selectedIndex = +o.dataset.i; sync(); close(); sel.dispatchEvent(new Event('change', { bubbles: true })); });
  sel.addEventListener('change', sync); sync();
}
function enhanceAll(root) { root.querySelectorAll('select:not([data-dd])').forEach(enhanceSelect); }
document.addEventListener('click', () => document.querySelectorAll('.dd.open').forEach(x => x.classList.remove('open')));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.querySelectorAll('.dd.open').forEach(x => x.classList.remove('open')); });
{ const root = document.getElementById('menu') || document.body; new MutationObserver(() => enhanceAll(root)).observe(root, { childList: true, subtree: true }); enhanceAll(root); }

export function initHub(opts) {
  O = opts || {};
  const menu = $('menu');
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b || !menu.contains(b) || b.disabled) return;
    const f = ACT[b.dataset.act]; if (f) { e.preventDefault(); f(b); }
  });
  $('fcNav').addEventListener('click', (e) => { const b = e.target.closest('button[data-p]'); if (b) show(b.dataset.p); });
  $('fcBot').addEventListener('click', (e) => { const b = e.target.closest('button[data-p]'); if (b) show(b.dataset.p); });
  menu.addEventListener('change', (e) => {
    const t = e.target; if (!t.dataset || !t.dataset.f) return;
    if (page === 'market') { ACT.msearch(); return; }
    if (page === 'club') { const k = { cpos: 'pos', cq: 'q', csort: 'sort' }[t.dataset.f]; if (k) { S.club[k] = t.value; render(); } }
  });
  menu.addEventListener('keydown', (e) => { if (e.key === 'Enter' && page === 'market' && e.target.dataset && e.target.dataset.f) ACT.msearch(); });
  $('tmMgr').addEventListener('input', () => { const n = $('name'); n.value = $('tmMgr').value.slice(0, 12); n.dispatchEvent(new Event('input')); });
  const fErr = (id, m) => { $(id + 'Err').textContent = m; $(id).closest('.tf-in').classList.toggle('bad', !!m); };
  $('clubNameIn').addEventListener('input', () => { const v = $('clubNameIn').value.slice(0, 18), m = badClub(v); fErr('clubNameIn', m); if (m) return; career.setClub({ name: v }); render(); O.changed && O.changed(); });
  $('clubCodeIn').addEventListener('input', () => { const v = $('clubCodeIn').value.toUpperCase().replace(/[^A-Z0-9가-힣]/g, '').slice(0, 3), m = badCode(v); fErr('clubCodeIn', m); if (m) return; career.setClub({ code: v }); render(); O.changed && O.changed(); });
  for (const id of ['clubNameIn', 'clubCodeIn']) $(id).addEventListener('blur', () => { if ($(id + 'Err').textContent) { $(id).value = (id === 'clubNameIn' ? career.data.club.name : career.data.club.code) || ''; fErr(id, ''); } });
  tfSync = () => document.querySelectorAll('.tf-c[data-for]').forEach(c => { const inp = $(c.dataset.for); if (!inp) return; const n = [...inp.value].length, mx = +inp.maxLength; c.textContent = `${n}/${mx}`; c.classList.toggle('full', n >= mx); inp.parentElement.classList.toggle('has', n > 0); });
  let savedT = 0;
  for (const id of ['clubNameIn', 'clubCodeIn', 'tmMgr']) $(id).addEventListener('input', () => { tfSync(); const sv = $('tmSaved'); sv.classList.add('on'); clearTimeout(savedT); savedT = setTimeout(() => sv.classList.remove('on'), 1400); });
  document.querySelectorAll('.tf-x[data-clear]').forEach(b => b.addEventListener('click', () => { const inp = $(b.dataset.clear); inp.value = ''; inp.dispatchEvent(new Event('input')); inp.focus(); }));
  tfSync();
  $('clubLogo').addEventListener('click', () => $('logoIn').click());
  $('logoIn').addEventListener('change', async (e) => { const f = e.target.files && e.target.files[0]; if (!f) return; try { career.setClub({ logo: await loadLogo(f) }); render(); O.changed && O.changed(); } catch (err) { console.warn(err); } e.target.value = ''; });
  $('poDone').addEventListener('click', () => { poTimers.forEach(clearTimeout); poTimers = []; $('packOpen').classList.remove('on'); render(); });
  setInterval(() => {
    const ev = UT.tick();
    ev.forEach(x => toast(esc(x.msg), x.kind === 'sold' || x.kind === 'won' ? 'ok' : x.kind === 'outbid' ? 'bad' : ''));
    if (ev.length && menu.style.display !== 'none') { if (page === 'market' && S.market.sub === 'search') S.market.res = UT.search(S.market.f); refresh(); O.changed && O.changed(); }
    else if (menu.style.display !== 'none') $$('.tleft', menu).forEach(e => { e.textContent = tLeft(+e.dataset.until); });
  }, 1000);
  career.on('match', () => setTimeout(() => { const i = UT.lastMatchInfo(); if (i && i.ev) toast(`${esc(i.ev)} ${i.w}/${i.goal}승${i.win ? ' · 승리 보상 지급' : ''}`, 'ok'); else if (i) toast(`디비전 라이벌스 +${i.rp}점${i.up ? ` · <b>디비전 ${i.up} 도달!</b>` : ''}`, 'ok'); }, 4500));
  window.addEventListener('keydown', (e) => {
    if (menu.style.display === 'none' || document.querySelector('.ov.on, #packOpen.on, #ctrls.on')) return;
    const a = document.activeElement; if (a && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) return;
    const k = e.key.toLowerCase(), nav = $$('#fcNav button').map(b => b.dataset.p);
    if (k === 'q' || k === 'e') { const i = nav.indexOf(page); show(nav[(i + (k === 'e' ? 1 : -1) + nav.length) % nav.length]); }
    else if ((k === 'z' || k === 'c') && SUBSET[page]) { const l = SUBS[page]().map(x => x[0]); const i = Math.max(0, l.indexOf(SUBGET[page]())); SUBSET[page](l[(i + (k === 'c' ? 1 : -1) + l.length) % l.length]); render(); }
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  show('home');
  return { show, refresh, toast, playMode: (m) => ACT.playmode({ dataset: { m } }), get page() { return page; } };
}

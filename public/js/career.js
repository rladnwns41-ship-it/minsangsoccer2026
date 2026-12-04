import { badClub, badCode } from './filter.js';
const KEY = 'stadium-career';
export const STAT_KEYS = ['pac', 'sho', 'pas', 'dri', 'def', 'phy'];
export const STAT_LABEL = { pac: 'PAC', sho: 'SHO', pas: 'PAS', dri: 'DRI', def: 'DEF', phy: 'PHY' };
export const STAT_KO = { pac: '속도', sho: '슈팅', pas: '패스', dri: '드리블', def: '수비', phy: '피지컬' };
export const SLOT_POS = ['GK', 'RB', 'CB', 'CB', 'LB', 'CM', 'CDM', 'CM', 'RW', 'ST', 'LW'];
export const ME_SLOT = 9;
const BASE = { pac: 72, sho: 70, pas: 68, dri: 71, def: 48, phy: 66 };
export const LV_BONUS = [0, 1, 2, 3, 4, 6, 8, 10, 12, 15, 18];
export const LV_RATE = [1.0, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.32, 0.25, 0.18];
export const MAX_LV = 10;
const POS_W = {
  GK: { pac: 0.05, sho: 0.0, pas: 0.1, dri: 0.05, def: 0.45, phy: 0.35 },
  DF: { pac: 0.14, sho: 0.02, pas: 0.12, dri: 0.08, def: 0.42, phy: 0.22 },
  MF: { pac: 0.12, sho: 0.14, pas: 0.32, dri: 0.26, def: 0.08, phy: 0.08 },
  FW: { pac: 0.2, sho: 0.3, pas: 0.1, dri: 0.25, def: 0.02, phy: 0.13 },
};
export const posGroup = (pos) => pos === 'GK' ? 'GK' : /B$/.test(pos) ? 'DF' : /M$/.test(pos) ? 'MF' : 'FW';
export function ovrOf(stats, pos) { const w = POS_W[posGroup(pos)]; let v = 0; for (const k of STAT_KEYS) v += stats[k] * w[k]; return Math.max(40, Math.min(99, Math.round(v))); }
export const tierOf = (ovr, special) => special ? 'icon' : ovr >= 85 ? 'totw' : ovr >= 75 ? 'gold' : ovr >= 65 ? 'silver' : 'bronze';

const SUR = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권', '황', '안', '송', '류', '홍'];
const GIV = ['도윤', '서준', '하준', '시우', '지호', '준우', '건우', '유찬', '태오', '민재', '현우', '지훈', '우진', '선우', '연우', '은호', '로운', '이안', '도현', '승민', '재윤', '한결', '시온', '태민'];
const FOREIGN = ['Leandro Vale', 'Marco Teixo', 'Jonas Brekk', 'Theo Marlin', 'Ruben Ostra', 'Kai Morrow', 'Elias Fenn', 'Nico Darro', 'Sami Okoro', 'Luca Benni', 'Adrien Kole', 'Mateo Rivas', 'Oskar Lind', 'Jude Hallan', 'Ilya Varek', 'Tomas Ferrel'];
let rs = (Date.now() % 100000) + 7; const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
const pick = (a) => a[Math.floor(rnd() * a.length)];
export const REAL = {
  GK: [['조현오','KOR'],['김승교','KOR'],['알리손','BRA'],['에데르손','BRA'],['마르티네즈','ARG'],['메냔','FRA'],['라야노','ESP'],['노이마','GER'],['테어 슈테번','GER'],['디오고 코스테','POR'],['돈나루마','ITA'],['쿠르투아스','BEL'],['픽퍼드','ENG'],['스즈키 자이언','JPN'],['페르브뤼건','NED']],
  DF: [['김민채','KOR'],['설영오','KOR'],['김영균','KOR'],['이한봄','KOR'],['마르키뇨스','BRA'],['밀리탄','BRA'],['가브리엘루','BRA'],['로메노','ARG'],['리산드로 마르티노','ARG'],['살리보','FRA'],['테오 에르난도','FRA'],['쿤더','FRA'],['카르바얄','ESP'],['쿠쿠렐라','ESP'],['뤼디가','GER'],['후벤 디아즈','POR'],['칸셀로','POR'],['반 다이커','NED'],['더 리흐턴','NED'],['바스토네','ITA'],['디마르카','ITA'],['스톤즈','ENG'],['아널드','ENG'],['토미야수','JPN'],['이타쿠로','JPN']],
  MF: [['이강민','KOR'],['황인봄','KOR'],['백승허','KOR'],['이재선','KOR'],['카세미로','BRA'],['브루노 기마라이스','BRA'],['맥 앨리스터','ARG'],['엔조 페르난도','ARG'],['추아메네','FRA'],['카마빈가','FRA'],['로드리고스','ESP'],['페드라','ESP'],['가바','ESP'],['키미흐','GER'],['무시알로','GER'],['비르츤','GER'],['브루누 페르난두','POR'],['비티냐노','POR'],['더 영','NED'],['바렐로','ITA'],['데 브라우너','BEL'],['벨링햄','ENG'],['라이즈','ENG'],['엔도 와타로','JPN'],['쿠보 타케후미','JPN']],
  FW: [['손흥만','KOR'],['황희천','KOR'],['조규선','KOR'],['오현교','KOR'],['비니시오스','BRA'],['호드리고','BRA'],['하피냐오','BRA'],['메씨','ARG'],['훌리안 알바로','ARG'],['라우타리','ARG'],['음바뻬','FRA'],['뎀벨라','FRA'],['그리즈먼','FRA'],['야말로','ESP'],['모라토','ESP'],['하버츠','GER'],['자나','GER'],['호나우두','POR'],['하파엘 레안','POR'],['각코','NED'],['키에자','ITA'],['루카코','BEL'],['도코','BEL'],['케인즈','ENG'],['사코','ENG'],['포던','ENG'],['미토마 카오로','JPN']],
};
const USED = new Set();
const realFor = (pos) => { const a = REAL[posGroup(pos)]; let r = pick(a); for (let k = 0; k < 12 && USED.has(r[0]); k++) r = pick(a); if (USED.size > 80) USED.clear(); USED.add(r[0]); return r; };
export const isReal = (n) => Object.values(REAL).some((a) => a.some((r) => r[0] === String(n || '').replace(/ [신심]민성$/, '')));
const randName = () => pick(REAL[pick(['GK', 'DF', 'MF', 'FW'])])[0];
const uid = () => Math.random().toString(36).slice(2, 10);

export const NATIONS = {
  KOR: { n: '대한민국', f: 'radial-gradient(circle at 50% 50%,#c60c30 0 20%,#003478 21% 30%,#fff 31%)' },
  BRA: { n: '브라질', f: 'radial-gradient(circle,#002776 0 20%,#ffdf00 21% 44%,#009c3b 45%)' },
  ARG: { n: '아르헨티나', f: 'linear-gradient(#74acdf 33%,#fff 33% 66%,#74acdf 66%)' },
  FRA: { n: '프랑스', f: 'linear-gradient(90deg,#002395 33%,#fff 33% 66%,#ed2939 66%)' },
  ENG: { n: '잉글랜드', f: 'linear-gradient(transparent 40%,#ce1124 40% 60%,transparent 60%),linear-gradient(90deg,#fff 43%,#ce1124 43% 57%,#fff 57%)' },
  ESP: { n: '스페인', f: 'linear-gradient(#aa151b 25%,#f1bf00 25% 75%,#aa151b 75%)' },
  GER: { n: '독일', f: 'linear-gradient(#111 33%,#dd0000 33% 66%,#ffce00 66%)' },
  POR: { n: '포르투갈', f: 'linear-gradient(90deg,#006600 40%,#ff0000 40%)' },
  JPN: { n: '일본', f: 'radial-gradient(circle,#bc002d 0 26%,#fff 27%)' },
  NED: { n: '네덜란드', f: 'linear-gradient(#ae1c28 33%,#fff 33% 66%,#21468b 66%)' },
  ITA: { n: '이탈리아', f: 'linear-gradient(90deg,#009246 33%,#fff 33% 66%,#ce2b37 66%)' },
  BEL: { n: '벨기에', f: 'linear-gradient(90deg,#111 33%,#fdda24 33% 66%,#ef3340 66%)' },
};
export const LEAGUES = {
  ksl: { n: '도이치 리가', s: 'DTL', c: '#d3010c' },
  enl: { n: '프리미어 디비전', s: 'EPD', c: '#7b2cbf' },
  lgo: { n: '리가 이베리아', s: 'LIB', c: '#ff6b00' },
  atl: { n: '칼초 리그', s: 'CAL', c: '#1f6fde' },
};
export const CLUBS = {
  bsm: { n: '바바리아 뮌헨', s: 'BAV', lg: 'ksl', c1: '#dc052d', c2: '#fff' },
  sbw: { n: '도르트 옐로우', s: 'DTY', lg: 'ksl', c1: '#fde100', c2: '#111' },
  ics: { n: '라인 레버', s: 'RLV', lg: 'ksl', c1: '#e32221', c2: '#111' },
  nbf: { n: '맨체스터 블루', s: 'MCB', lg: 'enl', c1: '#6cabdd', c2: '#fff' },
  kpt: { n: '머지사이드 레드', s: 'MSR', lg: 'enl', c1: '#c8102e', c2: '#fff' },
  afr: { n: '노스 런던 화이트', s: 'NLW', lg: 'enl', c1: '#fff', c2: '#132257' },
  rco: { n: '마드리드 차마르틴', s: 'MCH', lg: 'lgo', c1: '#fff', c2: '#febe10' },
  svc: { n: '카탈루냐 블라우그라나', s: 'CBG', lg: 'lgo', c1: '#a50044', c2: '#004d98' },
  amr: { n: '마드리드 로히블랑코', s: 'MRB', lg: 'lgo', c1: '#cb3524', c2: '#1b3a8c' },
  atu: { n: '피에몬테 비안코네리', s: 'PBN', lg: 'atl', c1: '#111', c2: '#fff' },
  rhb: { n: '밀라노 로소네리', s: 'MRN', lg: 'atl', c1: '#d71920', c2: '#111' },
  mln: { n: '밀라노 네라주리', s: 'MNZ', lg: 'atl', c1: '#0a0a0a', c2: '#2f6fde' },
};
const NAT_KEYS = Object.keys(NATIONS), CLUB_KEYS = Object.keys(CLUBS);
function giveMeta(c) { if (!c.nat) c.nat = pick(NAT_KEYS); if (!c.club || !CLUBS[c.club]) c.club = pick(CLUB_KEYS); c.lg = CLUBS[c.club].lg; return c; }
export function seeded(seed, fn) { const s0 = rs; rs = (Math.abs(Math.floor(seed)) % 2147483646) + 1; try { return fn(); } finally { rs = s0; } }
export const rand = () => rnd();
export const pickR = (a) => pick(a);

const ARCH = {
  GK: { pac: -14, sho: -30, pas: -8, dri: -12, def: 6, phy: 4 },
  DF: { pac: -2, sho: -18, pas: -6, dri: -8, def: 5, phy: 3 },
  MF: { pac: -2, sho: -3, pas: 4, dri: 3, def: -10, phy: -4 },
  FW: { pac: 3, sho: 4, pas: -6, dri: 3, def: -28, phy: -2 },
};
export function genCard(pos, target, opt = {}) {
  const a = ARCH[posGroup(pos)], st = {};
  for (const k of STAT_KEYS) st[k] = Math.max(35, Math.min(99, Math.round(target + a[k] + (rnd() - 0.5) * 8)));
  for (let i = 0; i < 6; i++) { const d = target - ovrOf(st, pos); if (!d) break; for (const k of STAT_KEYS) st[k] = Math.max(35, Math.min(99, st[k] + d)); }
  const ovr = ovrOf(st, pos);
  const rl = opt.name ? null : realFor(pos);
  return giveMeta({ id: uid(), name: opt.name || rl[0], pos, stats: st, ovr, special: !!opt.special, nat: opt.nat || (rl && rl[1]), club: opt.club });
}

function starter() {
  const cards = [], squad = [];
  SLOT_POS.forEach((pos, i) => { if (i === ME_SLOT) { squad.push('me'); return; } const c = genCard(pos, 58 + Math.floor(rnd() * 9)); cards.push(c); squad.push(c.id); });
  return { cards, squad };
}
function blank() { const s = starter(); return { v: 2, coins: 3000, level: 0, train: { pac: 0, sho: 0, pas: 0, dri: 0, def: 0, phy: 0 }, face: null, matches: 0, goals: 0, wins: 0, club: { name: '내 클럽', code: 'MYC', logo: null }, cards: s.cards, squad: s.squad, diff: 1 }; }
let C;
try {
  const s = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (s && s.v === 2) C = Object.assign(blank(), s);
  else if (s && s.v === 1) { C = blank(); for (const k of ['coins', 'level', 'face', 'matches', 'goals', 'wins']) if (s[k] !== undefined) C[k] = s[k]; C.train = Object.assign(C.train, s.train || {}); }
} catch {}
if (!C) C = blank();
C.form = C.form || '4-3-3'; C.tac = C.tac || { att: 0, press: 0 }; C.inj = C.inj || {}; C.ban = C.ban || {}; C.yc = C.yc || {};
const RENAME = {"조현우": "조현오", "김승규": "김승교", "알리송": "알리손", "에데르송": "에데르손", "마르티네스": "마르티네즈", "메냥": "메냔", "라야": "라야노", "노이어": "노이마", "테어 슈테겐": "테어 슈테번", "디오구 코스타": "디오고 코스테", "돈나룸마": "돈나루마", "쿠르투아": "쿠르투아스", "픽포드": "픽퍼드", "스즈키 자이온": "스즈키 자이언", "페르브뤼헌": "페르브뤼건", "김민재": "김민채", "설영우": "설영오", "김영권": "김영균", "이한범": "이한봄", "마르키뉴스": "마르키뇨스", "밀리탕": "밀리탄", "가브리에우": "가브리엘루", "로메로": "로메노", "리산드로 마르티네스": "리산드로 마르티노", "살리바": "살리보", "테오 에르난데스": "테오 에르난도", "쿤데": "쿤더", "카르바할": "카르바얄", "쿠쿠레야": "쿠쿠렐라", "뤼디거": "뤼디가", "후벵 디아스": "후벤 디아즈", "칸셀루": "칸셀로", "반 다이크": "반 다이커", "더 리흐트": "더 리흐턴", "바스토니": "바스토네", "디마르코": "디마르카", "스톤스": "스톤즈", "아놀드": "아널드", "토미야스": "토미야수", "이타쿠라": "이타쿠로", "이강인": "이강민", "황인범": "황인봄", "백승호": "백승허", "이재성": "이재선", "카세미루": "카세미로", "브루누 기마랑이스": "브루노 기마라이스", "맥 알리스터": "맥 앨리스터", "엔소 페르난데스": "엔조 페르난도", "추아메니": "추아메네", "카마빙가": "카마빈가", "로드리": "로드리고스", "페드리": "페드라", "가비": "가바", "키미히": "키미흐", "무시알라": "무시알로", "비르츠": "비르츤", "브루노 페르난데스": "브루누 페르난두", "비티냐": "비티냐노", "더 용": "더 영", "바렐라": "바렐로", "데 브라위너": "데 브라우너", "벨링엄": "벨링햄", "라이스": "라이즈", "엔도 와타루": "엔도 와타로", "쿠보 타케후사": "쿠보 타케후미", "손흥민": "손흥만", "황희찬": "황희천", "조규성": "조규선", "오현규": "오현교", "비니시우스": "비니시오스", "호드리구": "호드리고", "하피냐": "하피냐오", "메시": "메씨", "훌리안 알바레스": "훌리안 알바로", "라우타로": "라우타리", "음바페": "음바뻬", "뎀벨레": "뎀벨라", "그리즈만": "그리즈먼", "야말": "야말로", "모라타": "모라토", "하베르츠": "하버츠", "자네": "자나", "호날두": "호나우두", "하파엘 레앙": "하파엘 레안", "각포": "각코", "키에사": "키에자", "루카쿠": "루카코", "도쿠": "도코", "케인": "케인즈", "사카": "사코", "포든": "포던", "미토마 카오루": "미토마 카오로", "정우영": "정우연", "김진수": "김진서"};
C.cards.forEach((c) => { const nm = String(c.name || ''), m = nm.match(/^(.*?)( [신심]민성)?$/), base = m[1]; if (RENAME[base]) c.name = RENAME[base] + (m[2] || ''); });
C.cards.forEach((c) => USED.add(String(c.name || '').replace(/ [신심]민성$/, '')));
C.cards.forEach((c) => { if (!c.me && !c.special && !isReal(c.name)) { const r = realFor(c.pos); c.name = r[0]; c.nat = r[1]; } giveMeta(c); });
const hooks = {}; const emit = (ev, d) => (hooks[ev] || []).forEach(f => { try { f(d); } catch (e) { console.warn(e); } });
function save() { try { localStorage.setItem(KEY, JSON.stringify(C)); emit('save'); } catch (e) { console.warn('career save', e); alert('저장 공간이 부족해요. 사진이나 로고를 더 작은 파일로 바꿔 주세요.'); } }
save();

export const SHEET_TIERS = [['bronze', '브론즈', 0], ['gold', '골드', 3], ['totw', 'TOTW', 5], ['special', '스페셜', 7], ['tots', 'TOTS', 8], ['toty', 'TOTY', 10]];
const SHEETS = {
  totw: { ar: 0.7159, frames: [0, 1, 2, 3, 4].map(i => `assets/cards/totw_${i}.webp`) },
  toty: { ar: 0.775, frames: [0, 1, 2, 3, 4].map(i => `assets/cards/toty_${i}.webp`) },
  tots: { ar: 0.8205, frames: [0, 1, 2, 3, 4].map(i => `assets/cards/tots_${i}.webp`) },
  bronze: { ar: 0.7591, frames: [0, 1, 2, 3, 4].map(i => `assets/cards/bronze_${i}.webp`) },
  gold: { ar: 0.6841, frames: [0, 1, 2, 3, 4].map(i => `assets/cards/gold_${i}.webp`) },
  special: { ar: 0.8045, frames: [0, 1, 2, 3, 4].map(i => `assets/cards/special_${i}.webp`) },
};
export const sheetGroupOf = (lv) => { let g = 'bronze'; for (const [k, , from] of SHEET_TIERS) if (lv >= from) g = k; return g; };
const sheetGroup = () => sheetGroupOf(C.level);
export function dispCode(c, d) { return c && !badCode(c) ? c : d; }
export function dispClub(n, mgr) { n = String(n || '').trim(); return n && n !== '내 클럽' && !badClub(n) ? n : `${String(mgr || '').replace(/\s*심민성$/, '').trim() || 'MY'} FC`; }
export const career = {
  get data() { return C; },
  persist() { save(); },
  on(ev, f) { (hooks[ev] = hooks[ev] || []).push(f); },
  addCard(c) { giveMeta(c); C.cards.push(c); save(); return c; },
  stats() { const o = {}; for (const k of STAT_KEYS) o[k] = Math.min(99, BASE[k] + C.train[k] + LV_BONUS[C.level]); return o; },
  ovr() { return ovrOf(this.stats(), 'ST'); },
  meCard(name) { const st = this.stats(); return { id: 'me', name: name || '나', pos: 'ST', stats: st, ovr: ovrOf(st, 'ST'), level: C.level, face: C.face, sheet: SHEETS[sheetGroup()].frames, ar: SHEETS[sheetGroup()].ar, sheetGroup: sheetGroup(), me: true, nat: 'KOR', lg: 'ksl', club: 'MY' }; },
  trainCost(k) { return 100 + 30 * C.train[k]; },
  canTrain(k) { return this.stats()[k] < 99 && C.coins >= this.trainCost(k); },
  train(k) { if (!this.canTrain(k)) return false; C.coins -= this.trainCost(k); C.train[k]++; save(); return true; },
  enhCost() { return Math.round(300 * Math.pow(C.level + 1, 1.4) / 10) * 10; },
  enhRate() { return C.level >= MAX_LV ? 0 : LV_RATE[C.level]; },
  enhance() {
    if (C.level >= MAX_LV || C.coins < this.enhCost()) return null;
    C.coins -= this.enhCost();
    const from = C.level, ok = Math.random() < LV_RATE[from];
    if (ok) C.level++; else if (from >= 4) C.level--;
    save(); emit('enhance', { ok, from, to: C.level }); return { ok, from, to: C.level };
  },
  setFace(d) { C.face = d; save(); },
  get sheetGroup() { return sheetGroup(); },
  setClub(o) { Object.assign(C.club, o); save(); },
  card(id) { return C.cards.find(c => c.id === id) || null; },
  squadCards(myName) { return C.squad.map((id, i) => id === 'me' ? this.meCard(myName) : this.card(id) || genCard(SLOT_POS[i], 50)); },
  teamOvr(myName) { const s = this.squadCards(myName); return Math.round(s.reduce((a, c) => a + c.ovr, 0) / s.length); },
  setSlot(i, id) { if (i === ME_SLOT || !this.card(id)) return; const j = C.squad.indexOf(id); if (j >= 0) C.squad[j] = C.squad[i]; C.squad[i] = id; save(); },
  swapSlots(i, j) { if (i === j || i === ME_SLOT || j === ME_SLOT) return; const t = C.squad[i]; C.squad[i] = C.squad[j]; C.squad[j] = t; save(); },
  autoBuild() {
    const pool = [...C.cards].sort((a, b) => b.ovr - a.ovr), used = new Set(), sq = [];
    SLOT_POS.forEach((pos, i) => { if (i === ME_SLOT) { sq.push('me'); return; }
      let c = pool.find(x => !used.has(x.id) && x.pos === pos) || pool.find(x => !used.has(x.id) && posGroup(x.pos) === posGroup(pos)) || pool.find(x => !used.has(x.id) && (pos === 'GK') === (x.pos === 'GK')) || pool.find(x => !used.has(x.id));
      if (c) { used.add(c.id); sq.push(c.id); } else sq.push(C.squad[i]); });
    C.squad = sq; save();
  },
  chem(myName) {
    const sq = this.squadCards(myName), cnt = { club: {}, nat: {}, lg: {} };
    const inPos = (c, i) => c.me || (SLOT_POS[i] === 'GK' ? c.pos === 'GK' : c.pos !== 'GK' && posGroup(c.pos) === posGroup(SLOT_POS[i]));
    sq.forEach((c, i) => { if (!inPos(c, i)) return; const w = c.special ? 2 : 1;
      cnt.club[c.club] = (cnt.club[c.club] || 0) + 1; cnt.nat[c.nat] = (cnt.nat[c.nat] || 0) + w; cnt.lg[c.lg] = (cnt.lg[c.lg] || 0) + w; });
    const lv = (n, t) => n >= t[2] ? 3 : n >= t[1] ? 2 : n >= t[0] ? 1 : 0;
    const per = sq.map((c, i) => { if (!inPos(c, i)) return 0; if (c.special) return 3;
      return Math.min(3, lv(cnt.club[c.club] || 0, [2, 5, 8]) + lv(cnt.nat[c.nat] || 0, [2, 5, 8]) + lv(cnt.lg[c.lg] || 0, [3, 5, 8])); });
    return { per, total: per.reduce((a, b) => a + b, 0), inPos: sq.map(inPos) };
  },
  bench() { return C.cards.filter(c => !C.squad.includes(c.id)).sort((a, b) => b.ovr - a.ovr); },
  sellValue(c) { return Math.round(c.ovr * c.ovr / 12 / 10) * 10; },
  sell(id) { if (C.squad.includes(id)) return 0; const c = this.card(id); if (!c) return 0; const v = this.sellValue(c); C.cards = C.cards.filter(x => x.id !== id); C.coins += v; save(); return v; },
  setForm(f) { C.form = f; save(); },
  setTac(t) { C.tac = Object.assign({}, C.tac, t); save(); },
  touch() { save(); },
  unavail(id) { return (C.inj[id] || 0) > 0 ? 'inj' : (C.ban[id] || 0) > 0 ? 'ban' : ''; },
  matchSquad(myName) {
    const sq = this.squadCards(myName), ids = C.squad.slice(), used = new Set(C.squad), out = [];
    const bench = this.bench().filter(c => !this.unavail(c.id));
    sq.forEach((c, i) => {
      if (c.me || !this.unavail(c.id)) return; const pos = SLOT_POS[i];
      const r = bench.find(b => !used.has(b.id) && posGroup(b.pos) === posGroup(pos)) || bench.find(b => !used.has(b.id) && (pos === 'GK') === (b.pos === 'GK')) || bench.find(b => !used.has(b.id));
      if (r) { used.add(r.id); sq[i] = r; ids[i] = r.id; out.push([c, r, this.unavail(c.id)]); }
    });
    this._ids = ids; this._used = used; return { sq, ids, out };
  },
  subIn(slot, id) { if (!this._ids) this._ids = C.squad.slice(); if (!this._used) this._used = new Set(C.squad); this._ids[slot] = id; this._used.add(id); },
  subBench() { const u = this._used || new Set(C.squad); return this.bench().filter(c => !u.has(c.id) && !this.unavail(c.id)); },
  afterMatch({ cards = {}, played = [] } = {}) {
    const ids = this._ids || C.squad, rep = [];
    for (const id of Object.keys(C.inj)) if (--C.inj[id] <= 0) delete C.inj[id];
    for (const id of Object.keys(C.ban)) if (--C.ban[id] <= 0) delete C.ban[id];
    for (const [k, col] of Object.entries(cards)) {
      const id = ids[+k]; const c = id && id !== 'me' ? this.card(id) : null; if (!c) continue;
      if (col === 'red') { C.ban[id] = 1; C.yc[id] = 0; rep.push(`${c.name} · 퇴장 → 다음 경기 출장정지`); }
      else { C.yc[id] = (C.yc[id] || 0) + 1; if (C.yc[id] >= 2) { C.yc[id] = 0; C.ban[id] = 1; rep.push(`${c.name} · 경고 누적 → 다음 경기 출장정지`); } }
    }
    for (const k of played) {
      const id = ids[k]; if (!id || id === 'me' || C.ban[id]) continue;
      if (Math.random() < 0.035) { const n = 1 + Math.floor(Math.random() * 3); C.inj[id] = n; const c = this.card(id); if (c) rep.push(`${c.name} · 부상 ${n}경기 결장`); }
    }
    this._ids = null; this._used = null; save(); return rep;
  },
  simSquad(myName) { const ch = this.chem(myName).per, ms = this.matchSquad(myName); return ms.sq.map((c, i) => { const st = {}; for (const k of STAT_KEYS) st[k] = Math.min(99, c.stats[k] + (c.me ? 0 : ch[i])); return { name: c.name, stats: st }; }); },
  packs: [
    { id: 'bronze', name: '브론즈 팩', price: 600, n: 3, lo: 55, hi: 64, rare: 0 },
    { id: 'silver', name: '실버 팩', price: 1800, n: 3, lo: 65, hi: 74, rare: 0.03 },
    { id: 'gold', name: '골드 팩', price: 4500, n: 3, lo: 75, hi: 83, rare: 0.1 },
    { id: 'rare', name: '레어 골드 팩', price: 7500, n: 5, lo: 76, hi: 84, rare: 0.12 },
    { id: 'jumbo', name: '점보 프리미엄 골드 팩', price: 15000, n: 8, lo: 77, hi: 85, rare: 0.15 },
    { id: 'icon', name: '스페셜 팩', price: 12000, n: 2, lo: 84, hi: 89, rare: 0.5 },
    { id: 'promo', name: '프로모 팩', price: 25000, n: 3, lo: 85, hi: 90, rare: 0.35 },
  ],
  openPack(pid, free) {
    const P = this.packs.find(p => p.id === pid); if (!P || (!free && C.coins < P.price)) return null;
    if (!free) C.coins -= P.price; const got = [];
    for (let i = 0; i < P.n; i++) {
      const pos = pick(SLOT_POS.filter((_, k) => k !== ME_SLOT));
      const rare = rnd() < P.rare;
      const t = rare ? Math.min(95, P.hi + 2 + Math.floor(rnd() * 6)) : P.lo + Math.floor(rnd() * (P.hi - P.lo + 1));
      const c = genCard(pos, t, { special: rare && t >= 88 }); got.push(c); C.cards.push(c);
    }
    save(); emit('pack', { id: pid, got }); return got;
  },
  setDiff(d) { C.diff = d; save(); },
  reward({ win, draw, goals }) {
    const mul = [0.8, 1, 1.35, 1.8][C.diff] || 1;
    const r = Math.round((150 + (win ? 400 : draw ? 150 : 0) + goals * 200) * mul / 10) * 10;
    C.coins += r; C.matches++; C.goals += goals; if (win) C.wins++; save(); emit('match', { win, draw, goals, coins: r }); return r;
  },
  tier() { const l = C.level; return l >= 9 ? 'icon' : l >= 7 ? 'totw' : l >= 4 ? 'gold' : l >= 2 ? 'silver' : 'bronze'; },
};

export const OPP_CLUBS = [
  { name: '셰필드 스틸', code: 'SHS', c1: '#ee2737', c2: '#ffffff', ovr: 60 },
  { name: '도르트 옐로우', code: 'DTY', c1: '#fde100', c2: '#111111', ovr: 70 },
  { name: '노스 런던 화이트', code: 'NLW', c1: '#ffffff', c2: '#132257', ovr: 79 },
  { name: '마드리드 차마르틴', code: 'MCH', c1: '#ffffff', c2: '#febe10', ovr: 87 },
  { name: '버밍엄 클라렛', code: 'BHC', c1: '#670e36', c2: '#95bfe5', ovr: 64 },
  { name: '론 리옹', code: 'RLY', c1: '#ffffff', c2: '#1f4fa0', ovr: 67 },
  { name: '라인 레버', code: 'RLV', c1: '#e32221', c2: '#111111', ovr: 74 },
  { name: '맨체스터 블루', code: 'MCB', c1: '#6cabdd', c2: '#ffffff', ovr: 83 },
];
export const DIFF_NAMES = ['쉬움', '보통', '어려움', '월드클래스'];
export function oppSquad(diff) {
  const o = OPP_CLUBS[diff] || OPP_CLUBS[1]; let s = 1000 + diff * 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const save = rs; rs = 4242 + diff * 991;
  const out = SLOT_POS.map(pos => genCard(pos, Math.round(o.ovr + (r() - 0.5) * 6)));
  rs = save; return out;
}
export function oppLogo(diff) {
  const o = OPP_CLUBS[diff] || OPP_CLUBS[1];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 120"><path d="M50 4 L94 18 V60 C94 88 72 106 50 116 C28 106 6 88 6 60 V18 Z" fill="${o.c1}" stroke="${o.c2}" stroke-width="5"/><path d="M50 18 L80 28 V58 C80 78 66 92 50 100 Z" fill="${o.c2}" opacity=".18"/><text x="50" y="70" text-anchor="middle" font-family="Oswald,Arial" font-weight="700" font-size="28" fill="${o.c2}">${o.code}</text></svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}
let smallLogo = { src: null, url: null };
export function myLogoSmall() {
  if (!C.club.logo) return null;
  if (smallLogo.src === C.club.logo && smallLogo.url) return smallLogo.url;
  if (smallLogo.src !== C.club.logo) {
    smallLogo.src = C.club.logo; smallLogo.url = null;
    const im = new Image(); im.onload = () => { const cv = document.createElement('canvas'); cv.width = cv.height = 96; cv.getContext('2d').drawImage(im, 0, 0, 96, 96); let u = cv.toDataURL('image/webp', 0.82); if (!u.startsWith('data:image/webp')) u = cv.toDataURL('image/png'); if (smallLogo.src === C.club.logo) smallLogo.url = u; }; im.src = C.club.logo;
  }
  return C.club.logo.length < 120000 ? C.club.logo : null;
}
export function myLogo() {
  if (C.club.logo) return C.club.logo;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 120"><path d="M50 4 L94 18 V60 C94 88 72 106 50 116 C28 106 6 88 6 60 V18 Z" fill="${C.club.c1 || '#c8102e'}" stroke="${C.club.c2 || '#d4ff00'}" stroke-width="5"/><text x="50" y="70" text-anchor="middle" font-family="Oswald,Arial" font-weight="700" font-size="28" fill="${C.club.c2 || '#fff'}">${(C.club.code || 'MYC').replace(/[<&"]/g, '')}</text></svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

function readImg(file) {
  return new Promise((res, rej) => { const fr = new FileReader(); fr.onerror = rej; fr.onload = () => { const img = new Image(); img.onerror = rej; img.onload = () => res(img); img.src = fr.result; }; fr.readAsDataURL(file); });
}
export async function loadFace(file) {
  const img = await readImg(file), S = 360, png = /png|webp/i.test(file.type);
  const cv = document.createElement('canvas'); cv.width = S; cv.height = S; const g = cv.getContext('2d');
  const m = Math.min(img.width, img.height), sx = (img.width - m) / 2, sy = Math.max(0, (img.height - m) * 0.25);
  g.drawImage(img, sx, sy, m, m, 0, 0, S, S);
  return cv.toDataURL(png ? 'image/png' : 'image/jpeg', 0.88);
}
export async function loadLogo(file) {
  const img = await readImg(file), S = 256;
  const cv = document.createElement('canvas'); cv.width = S; cv.height = S; const g = cv.getContext('2d');
  const k = Math.min(S / img.width, S / img.height); const w = img.width * k, h = img.height * k;
  g.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
  return cv.toDataURL('image/png');
}
export async function loadSheet(file) {
  const img = await readImg(file);
  const W0 = img.width, H0 = img.height, sc = Math.min(1, 420 / Math.max(W0, H0));
  const w = Math.max(1, Math.round(W0 * sc)), h = Math.max(1, Math.round(H0 * sc));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data;
  const corner = (x, y) => { const i = (y * w + x) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; };
  const cs = [corner(1, 1), corner(w - 2, 1), corner(1, h - 2), corner(w - 2, h - 2)];
  const bg = [0, 1, 2, 3].map(k => cs.reduce((a, c) => a + c[k], 0) / 4);
  const transparent = bg[3] < 40;
  const fg = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2], a = d[i * 4 + 3];
    fg[i] = transparent ? (a > 40 ? 1 : 0) : (Math.abs(r - bg[0]) + Math.abs(gg - bg[1]) + Math.abs(b - bg[2]) > 60 ? 1 : 0);
  }
  const lab = new Int32Array(w * h).fill(-1), boxes = [], st = [];
  for (let i = 0; i < w * h; i++) {
    if (!fg[i] || lab[i] >= 0) continue;
    let x0 = w, y0 = h, x1 = 0, y1 = 0, n = 0; st.length = 0; st.push(i); lab[i] = boxes.length;
    while (st.length) { const j = st.pop(), x = j % w, y = (j / w) | 0; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const k of [j - 1, j + 1, j - w, j + w]) { if (k < 0 || k >= w * h || lab[k] >= 0 || !fg[k]) continue; if ((k === j - 1 && x === 0) || (k === j + 1 && x === w - 1)) continue; lab[k] = boxes.length; st.push(k); } }
    boxes.push({ x0, y0, x1, y1, n, area: (x1 - x0 + 1) * (y1 - y0 + 1) });
  }
  let cards = boxes.filter(b => b.area > w * h * 0.02 && (b.x1 - b.x0) > w * 0.06).sort((a, b) => b.area - a.area).slice(0, 5);
  if (cards.length < 5) {
    cards = [];
    if (w / h > 2.2) for (let i = 0; i < 5; i++) cards.push({ x0: i * w / 5, y0: 0, x1: (i + 1) * w / 5 - 1, y1: h - 1 });
    else if (h / w > 2.2) for (let i = 0; i < 5; i++) cards.push({ x0: 0, y0: i * h / 5, x1: w - 1, y1: (i + 1) * h / 5 - 1 });
    else { for (let i = 0; i < 3; i++) cards.push({ x0: i * w / 3, y0: 0, x1: (i + 1) * w / 3 - 1, y1: h / 2 - 1 }); for (let i = 0; i < 2; i++) cards.push({ x0: w / 6 + i * w / 3, y0: h / 2, x1: w / 6 + (i + 1) * w / 3 - 1, y1: h - 1 }); }
  } else {
    const rowH = Math.max(...cards.map(b => b.y1 - b.y0)) * 0.5;
    cards.sort((a, b) => { const ya = (a.y0 + a.y1) / 2, yb = (b.y0 + b.y1) / 2; return Math.abs(ya - yb) > rowH ? ya - yb : a.x0 - b.x0; });
  }
  const OW = 300, OH = 430, out = [];
  for (const b of cards) {
    const sx = b.x0 / sc, sy = b.y0 / sc, sw = (b.x1 - b.x0 + 1) / sc, sh = (b.y1 - b.y0 + 1) / sc;
    const c2 = document.createElement('canvas'); c2.width = OW; c2.height = OH; const g2 = c2.getContext('2d');
    const k = Math.min(OW / sw, OH / sh), dw = sw * k, dh = sh * k;
    g2.drawImage(img, sx, sy, sw, sh, (OW - dw) / 2, (OH - dh) / 2, dw, dh);
    out.push(c2.toDataURL('image/webp', 0.86));
  }
  return out;
}

const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let animN = 0; export const animFrames = {};
export const smName = (n) => { n = String(n || '선수').trim().replace(/\s*신민성$/, '') || '선수'; return /심민성$/.test(n) ? n : n + ' 심민성'; };
const shapeCache = {};
function frameShape(src) {
  if (shapeCache[src] !== undefined) return shapeCache[src];
  shapeCache[src] = null;
  const im = new Image(); im.onload = () => {
    try {
      const W = 120, H = Math.round(W * im.naturalHeight / im.naturalWidth), c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d'); g.drawImage(im, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data, rows = [];
      for (let y = 0; y < H; y++) { let l = -1, r = -1; for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 160) { if (l < 0) l = x; r = x; } rows.push(l < 0 ? [0.5, 0.5] : [l / W, (r + 1) / W]); }
      shapeCache[src] = rows; fitCards();
    } catch (e) { shapeCache[src] = false; }
  }; im.src = src; return null;
}
function innerSpan(rows, y0, y1) { let l = 0, r = 1; const n = rows.length; for (let i = Math.max(0, Math.floor(y0 * n)); i <= Math.min(n - 1, Math.ceil(y1 * n)); i++) { l = Math.max(l, rows[i][0]); r = Math.min(r, rows[i][1]); } return [l, r]; }
export function fitCards(root) {
  const mn = document.getElementById('menu'); if (!root && mn && mn.style.display === 'none') return;
  (root || document).querySelectorAll('.fcard').forEach(card => {
    const cw = card.clientWidth; if (!cw || +card.dataset.fw === cw) return; card.dataset.fw = cw;
    const art = card.classList.contains('has-art') && card.querySelector('.fc-art');
    const rows = art ? frameShape(art.dataset.anim && animFrames[art.dataset.anim] ? animFrames[art.dataset.anim][0] : art.src) : null;
    if (rows) {
      const cb = card.getBoundingClientRect(), pad = 0.05;
      for (const sel of ['.fc-name', '.fc-stats']) {
        const e = card.querySelector(sel); if (!e || getComputedStyle(e).display === 'none') continue;
        e.style.transform = ''; const b = e.getBoundingClientRect();
        const [l, r] = innerSpan(rows, (b.top - cb.top) / cb.height, (b.bottom - cb.top) / cb.height);
        if (false && r - l > 0.2) { e.style.left = ((l + pad) * 100).toFixed(1) + '%'; e.style.right = ((1 - r + pad) * 100).toFixed(1) + '%'; e.style.paddingLeft = e.style.paddingRight = '0'; }
      }
    }
    const nm = card.querySelector('.fc-name');
    if (nm) { nm.style.whiteSpace = 'nowrap'; let fs = parseFloat(getComputedStyle(nm).fontSize) || 12, guard = 0;
      while (nm.scrollWidth > nm.clientWidth + 0.5 && fs > 5 && guard++ < 30) { fs *= 0.92; nm.style.fontSize = fs + 'px'; } }
    const st = card.querySelector('.fc-stats');
    if (st && getComputedStyle(st).display !== 'none') {
      st.style.transform = ''; const cb = card.getBoundingClientRect(), sb = st.getBoundingClientRect();
      const limit = cb.top + cb.height * (rows ? 0.9 : 0.955), over = sb.bottom - limit;
      if (over > 0.5) { const k = Math.max(0.55, (limit - sb.top) / sb.height); st.style.transformOrigin = '50% 0'; st.style.transform = `scale(${k.toFixed(3)})`; }
      const wOver = st.scrollWidth - st.clientWidth; if (wOver > 0.5) { const k2 = st.clientWidth / st.scrollWidth; st.style.transformOrigin = '50% 0'; st.style.transform = (st.style.transform || '') + ` scale(${k2.toFixed(3)})`; }
    }
  });
}
if (typeof window !== 'undefined') {
  let pend = false; const run = () => { pend = false; fitCards(); };
  const ask = () => { if (!pend) { pend = true; requestAnimationFrame(() => requestAnimationFrame(run)); } };
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && (n.classList.contains('fcard') || n.querySelector && n.querySelector('.fcard'))) { ask(); return; } }).observe(document.documentElement, { childList: true, subtree: true });
  addEventListener('resize', ask); if (document.fonts) document.fonts.ready.then(ask);
  document.addEventListener('transitionend', (e) => { if (e.target.classList && (e.target.classList.contains('ov') || e.target.classList.contains('fcard'))) ask(); }, true);
  setInterval(ask, 1500);
}
function nameFs(n) { let w = 0; for (const ch of String(n || '')) w += /[\u3131-\uD79D]/.test(ch) ? 1 : /[A-Z]/.test(ch.toUpperCase()) && ch !== ' ' ? 0.62 : 0.4; return Math.max(4.2, Math.min(8.5, 8.5 * 5 / Math.max(5, w * 1.05))).toFixed(2); }
export function crestSVG(c1, c2, code) { return 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 120"><path d="M50 4 L94 18 V60 C94 88 72 106 50 116 C28 106 6 88 6 60 V18 Z" fill="${c1}" stroke="${c2}" stroke-width="6"/><text x="50" y="72" text-anchor="middle" font-family="Oswald,Arial" font-weight="700" font-size="30" fill="${c2}">${String(code || '').replace(/[<&"]/g, '')}</text></svg>`); }
export const clubCrest = (k) => k === 'MY' ? myLogo() : CLUBS[k] ? crestSVG(CLUBS[k].c1, CLUBS[k].c2, CLUBS[k].s) : '';
const metaHTML = (c) => `<div class="fc-meta"><i class="fc-flag" style="background:${NATIONS[c.nat] ? NATIONS[c.nat].f : '#888'}"></i><img class="fc-crest" src="${clubCrest(c.club)}" alt=""></div>`;
const PLAYER_SHEETS = { gold: [
  { key: 'pgold_a', ar: 0.6023, frames: [0, 1, 2, 3, 4].map(i => `assets/cards/pgold_a_${i}.webp`) },
  { key: 'pgold_b', ar: 0.5955, frames: [0, 1, 2, 3, 4].map(i => `assets/cards/pgold_b_${i}.webp`) },
] };
function artFor(card, t) {
  const h = hashStr(card.id || card.name), sh = (g) => ({ sheet: SHEETS[g].frames, ar: SHEETS[g].ar, sheetGroup: g, sheetKey: 'sh_' + g });
  const pg = () => { const ps = PLAYER_SHEETS.gold[h % PLAYER_SHEETS.gold.length]; return { sheet: ps.frames, ar: ps.ar, sheetKey: ps.key }; };
  if (t === 'bronze') return sh('bronze');
  if (t === 'silver') return Object.assign(pg(), { sheetGroup: 'psilver' });
  if (t === 'gold') return Object.assign(pg(), { sheetGroup: 'pgold' });
  if (t === 'totw') return sh('totw');
  return sh(['special', 'tots', 'toty'][h % 3]);
}
const hashStr = (x) => { let h = 7; for (const ch of String(x)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
export function cardHTML(card, opts = {}) {
  let t = card.me ? career.tier() : tierOf(card.ovr, card.special);
  if (!card.sheet && !card.me) { const a = artFor(card, t); if (a) card = Object.assign({}, card, a); }
  const s = card.stats, lv = card.level || 0, hasSheet = card.sheet && card.sheet.length;
  let art = '';
  if (hasSheet) { const f0 = card.sheet[0], d = (hashStr(card.id || card.name) % 26) / 10; art = `<img class="fc-art" src="${f0}" alt=""><i class="fc-shine" style="--m:url('${f0}');--d:-${d}s"></i>`; }
  const face = hasSheet ? '' : card.face ? `<img class="fc-face" src="${card.face}" alt="">` : (card.me || card.id === 'me') ? `<div class="fc-face fc-crest"><img src="${myLogo()}" alt=""></div>` : `<div class="fc-face fc-noface"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4.2"/><path d="M3.5 21c1.2-4.6 4.6-7 8.5-7s7.3 2.4 8.5 7"/></svg></div>`;
  return `<div class="fcard t-${t}${hasSheet ? ' has-art art-' + (card.sheetGroup || 'gold') : ''}${opts.small ? ' sm' : ''}${opts.xs ? ' xs' : ''}"${hasSheet && card.ar ? ` style="aspect-ratio:${card.ar}"` : ''}${opts.attr || ''}>
    <div class="fc-bg"></div>${art}
    <div class="fc-top"><div class="fc-ovr">${card.ovr}</div><div class="fc-pos">${esc(card.pos)}</div>${lv ? `<div class="fc-lv">+${lv}</div>` : ''}${!hasSheet && card.nat ? metaHTML(card) : ''}</div>
    ${face}
    <div class="fc-name" style="font-size:${nameFs(smName(card.name))}cqw">${esc(smName(card.name)).toUpperCase()}</div>
    <div class="fc-stats">${STAT_KEYS.map(k => `<div><b>${s[k]}</b><span>${STAT_LABEL[k]}</span></div>`).join('')}</div>
    ${opts.team ? `<div class="fc-team">${esc(opts.team)}</div>` : ''}
  </div>`;
}
let animT = 0; const pre = new Set();
setInterval(() => {
  animT++;
  if (document.hidden) return;
  const mn = document.getElementById('menu'); if (mn && mn.style.display === 'none' && !document.querySelector('#packOpen.on')) return;
  document.querySelectorAll('img[data-anim]').forEach(im => { const f = animFrames[im.dataset.anim]; if (!f || im.offsetParent === null) return;
    if (!pre.has(f)) { pre.add(f); f.forEach(u => { const i = new Image(); i.src = u; }); }
    const i = animT % f.length; if (im.getAttribute('src') !== f[i]) im.src = f[i]; });
}, 120);

export const GPT_CARD = `[축구 게임 선수 카드 애니메이션 5프레임]
첨부한 내 사진 속 인물로, 피파(FC) 얼티밋 팀 스타일의 '스페셜 선수 카드' 한 장을 그리고, 그 카드가 빛나는 애니메이션을 5프레임으로 만들어줘.

[배치]
- 1536x1024 가로 이미지 한 장에 같은 카드 5장: 윗줄 3장, 아랫줄 2장(가운데 정렬)
- 순서: 윗줄 왼→오른(1,2,3), 아랫줄 왼→오른(4,5)
- 카드끼리 겹치지 않게 넉넉한 간격, 배경은 완전히 투명 (PNG 알파). 투명이 안 되면 아무것도 없는 순수 검정 단색 배경
- 카드 모양·크기·위치는 5장 모두 정확히 동일, 세로 비율 약 1:1.43

[카드 디자인]
- 위쪽이 살짝 뾰족한 방패 모양의 프리미엄 카드, 금속 테두리 + 홀로그램 질감
- 인물은 카드 위쪽 가운데~오른쪽에 가슴 위 상반신, 얼굴·헤어·안경 그대로 알아볼 수 있게, 붉은 축구 유니폼
- 왼쪽 위 1/4, 그리고 카드 아래쪽 40%는 글자를 넣을 자리라서 비워둘 것 (무늬나 은은한 빛만, 사람·물체 없음)
- 글자·숫자·로고·국기·워터마크는 하나도 넣지 말 것 (능력치 숫자는 게임이 직접 써넣음)

[애니메이션 (5프레임이 이어지는 움직임)]
- 1→5로 갈수록 대각선 빛줄기가 카드 왼쪽 위에서 오른쪽 아래로 지나가고, 테두리 빛과 주변 반짝이 입자가 점점 강해졌다가
- 5번째는 1번째와 거의 비슷하게 돌아와서 반복 재생이 자연스럽게
- 인물 자세·카드 위치는 움직이지 말고 빛 효과만 바뀌게`;
export const GPT_LOGO = `[축구 클럽 엠블럼]
내 축구 클럽 엠블럼을 만들어줘. 클럽 이름: "____" (약자 "___")
- 방패 또는 원형 엠블럼, 현대적인 프로 축구 클럽 느낌, 깔끔한 벡터 스타일
- 메인 색 2가지: ____ / ____ (예: 진한 빨강 / 형광 라임)
- 가운데 상징 1개 (예: 사자, 독수리, 불꽃, 별 중 하나)
- 약자 글자는 크고 또렷하게, 그 외 작은 글자 없음
- 배경 완전히 투명 PNG, 1024x1024, 엠블럼이 가운데 꽉 차게`;
export const GPT_PROMPT = GPT_CARD;

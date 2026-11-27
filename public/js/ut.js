// ───────── 얼티밋 팀 시스템: 이적시장 · 판매 목록 · 관심 목록 · SBC · 목표 · 시즌 진행 · 디비전 라이벌스 ─────────
// 전부 career.data.ut 에 저장 (이 브라우저 localStorage). 이적시장 상대 유저는 시뮬레이션
import { career, genCard, seeded, rand, pickR, SLOT_POS, ME_SLOT, posGroup, tierOf, NATIONS, LEAGUES, CLUBS } from './career.js';

const C = () => career.data;
const save = () => career.persist();
function U() {
  const d = C();
  if (!d.ut) d.ut = {};
  const u = d.ut;
  u.tl = u.tl || []; u.wl = u.wl || []; u.gone = u.gone || {}; u.myPacks = u.myPacks || [];
  u.cnt = u.cnt || { packs: 0, bought: 0, sold: 0, sbc: 0 };
  u.daily = u.daily || { day: '', m: 0, g: 0, w: 0, claimed: {} };
  u.claimed = u.claimed || {}; u.sbc = u.sbc || {};
  u.xp = u.xp || 0; u.lvClaimed = u.lvClaimed || {};
  u.rv = u.rv || { rp: 0, best: 0, week: 0, wm: 0, ww: 0, claimed: -1 };
  u.mode = u.mode || 'rivals'; u.log = u.log || [];
  if (!u.welcome) { u.welcome = 1; u.myPacks.push('silver', 'gold'); } // 처음 시작 선물: 내 팩에 실버 · 골드 팩
  return u;
}
U(); save();

// ── 가격 ──
export function priceStep(p) { return p < 1000 ? 50 : p < 10000 ? 100 : p < 50000 ? 250 : p < 100000 ? 500 : 1000; }
export const roundP = (p) => { const s = priceStep(p); return Math.max(150, Math.round(p / s) * s); };
export const nextBid = (cur) => roundP(cur + priceStep(cur));
export function marketValue(c) { return roundP(80 * Math.pow(1.17, c.ovr - 60) * (c.special ? 2.2 : 1)); }
export const priceRange = (c) => { const v = marketValue(c); return [roundP(v * 0.5), roundP(v * 3)]; };
export const TAX = 0.05;
const now = () => Date.now();
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export const weekNo = () => Math.floor((now() / 864e5 + 3) / 7); // 월요일 시작
function log(msg, kind = '') { const u = U(); u.log.unshift({ t: now(), msg, kind }); u.log.length = Math.min(u.log.length, 30); }

// ── 보상 ──
export const PACK_NAME = Object.fromEntries(career.packs.map(p => [p.id, p.name]));
export function rewardText(r) {
  const a = [];
  if (r.coins) a.push(`${r.coins.toLocaleString()} 코인`);
  if (r.pack) a.push(PACK_NAME[r.pack] || r.pack);
  if (r.card) a.push(`${r.card.name} ${r.card.ovr}`);
  if (r.xp) a.push(`${r.xp} XP`);
  return a.join(' + ');
}
function grant(r) {
  const u = U(), out = { cards: [] };
  if (r.coins) C().coins += r.coins;
  if (r.pack) u.myPacks.push(r.pack);
  if (r.xp) u.xp += r.xp;
  if (r.card) { const c = genCard(r.card.pos, r.card.ovr, { name: r.card.name, special: true, nat: r.card.nat, club: r.card.club }); career.addCard(c); out.cards.push(c); }
  save(); return out;
}

// ═════════ 이적시장 ═════════
const POOL_MS = 3 * 60e3; // 3분마다 새 매물
let poolCache = { seed: -1, list: [] };
function genPool(seed) {
  return seeded(seed * 7919 + 13, () => {
    const out = [];
    for (let i = 0; i < 90; i++) {
      const pos = pickR(SLOT_POS.filter((_, k) => k !== ME_SLOT)), r = rand();
      const ovr = r < 0.3 ? 55 + Math.floor(rand() * 10) : r < 0.62 ? 65 + Math.floor(rand() * 10) : r < 0.9 ? 75 + Math.floor(rand() * 9) : 84 + Math.floor(rand() * 9);
      const c = genCard(pos, ovr, { special: ovr >= 88 && rand() < 0.5 }); c.id = `m${seed}_${i}`;
      const v = marketValue(c), bin = roundP(v * (0.9 + rand() * 0.45)), start = roundP(bin * (0.5 + rand() * 0.25));
      const until = seed * POOL_MS + (3 + rand() * 57) * 60e3;
      const r2 = rand(), cap = bin - priceStep(bin);
      const cur = r2 < 0.35 && cap > start ? Math.max(start, Math.min(cap, roundP(start * (1 + rand() * 0.35)))) : 0;
      out.push({ lid: c.id, card: c, bin, start, cur, until });
    }
    return out;
  });
}
function pool() {
  const seed = Math.floor(now() / POOL_MS);
  if (poolCache.seed !== seed) {
    // 지난 매물 중 아직 안 끝난 것도 이어서 보이게 (최근 2묶음)
    poolCache = { seed, list: [...genPool(seed), ...genPool(seed - 1)] };
  }
  const u = U(), t = now();
  return poolCache.list.filter(l => l.until > t + 5000 && !u.gone[l.lid]);
}
export const QUALITY = { all: '전체', bronze: '브론즈', silver: '실버', gold: '골드', special: '스페셜' };
export function search(f = {}) {
  const u = U(), wl = Object.fromEntries(u.wl.map(w => [w.lid, w]));
  let r = pool().map(l => wl[l.lid] ? Object.assign({}, l, { cur: wl[l.lid].cur, mine: wl[l.lid].mine, status: wl[l.lid].status }) : l);
  if (f.q) { const q = f.q.trim().toLowerCase(); if (q) r = r.filter(l => l.card.name.toLowerCase().includes(q)); }
  if (f.quality && f.quality !== 'all') r = r.filter(l => { const t = tierOf(l.card.ovr, l.card.special); return f.quality === 'special' ? t === 'icon' : f.quality === 'gold' ? (t === 'gold' || t === 'totw') : t === f.quality; });
  if (f.pos && f.pos !== 'all') r = r.filter(l => f.pos === 'GK' ? l.card.pos === 'GK' : posGroup(l.card.pos) === f.pos);
  if (f.nat && f.nat !== 'all') r = r.filter(l => l.card.nat === f.nat);
  if (f.lg && f.lg !== 'all') r = r.filter(l => l.card.lg === f.lg);
  if (f.minB) r = r.filter(l => l.bin >= f.minB);
  if (f.maxB) r = r.filter(l => l.bin <= f.maxB);
  return r.sort((a, b) => a.until - b.until);
}
function findListing(lid) { return pool().find(l => l.lid === lid) || U().wl.find(w => w.lid === lid && (w.status === 'top' || w.status === 'outbid')); }
export function buyNow(lid) {
  const u = U(), L = findListing(lid); if (!L) return { err: '이미 끝난 매물이에요' };
  const w = u.wl.find(x => x.lid === lid), esc = w && w.status === 'top' ? w.mine : 0;
  if (C().coins + esc < L.bin) return { err: '코인이 부족해요' };
  C().coins += esc; C().coins -= L.bin;
  const c = career.addCard(Object.assign({}, L.card, { id: Math.random().toString(36).slice(2, 10) }));
  u.gone[lid] = 1; if (w) w.status = 'won'; u.cnt.bought++; log(`${c.name} 영입 (${L.bin.toLocaleString()})`, 'buy'); save();
  return { ok: true, card: c };
}
export function placeBid(lid, amount) {
  const u = U(), L = findListing(lid); if (!L) return { err: '이미 끝난 매물이에요' };
  const min = L.cur ? nextBid(L.cur) : L.start;
  if (amount < min) return { err: `최소 입찰가는 ${min.toLocaleString()} 이에요` };
  if (amount >= L.bin) return buyNow(lid);
  let w = u.wl.find(x => x.lid === lid);
  const esc = w && w.status === 'top' ? w.mine : 0;
  if (C().coins + esc < amount) return { err: '코인이 부족해요' };
  C().coins += esc - amount;
  if (!w) { w = { lid, card: L.card, bin: L.bin, start: L.start, until: L.until }; u.wl.unshift(w); }
  w.cur = amount; w.mine = amount; w.status = 'top'; save();
  return { ok: true };
}
export function watch(lid) { const u = U(), L = findListing(lid); if (!L || u.wl.find(x => x.lid === lid)) return; u.wl.unshift({ lid, card: L.card, bin: L.bin, start: L.start, until: L.until, cur: L.cur, mine: 0, status: 'watch' }); save(); }
export function unwatch(lid) { const u = U(); u.wl = u.wl.filter(w => !(w.lid === lid && (w.status === 'watch' || w.status === 'lost' || w.status === 'won' || w.status === 'outbid'))); save(); }
export function clearWatch() { const u = U(); u.wl = u.wl.filter(w => w.status === 'top' || (w.status === 'watch' && w.until > now()) || (w.status === 'outbid' && w.until > now())); save(); }
export const watchList = () => U().wl;

// ── 판매 목록 (내 선수 올리기) ──
export const DURATIONS = [[60e3, '1분'], [5 * 60e3, '5분'], [15 * 60e3, '15분'], [60 * 60e3, '1시간']];
export function listCard(id, start, bin, dur) {
  const d = C(), u = U(), c = career.card(id);
  if (!c) return { err: '선수가 없어요' };
  if (d.squad.includes(id)) return { err: '스쿼드에 있는 선수는 올릴 수 없어요' };
  const [lo, hi] = priceRange(c);
  start = roundP(start); bin = roundP(bin);
  if (bin < lo || bin > hi) return { err: `즉시 구매가는 ${lo.toLocaleString()} ~ ${hi.toLocaleString()}` };
  if (start >= bin) start = roundP(bin - priceStep(bin));
  const v = marketValue(c), ratio = bin / v, t0 = now();
  // 결과를 미리 정해둠: 즉시 구매(시간 중간) / 경매 낙찰(끝날 때) / 안 팔림
  const pBin = ratio <= 0.85 ? 0.95 : ratio <= 1 ? 0.75 : ratio <= 1.1 ? 0.5 : ratio <= 1.25 ? 0.25 : ratio <= 1.6 ? 0.08 : 0.01;
  const r = Math.random(); let out;
  if (r < pBin) out = { kind: 'bin', at: t0 + dur * (0.15 + Math.random() * 0.75), price: bin };
  else if (start <= v * 0.95 && Math.random() < 0.7) out = { kind: 'bid', at: t0 + dur, price: Math.max(start, Math.min(roundP(bin - priceStep(bin)), roundP(v * (0.8 + Math.random() * 0.25)))) };
  else out = { kind: 'none', at: t0 + dur, price: 0 };
  d.cards = d.cards.filter(x => x.id !== id);
  u.tl.unshift({ id: 'L' + t0.toString(36), card: c, start, bin, t0, until: t0 + dur, out, status: 'active' });
  save(); return { ok: true };
}
export const transferList = () => U().tl;
export function tlBid(L) { if (L.status !== 'active' || L.out.kind !== 'bid') return 0; const k = Math.min(1, (now() - L.t0) / (L.until - L.t0)); return k < 0.3 ? 0 : roundP(L.start + (L.out.price - L.start) * Math.pow((k - 0.3) / 0.7, 1.5)); }
export function relist(lid, start, bin, dur) { const u = U(), L = u.tl.find(x => x.id === lid); if (!L || L.status !== 'expired') return { err: '다시 올릴 수 없어요' }; u.tl = u.tl.filter(x => x !== L); C().cards.push(L.card); return listCard(L.card.id, start ?? L.start, bin ?? L.bin, dur ?? DURATIONS[1][0]); }
export function unlist(lid) { const u = U(), L = u.tl.find(x => x.id === lid); if (!L || L.status === 'sold') return; u.tl = u.tl.filter(x => x !== L); C().cards.push(L.card); save(); }
export function clearSold() { const u = U(); u.tl = u.tl.filter(x => x.status !== 'sold'); save(); }

// ── 시간 흐름: 경매 끝 · 판매 처리 ──
export function tick() {
  const u = U(), t = now(), ev = [];
  for (const L of u.tl) {
    if (L.status !== 'active') continue;
    if (L.out.kind !== 'none' && t >= L.out.at) {
      const got = Math.floor(L.out.price * (1 - TAX)); C().coins += got; L.status = 'sold'; L.soldFor = L.out.price; L.got = got; u.cnt.sold++;
      ev.push({ kind: 'sold', msg: `${L.card.name} 판매 완료 · +${got.toLocaleString()} 코인 (세금 5%)` }); log(`${L.card.name} 판매 +${got.toLocaleString()}`, 'sell');
    } else if (t >= L.until) { L.status = 'expired'; ev.push({ kind: 'expired', msg: `${L.card.name} 판매 기간이 끝났어요 (안 팔림)` }); }
  }
  for (const w of u.wl) {
    const v = marketValue(w.card);
    if (w.status === 'top') {
      if (t >= w.until) { w.status = 'won'; u.gone[w.lid] = 1; const c = career.addCard(Object.assign({}, w.card, { id: Math.random().toString(36).slice(2, 10) })); u.cnt.bought++; ev.push({ kind: 'won', msg: `낙찰! ${c.name} 영입 (${w.mine.toLocaleString()})` }); log(`${c.name} 낙찰 ${w.mine.toLocaleString()}`, 'buy'); continue; }
      // 다른 유저가 더 높게 부를 확률 (시장가보다 싸게 불렀을수록, 끝나갈수록 높음)
      const gap = Math.max(0, (v * 1.02 - w.mine) / v), late = w.until - t < 30e3 ? 3 : 1;
      if (Math.random() < Math.min(0.5, gap * 0.05 * late)) { C().coins += w.mine; w.status = 'outbid'; w.cur = nextBid(w.mine); ev.push({ kind: 'outbid', msg: `${w.card.name} 입찰에서 밀렸어요 (현재 ${w.cur.toLocaleString()})` }); }
    } else if (w.status === 'outbid' || w.status === 'watch') {
      if (t >= w.until) { w.status = w.status === 'outbid' ? 'lost' : 'expired'; u.gone[w.lid] = 1; continue; }
      if (w.cur && w.cur < v && Math.random() < 0.01) w.cur = nextBid(w.cur);
    }
  }
  if (ev.length) save();
  return ev;
}

// ═════════ SBC (스쿼드 빌딩 챌린지) ═════════
export const SBCS = [
  { id: 'base', cat: '업그레이드', name: '기초 다지기', desc: '선수 3명으로 시작하는 첫 SBC', n: 3, req: { avg: 58 }, reward: { pack: 'silver' }, rep: true, art: 'bronze' },
  { id: 'silverup', cat: '업그레이드', name: '실버 → 골드 업그레이드', desc: '실버 이상 선수로 골드 팩 받기', n: 4, req: { avg: 66, tier: ['silver', 3] }, reward: { pack: 'gold' }, rep: true, art: 'gold' },
  { id: 'hybrid', cat: '업그레이드', name: '하이브리드 리그', desc: '서로 다른 리그를 섞어서', n: 5, req: { avg: 72, diffLg: 3 }, reward: { pack: 'rare' }, rep: true, art: 'gold' },
  { id: 'nation', cat: '업그레이드', name: '국가 대항전', desc: '같은 국적 선수를 모아서', n: 5, req: { avg: 70, sameNat: 3 }, reward: { coins: 8000 }, rep: true, art: 'totw' },
  { id: 'pick82', cat: '업그레이드', name: '82+ 프로모 업그레이드', desc: '골드 선수 7명으로 프로모 팩', n: 7, req: { avg: 78, tier: ['gold', 5] }, reward: { pack: 'promo' }, rep: true, art: 'tots' },
  { id: 'ankara', cat: '선수', name: 'TOTW 황희찬', desc: '이번 주의 팀 선정 · 한 번만', n: 7, req: { avg: 80, tier: ['gold', 4] }, reward: { card: { name: '황희찬', pos: 'ST', ovr: 91, nat: 'KOR', club: 'bsm' } }, art: 'totw' },
  { id: 'simin', cat: '선수', name: 'ICON 심민성', desc: '전설의 미드필더 · 한 번만', n: 9, req: { avg: 83, sameLg: 3 }, reward: { card: { name: '심민성', pos: 'CM', ovr: 94, nat: 'KOR', club: 'sbw' } }, art: 'toty' },
  { id: 'wall', cat: '선수', name: 'TOTS 박치기', desc: '철벽 센터백 · 한 번만', n: 6, req: { avg: 79, sameNat: 2 }, reward: { card: { name: '박치기', pos: 'CB', ovr: 90, nat: 'KOR', club: 'ics' } }, art: 'tots' },
  { id: 'daily', cat: '도전', name: '오늘의 도전', desc: '하루 한 번 · 리그 4개 섞기', n: 4, req: { avg: 62, diffLg: 4 }, reward: { coins: 2500, xp: 200 }, dailyRep: true, art: 'special' },
];
const tierRank = { bronze: 0, silver: 1, gold: 2, totw: 2, icon: 3 };
export function sbcCheck(s, cards) {
  const out = [];
  const avg = cards.length ? cards.reduce((a, c) => a + c.ovr, 0) / cards.length : 0;
  out.push({ ok: cards.length === s.n, txt: `선수 ${s.n}명`, v: `${cards.length}/${s.n}` });
  if (s.req.avg) out.push({ ok: cards.length === s.n && Math.round(avg) >= s.req.avg, txt: `팀 평균 OVR ${s.req.avg} 이상`, v: cards.length ? Math.round(avg) : '-' });
  if (s.req.tier) { const [t, k] = s.req.tier, n = cards.filter(c => tierRank[tierOf(c.ovr, c.special)] >= tierRank[t]).length; out.push({ ok: n >= k, txt: `${t === 'gold' ? '골드' : t === 'silver' ? '실버' : t} 이상 ${k}명`, v: `${n}/${k}` }); }
  if (s.req.diffLg) { const n = new Set(cards.map(c => c.lg)).size; out.push({ ok: n >= s.req.diffLg, txt: `서로 다른 리그 ${s.req.diffLg}개 이상`, v: `${n}/${s.req.diffLg}` }); }
  if (s.req.sameNat) { const m = {}; cards.forEach(c => m[c.nat] = (m[c.nat] || 0) + 1); const n = Math.max(0, ...Object.values(m)); out.push({ ok: n >= s.req.sameNat, txt: `같은 국적 ${s.req.sameNat}명 이상`, v: `${n}/${s.req.sameNat}` }); }
  if (s.req.sameLg) { const m = {}; cards.forEach(c => m[c.lg] = (m[c.lg] || 0) + 1); const n = Math.max(0, ...Object.values(m)); out.push({ ok: n >= s.req.sameLg, txt: `같은 리그 ${s.req.sameLg}명 이상`, v: `${n}/${s.req.sameLg}` }); }
  return out;
}
export function sbcAvailable(s) { const u = U(), d = u.sbc[s.id]; if (s.rep) return true; if (s.dailyRep) return !d || d.day !== today(); return !d; }
export const sbcDone = (s) => { const d = U().sbc[s.id]; return d ? d.n || 1 : 0; };
// 제출할 수 있는 선수: 스쿼드에 없는 내 선수
export const sbcPool = () => career.bench();
export function sbcAuto(s) {
  const pool = [...sbcPool()].sort((a, b) => a.ovr - b.ovr); if (pool.length < s.n) return pool.map(c => c.id);
  let pick = pool.slice(0, s.n); const avgOk = () => !s.req.avg || Math.round(pick.reduce((a, c) => a + c.ovr, 0) / s.n) >= s.req.avg;
  // 평균이 모자라면 가장 낮은 선수를 남는 선수 중 높은 순으로 교체
  // 평균이 모자라면: 가장 낮은 선수를 '그보다 조금 높은' 남는 선수로 바꿈 (특급 선수는 되도록 아낌)
  const rest = pool.slice(s.n); let g = 0;
  while (!avgOk() && g++ < 300) {
    pick.sort((a, b) => a.ovr - b.ovr); const lo = pick[0];
    const i = rest.findIndex(c => c.ovr > lo.ovr && !c.special); const j = i >= 0 ? i : rest.findIndex(c => c.ovr > lo.ovr);
    if (j < 0) break; pick[0] = rest[j]; rest.splice(j, 1, lo); rest.sort((a, b) => a.ovr - b.ovr);
  }
  return pick.map(c => c.id);
}
export function sbcSubmit(s, ids) {
  const u = U(), cards = ids.map(id => career.card(id)).filter(Boolean);
  if (!sbcAvailable(s)) return { err: '이미 완료했어요' };
  if (cards.some(c => C().squad.includes(c.id))) return { err: '스쿼드 선수는 제출할 수 없어요' };
  if (!sbcCheck(s, cards).every(r => r.ok)) return { err: '조건을 모두 채워야 해요' };
  C().cards = C().cards.filter(c => !ids.includes(c.id));
  const d = u.sbc[s.id] || { n: 0 }; d.n++; d.day = today(); u.sbc[s.id] = d; u.cnt.sbc++;
  const got = grant(s.reward); log(`SBC ${s.name} 완료`, 'sbc'); save();
  return { ok: true, got };
}

// ═════════ 목표 · 시즌 진행 ═════════
function daily() { const u = U(); if (u.daily.day !== today()) u.daily = { day: today(), m: 0, g: 0, w: 0, claimed: {} }; return u.daily; }
export const OBJECTIVES = {
  daily: [
    { id: 'd_m', name: '오늘 경기 1번 하기', get: () => daily().m, goal: 1, reward: { coins: 500, xp: 100 } },
    { id: 'd_g', name: '오늘 골 2개 넣기', get: () => daily().g, goal: 2, reward: { pack: 'silver', xp: 150 } },
    { id: 'd_w', name: '오늘 1승 하기', get: () => daily().w, goal: 1, reward: { coins: 1000, xp: 200 } },
  ],
  mile: [
    { id: 's_m5', name: '경기 5번 하기', get: () => C().matches, goal: 5, reward: { pack: 'gold', xp: 300 } },
    { id: 's_m20', name: '경기 20번 하기', get: () => C().matches, goal: 20, reward: { pack: 'jumbo', xp: 600 } },
    { id: 's_g10', name: '골 10개 넣기', get: () => C().goals, goal: 10, reward: { coins: 3000, xp: 300 } },
    { id: 's_w5', name: '5승 하기', get: () => C().wins, goal: 5, reward: { pack: 'rare', xp: 400 } },
    { id: 's_p5', name: '팩 5개 열기', get: () => U().cnt.packs, goal: 5, reward: { pack: 'rare', xp: 250 } },
    { id: 's_b3', name: '이적시장에서 선수 3명 영입', get: () => U().cnt.bought, goal: 3, reward: { coins: 2500, xp: 250 } },
    { id: 's_s3', name: '이적시장에서 선수 3명 판매', get: () => U().cnt.sold, goal: 3, reward: { coins: 2500, xp: 250 } },
    { id: 's_sbc2', name: 'SBC 2개 완료', get: () => U().cnt.sbc, goal: 2, reward: { pack: 'gold', xp: 300 } },
    { id: 's_lv5', name: '내 선수 +5 강화', get: () => C().level, goal: 5, reward: { pack: 'promo', xp: 500 } },
    { id: 's_ch25', name: '팀 케미 25 이상 만들기', get: () => career.chem().total, goal: 25, reward: { coins: 5000, xp: 400 } },
    { id: 's_div7', name: '디비전 7 달성', get: () => 10 - divOf(U().rv.best).div + 1, goal: 4, show: () => `디비전 ${divOf(U().rv.best).name}`, reward: { pack: 'jumbo', xp: 500 } },
  ],
};
export function objState(o, group) { const v = o.get(), done = v >= o.goal, u = U(), claimed = group === 'daily' ? !!daily().claimed[o.id] : !!u.claimed[o.id]; return { v: Math.min(v, o.goal), done, claimed }; }
export function claimObj(o, group) { const st = objState(o, group); if (!st.done || st.claimed) return null; if (group === 'daily') daily().claimed[o.id] = 1; else U().claimed[o.id] = 1; const got = grant(o.reward); save(); return got; }
export const objClaimable = () => eventsClaimable() + ['daily', 'mile'].reduce((n, g) => n + OBJECTIVES[g].filter(o => { const s = objState(o, g); return s.done && !s.claimed; }).length, 0) + seasonClaimable().length;
// 시즌 진행 (레벨 30)
export const XP_LV = 500, MAX_SLV = 30;
export const seasonLv = () => Math.min(MAX_SLV, Math.floor(U().xp / XP_LV) + 1);
export function seasonReward(l) { return l % 10 === 0 ? { pack: l === 30 ? 'promo' : 'jumbo' } : l % 5 === 0 ? { pack: 'rare' } : l % 2 === 0 ? { pack: 'gold' } : { coins: 400 + l * 100 }; }
export const seasonClaimable = () => { const r = []; for (let l = 2; l <= seasonLv(); l++) if (!U().lvClaimed[l]) r.push(l); return r; };
export function claimSeason(l) { const u = U(); if (l > seasonLv() || u.lvClaimed[l]) return null; u.lvClaimed[l] = 1; return grant(seasonReward(l)); }

// ═════════ 디비전 라이벌스 ═════════
// 디비전 10 → 1 → 엘리트. 디비전마다 12점 (승 +3, 무 +1, 패 0 · 디비전 5 부터는 패 -1)
export const DIV_PTS = 12;
export function divOf(rp) {
  const k = Math.floor(rp / DIV_PTS);
  if (k >= 10) return { div: 0, name: '엘리트', stage: DIV_PTS, of: DIV_PTS, elite: true };
  return { div: 10 - k, name: String(10 - k), stage: rp - k * DIV_PTS, of: DIV_PTS };
}
const WEEK_REWARD = { 10: 1500, 9: 2000, 8: 2500, 7: 3200, 6: 4000, 5: 5000, 4: 6500, 3: 8000, 2: 10000, 1: 13000, 0: 18000 };
export const weeklyReward = (div) => ({ coins: WEEK_REWARD[div], pack: div <= 3 ? 'jumbo' : div <= 7 ? 'rare' : 'gold' });
function rvWeek() { const rv = U().rv, w = weekNo(); if (rv.week !== w) { rv.week = w; rv.wm = 0; rv.ww = 0; } return rv; }
export const rivals = () => rvWeek();
export const weeklyReady = () => { const rv = rvWeek(); return rv.wm >= 3 && rv.claimed !== rv.week; };
export function claimWeekly() { const rv = rvWeek(); if (!weeklyReady()) return null; rv.claimed = rv.week; return grant(weeklyReward(divOf(rv.rp).div)); }
export function setMode(m) { const u = U(); u.mode = m; u.last = m; save(); }
export const mode = () => U().mode;
export const myPacks = () => U().myPacks;
export function openMyPack(i) { const u = U(), pid = u.myPacks[i]; if (!pid) return null; u.myPacks.splice(i, 1); save(); return career.openPack(pid, true); }
export const activity = () => U().log;


// ═════════ 라이브 이벤트 (FC 26 스타일: 참가 조건 · 승리 보상 · 기간) ═════════
const DAY = 864e5;
const weekStart = () => (weekNo() * 7 - 3) * DAY; // 이번 주 월요일 0시(UTC)
export const EVENTS = [
  { id: 'goldrush', name: '골드 러시', desc: '골드 선수만 출전하는 주중 이벤트', d0: 0, dur: 4, req: { minEach: 75 }, reqTxt: '스쿼드 전원 OVR 75 이상', win: { coins: 1200 }, goal: 3, prize: { pack: 'rare' }, art: 'gold' },
  { id: 'nation', name: '싱글 네이션 컵', desc: '같은 국적으로 뭉친 팀만', d0: 1, dur: 3, req: { sameNat: 5 }, reqTxt: '같은 국적 5명 이상', win: { coins: 1500 }, goal: 3, prize: { pack: 'jumbo' }, art: 'totw' },
  { id: 'bronze', name: '브론즈 대작전', desc: '낮은 등급 선수들의 반란', d0: 2, dur: 3, req: { maxAvg: 66 }, reqTxt: '팀 평균 OVR 66 이하', win: { coins: 800 }, goal: 3, prize: { pack: 'gold', xp: 300 }, art: 'bronze' },
  { id: 'mixed', name: '리그 믹스 갈런틀릿', desc: '서로 다른 리그를 섞어 5경기', d0: 3, dur: 3, req: { diffLg: 4 }, reqTxt: '서로 다른 리그 4개 이상', win: { coins: 1000 }, goal: 5, prize: { pack: 'promo' }, art: 'tots' },
  { id: 'weekend', name: '주말 토너먼트', desc: '녹아웃 방식 · 주말에만 열려요', d0: 5, dur: 2, req: {}, reqTxt: '조건 없음', win: { coins: 2000, xp: 200 }, goal: 4, prize: { pack: 'jumbo' }, art: 'toty' },
];
export function evTime(e) { const st = weekStart() + e.d0 * DAY, en = st + e.dur * DAY, t = now(); return { st, en, live: t >= st && t < en, upcoming: t < st, ended: t >= en, isNew: t >= st && t - st < DAY }; }
function evState(e) { const u = U(); u.ev = u.ev || {}; const k = e.id + '@' + weekNo(); return u.ev[k] = u.ev[k] || { m: 0, w: 0, claimed: 0 }; }
export const evProgress = (e) => evState(e);
export function evCheck(e) {
  const sq = career.squadCards().filter(c => !c.me), out = [];
  const r = e.req;
  if (r.minEach) { const n = sq.filter(c => c.ovr >= r.minEach).length; out.push({ ok: n === sq.length, txt: e.reqTxt, v: `${n}/${sq.length}` }); }
  if (r.sameNat) { const m = {}; sq.forEach(c => m[c.nat] = (m[c.nat] || 0) + 1); const n = Math.max(0, ...Object.values(m)); out.push({ ok: n >= r.sameNat, txt: e.reqTxt, v: `${n}/${r.sameNat}` }); }
  if (r.maxAvg) { const a = Math.round(sq.reduce((x, c) => x + c.ovr, 0) / Math.max(1, sq.length)); out.push({ ok: a <= r.maxAvg, txt: e.reqTxt, v: String(a) }); }
  if (r.diffLg) { const n = new Set(sq.map(c => c.lg)).size; out.push({ ok: n >= r.diffLg, txt: e.reqTxt, v: `${n}/${r.diffLg}` }); }
  if (!out.length) out.push({ ok: true, txt: e.reqTxt, v: '' });
  return out;
}
export const evReady = (e) => evTime(e).live && evCheck(e).every(r => r.ok);
export function claimEvent(e) { const s = evState(e); if (s.w < e.goal || s.claimed) return null; s.claimed = 1; return grant(e.prize); }
export const eventsClaimable = () => EVENTS.filter(e => { const s = evState(e); return s.w >= e.goal && !s.claimed; }).length;
// 챔피언스: 디비전 3 이상만
export const champsOpen = () => divOf(rvWeek().rp).div <= 3;
export const lastMode = () => U().last || null;

// 경기 · 팩 기록
let lastMatch = null;
career.on('pack', () => { U().cnt.packs++; save(); });
career.on('match', ({ win, draw, goals }) => {
  const u = U(), d = daily(); d.m++; d.g += goals; if (win) d.w++;
  u.xp += (win ? 300 : draw ? 150 : 100) + goals * 50;
  lastMatch = null;
  if (u.mode && u.mode.startsWith('ev:')) {
    const e = EVENTS.find(x => 'ev:' + x.id === u.mode);
    if (e) { const st = evState(e); st.m++; if (win) { st.w++; grant(e.win); } lastMatch = { ev: e.name, w: st.w, goal: e.goal, win }; }
  }
  if (u.mode === 'champs' && win) grant({ coins: 2500, xp: 200 });
  if (u.mode === 'rivals') {
    const rv = rvWeek(), before = divOf(rv.rp);
    rv.rp = Math.max(Math.floor(rv.rp / DIV_PTS) * DIV_PTS - (before.div <= 5 ? 0 : 0), rv.rp + (win ? 3 : draw ? 1 : before.div <= 5 && !before.elite ? -1 : 0));
    rv.rp = Math.max(0, rv.rp); rv.best = Math.max(rv.best, rv.rp); rv.wm++; if (win) rv.ww++;
    const after = divOf(rv.rp); lastMatch = { rp: win ? 3 : draw ? 1 : 0, up: after.div !== before.div ? after.name : null };
  }
  save();
});
export const lastMatchInfo = () => lastMatch;
export { NATIONS, LEAGUES, CLUBS };

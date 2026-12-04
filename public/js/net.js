import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getDatabase, ref, set, update, push, remove, onValue, onChildAdded, onChildChanged, onDisconnect, serverTimestamp, get } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

export const firebaseConfig = {
  apiKey: 'AIzaSyBQS4FtY1xiueFM9OWXIOt_N9BeZko6KxA',
  authDomain: 'game---7.firebaseapp.com',
  databaseURL: 'https://game---7-default-rtdb.firebaseio.com',
  projectId: 'game---7',
  storageBucket: 'game---7.firebasestorage.app',
  messagingSenderId: '584180261131',
  appId: '1:584180261131:web:8b697fc25ca82b4588c20e',
  measurementId: 'G-45VDEHYH60',
};
const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
export const auth = getAuth(app);
const authUser = await new Promise((res) => { const t = setTimeout(() => res(null), 7000); const un = onAuthStateChanged(auth, (u) => { if (u) { clearTimeout(t); un(); res(u); } else signInAnonymously(auth).catch((e) => { console.warn('[auth] 익명 로그인 실패:', e.code, '· Firebase 콘솔 > Authentication > 로그인 방법에서 익명을 켜 주세요'); clearTimeout(t); res(null); }); }); });

export const uid = (() => { try { let u = localStorage.getItem('stadium-uid'); if (!u) { u = 'u' + Math.random().toString(36).slice(2, 10); localStorage.setItem('stadium-uid', u); } return u; } catch { return 'u' + Math.random().toString(36).slice(2, 10); } })();
const rnd = (n) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map((x) => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join(''); };
export const key = (() => { try { let k = localStorage.getItem('stadium-key'); if (!k) { k = rnd(20); localStorage.setItem('stadium-key', k); } return k; } catch { return rnd(20); } })();
async function claim(code, k) {
  if (!auth.currentUser) return false;
  try { await set(ref(db, `sec/${code}`), k); } catch {}
  try { await set(ref(db, `owners/${code}/${auth.currentUser.uid}`), k); return true; } catch { return false; }
}
export let owned = authUser ? await claim(uid, key) : false;
export async function adopt(code, k) {
  code = String(code).replace(/[^a-z0-9]/gi, ''); k = String(k || '').replace(/[^a-z0-9]/gi, '');
  if (!(await claim(code, k || key))) throw new Error(k ? '복구 키가 맞지 않아요' : '이 계정은 복구 키가 필요해요 (코드-키 형식)');
  return { code, key: k || key, data: await cloudLoad(code) };
}
const ipKey = (async () => {
  for (const [u, pick] of [['https://api64.ipify.org?format=json', (t) => JSON.parse(t).ip], ['https://ipv4.icanhazip.com', (t) => t.trim()], ['https://api.ipify.org?format=json', (t) => JSON.parse(t).ip]]) {
    try { const c = new AbortController(); setTimeout(() => c.abort(), 3500); const r = await fetch(u, { signal: c.signal, cache: 'no-store' }); if (!r.ok) continue; const ip = String(pick(await r.text()) || '').trim(); if (/^[0-9a-f.:]{3,45}$/i.test(ip)) return ip; } catch {}
  }
  return '';
})();
export async function guardWatch(name, cb) {
  const st = { ban: null, ipBan: null, maint: false, notice: '', admin: false }, now = () => Date.now();
  const live = (b) => b && (!b.until || b.until > now()) ? b : null;
  const fire = () => cb({ ...st, block: live(st.ban) || live(st.ipBan) });
  const ipRaw = await ipKey, ip = ipRaw.replace(/[^0-9a-f]/gi, '_'), a = auth.currentUser ? auth.currentUser.uid : '';
  if (owned) update(ref(db, `seen/${uid}`), { name: String(name || '').slice(0, 24), ip: ipRaw, a, at: serverTimestamp(), ua: navigator.userAgent.slice(0, 140) }).catch(() => {});
  const w = (path, f) => onValue(ref(db, path), (s) => { f(s.val()); fire(); }, () => {});
  w(`bans/uid/${uid}`, (v) => { st.ban = v; });
  if (a) w(`bans/auth/${a}`, (v) => { if (v) st.ban = st.ban || v; });
  if (ip) w(`bans/ip/${ip}`, (v) => { st.ipBan = v; });
  w('config/maint', (v) => { st.maint = v === true; });
  w('config/notice', (v) => { st.notice = v && v.text ? String(v.text) : ''; });
}

const subs = []; const off = (f) => { subs.push(f); return f; };
function clearSubs() { while (subs.length) { try { subs.pop()(); } catch {} } }

export function watchRooms(cb) {
  return onValue(ref(db, 'rooms'), (snap) => {
    const v = snap.val() || {}, now = Date.now(), out = [];
    for (const [id, r] of Object.entries(v)) {
      if (!r || !r.host || r.rk) continue;
      if (r.createdAt && now - r.createdAt > 3 * 3600 * 1000) continue;
      out.push({ id, name: r.name, hostName: r.hostName, kind: r.kind, state: r.state, n: r.players ? Object.keys(r.players).length : 0 });
    }
    out.sort((a, b) => (a.state === 'wait' ? 0 : 1) - (b.state === 'wait' ? 0 : 1));
    cb(out);
  }, (err) => cb(null, err));
}

export const room = { id: null, host: false, data: null };
export async function cloudSave(json, logo) { if (!owned && auth.currentUser) owned = await claim(uid, key); if (!owned) throw new Error(auth.currentUser ? '이 기기는 계정 소유 기기가 아니에요 · 복구 코드로 불러오세요' : '로그인 안 됨 (익명 로그인 꺼짐)'); return update(ref(db, `users/${uid}`), { at: Date.now(), data: json, logo: logo || null }); }
export async function cloudLoad(code) { const v = (await get(ref(db, `users/${String(code).replace(/[^a-z0-9]/gi, '')}`))).val(); return v || null; }
export async function cloudLogo(code) { const v = (await get(ref(db, `logos/${String(code).replace(/[^a-z0-9]/gi, '')}`))).val(); return typeof v === 'string' ? v : null; }
export async function logoStatus() { const g = async (p) => { try { return (await get(ref(db, p))).val(); } catch { return null; } }; const [ok, q, rej] = await Promise.all([g(`logos/${uid}`), g(`logoQ/${uid}`), g(`logoRej/${uid}`)]); return { ok, q, rej }; }
export function submitLogo(logo, meta) { if (!owned) return Promise.resolve(); return logo ? set(ref(db, `logoQ/${uid}`), { logo, at: serverTimestamp(), name: String(meta.name || '').slice(0, 24), club: String(meta.club || '').slice(0, 24) }) : remove(ref(db, `logoQ/${uid}`)); }
export async function nameStatus() { const g = async (p) => { try { return (await get(ref(db, p))).val(); } catch { return null; } }; const [ok, q, rej] = await Promise.all([g(`names/${uid}`), g(`nameQ/${uid}`), g(`nameRej/${uid}`)]); return { ok, q, rej }; }
export function submitName(o) { if (!owned) return Promise.resolve(); return o ? set(ref(db, `nameQ/${uid}`), { name: String(o.name).slice(0, 24), club: String(o.club).slice(0, 24), rawName: String(o.rawName).slice(0, 12), rawClub: String(o.rawClub).slice(0, 18), at: serverTimestamp() }) : remove(ref(db, `nameQ/${uid}`)); }
export function clearNameRej() { return remove(ref(db, `nameRej/${uid}`)).catch(() => {}); }
export function clearLogoRej() { return remove(ref(db, `logoRej/${uid}`)).catch(() => {}); }
export async function findRanked(exceptId, size = 1) {
  const v = (await get(ref(db, 'rooms'))).val() || {}, now = Date.now(), out = [];
  for (const [id, r] of Object.entries(v)) {
    if (!r || !r.rk || r.state !== 'wait' || id === exceptId || !r.players || r.host === uid || (r.size || 1) !== size || r.solo) continue;
    if (Object.keys(r.players).length !== size || (r.createdAt && now - r.createdAt > 120000)) continue;
    out.push({ id, at: r.createdAt || 0, div: r.div });
  }
  out.sort((a, b) => a.id < b.id ? -1 : 1);
  return out;
}
let presRef = null;
export function setPresence(info) { if (!owned) return Promise.resolve();
  if (!presRef) { presRef = ref(db, `presence/${uid}`); onDisconnect(presRef).remove(); }
  lastPres = info;
  return set(presRef, { ...info, at: Date.now() });
}
let lastPres = null, held = false;
export const fb = { on: true };
function watchConn() {
  let was = true;
  onValue(ref(db, '.info/connected'), (s) => {
    fb.on = !!s.val();
    if (!fb.on) { was = false; return; }
    if (was) return; was = true;
    if (presRef && lastPres) { onDisconnect(presRef).remove(); set(presRef, { ...lastPres, at: Date.now() }).catch(() => {}); }
    if (room.id && !held) armRoom();
    if (room.id && !room.host) { reTries = 0; if (!link.p2p) guestConnect().catch(() => {}); }
  });
}
function armRoom() {
  if (!room.id) return;
  if (room.host) onDisconnect(ref(db, `rooms/${room.id}`)).remove();
  else { onDisconnect(ref(db, `rooms/${room.id}/players/${uid}`)).remove(); onDisconnect(ref(db, `rooms/${room.id}/in/${uid}`)).remove(); }
}
export function matchHold() {
  if (!room.id) return; held = true;
  if (room.host) onDisconnect(ref(db, `rooms/${room.id}`)).cancel().catch(() => {});
  else { onDisconnect(ref(db, `rooms/${room.id}/players/${uid}`)).cancel().catch(() => {}); onDisconnect(ref(db, `rooms/${room.id}/in/${uid}`)).cancel().catch(() => {}); }
}
export function matchRelease() { if (!held) return; held = false; armRoom(); }
export function relink() { if (!room.id || room.host) return; reTries = 0; guestConnect().catch(() => {}); }
export function watchPresence(code, cb) { return onValue(ref(db, `presence/${String(code).replace(/[^a-z0-9]/gi, '')}`), (s) => cb(s.val())); }
export function sendInbox(to, msg) { return push(ref(db, `inbox/${String(to).replace(/[^a-z0-9]/gi, '')}`), { ...msg, from: uid, at: Date.now() }); }
export function watchInbox(cb) { return onChildAdded(ref(db, `inbox/${uid}`), (s) => cb(s.key, s.val())); }
export function dropInbox(key) { return remove(ref(db, `inbox/${uid}/${key}`)); }
export async function createParty(me) {
  const r = push(ref(db, 'parties'));
  await set(r, { leader: uid, at: Date.now(), members: { [uid]: { ...me, at: Date.now() } } });
  onDisconnect(r).remove(); return r.key;
}
export async function joinParty(id, me) {
  const v = (await get(ref(db, `parties/${id}`))).val(); if (!v || !v.members) return false;
  if (Object.keys(v.members).length >= 2 && !v.members[uid]) return false;
  const m = ref(db, `parties/${id}/members/${uid}`); await set(m, { ...me, at: Date.now() }); onDisconnect(m).remove(); return true;
}
export function watchParty(id, cb) { return onValue(ref(db, `parties/${id}`), (s) => cb(s.val())); }
export function setParty(id, o) { return update(ref(db, `parties/${id}`), o); }
export async function leaveParty(id, leader) { if (leader) await remove(ref(db, `parties/${id}`)); else await remove(ref(db, `parties/${id}/members/${uid}`)); }
export function markRanked(o) { if (room.id && room.host) return update(ref(db, `rooms/${room.id}`), { rk: 1, ...o }); return Promise.resolve(); }
export async function createRoom(name, kind, me) {
  const r = push(ref(db, 'rooms'));
  await set(r, { name, kind, host: uid, hostName: me.name, state: 'wait', createdAt: serverTimestamp(), players: { [uid]: { ...me, team: 0, joinedAt: Date.now() } } });
  onDisconnect(r).remove();
  room.id = r.key; room.host = true; return r.key;
}
export async function joinRoom(id, me, forceTeam) {
  const pr = ref(db, `rooms/${id}/players`);
  const ps = (await get(pr)).val() || {};
  const cnt = [0, 0]; for (const p of Object.values(ps)) cnt[p.team ? 1 : 0]++;
  const team = forceTeam === 0 || forceTeam === 1 ? forceTeam : cnt[1] < cnt[0] ? 1 : cnt[0] <= cnt[1] ? 0 : 1;
  const mine = ref(db, `rooms/${id}/players/${uid}`);
  await set(mine, { ...me, team, joinedAt: Date.now() });
  onDisconnect(mine).remove(); onDisconnect(ref(db, `rooms/${id}/in/${uid}`)).remove();
  room.id = id; room.host = false; return id;
}
export function watchRoom(cb) { return off(onValue(ref(db, `rooms/${room.id}`), (s) => { room.data = s.val(); cb(room.data); })); }
export function setPos(pos) { if (room.id) update(ref(db, `rooms/${room.id}/players/${uid}`), { pos: pos || null }); }
export function setOpts(o) { if (room.id && room.host) return update(ref(db, `rooms/${room.id}/opts`), o); return Promise.resolve(); }
export function setTeam(team) { if (room.id) update(ref(db, `rooms/${room.id}/players/${uid}`), { team }); }
export async function leaveRoom() {
  const id = room.id; clearSubs(); closeP2P(); held = false; room.id = null; room.data = null;
  if (!id) return;
  if (room.host) await remove(ref(db, `rooms/${id}`)); else { await remove(ref(db, `rooms/${id}/players/${uid}`)); await remove(ref(db, `rooms/${id}/in/${uid}`)); }
  room.host = false;
}
export function startMatch(lineup, extra) { return update(ref(db, `rooms/${room.id}`), { state: 'play', startAt: Date.now(), lineup, ...(extra || {}) }); }
export function backToWait() { return update(ref(db, `rooms/${room.id}`), { state: 'wait' }); }

const TURN = { app: '', key: '' };
const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }, { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp', 'turns:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' }];
let iceCache = null;
async function iceConfig() {
  if (iceCache) return iceCache;
  let servers = STUN;
  if (TURN.app && TURN.key) {
    try { const r = await fetch(`https://${TURN.app}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(TURN.key)}`); if (r.ok) { const t = await r.json(); if (Array.isArray(t) && t.length) servers = STUN.concat(t); } } catch (e) { console.warn('TURN 정보 못 받음 → STUN 만', e); }
  }
  iceCache = { iceServers: servers, iceCandidatePoolSize: 4 };
  return iceCache;
}
const peers = {};
let hostPeer = null;
let onIn = null, onAct = null, onSnapCb = null, onPongCb = null;
const open = (ch) => ch && ch.readyState === 'open';
export const link = { p2p: false, peers: 0 };
export function stopP2P() { closeP2P(); }
function closeP2P() {
  hostRtc = false; if (reT) { clearTimeout(reT); reT = null; } reTries = 0;
  for (const k of Object.keys(peers)) { try { peers[k].pc.close(); } catch {} delete peers[k]; }
  if (hostPeer) { try { hostPeer.pc.close(); } catch {} hostPeer = null; }
  link.p2p = false; link.peers = 0;
}
function wireChannel(ch, onMsg) { ch.onmessage = (e) => { let d; try { d = JSON.parse(e.data); } catch { return; } onMsg(d); }; }
let reT = null, reTries = 0;
function reconnectSoon() {
  if (reT || !room.id || room.host || reTries >= 8) return;
  reT = setTimeout(() => { reT = null; reTries++; if (room.id && !room.host && !link.p2p) guestConnect().catch(() => {}); }, Math.min(4000, 600 * (reTries + 1)));
}
if (typeof window !== 'undefined') window.addEventListener('online', () => { if (room.id && !room.host) { reTries = 0; guestConnect().catch(() => {}); } });
let hostRtc = false;
export function prewarm() {
  if (!room.id || typeof RTCPeerConnection === 'undefined') return;
  if (room.host) {
    if (hostRtc === room.id) return; hostRtc = room.id;
    off(onChildAdded(ref(db, `rooms/${room.id}/rtc`), (s) => { const v = s.val(); if (v && v.offer && s.key !== uid) hostAccept(s.key, v.offer).catch(() => {}); }));
    off(onChildChanged(ref(db, `rooms/${room.id}/rtc`), (s) => { const v = s.val(); if (v && v.offer && !v.answer && s.key !== uid) hostAccept(s.key, v.offer).catch(() => {}); }));
  } else if (!hostPeer) guestConnect().catch(() => {});
}
export function linkInfo() { return room.host ? { ok: allP2P(), n: link.peers } : { ok: link.p2p, n: link.p2p ? 1 : 0 }; }
async function guestConnect() {
  const base = `rooms/${room.id}/rtc/${uid}`;
  if (hostPeer) { try { hostPeer.pc.close(); } catch {} hostPeer = null; link.p2p = false; }
  const pc = new RTCPeerConnection(await iceConfig());
  const u = pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 });
  const r = pc.createDataChannel('r', { ordered: true });
  hostPeer = { pc, u, r };
  const onMsg = (d) => { if (d.t === 's' && onSnapCb) onSnapCb(d); else if (d.t === 'pong' && onPongCb) onPongCb(d.c); };
  wireChannel(u, onMsg); wireChannel(r, onMsg);
  const upd = () => { link.p2p = open(u) && open(r); };
  u.onopen = r.onopen = u.onclose = r.onclose = upd;
  pc.onconnectionstatechange = () => { const st = pc.connectionState; if (st === 'failed' || st === 'closed' || st === 'disconnected') { link.p2p = false; if (st !== 'closed' && hostPeer && hostPeer.pc === pc) reconnectSoon(); } else if (st === 'connected') reTries = 0; };
  pc.onicecandidate = (e) => { if (e.candidate) push(ref(db, base + '/gi'), JSON.stringify(e.candidate)); };
  await remove(ref(db, base)); onDisconnect(ref(db, base)).remove();
  const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
  await set(ref(db, base + '/offer'), JSON.stringify(pc.localDescription));
  off(onValue(ref(db, base + '/answer'), async (s) => { const v = s.val(); if (!v || pc.currentRemoteDescription) return; try { await pc.setRemoteDescription(JSON.parse(v)); } catch (e) { console.warn('p2p answer', e); } }));
  off(onChildAdded(ref(db, base + '/hi'), (s) => { if (pc.signalingState === 'closed') return; try { pc.addIceCandidate(JSON.parse(s.val())).catch(() => {}); } catch {} }));
}
async function hostAccept(guest, offerStr) {
  if (peers[guest] && peers[guest].offer === offerStr) return;
  if (peers[guest]) { try { peers[guest].pc.close(); } catch {} }
  const base = `rooms/${room.id}/rtc/${guest}`;
  const P = { pc: null, u: null, r: null, offer: offerStr }; peers[guest] = P; const pc = new RTCPeerConnection(await iceConfig()); P.pc = pc;
  pc.ondatachannel = (e) => {
    const ch = e.channel; P[ch.label] = ch;
    wireChannel(ch, (d) => { if (d.t === 'ping') { try { ch.send(JSON.stringify({ t: 'pong', c: d.c })); } catch {} } else if (d.t === 'in') inFrom(guest, d.d); else if (d.t === 'act' && onAct) onAct(guest, d.a); });
    ch.onopen = ch.onclose = () => { link.peers = Object.values(peers).filter(q => open(q.u)).length; };
  };
  pc.onicecandidate = (e) => { if (e.candidate) push(ref(db, base + '/hi'), JSON.stringify(e.candidate)); };
  await pc.setRemoteDescription(JSON.parse(offerStr));
  const ans = await pc.createAnswer(); await pc.setLocalDescription(ans);
  await set(ref(db, base + '/answer'), JSON.stringify(pc.localDescription));
  off(onChildAdded(ref(db, base + '/gi'), (s) => { if (pc.signalingState === 'closed') return; try { pc.addIceCandidate(JSON.parse(s.val())).catch(() => {}); } catch {} }));
}
function allP2P() {
  const ps = Object.keys((room.data || {}).players || {}).filter(u => u !== uid);
  return ps.length > 0 && ps.every(u => peers[u] && open(peers[u].u));
}
export function fastLink() { return room.host ? allP2P() : link.p2p; }

let evSeq = 0; const evLog = []; let specN = 0, specRoom = null;
let snapSeq = Date.now(), lastFbAt = 0;
export function hostPublish(snapshot, events, list, pz) {
  if (room.id && specRoom !== room.id) { specRoom = room.id; specN = 0; off(onValue(ref(db, `rooms/${room.id}/spec`), (s) => { specN = s.size || 0; })); }
  for (const e of events) { evLog.push({ n: ++evSeq, e }); if (evLog.length > 30) evLog.shift(); }
  const msg = { t: 's', q: ++snapSeq, s: JSON.stringify(snapshot), ev: JSON.stringify(evLog), list: JSON.stringify(list), pz: pz || null };
  let str = null;
  for (const P of Object.values(peers)) if (open(P.u) && P.u.bufferedAmount < 256 * 1024) { str = str || JSON.stringify(msg); try { P.u.send(str); } catch {} }
  const now = Date.now();
  if (!allP2P() || now - lastFbAt > (pz ? 250 : specN ? 100 : 3000)) { lastFbAt = now; return set(ref(db, `rooms/${room.id}/snap`), { q: msg.q, s: msg.s, ev: msg.ev, list: msg.list, t: now, pz: pz || null }); }
}
const lastInQ = {};
function inFrom(u, d) {
  if (!d || !onIn) return; if (d.q) { if (d.q <= (lastInQ[u] || 0)) return; lastInQ[u] = d.q; } onIn(u, d);
}
export function hostListen(onInput, onAction) {
  onIn = onInput; onAct = onAction;
  if (hostRtc !== room.id) off(onChildAdded(ref(db, `rooms/${room.id}/rtc`), (s) => { const v = s.val(); if (v && v.offer && s.key !== uid) hostAccept(s.key, v.offer).catch(e => console.warn('p2p host', e)); }));
  if (hostRtc !== room.id) off(onChildChanged(ref(db, `rooms/${room.id}/rtc`), (s) => { const v = s.val(); if (v && v.offer && !v.answer && s.key !== uid) hostAccept(s.key, v.offer).catch(e => console.warn('p2p host', e)); }));
  off(onValue(ref(db, `rooms/${room.id}/in`), (s) => { const v = s.val() || {}; for (const [u, d] of Object.entries(v)) if (u !== uid) inFrom(u, d); }));
  off(onChildAdded(ref(db, `rooms/${room.id}/act`), (s) => { const d = s.val(); remove(s.ref); if (d && d.uid && d.a) onAction(d.uid, d.a); }));
}
let lastEv = 0;
let lastQ = 0;
export function ping(c) { if (hostPeer && open(hostPeer.u)) try { hostPeer.u.send(JSON.stringify({ t: 'ping', c })); } catch {} }
export async function peekRoom(id) { const s = await get(ref(db, `rooms/${id}`)); return s.exists() ? s.val() : null; }
export function spectate(id, onSnap) {
  const me = ref(db, `rooms/${id}/spec/${uid}`); set(me, true).catch(() => {}); onDisconnect(me).remove();
  let le = 0, lq = 0;
  const un = onValue(ref(db, `rooms/${id}/snap`), (v) => {
    const d = v.val(); if (!d || !d.s) return; if (d.q) { if (d.q <= lq) return; lq = d.q; }
    let log = []; try { log = JSON.parse(d.ev || '[]'); } catch {}
    let ev = []; if (le === 0) le = log.length ? log[log.length - 1].n : -1; else { ev = log.filter(x => x.n > le); if (ev.length) le = ev[ev.length - 1].n; }
    let snap = null, list = []; try { snap = JSON.parse(d.s); list = JSON.parse(d.list || '[]'); } catch { return; }
    onSnap(snap, ev.map(x => x.e), list, d.pz || null);
  });
  return () => { un(); remove(me).catch(() => {}); onDisconnect(me).cancel().catch(() => {}); };
}
export function clientListen(onSnap, onPong) {
  lastEv = 0; lastQ = 0; onPongCb = onPong || null;
  const handle = (d) => {
    if (!d || !d.s) return;
    if (d.q) { if (d.q <= lastQ) return; lastQ = d.q; }
    let log = []; try { log = JSON.parse(d.ev || '[]'); } catch {}
    let ev = [];
    if (lastEv === 0) lastEv = log.length ? log[log.length - 1].n : -1;
    else { ev = log.filter(x => x.n > lastEv); if (ev.length) lastEv = ev[ev.length - 1].n; }
    let snap = null, list = []; try { snap = JSON.parse(d.s); list = JSON.parse(d.list || '[]'); } catch { return; }
    onSnap(snap, ev.map(x => x.e), list, d.pz || null);
  };
  onSnapCb = handle;
  off(onValue(ref(db, `rooms/${room.id}/snap`), (s) => handle(s.val())));
  if (typeof RTCPeerConnection !== 'undefined' && !(hostPeer && open(hostPeer.u))) guestConnect().catch(e => console.warn('p2p 연결 실패 → Firebase 로 계속', e));
}
let lastInFb = 0, inSeq = Date.now();
export function sendInput(d) {
  if (!room.id) return;
  d.q = ++inSeq;
  if (hostPeer && open(hostPeer.u)) { try { hostPeer.u.send(JSON.stringify({ t: 'in', d })); } catch {} if (Date.now() - lastInFb < 3000) return; }
  lastInFb = Date.now(); set(ref(db, `rooms/${room.id}/in/${uid}`), d);
}
export function sendAction(a) {
  if (!room.id) return;
  if (hostPeer && open(hostPeer.r)) { try { hostPeer.r.send(JSON.stringify({ t: 'act', a })); return; } catch {} }
  push(ref(db, `rooms/${room.id}/act`), { uid, a });
}
watchConn();

// ───────── 멀티플레이 (Firebase Realtime Database) ─────────
// 방장(호스트) 브라우저가 경기 시뮬레이션을 돌리고 상태를 초당 15번 올림 → 참가자는 받아서 그림.
// 참가자는 내 위치·시선(초당 15번)과 킥/태클 같은 동작을 올림 → 방장이 받아서 경기에 반영.
//
// rooms/{roomId}            : { name, host, hostName, kind, state: 'wait'|'play', createdAt, startAt }
// rooms/{roomId}/players/{uid}: { name, team, stats, club, joinedAt }
// rooms/{roomId}/snap       : { s: 스냅샷, ev: [{n, e}], list, t }
// rooms/{roomId}/in/{uid}   : 참가자 입력 (위치·속도·시선)
// rooms/{roomId}/act/{push} : 참가자 동작 { uid, a }
// rooms/{roomId}/rtc/{uid}  : P2P 연결 신호 (offer/answer/ICE) — 경기 시작 때 몇 번만 씀
//
// ★ P2P(WebRTC DataChannel): 방장↔참가자를 브라우저끼리 직접 연결해서 경기 데이터를 주고받음
//   → Firebase 를 거치지 않으니 사용량 거의 0, 지연도 훨씬 짧고(직접 연결), 초당 30번까지 보냄.
//   직접 연결이 안 되는 네트워크(일부 회사·학교 망)면 자동으로 예전처럼 Firebase 로 주고받음.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getDatabase, ref, set, update, push, remove, onValue, onChildAdded, onChildChanged, onDisconnect, serverTimestamp, get } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

const firebaseConfig = {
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

// 이 브라우저의 고정 아이디
export const uid = (() => { try { let u = localStorage.getItem('stadium-uid'); if (!u) { u = 'u' + Math.random().toString(36).slice(2, 10); localStorage.setItem('stadium-uid', u); } return u; } catch { return 'u' + Math.random().toString(36).slice(2, 10); } })();

const subs = []; const off = (f) => { subs.push(f); return f; };
function clearSubs() { while (subs.length) { try { subs.pop()(); } catch {} } }

// ── 방 목록 ──
export function watchRooms(cb) {
  return onValue(ref(db, 'rooms'), (snap) => {
    const v = snap.val() || {}, now = Date.now(), out = [];
    for (const [id, r] of Object.entries(v)) {
      if (!r || !r.host) continue;
      if (r.createdAt && now - r.createdAt > 3 * 3600 * 1000) continue; // 3시간 지난 방은 숨김
      out.push({ id, name: r.name, hostName: r.hostName, kind: r.kind, state: r.state, n: r.players ? Object.keys(r.players).length : 0 });
    }
    out.sort((a, b) => (a.state === 'wait' ? 0 : 1) - (b.state === 'wait' ? 0 : 1));
    cb(out);
  }, (err) => cb(null, err));
}

export const room = { id: null, host: false, data: null };
export async function createRoom(name, kind, me) {
  const r = push(ref(db, 'rooms'));
  await set(r, { name, kind, host: uid, hostName: me.name, state: 'wait', createdAt: serverTimestamp(), players: { [uid]: { ...me, team: 0, joinedAt: Date.now() } } });
  onDisconnect(r).remove(); // 방장이 나가면 방 없어짐
  room.id = r.key; room.host = true; return r.key;
}
export async function joinRoom(id, me) {
  const pr = ref(db, `rooms/${id}/players`);
  const ps = (await get(pr)).val() || {};
  const cnt = [0, 0]; for (const p of Object.values(ps)) cnt[p.team ? 1 : 0]++;
  const team = cnt[1] < cnt[0] ? 1 : cnt[0] <= cnt[1] ? 0 : 1;
  const mine = ref(db, `rooms/${id}/players/${uid}`);
  await set(mine, { ...me, team, joinedAt: Date.now() });
  onDisconnect(mine).remove(); onDisconnect(ref(db, `rooms/${id}/in/${uid}`)).remove();
  room.id = id; room.host = false; return id;
}
export function watchRoom(cb) { return off(onValue(ref(db, `rooms/${room.id}`), (s) => { room.data = s.val(); cb(room.data); })); }
export function setPos(pos) { if (room.id) update(ref(db, `rooms/${room.id}/players/${uid}`), { pos: pos || null }); }
export function setTeam(team) { if (room.id) update(ref(db, `rooms/${room.id}/players/${uid}`), { team }); }
export async function leaveRoom() {
  const id = room.id; clearSubs(); closeP2P(); room.id = null; room.data = null;
  if (!id) return;
  if (room.host) await remove(ref(db, `rooms/${id}`)); else { await remove(ref(db, `rooms/${id}/players/${uid}`)); await remove(ref(db, `rooms/${id}/in/${uid}`)); }
  room.host = false;
}
export function startMatch(lineup) { return update(ref(db, `rooms/${room.id}`), { state: 'play', startAt: Date.now(), lineup }); }
export function backToWait() { return update(ref(db, `rooms/${room.id}`), { state: 'wait' }); }

// ───────── P2P (WebRTC) ─────────
// 서로 다른 와이파이: 대부분은 STUN(공유기 바깥 주소 알아내기)만으로 직접 연결됨.
// 휴대폰 데이터(LTE·5G)나 일부 공유기처럼 직접 연결을 막는 망은 TURN(중계 서버)이 있어야 P2P 가 됨 → 아래 키가 있으면 자동으로 씀.
// Metered Open Relay 무료(월 20GB, 이 게임은 한 판에 수십 MB 정도): https://www.metered.ca/tools/openrelay/ 에서 가입 → 앱 이름·API 키
const TURN = { app: '', key: '' }; // 예: { app: 'stadiumfc', key: 'xxxxxxxx' }
const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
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
const peers = {};            // 방장: 참가자 uid → { pc, u(빠른 채널), r(확실한 채널) }
let hostPeer = null;         // 참가자: 방장과의 연결
let onIn = null, onAct = null, onSnapCb = null, onPongCb = null;
const open = (ch) => ch && ch.readyState === 'open';
export const link = { p2p: false, peers: 0 }; // 화면 표시용
function closeP2P() {
  for (const k of Object.keys(peers)) { try { peers[k].pc.close(); } catch {} delete peers[k]; }
  if (hostPeer) { try { hostPeer.pc.close(); } catch {} hostPeer = null; }
  link.p2p = false; link.peers = 0;
}
function wireChannel(ch, onMsg) { ch.onmessage = (e) => { let d; try { d = JSON.parse(e.data); } catch { return; } onMsg(d); }; }
// 참가자 → 방장으로 연결 요청 (offer). 신호는 Firebase rtc/{uid} 에 잠깐 씀
async function guestConnect() {
  const base = `rooms/${room.id}/rtc/${uid}`;
  if (hostPeer) { try { hostPeer.pc.close(); } catch {} hostPeer = null; link.p2p = false; }
  const pc = new RTCPeerConnection(await iceConfig());
  const u = pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 }); // 위치·스냅샷: 늦게 온 건 버림 (최신만 중요)
  const r = pc.createDataChannel('r', { ordered: true });                      // 킥·태클 같은 동작: 반드시 도착
  hostPeer = { pc, u, r };
  const onMsg = (d) => { if (d.t === 's' && onSnapCb) onSnapCb(d); else if (d.t === 'pong' && onPongCb) onPongCb(d.c); };
  wireChannel(u, onMsg); wireChannel(r, onMsg);
  const upd = () => { link.p2p = open(u) && open(r); };
  u.onopen = r.onopen = u.onclose = r.onclose = upd;
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') link.p2p = false; };
  pc.onicecandidate = (e) => { if (e.candidate) push(ref(db, base + '/gi'), JSON.stringify(e.candidate)); };
  await remove(ref(db, base)); onDisconnect(ref(db, base)).remove();
  const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
  await set(ref(db, base + '/offer'), JSON.stringify(pc.localDescription));
  off(onValue(ref(db, base + '/answer'), async (s) => { const v = s.val(); if (!v || pc.currentRemoteDescription) return; try { await pc.setRemoteDescription(JSON.parse(v)); } catch (e) { console.warn('p2p answer', e); } }));
  off(onChildAdded(ref(db, base + '/hi'), (s) => { try { pc.addIceCandidate(JSON.parse(s.val())); } catch {} }));
}
// 방장: 참가자의 연결 요청에 응답
async function hostAccept(guest, offerStr) {
  if (peers[guest] && peers[guest].offer === offerStr) return; // 같은 요청(ICE 추가로 변경 알림만 온 것)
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
  off(onChildAdded(ref(db, base + '/gi'), (s) => { try { pc.addIceCandidate(JSON.parse(s.val())); } catch {} }));
}
// 모든 참가자가 P2P 로 연결됐는지 (그러면 Firebase 로는 거의 안 보냄)
function allP2P() {
  const ps = Object.keys((room.data || {}).players || {}).filter(u => u !== uid);
  return ps.length > 0 && ps.every(u => peers[u] && open(peers[u].u));
}
export function fastLink() { return room.host ? allP2P() : link.p2p; } // 초당 30번 보내도 되는지

// ── 방장: 상태 올리기 / 입력·동작 받기 ──
// ── 방장: 상태 올리기 / 입력·동작 받기 ──
let evSeq = 0; const evLog = [];
let snapSeq = Date.now(), lastFbAt = 0;
export function hostPublish(snapshot, events, list) {
  for (const e of events) { evLog.push({ n: ++evSeq, e }); if (evLog.length > 30) evLog.shift(); }
  // 문자열(JSON)로 보냄: 배열 속 null·빈 배열이 Firebase 에서 사라지는 문제 없음. q = 순번 (P2P·Firebase 둘 다 받으면 최신만 씀)
  const msg = { t: 's', q: ++snapSeq, s: JSON.stringify(snapshot), ev: JSON.stringify(evLog), list: JSON.stringify(list) };
  let str = null;
  for (const P of Object.values(peers)) if (open(P.u) && P.u.bufferedAmount < 256 * 1024) { str = str || JSON.stringify(msg); try { P.u.send(str); } catch {} }
  // Firebase: P2P 안 되는 참가자가 있으면 매번, 다 P2P 면 3초에 한 번만 (연결 끊김 대비 비상용)
  const now = Date.now();
  if (!allP2P() || now - lastFbAt > 3000) { lastFbAt = now; return set(ref(db, `rooms/${room.id}/snap`), { q: msg.q, s: msg.s, ev: msg.ev, list: msg.list, t: now }); }
}
const lastInQ = {};
function inFrom(u, d) { // 입력 순번: P2P 와 Firebase 로 같은 게 두 번 오거나 옛날 게 늦게 와도 최신만 반영 (옛 위치로 되돌아가는 것 방지)
  if (!d || !onIn) return; if (d.q) { if (d.q <= (lastInQ[u] || 0)) return; lastInQ[u] = d.q; } onIn(u, d);
}
export function hostListen(onInput, onAction) {
  onIn = onInput; onAct = onAction;
  off(onChildAdded(ref(db, `rooms/${room.id}/rtc`), (s) => { const v = s.val(); if (v && v.offer && s.key !== uid) hostAccept(s.key, v.offer).catch(e => console.warn('p2p host', e)); }));
  off(onChildChanged(ref(db, `rooms/${room.id}/rtc`), (s) => { const v = s.val(); if (v && v.offer && !v.answer && s.key !== uid) hostAccept(s.key, v.offer).catch(e => console.warn('p2p host', e)); }));
  off(onValue(ref(db, `rooms/${room.id}/in`), (s) => { const v = s.val() || {}; for (const [u, d] of Object.entries(v)) if (u !== uid) inFrom(u, d); }));
  off(onChildAdded(ref(db, `rooms/${room.id}/act`), (s) => { const d = s.val(); remove(s.ref); if (d && d.uid && d.a) onAction(d.uid, d.a); }));
}
// ── 참가자: 상태 받기 / 입력·동작 보내기 ──
let lastEv = 0;
let lastQ = 0;
export function ping(c) { if (hostPeer && open(hostPeer.u)) try { hostPeer.u.send(JSON.stringify({ t: 'ping', c })); } catch {} }
export function clientListen(onSnap, onPong) {
  lastEv = 0; lastQ = 0; onPongCb = onPong || null;
  const handle = (d) => {
    if (!d || !d.s) return;
    if (d.q) { if (d.q <= lastQ) return; lastQ = d.q; } // 이미 받은(더 새로운) 상태가 있으면 버림
    let log = []; try { log = JSON.parse(d.ev || '[]'); } catch {}
    let ev = [];
    if (lastEv === 0) lastEv = log.length ? log[log.length - 1].n : -1; // 처음 받을 땐 지난 이벤트는 건너뜀
    else { ev = log.filter(x => x.n > lastEv); if (ev.length) lastEv = ev[ev.length - 1].n; }
    let snap = null, list = []; try { snap = JSON.parse(d.s); list = JSON.parse(d.list || '[]'); } catch { return; }
    onSnap(snap, ev.map(x => x.e), list);
  };
  onSnapCb = handle;
  off(onValue(ref(db, `rooms/${room.id}/snap`), (s) => handle(s.val())));
  if (typeof RTCPeerConnection !== 'undefined') guestConnect().catch(e => console.warn('p2p 연결 실패 → Firebase 로 계속', e));
}
let lastInFb = 0, inSeq = Date.now(); // 새로고침해도 계속 커지게
export function sendInput(d) {
  if (!room.id) return;
  d.q = ++inSeq;
  if (hostPeer && open(hostPeer.u)) { try { hostPeer.u.send(JSON.stringify({ t: 'in', d })); } catch {} if (Date.now() - lastInFb < 3000) return; } // P2P 면 Firebase 는 3초에 한 번만
  lastInFb = Date.now(); set(ref(db, `rooms/${room.id}/in/${uid}`), d);
}
export function sendAction(a) {
  if (!room.id) return;
  if (hostPeer && open(hostPeer.r)) { try { hostPeer.r.send(JSON.stringify({ t: 'act', a })); return; } catch {} }
  push(ref(db, `rooms/${room.id}/act`), { uid, a });
}

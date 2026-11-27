// ───────── 멀티플레이 (Firebase Realtime Database) ─────────
// 방장(호스트) 브라우저가 경기 시뮬레이션을 돌리고 상태를 초당 15번 올림 → 참가자는 받아서 그림.
// 참가자는 내 위치·시선(초당 15번)과 킥/태클 같은 동작을 올림 → 방장이 받아서 경기에 반영.
//
// rooms/{roomId}            : { name, host, hostName, kind, state: 'wait'|'play', createdAt, startAt }
// rooms/{roomId}/players/{uid}: { name, team, stats, club, joinedAt }
// rooms/{roomId}/snap       : { s: 스냅샷, ev: [{n, e}], list, t }
// rooms/{roomId}/in/{uid}   : 참가자 입력 (위치·속도·시선)
// rooms/{roomId}/act/{push} : 참가자 동작 { uid, a }
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getDatabase, ref, set, update, push, remove, onValue, onChildAdded, onDisconnect, serverTimestamp, get } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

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
  const id = room.id; clearSubs(); room.id = null; room.data = null;
  if (!id) return;
  if (room.host) await remove(ref(db, `rooms/${id}`)); else { await remove(ref(db, `rooms/${id}/players/${uid}`)); await remove(ref(db, `rooms/${id}/in/${uid}`)); }
  room.host = false;
}
export function startMatch(lineup) { return update(ref(db, `rooms/${room.id}`), { state: 'play', startAt: Date.now(), lineup }); }
export function backToWait() { return update(ref(db, `rooms/${room.id}`), { state: 'wait' }); }

// ── 방장: 상태 올리기 / 입력·동작 받기 ──
let evSeq = 0; const evLog = [];
export function hostPublish(snapshot, events, list) {
  for (const e of events) { evLog.push({ n: ++evSeq, e }); if (evLog.length > 30) evLog.shift(); }
  // 문자열(JSON)로 올림: 배열 속 null·빈 배열이 Firebase 에서 사라지는 문제 없음
  return set(ref(db, `rooms/${room.id}/snap`), { s: JSON.stringify(snapshot), ev: JSON.stringify(evLog), list: JSON.stringify(list), t: Date.now() });
}
export function hostListen(onInput, onAction) {
  off(onValue(ref(db, `rooms/${room.id}/in`), (s) => { const v = s.val() || {}; for (const [u, d] of Object.entries(v)) if (u !== uid) onInput(u, d); }));
  off(onChildAdded(ref(db, `rooms/${room.id}/act`), (s) => { const d = s.val(); remove(s.ref); if (d && d.uid && d.a) onAction(d.uid, d.a); }));
}
// ── 참가자: 상태 받기 / 입력·동작 보내기 ──
let lastEv = 0;
export function clientListen(onSnap) {
  lastEv = 0;
  off(onValue(ref(db, `rooms/${room.id}/snap`), (s) => {
    const d = s.val(); if (!d || !d.s) return;
    let log = []; try { log = JSON.parse(d.ev || '[]'); } catch {}
    let ev = [];
    if (lastEv === 0) lastEv = log.length ? log[log.length - 1].n : -1; // 처음 받을 땐 지난 이벤트는 건너뜀
    else { ev = log.filter(x => x.n > lastEv); if (ev.length) lastEv = ev[ev.length - 1].n; }
    let snap = null, list = []; try { snap = JSON.parse(d.s); list = JSON.parse(d.list || '[]'); } catch { return; }
    onSnap(snap, ev.map(x => x.e), list);
  }));
}
export function sendInput(d) { if (room.id) set(ref(db, `rooms/${room.id}/in/${uid}`), d); }
export function sendAction(a) { if (room.id) push(ref(db, `rooms/${room.id}/act`), { uid, a }); }

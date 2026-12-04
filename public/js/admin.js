import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserSessionPersistence } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getDatabase, ref, get, set, update, remove, push, onValue, query, orderByChild, limitToLast, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { firebaseConfig } from './net.js';

const app = getApps().find((a) => a.name === 'admin') || initializeApp(firebaseConfig, 'admin');
const auth = getAuth(app), db = getDatabase(app);
setPersistence(auth, browserSessionPersistence).catch(() => {});
const E = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const K = (v) => String(v || '').replace(/[.#$\[\]\/]/g, '_');
const IPK = (ip) => String(ip || '').replace(/[^0-9a-f]/gi, '_');
const T = (t) => t ? new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
const ago = (t) => { if (!t) return '-'; const s = (Date.now() - t) / 1000; return s < 60 ? '방금' : s < 3600 ? `${s / 60 | 0}분 전` : s < 86400 ? `${s / 3600 | 0}시간 전` : `${s / 86400 | 0}일 전`; };
const DUR = [['1시간', 3600e3], ['1일', 864e5], ['7일', 6048e5], ['30일', 2592e6], ['영구', 0]];

let root = document.getElementById('adm');
if (!root) {
  root = document.createElement('div'); root.id = 'adm'; document.body.appendChild(root);
  const st = document.createElement('style'); st.textContent = `
#adm{position:fixed;inset:0;z-index:100000;background:#07090d;color:#dfe5ec;font:14px 'Noto Sans KR',system-ui,sans-serif;overflow:auto;display:none}
#adm.on{display:block}#adm *{box-sizing:border-box}
#adm .lg{max-width:360px;margin:12vh auto;padding:28px;border:1px solid #1d232d;border-radius:14px;background:#0d1117}
#adm h1{margin:0 0 4px;font-size:22px}#adm h1 b{color:#d4ff00}#adm .mut{color:#7c8696;font-size:12px}
#adm input,#adm select,#adm textarea{width:100%;padding:10px 12px;margin:6px 0;border:1px solid #262d38;border-radius:8px;background:#0a0d12;color:#e8edf3;font:inherit}
#adm button{padding:8px 14px;border:1px solid #2a313c;border-radius:8px;background:#151a22;color:#e8edf3;font:600 13px inherit;cursor:pointer;white-space:nowrap}
#adm button:hover{border-color:#4a5563}#adm button.p{background:#d4ff00;border-color:#d4ff00;color:#0a0c10}#adm button.d{background:#3a1216;border-color:#6b1f27;color:#ff8a8a}
#adm .top{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:14px;padding:14px 24px;border-bottom:1px solid #1a2029;background:#090c11}
#adm .top nav{display:flex;gap:4px;flex:1;overflow-x:auto}#adm .top nav button{border:0;background:none;color:#8a94a3}#adm .top nav button.on{color:#d4ff00;background:#141a10}
#adm main{padding:22px 24px;max-width:1200px;margin:0 auto}
#adm .cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:20px}
#adm .card{padding:16px;border:1px solid #1d232d;border-radius:12px;background:#0d1117}#adm .card b{display:block;font-size:28px;color:#fff}#adm .card span{color:#7c8696;font-size:12px}
#adm table{width:100%;border-collapse:collapse}#adm th,#adm td{padding:9px 10px;border-bottom:1px solid #161b23;text-align:left;vertical-align:middle}#adm th{color:#6d7787;font-size:12px;font-weight:600}
#adm td .acts{display:flex;gap:6px;flex-wrap:wrap}#adm tr:hover td{background:#0c1016}
#adm .row{display:flex;gap:8px;align-items:center;margin-bottom:14px;flex-wrap:wrap}#adm .row input,#adm .row select{width:auto;flex:1;min-width:160px;margin:0}
#adm .tag{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:#1b2230;color:#9fb0c6}#adm .tag.r{background:#3a1216;color:#ff8a8a}#adm .tag.g{background:#13240f;color:#a6e36b}
#adm .box{padding:18px;border:1px solid #1d232d;border-radius:12px;background:#0d1117;margin-bottom:16px}#adm .box h3{margin:0 0 10px;font-size:15px}
#adm pre{max-height:360px;overflow:auto;padding:12px;border-radius:8px;background:#05070a;color:#9fb0c6;font-size:11.5px;white-space:pre-wrap;word-break:break-all}
#adm .lgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:12px}#adm .lc{display:flex;flex-direction:column;align-items:center;gap:4px;padding:14px;border:1px solid #1d232d;border-radius:12px;background:#0a0d12;text-align:center}#adm .lc img{width:96px;height:96px;object-fit:contain;border-radius:10px;background:repeating-conic-gradient(#1a1f27 0 25%,#12161c 0 50%) 0 0/16px 16px;margin-bottom:6px}#adm .lc .acts{display:flex;gap:6px;margin-top:6px}
#adm .err{color:#ff8a8a;min-height:18px;font-size:12px}#adm code{color:#d4ff00;font-size:12px}
#adm .dlg{position:fixed;inset:0;z-index:3;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.6)}#adm .dlg>div{width:min(440px,92vw);padding:22px;border:1px solid #262d38;border-radius:14px;background:#0d1117}
@media(max-width:700px){#adm main{padding:14px}#adm .top{padding:10px 12px;flex-wrap:wrap}#adm td,#adm th{padding:7px 5px;font-size:12px}#adm .hm{display:none}}`;
  document.head.appendChild(st);
}
const S = { tab: 'dash', admin: false, user: null, q: '', subs: [] };
const unsub = () => { while (S.subs.length) try { S.subs.pop()(); } catch {} };
const toast = (m) => { const e = root.querySelector('.err'); if (e) e.textContent = m; };
const isAdm = () => S.admin && auth.currentUser;
const log = (act, target, extra) => push(ref(db, 'logs'), { act, target: target || '', by: auth.currentUser.email || auth.currentUser.uid, at: serverTimestamp(), ...(extra || {}) }).catch(() => {});

function show(on) { root.classList.toggle('on', on); if (!on) unsub(); }
addEventListener('hashchange', () => { if (location.hash === '#@admin') { show(true); draw(); } else show(false); });

function drawLogin(msg) {
  root.innerHTML = `<div class="lg"><h1>STADIUM <b>ADMIN</b></h1><p class="mut">관리자 계정으로 로그인하세요</p>
  <form id="admF"><input id="admE" type="email" placeholder="이메일" autocomplete="username" required><input id="admP" type="password" placeholder="비밀번호" autocomplete="current-password" required>
  <p class="err">${E(msg || '')}</p><button class="p" style="width:100%">로그인</button></form>
  <p class="mut" style="margin-top:14px"><a href="#" id="admX" style="color:#7c8696">← 게임으로 돌아가기</a></p></div>`;
  root.querySelector('#admF').onsubmit = async (e) => { e.preventDefault(); const er = root.querySelector('.err'); er.textContent = '로그인 중...';
    try { await signInWithEmailAndPassword(auth, root.querySelector('#admE').value.trim(), root.querySelector('#admP').value); }
    catch (x) { er.textContent = { 'auth/invalid-credential': '이메일 또는 비밀번호가 틀렸어요', 'auth/too-many-requests': '시도가 너무 많아요 · 잠시 후 다시', 'auth/operation-not-allowed': 'Firebase 콘솔에서 이메일/비밀번호 로그인을 켜 주세요' }[x.code] || x.code || x.message; } };
  root.querySelector('#admX').onclick = (e) => { e.preventDefault(); history.replaceState(null, '', location.pathname); show(false); };
}
function drawDenied() {
  const u = auth.currentUser;
  root.innerHTML = `<div class="lg"><h1>권한 없음</h1><p class="mut">이 계정은 관리자로 등록되지 않았어요.</p>
  <div class="box" style="margin:14px 0"><p class="mut">Realtime Database 콘솔에서 아래 경로를 추가하세요</p><code>admins/${E(u.uid)} = true</code></div>
  <button id="admO">로그아웃</button></div>`;
  root.querySelector('#admO').onclick = () => signOut(auth);
}
const TABS = [['dash', '대시보드'], ['users', '유저'], ['logos', '로고 심사'], ['names', '이름 심사'], ['rooms', '경기방'], ['bans', '정지 목록'], ['ops', '공지 · 점검'], ['logs', '로그']];
function frame(body) {
  root.innerHTML = `<div class="top"><h1 style="font-size:17px">STADIUM <b>ADMIN</b></h1><nav>${TABS.map(([k, n]) => `<button data-tab="${k}" class="${S.tab === k ? 'on' : ''}">${n}</button>`).join('')}</nav>
  <span class="mut hm">${E(auth.currentUser.email || '')}</span><button id="admO">로그아웃</button><button id="admX">닫기</button></div><main><p class="err"></p>${body}</main>`;
  root.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { S.tab = b.dataset.tab; S.user = null; draw(); });
  root.querySelector('#admO').onclick = () => signOut(auth);
  root.querySelector('#admX').onclick = () => { history.replaceState(null, '', location.pathname); show(false); };
}
const val = async (p) => { try { return (await get(ref(db, p))).val(); } catch (e) { toast('읽기 실패: ' + (e.code || e.message)); return null; } };

async function draw() {
  unsub();
  if (!auth.currentUser) return drawLogin();
  if (!S.admin) return drawDenied();
  const tab = S.tab;
  if (tab === 'dash') {
    frame('<div class="cards" id="dc"><div class="card"><b>…</b><span>불러오는 중</span></div></div><div class="box"><h3>최근 접속</h3><div id="dr"></div></div>');
    const [pres, rooms, seen, bans, lq, nq] = await Promise.all([val('presence'), val('rooms'), get(query(ref(db, 'seen'), orderByChild('at'), limitToLast(300))).then((s) => s.val()).catch(() => null), val('bans'), val('logoQ'), val('nameQ')]);
    const day = Date.now() - 864e5, sv = Object.values(seen || {});
    const n = (o) => Object.keys(o || {}).length, live = Object.values(rooms || {}).filter((r) => r && r.state === 'play').length;
    root.querySelector('#dc').innerHTML = [[n(pres), '지금 접속 중'], [n(rooms), `경기방 (진행 ${live})`], [sv.filter((s) => s.at > day).length, '24시간 접속'], [n(bans && bans.uid), 'UID 정지'], [n(bans && bans.ip), 'IP 정지'], [n(lq), '로고 심사 대기'], [n(nq), '이름 심사 대기']].map(([a, b]) => `<div class="card"><b>${a}</b><span>${b}</span></div>`).join('');
    root.querySelector('#dr').innerHTML = userTable(Object.entries(seen || {}).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, 12), pres, bans);
    bindUsers(); return;
  }
  if (tab === 'users') {
    if (S.user) return drawUser(S.user);
    frame(`<div class="row"><input id="uq" placeholder="코드 · 이름 · IP 검색" value="${E(S.q)}"><button class="p" id="ugo">검색</button><button id="uopen">코드로 열기</button></div><div id="ul"><p class="mut">불러오는 중...</p></div>`);
    const go = async () => {
      S.q = root.querySelector('#uq').value.trim(); const q = S.q.toLowerCase();
      const [seen, pres, bans] = await Promise.all([get(query(ref(db, 'seen'), orderByChild('at'), limitToLast(1000))).then((s) => s.val()).catch(() => null), val('presence'), val('bans')]);
      const rows = Object.entries(seen || {}).filter(([c, s]) => !q || c.toLowerCase().includes(q) || String(s.name || '').toLowerCase().includes(q) || String(s.ip || '').includes(q)).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, 200);
      root.querySelector('#ul').innerHTML = rows.length ? userTable(rows, pres, bans) : '<p class="mut">결과 없음</p>'; bindUsers();
    };
    root.querySelector('#ugo').onclick = go; root.querySelector('#uq').onkeydown = (e) => { if (e.key === 'Enter') go(); };
    root.querySelector('#uopen').onclick = () => { const c = K(root.querySelector('#uq').value.trim().split('-')[0]); if (c) { S.user = c; draw(); } };
    go(); return;
  }
  if (tab === 'names') {
    frame(`<div class="box"><h3>이름 · 구단명 심사</h3><p class="mut">승인 전까지 다른 플레이어에게는 마지막으로 승인된 이름(없으면 ‘신인 심민성 · 신인 FC’)으로 보여요.</p><div id="nq"><p class="mut">불러오는 중...</p></div></div>`);
    S.subs.push(onValue(ref(db, 'nameQ'), async (s) => {
      const el = root.querySelector('#nq'); if (!el) return; const q = Object.entries(s.val() || {}).sort((a, b) => (a[1].at || 0) - (b[1].at || 0));
      const ok = q.length ? (await val('names')) || {} : {};
      el.innerHTML = q.length ? `<table><tr><th>플레이어</th><th>지금 (승인됨)</th><th>바꾸려는 이름</th><th class="hm">신청</th><th></th></tr>${q.map(([c, v]) => { const o = ok[c] || {}; return `<tr><td><a href="#" data-u="${E(c)}" style="color:#9fe8ff">${E(c)}</a></td><td class="mut">${E(o.name || '신인 심민성')}<br>${E(o.club || '신인 FC')}</td><td><b>${E(v.name)}</b><br><b>${E(v.club)}</b></td><td class="mut hm">${ago(v.at)}</td><td><div class="acts"><button class="p" data-nok="${E(c)}">승인</button><button class="d" data-nno="${E(c)}">거절</button></div></td></tr>`; }).join('')}</table>` : '<p class="mut">대기 중인 신청이 없어요</p>';
      el.querySelectorAll('[data-nok]').forEach((b) => b.onclick = async () => { const c = b.dataset.nok, v = (s.val() || {})[c]; await update(ref(db), { [`names/${c}`]: { name: v.name, club: v.club, rawName: v.rawName || '', rawClub: v.rawClub || '', at: Date.now() }, [`nameQ/${c}`]: null, [`nameRej/${c}`]: null }).then(() => log('name.ok', c, { text: `${v.name} · ${v.club}` })).catch((e) => toast(e.code)); });
      el.querySelectorAll('[data-nno]').forEach((b) => b.onclick = async () => { const c = b.dataset.nno, v = (s.val() || {})[c], reason = prompt('거절 사유 (플레이어에게 보여요)', '실명 · 실제 구단명 · 부적절한 이름은 쓸 수 없어요'); if (reason == null) return; await update(ref(db), { [`nameQ/${c}`]: null, [`nameRej/${c}`]: { at: Date.now(), reason: reason.slice(0, 60) } }).then(() => log('name.reject', c, { reason, text: `${v.name} · ${v.club}` })).catch((e) => toast(e.code)); });
      bindUsers();
    }, (e) => toast(e.code)));
    return;
  }
  if (tab === 'logos') {
    frame(`<div class="box"><h3>심사 대기</h3><p class="mut">승인 전까지 업로드한 로고는 본인에게만 보이고, 다른 플레이어에게는 기본 엠블럼으로 보여요. 실제 구단 엠블럼 · 브랜드 로고 · 부적절한 그림은 거절하세요.</p><div id="lq" class="lgrid"><p class="mut">불러오는 중...</p></div></div><div class="box"><h3>승인된 로고</h3><div id="la" class="lgrid"></div></div>`);
    const lg = (code, v, img, btns) => `<div class="lc"><img src="${E(img)}" alt=""><b>${E(v.club || '')}</b><span class="mut">${E(v.name || '')} · <a href="#" data-u="${E(code)}" style="color:#9fe8ff">${E(code)}</a></span>${v.at ? `<span class="mut">${ago(v.at)}</span>` : ''}<div class="acts">${btns}</div></div>`;
    S.subs.push(onValue(ref(db, 'logoQ'), (s) => {
      const el = root.querySelector('#lq'); if (!el) return; const q = Object.entries(s.val() || {}).filter(([, v]) => v && typeof v.logo === 'string' && v.logo.startsWith('data:image/')).sort((a, b) => (a[1].at || 0) - (b[1].at || 0));
      el.innerHTML = q.length ? q.map(([c, v]) => lg(c, v, v.logo, `<button class="p" data-ok="${E(c)}">승인</button><button class="d" data-no="${E(c)}">거절</button>`)).join('') : '<p class="mut">대기 중인 로고가 없어요</p>';
      el.querySelectorAll('[data-ok]').forEach((b) => b.onclick = async () => { const c = b.dataset.ok, v = (s.val() || {})[c]; await update(ref(db), { [`logos/${c}`]: v.logo, [`logoQ/${c}`]: null, [`logoRej/${c}`]: null }).then(() => log('logo.ok', c)).catch((e) => toast(e.code)); });
      el.querySelectorAll('[data-no]').forEach((b) => b.onclick = async () => { const c = b.dataset.no, reason = prompt('거절 사유 (플레이어에게 보여요)', '실제 구단 엠블럼은 쓸 수 없어요'); if (reason == null) return; await update(ref(db), { [`logoQ/${c}`]: null, [`logoRej/${c}`]: { at: Date.now(), reason: reason.slice(0, 60) } }).then(() => log('logo.reject', c, { reason })).catch((e) => toast(e.code)); });
      bindUsers();
    }, (e) => toast(e.code)));
    S.subs.push(onValue(ref(db, 'logos'), (s) => {
      const el = root.querySelector('#la'); if (!el) return; const a = Object.entries(s.val() || {});
      el.innerHTML = a.length ? a.map(([c, img]) => lg(c, {}, img, `<button class="d" data-rv="${E(c)}">승인 취소</button>`)).join('') : '<p class="mut">없음</p>';
      el.querySelectorAll('[data-rv]').forEach((b) => b.onclick = async () => { const c = b.dataset.rv; if (!confirm('이 로고 승인을 취소할까요? 플레이어의 로고가 기본 엠블럼으로 돌아가요')) return; await update(ref(db), { [`logos/${c}`]: null, [`logoRej/${c}`]: { at: Date.now(), reason: '운영 정책에 따라 승인이 취소됐어요' } }).then(() => log('logo.revoke', c)).catch((e) => toast(e.code)); });
      bindUsers();
    }, (e) => toast(e.code)));
    return;
  }
  if (tab === 'rooms') {
    frame('<div id="rl"><p class="mut">불러오는 중...</p></div>');
    S.subs.push(onValue(ref(db, 'rooms'), (s) => {
      const r = Object.entries(s.val() || {}).sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0));
      const el = root.querySelector('#rl'); if (!el) return;
      el.innerHTML = r.length ? `<table><tr><th>방</th><th>상태</th><th>인원</th><th class="hm">방장</th><th class="hm">생성</th><th></th></tr>${r.map(([id, v]) => `<tr><td><b>${E(v.name || id)}</b><div class="mut">${E(id)} · ${E(v.kind || '')}${v.rk ? ' · 랭크' : ''}</div></td><td><span class="tag ${v.state === 'play' ? 'g' : ''}">${v.state === 'play' ? '경기 중' : '대기'}</span></td><td>${Object.keys(v.players || {}).length}${v.spec ? ` <span class="mut">+관전 ${Object.keys(v.spec).length}</span>` : ''}</td><td class="hm"><a href="#" data-u="${E(v.host)}" style="color:#9fe8ff">${E(v.hostName || v.host)}</a></td><td class="hm mut">${ago(v.createdAt)}</td><td><div class="acts"><button data-pl="${E(id)}">선수</button><button class="d" data-rd="${E(id)}">방 닫기</button></div></td></tr>`).join('')}</table>` : '<p class="mut">열린 방이 없어요</p>';
      el.querySelectorAll('[data-rd]').forEach((b) => b.onclick = async () => { if (!confirm('이 방을 강제로 닫을까요?')) return; await remove(ref(db, `rooms/${b.dataset.rd}`)).then(() => log('room.close', b.dataset.rd)).catch((e) => toast(e.code)); });
      el.querySelectorAll('[data-pl]').forEach((b) => b.onclick = () => { const v = (s.val() || {})[b.dataset.pl] || {}; dlg(`<h3>선수 목록</h3>${Object.entries(v.players || {}).map(([u, p]) => `<p><a href="#" data-u="${E(u)}" style="color:#9fe8ff">${E(p.name || u)}</a> <span class="mut">${E(u)} · ${p.team ? '어웨이' : '홈'}${p.pos ? ' · ' + E(p.pos) : ''}</span> <button class="d" data-kick="${E(u)}">강퇴</button></p>`).join('') || '<p class="mut">없음</p>'}<button data-close>닫기</button>`, (d) => {
        d.querySelectorAll('[data-kick]').forEach((k) => k.onclick = async () => { await remove(ref(db, `rooms/${b.dataset.pl}/players/${k.dataset.kick}`)).then(() => log('room.kick', k.dataset.kick, { room: b.dataset.pl })).catch((e) => toast(e.code)); k.closest('p').remove(); }); }); });
      bindUsers();
    }, (e) => toast(e.code)));
    return;
  }
  if (tab === 'bans') {
    frame(`<div class="box"><h3>IP 직접 정지</h3><div class="row"><input id="bip" placeholder="IP 주소 (예: 1.2.3.4)"><input id="bipr" placeholder="사유"><select id="bipd">${DUR.map(([n, v]) => `<option value="${v}">${n}</option>`).join('')}</select><button class="d" id="bipgo">IP 정지</button></div></div><div class="box"><h3>UID 정지</h3><div id="bu"></div></div><div class="box"><h3>IP 정지</h3><div id="bi"></div></div>`);
    root.querySelector('#bipgo').onclick = async () => { const ip = root.querySelector('#bip').value.trim(); if (!/^[0-9a-f.:]{3,45}$/i.test(ip)) return toast('IP 형식이 아니에요'); await banIP(ip, root.querySelector('#bipr').value, +root.querySelector('#bipd').value); draw(); };
    S.subs.push(onValue(ref(db, 'bans'), (s) => {
      const b = s.val() || {}, bu = root.querySelector('#bu'), bi = root.querySelector('#bi'); if (!bu) return;
      const row = (k, v, kind) => `<tr><td><b>${E(kind === 'ip' ? k.replace(/_/g, '.') : k)}</b>${v.name ? `<div class="mut">${E(v.name)}</div>` : ''}</td><td>${E(v.reason || '-')}</td><td class="mut">${v.until ? (v.until < Date.now() ? '<span class="tag">만료</span> ' : '') + T(v.until) : '<span class="tag r">영구</span>'}</td><td class="mut hm">${E(v.by || '')} · ${ago(v.at)}</td><td><button data-un="${kind}:${E(k)}">해제</button></td></tr>`;
      const tb = (o, kind) => Object.keys(o || {}).length ? `<table><tr><th>대상</th><th>사유</th><th>기한</th><th class="hm">처리</th><th></th></tr>${Object.entries(o).sort((a, c) => (c[1].at || 0) - (a[1].at || 0)).map(([k, v]) => row(k, v, kind)).join('')}</table>` : '<p class="mut">없음</p>';
      bu.innerHTML = tb(b.uid, 'uid'); bi.innerHTML = tb(b.ip, 'ip');
      root.querySelectorAll('[data-un]').forEach((x) => x.onclick = async () => { const [kind, k] = x.dataset.un.split(':'); if (kind === 'uid') await unbanUid(k); else { await remove(ref(db, `bans/ip/${k}`)).catch((e) => toast(e.code)); log('unban.ip', k); } });
    }, (e) => toast(e.code)));
    return;
  }
  if (tab === 'ops') {
    const [notice, maint] = await Promise.all([val('config/notice'), val('config/maint')]);
    frame(`<div class="box"><h3>전체 공지</h3><p class="mut">모든 플레이어의 메뉴 화면 아래쪽에 표시돼요</p><textarea id="nt" rows="2" maxlength="140" placeholder="공지 내용">${E(notice && notice.text || '')}</textarea><div class="row"><button class="p" id="nts">공지 게시</button><button id="ntc">공지 내리기</button></div></div>
    <div class="box"><h3>점검 모드</h3><p class="mut">켜면 관리자 외 모든 플레이어가 접속 즉시 차단되고, 경기 중인 플레이어도 나가게 돼요</p><div class="row"><span class="tag ${maint ? 'r' : 'g'}">${maint ? '점검 중' : '정상 운영'}</span><button class="${maint ? 'p' : 'd'}" id="mt">${maint ? '점검 종료' : '점검 시작'}</button></div></div>
    <div class="box"><h3>경기방 정리</h3><p class="mut">2시간 넘게 남아 있는 방을 모두 지워요</p><button class="d" id="rc">오래된 방 정리</button></div>`);
    root.querySelector('#nts').onclick = async () => { const t = root.querySelector('#nt').value.trim(); if (!t) return; await set(ref(db, 'config/notice'), { text: t, at: serverTimestamp() }).then(() => { log('notice.set', '', { text: t }); toast('게시했어요'); }).catch((e) => toast(e.code)); };
    root.querySelector('#ntc').onclick = async () => { await remove(ref(db, 'config/notice')).then(() => { log('notice.clear'); root.querySelector('#nt').value = ''; toast('내렸어요'); }).catch((e) => toast(e.code)); };
    root.querySelector('#mt').onclick = async () => { if (!confirm(maint ? '점검을 끝낼까요?' : '점검을 시작할까요? 모든 플레이어가 차단돼요')) return; await set(ref(db, 'config/maint'), !maint).then(() => log(maint ? 'maint.off' : 'maint.on')).catch((e) => toast(e.code)); draw(); };
    root.querySelector('#rc').onclick = async () => { const r = (await val('rooms')) || {}, old = Date.now() - 72e5, ids = Object.entries(r).filter(([, v]) => !v.createdAt || v.createdAt < old).map(([k]) => k); if (!ids.length) return toast('정리할 방이 없어요'); if (!confirm(`${ids.length}개 방을 지울까요?`)) return; await update(ref(db, 'rooms'), Object.fromEntries(ids.map((k) => [k, null]))).then(() => { log('room.cleanup', '', { n: ids.length }); toast(`${ids.length}개 정리했어요`); }).catch((e) => toast(e.code)); };
    return;
  }
  if (tab === 'logs') {
    frame('<div id="lg"><p class="mut">불러오는 중...</p></div>');
    const l = await get(query(ref(db, 'logs'), orderByChild('at'), limitToLast(200))).then((s) => s.val()).catch((e) => { toast(e.code); return null; });
    root.querySelector('#lg').innerHTML = l ? `<table><tr><th>시간</th><th>작업</th><th>대상</th><th class="hm">처리자</th><th class="hm">내용</th></tr>${Object.values(l).sort((a, b) => (b.at || 0) - (a.at || 0)).map((v) => `<tr><td class="mut">${T(v.at)}</td><td><span class="tag">${E(v.act)}</span></td><td>${E(v.target)}</td><td class="mut hm">${E(v.by)}</td><td class="mut hm">${E(v.reason || v.text || (v.n != null ? v.n + '개' : ''))}</td></tr>`).join('')}</table>` : '<p class="mut">기록 없음</p>';
  }
}
function userTable(rows, pres, bans) {
  const bu = (bans && bans.uid) || {}, bi = (bans && bans.ip) || {};
  return `<table><tr><th>플레이어</th><th class="hm">IP</th><th>마지막 접속</th><th>상태</th></tr>${rows.map(([c, s]) => {
    const ban = bu[c], ipb = s.ip && bi[IPK(s.ip)], on = pres && pres[c];
    return `<tr><td><a href="#" data-u="${E(c)}" style="color:#9fe8ff;font-weight:700">${E(s.name || '(이름 없음)')}</a><div class="mut">${E(c)}</div></td><td class="hm mut">${E(s.ip || '-')}</td><td class="mut">${ago(s.at)}</td><td>${on ? '<span class="tag g">접속 중</span> ' : ''}${ban ? '<span class="tag r">정지</span> ' : ''}${ipb ? '<span class="tag r">IP 정지</span>' : ''}</td></tr>`;
  }).join('')}</table>`;
}
function bindUsers() { root.querySelectorAll('[data-u]').forEach((a) => a.onclick = (e) => { e.preventDefault(); S.tab = 'users'; S.user = a.dataset.u; root.querySelector('.dlg')?.remove(); draw(); }); }
function dlg(html, bind) {
  const d = document.createElement('div'); d.className = 'dlg'; d.innerHTML = `<div>${html}</div>`; root.appendChild(d);
  d.onclick = (e) => { if (e.target === d || e.target.closest('[data-close]')) d.remove(); }; bind && bind(d); bindUsers(); return d;
}
function banForm(title, cb) {
  dlg(`<h3>${E(title)}</h3><input id="br" placeholder="사유 (플레이어에게 보여요)" maxlength="80"><select id="bd">${DUR.map(([n, v]) => `<option value="${v}" ${n === '7일' ? 'selected' : ''}>${n}</option>`).join('')}</select><div class="row" style="margin-top:10px"><button class="d" id="bgo">정지</button><button data-close>취소</button></div>`, (d) => {
    d.querySelector('#bgo').onclick = async () => { await cb(d.querySelector('#br').value.trim(), +d.querySelector('#bd').value); d.remove(); draw(); };
  });
}
const banRec = (reason, dur, extra) => ({ reason: reason || '운영 정책 위반', at: Date.now(), until: dur ? Date.now() + dur : 0, by: auth.currentUser.email || auth.currentUser.uid, ...(extra || {}) });
async function banUid(code, reason, dur) {
  const s = (await val(`seen/${code}`)) || {}, rec = banRec(reason, dur, { name: s.name || '', a: s.a || '' }), up = { [`bans/uid/${code}`]: rec };
  if (s.a) up[`bans/auth/${s.a}`] = rec;
  await update(ref(db), up).then(() => log('ban.uid', code, { reason: rec.reason })).catch((e) => toast(e.code));
}
async function unbanUid(code) {
  const b = await val(`bans/uid/${code}`), up = { [`bans/uid/${code}`]: null }; if (b && b.a) up[`bans/auth/${b.a}`] = null;
  await update(ref(db), up).then(() => log('unban.uid', code)).catch((e) => toast(e.code));
}
async function banIP(ip, reason, dur, name) { const k = IPK(ip); await set(ref(db, `bans/ip/${k}`), banRec(reason, dur, { name: name || '' })).then(() => log('ban.ip', ip, { reason })).catch((e) => toast(e.code)); }

async function drawUser(code) {
  frame(`<p><a href="#" id="ub" style="color:#7c8696">← 목록</a></p><div id="ud"><p class="mut">불러오는 중...</p></div>`);
  root.querySelector('#ub').onclick = (e) => { e.preventDefault(); S.user = null; draw(); };
  const [seen, user, ban, pres, owners] = await Promise.all([val(`seen/${code}`), val(`users/${code}`), val(`bans/uid/${code}`), val(`presence/${code}`), val(`owners/${code}`)]);
  const s = seen || {}, ipb = s.ip ? await val(`bans/ip/${IPK(s.ip)}`) : null;
  let career = null; try { career = user && user.data ? JSON.parse(user.data) : null; } catch {}
  const coins = career && (career.coins ?? career.wallet ?? career.cash), cards = career && (career.cards || career.club && career.club.cards);
  const el = root.querySelector('#ud');
  el.innerHTML = `<div class="box"><div class="row" style="justify-content:space-between"><div><h3 style="font-size:20px;margin:0">${E(s.name || (pres && pres.name) || '(이름 없음)')} ${pres ? '<span class="tag g">접속 중</span>' : ''} ${ban ? '<span class="tag r">정지</span>' : ''} ${ipb ? '<span class="tag r">IP 정지</span>' : ''}</h3><p class="mut">코드 <code>${E(code)}</code></p></div>
  <div class="acts" style="display:flex;gap:6px;flex-wrap:wrap">${ban ? '<button id="xub">정지 해제</button>' : '<button class="d" id="xb">계정 정지</button>'}${s.ip ? (ipb ? '<button id="xuip">IP 해제</button>' : '<button class="d" id="xip">IP 정지</button>') : ''}<button class="d" id="xdel">저장 데이터 삭제</button><button id="xown">기기 연결 초기화</button></div></div>
  <table><tr><td class="mut" style="width:140px">IP</td><td>${E(s.ip || '-')}</td></tr><tr><td class="mut">마지막 접속</td><td>${T(s.at)} <span class="mut">(${ago(s.at)})</span></td></tr><tr><td class="mut">기기</td><td class="mut">${E(s.ua || '-')}</td></tr><tr><td class="mut">인증 UID</td><td class="mut">${E(s.a || '-')} · 연결된 기기 ${Object.keys(owners || {}).length}</td></tr><tr><td class="mut">클라우드 저장</td><td>${user ? T(user.at) : '없음'}${coins != null ? ` · 코인 ${Number(coins).toLocaleString()}` : ''}${Array.isArray(cards) ? ` · 카드 ${cards.length}장` : ''}</td></tr>
  ${ban ? `<tr><td class="mut">정지 사유</td><td>${E(ban.reason)} · ${ban.until ? T(ban.until) + '까지' : '영구'} <span class="mut">(${E(ban.by)})</span></td></tr>` : ''}</table></div>
  ${career ? `<div class="box"><h3>저장 데이터</h3><pre>${E(JSON.stringify(career, null, 1).slice(0, 20000))}</pre></div>` : ''}`;
  const q = (id) => el.querySelector(id), re = () => drawUser(code);
  q('#xb') && (q('#xb').onclick = () => banForm(`${s.name || code} 계정 정지`, async (r, d) => { await banUid(code, r, d); }));
  q('#xub') && (q('#xub').onclick = async () => { await unbanUid(code); re(); });
  q('#xip') && (q('#xip').onclick = () => banForm(`IP ${s.ip} 정지`, async (r, d) => { await banIP(s.ip, r, d, s.name); }));
  q('#xuip') && (q('#xuip').onclick = async () => { const k = IPK(s.ip); await remove(ref(db, `bans/ip/${k}`)).then(() => log('unban.ip', s.ip)).catch((e) => toast(e.code)); re(); });
  q('#xdel').onclick = async () => { if (!confirm('이 플레이어의 클라우드 저장 데이터를 지울까요? 되돌릴 수 없어요')) return; await remove(ref(db, `users/${code}`)).then(() => log('user.wipe', code)).catch((e) => toast(e.code)); re(); };
  q('#xown').onclick = async () => { if (!confirm('연결된 기기와 복구 키를 초기화할까요? 다음에 처음 접속하는 기기가 이 계정을 다시 가져가요')) return; await update(ref(db), { [`owners/${code}`]: null, [`sec/${code}`]: null }).then(() => log('user.reset_owner', code)).catch((e) => toast(e.code)); re(); };
  bindUsers();
}

onAuthStateChanged(auth, async (u) => {
  S.admin = false;
  if (u) { try { S.admin = (await get(ref(db, `admins/${u.uid}`))).val() === true; } catch { S.admin = false; } }
  if (location.hash === '#@admin') draw();
});
if (location.hash === '#@admin') { show(true); draw(); }
try { document.exitPointerLock(); } catch {}

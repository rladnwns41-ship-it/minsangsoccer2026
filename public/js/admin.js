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
const T = (t) => t ? new Date(t).toLocaleString('ko-KR', { year: '2-digit', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) : '—';
const ago = (t) => { if (!t) return '—'; const s = (Date.now() - t) / 1000; return s < 60 ? '방금' : s < 3600 ? `${s / 60 | 0}분 전` : s < 86400 ? `${s / 3600 | 0}시간 전` : `${s / 86400 | 0}일 전`; };
const NUM = (n) => Number(n || 0).toLocaleString('ko-KR');
const DUR = [['1시간', 3600e3], ['24시간', 864e5], ['7일', 6048e5], ['30일', 2592e6], ['영구', 0]];
const ACT = { 'ban.uid': '계정 정지', 'unban.uid': '정지 해제', 'ban.ip': 'IP 차단', 'unban.ip': 'IP 차단 해제', 'room.close': '방 닫기', 'room.kick': '강퇴', 'room.cleanup': '방 정리', 'notice.set': '공지 게시', 'notice.clear': '공지 내림', 'maint.on': '점검 시작', 'maint.off': '점검 종료', 'user.wipe': '데이터 삭제', 'user.reset_owner': '기기 연결 초기화', 'logo.ok': '로고 승인', 'logo.reject': '로고 거절', 'logo.revoke': '로고 승인 취소', 'name.ok': '이름 승인', 'name.reject': '이름 거절' };

const I = {
  grid: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  type: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  room: '<path d="M2 12h20M12 2v20"/><rect x="2" y="4" width="20" height="16" rx="2"/>',
  ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  chev: '<path d="m6 9 6 6 6-6"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
};
const ic = (n, s = 16) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${I[n]}</svg>`;

let root = document.getElementById('adm');
if (!root) {
  root = document.createElement('div'); root.id = 'adm'; document.body.appendChild(root);
  const lk = document.createElement('link'); lk.rel = 'stylesheet'; lk.href = 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css'; document.head.appendChild(lk);
  const st = document.createElement('style'); st.textContent = `
#adm{--bg:#0a0b0d;--s1:#101114;--s2:#15171b;--s3:#1b1e23;--ln:#22252b;--ln2:#2c3037;--tx:#e8eaed;--t2:#a3a8b0;--t3:#6b717a;--ac:#d4ff00;--ok:#3ddc84;--bad:#ff5c5c;--warn:#f5b83d;
  position:fixed;inset:0;z-index:100000;display:none;background:var(--bg);color:var(--tx);font:14px/1.5 'Pretendard Variable',Pretendard,'Noto Sans KR',system-ui,sans-serif;letter-spacing:-.01em;-webkit-font-smoothing:antialiased}
#adm.on{display:flex}#adm *{box-sizing:border-box}#adm .ic{flex:none;display:block}
#adm button{font:inherit;color:inherit;cursor:pointer}
#adm a{color:inherit;text-decoration:none}
#adm ::-webkit-scrollbar{width:10px;height:10px}#adm ::-webkit-scrollbar-thumb{background:#24272d;border-radius:10px;border:3px solid var(--bg)}
#adm .a-side{width:232px;flex:none;display:flex;flex-direction:column;border-right:1px solid var(--ln);background:var(--s1)}
#adm .a-brand{display:flex;align-items:center;gap:11px;padding:20px 18px 18px}
#adm .a-mono{width:34px;height:34px;border-radius:9px;display:grid;place-items:center;background:var(--ac);color:#0a0b0d;font:800 13px/1 'Pretendard Variable',sans-serif;letter-spacing:-.04em}
#adm .a-brand b{display:block;font-size:13.5px;font-weight:700;letter-spacing:-.02em}#adm .a-brand small{display:block;color:var(--t3);font-size:11.5px;margin-top:1px}
#adm .a-nav{flex:1;padding:6px 10px;overflow:auto}
#adm .a-nav .a-grp{padding:16px 10px 6px;color:var(--t3);font-size:11px;font-weight:600;letter-spacing:.04em}
#adm .a-nav button{display:flex;align-items:center;gap:10px;width:100%;height:36px;padding:0 10px;border:0;border-radius:8px;background:none;color:var(--t2);font-size:13.5px;font-weight:500;text-align:left;transition:background .12s,color .12s}
#adm .a-nav button:hover{background:var(--s2);color:var(--tx)}#adm .a-nav button.on{background:var(--s3);color:var(--tx)}#adm .a-nav button.on .ic{color:var(--ac)}
#adm .a-nav .a-cnt{margin-left:auto;min-width:20px;height:20px;padding:0 6px;border-radius:10px;background:var(--ac);color:#0a0b0d;font-size:11px;font-weight:700;display:grid;place-items:center}
#adm .a-me{display:flex;align-items:center;gap:10px;margin:10px;padding:10px;border:1px solid var(--ln);border-radius:10px}
#adm .a-me .a-av{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:var(--s3);color:var(--t2);font-size:12px;font-weight:700;flex:none}
#adm .a-me span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px;color:var(--t2)}
#adm .a-me button{border:0;background:none;color:var(--t3);padding:4px;border-radius:6px}#adm .a-me button:hover{color:var(--tx);background:var(--s3)}
#adm .a-main{flex:1;min-width:0;overflow:auto}
#adm .a-head{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:14px;padding:22px 36px 18px;background:rgba(10,11,13,.86);backdrop-filter:blur(10px);border-bottom:1px solid transparent}
#adm .a-head.a-sc{border-bottom-color:var(--ln)}
#adm .a-head h1{margin:0;font-size:21px;font-weight:700;letter-spacing:-.03em}#adm .a-head p{margin:2px 0 0;color:var(--t3);font-size:13px}
#adm .a-head .a-sp{flex:1}#adm .a-head .a-burger{display:none}
#adm .a-body{padding:8px 36px 48px;max-width:1240px}
#adm .a-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:34px;padding:0 13px;border:1px solid var(--ln2);border-radius:8px;background:var(--s2);font-size:13px;font-weight:600;white-space:nowrap;transition:border-color .12s,background .12s}
#adm .a-btn:hover{border-color:#3a3f47;background:var(--s3)}#adm .a-btn:disabled{opacity:.45;cursor:default}
#adm .a-btn.a-pri{background:var(--ac);border-color:var(--ac);color:#0a0b0d}#adm .a-btn.a-pri:hover{filter:brightness(1.06)}
#adm .a-btn.a-dng{color:var(--bad);border-color:rgba(255,92,92,.28);background:rgba(255,92,92,.06)}#adm .a-btn.a-dng:hover{background:rgba(255,92,92,.12);border-color:rgba(255,92,92,.45)}
#adm .a-btn.a-sm{height:28px;padding:0 10px;font-size:12px;border-radius:7px}#adm .a-btn.a-ghost{background:none;border-color:transparent;color:var(--t2)}#adm .a-btn.a-ghost:hover{background:var(--s2);color:var(--tx)}
#adm .a-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(176px,1fr));gap:1px;margin:10px 0 26px;border:1px solid var(--ln);border-radius:12px;overflow:hidden;background:var(--ln)}
#adm .a-stat{padding:18px 20px;background:var(--s1)}#adm .a-stat span{display:block;color:var(--t3);font-size:12.5px;font-weight:500}#adm .a-stat b{display:block;margin-top:6px;font-size:28px;font-weight:700;letter-spacing:-.04em;font-variant-numeric:tabular-nums}
#adm .a-stat b small{font-size:13px;font-weight:500;color:var(--t3);margin-left:6px;letter-spacing:0}
#adm .a-stat.a-hl b{color:var(--ac)}
#adm .a-card{border:1px solid var(--ln);border-radius:12px;background:var(--s1);margin-bottom:18px}
#adm .a-card>header{display:flex;align-items:center;gap:10px;padding:15px 18px;border-bottom:1px solid var(--ln)}
#adm .a-card>header h3{margin:0;font-size:14.5px;font-weight:650}#adm .a-card>header p{margin:0;color:var(--t3);font-size:12.5px}#adm .a-card>header .a-sp{flex:1}
#adm .a-card>.a-in{padding:18px}
#adm table{width:100%;border-collapse:collapse}
#adm th{height:38px;padding:0 18px;color:var(--t3);font-size:12px;font-weight:600;text-align:left;border-bottom:1px solid var(--ln);white-space:nowrap}
#adm td{height:54px;padding:8px 18px;border-bottom:1px solid var(--ln);vertical-align:middle;font-size:13.5px}
#adm tr:last-child td{border-bottom:0}#adm tbody tr{transition:background .1s}#adm tbody tr:hover{background:#121418}
#adm .a-r{text-align:right}#adm .a-acts{display:flex;gap:6px;justify-content:flex-end}
#adm .a-who{display:flex;align-items:center;gap:11px;min-width:0}
#adm .a-who .a-av{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;flex:none;background:var(--s3);color:var(--t2);font-size:12.5px;font-weight:700;position:relative}
#adm .a-who .a-av.on::after{content:'';position:absolute;right:-1px;bottom:-1px;width:9px;height:9px;border-radius:50%;background:var(--ok);border:2px solid var(--s1)}
#adm .a-who b{display:block;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#adm .a-who small{display:block;color:var(--t3);font-size:12px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
#adm .a-lnk{cursor:pointer}#adm .a-lnk:hover b{text-decoration:underline;text-underline-offset:3px}
#adm .a-mut{color:var(--t3)}#adm .a-mono-t{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px;color:var(--t2)}
#adm .a-pill{display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 8px;border-radius:6px;font-size:11.5px;font-weight:600;background:var(--s3);color:var(--t2);white-space:nowrap}
#adm .a-pill::before{content:'';width:6px;height:6px;border-radius:50%;background:currentColor;opacity:.9}
#adm .a-pill.a-ok{color:var(--ok);background:rgba(61,220,132,.09)}#adm .a-pill.a-bad{color:var(--bad);background:rgba(255,92,92,.09)}#adm .a-pill.a-warn{color:var(--warn);background:rgba(245,184,61,.1)}
#adm .a-pills{display:flex;gap:6px;flex-wrap:wrap}
#adm .a-empty{padding:46px 18px;text-align:center;color:var(--t3);font-size:13px}
#adm .a-bar{display:flex;gap:8px;align-items:center;margin:10px 0 16px;flex-wrap:wrap}
#adm .a-field{position:relative;display:flex;align-items:center;height:36px;border:1px solid var(--ln2);border-radius:9px;background:var(--s1);transition:border-color .12s,box-shadow .12s}
#adm .a-field:focus-within{border-color:#4a505a;box-shadow:0 0 0 3px rgba(255,255,255,.04)}
#adm .a-field .ic{margin-left:11px;color:var(--t3)}
#adm .a-field input,#adm textarea{flex:1;min-width:0;height:100%;padding:0 12px;border:0;background:none;color:var(--tx);font:inherit;outline:0}
#adm .a-field.a-grow{flex:1;min-width:220px}
#adm textarea{width:100%;min-height:84px;padding:12px;border:1px solid var(--ln2);border-radius:9px;background:var(--bg);resize:vertical;line-height:1.55}
#adm textarea:focus{border-color:#4a505a}
#adm label.a-lb{display:block;margin:0 0 7px;color:var(--t2);font-size:12.5px;font-weight:600}
#adm .a-dd{position:relative}
#adm .a-dd>button{display:flex;align-items:center;gap:8px;width:100%;height:36px;padding:0 10px 0 12px;border:1px solid var(--ln2);border-radius:9px;background:var(--s1);font-size:13.5px;text-align:left;transition:border-color .12s}
#adm .a-dd>button span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#adm .a-dd>button .ic{color:var(--t3);transition:transform .15s}
#adm .a-dd>button:hover,#adm .a-dd.a-open>button{border-color:#4a505a}#adm .a-dd.a-open>button .ic{transform:rotate(180deg)}
#adm .a-dd ul{position:absolute;left:0;right:0;top:calc(100% + 6px);z-index:20;margin:0;padding:5px;list-style:none;border:1px solid var(--ln2);border-radius:10px;background:#16181c;box-shadow:0 14px 40px rgba(0,0,0,.5);opacity:0;transform:translateY(-4px);pointer-events:none;transition:opacity .12s,transform .12s;max-height:280px;overflow:auto}
#adm .a-dd.a-open ul{opacity:1;transform:none;pointer-events:auto}#adm .a-dd.a-up ul{top:auto;bottom:calc(100% + 6px)}
#adm .a-dd li{display:flex;align-items:center;justify-content:space-between;gap:10px;height:34px;padding:0 10px;border-radius:7px;font-size:13.5px;cursor:pointer;color:var(--t2)}
#adm .a-dd li:hover,#adm .a-dd li.a-kb{background:var(--s3);color:var(--tx)}#adm .a-dd li.a-sel{color:var(--tx)}#adm .a-dd li .ic{color:var(--ac);opacity:0}#adm .a-dd li.a-sel .ic{opacity:1}
#adm .a-seg{display:inline-flex;padding:3px;border:1px solid var(--ln2);border-radius:9px;background:var(--s1)}
#adm .a-seg button{height:28px;padding:0 12px;border:0;border-radius:6px;background:none;color:var(--t2);font-size:12.5px;font-weight:600}#adm .a-seg button.on{background:var(--s3);color:var(--tx)}
#adm .a-row2{display:grid;grid-template-columns:1fr 1fr;gap:14px}
#adm .a-kv{display:grid;grid-template-columns:140px 1fr;gap:0}#adm .a-kv>div{padding:12px 18px;border-bottom:1px solid var(--ln);font-size:13.5px;min-width:0;overflow-wrap:anywhere}#adm .a-kv>div:nth-child(odd){color:var(--t3)}#adm .a-kv>div:nth-last-child(-n+2){border-bottom:0}
#adm pre{margin:0;max-height:420px;overflow:auto;padding:16px 18px;color:#9aa4b2;font:12px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre-wrap;word-break:break-all}
#adm .a-lgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px;padding:18px}
#adm .a-lc{display:flex;flex-direction:column;border:1px solid var(--ln);border-radius:11px;overflow:hidden;background:var(--bg)}
#adm .a-lc .a-img{display:grid;place-items:center;height:150px;background:repeating-conic-gradient(#141619 0 25%,#0f1113 0 50%) 0 0/18px 18px;border-bottom:1px solid var(--ln)}
#adm .a-lc .a-img img{max-width:112px;max-height:112px;object-fit:contain}
#adm .a-lc .a-meta{padding:11px 13px 4px}#adm .a-lc .a-meta b{display:block;font-size:13.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#adm .a-lc .a-meta small{display:block;color:var(--t3);font-size:12px}
#adm .a-lc .a-acts{padding:10px 13px 13px;justify-content:flex-start}
#adm .a-diff{display:flex;align-items:center;gap:10px}#adm .a-diff .a-old{color:var(--t3);text-decoration:line-through;text-decoration-color:rgba(255,255,255,.25)}#adm .a-diff .a-arw{color:var(--t3)}
#adm .a-tg{display:flex;align-items:center;justify-content:space-between;gap:16px}
#adm .a-sw{position:relative;width:42px;height:24px;border:0;border-radius:12px;background:var(--s3);transition:background .15s;flex:none}#adm .a-sw::after{content:'';position:absolute;left:3px;top:3px;width:18px;height:18px;border-radius:50%;background:#8b9099;transition:transform .15s,background .15s}
#adm .a-sw.on{background:var(--bad)}#adm .a-sw.on::after{transform:translateX(18px);background:#fff}
#adm .a-ov{position:absolute;inset:0;z-index:50;display:grid;place-items:center;padding:20px;background:rgba(4,5,6,.62);backdrop-filter:blur(3px);animation:admf .12s}
#adm .a-md{width:min(440px,100%);border:1px solid var(--ln2);border-radius:14px;background:#121417;box-shadow:0 30px 80px rgba(0,0,0,.6);animation:admu .16s cubic-bezier(.2,.8,.2,1)}
#adm .a-md h3{margin:0;padding:20px 22px 0;font-size:16px;font-weight:700;letter-spacing:-.02em}#adm .a-md .a-tx{padding:8px 22px 0;color:var(--t2);font-size:13.5px}
#adm .a-md .a-fm{padding:16px 22px 0;display:grid;gap:14px}#adm .a-md .a-ft{display:flex;justify-content:flex-end;gap:8px;padding:20px 22px}
@keyframes admf{from{opacity:0}}@keyframes admu{from{opacity:0;transform:translateY(8px) scale(.98)}}
#adm .a-toasts{position:absolute;right:22px;bottom:22px;z-index:60;display:grid;gap:8px}
#adm .a-toast{display:flex;align-items:center;gap:10px;min-width:220px;max-width:380px;padding:12px 14px;border:1px solid var(--ln2);border-radius:10px;background:#17191d;box-shadow:0 14px 36px rgba(0,0,0,.5);font-size:13px;animation:admu .18s}
#adm .a-toast i{width:8px;height:8px;border-radius:50%;background:var(--ok);flex:none}#adm .a-toast.a-bad i{background:var(--bad)}
#adm .a-login{flex:1;display:grid;place-items:center;padding:24px;background:radial-gradient(1200px 600px at 50% -10%,#15181d,transparent 70%)}
#adm .a-lbox{width:min(380px,100%)}
#adm .a-lbox .a-brand{padding:0 0 26px;justify-content:center}#adm .a-lbox .a-mono{width:42px;height:42px;font-size:15px;border-radius:11px}
#adm .a-lbox .a-card{padding:26px}#adm .a-lbox h2{margin:0 0 4px;font-size:19px;font-weight:700;letter-spacing:-.03em}#adm .a-lbox p{margin:0 0 20px;color:var(--t3);font-size:13px}
#adm .a-lbox .a-field{height:42px;margin-bottom:10px}#adm .a-lbox .a-btn{width:100%;height:42px;margin-top:6px;font-size:14px}
#adm .a-lbox .a-err{min-height:20px;margin:4px 0 0;color:var(--bad);font-size:12.5px}
#adm .a-lbox .a-foot{margin-top:18px;text-align:center}#adm .a-lbox .a-foot a{color:var(--t3);font-size:12.5px}#adm .a-lbox .a-foot a:hover{color:var(--tx)}
#adm code{padding:2px 6px;border-radius:5px;background:var(--s3);color:var(--ac);font:12px ui-monospace,SFMono-Regular,Menlo,monospace}
#adm .a-skel{height:14px;border-radius:5px;background:linear-gradient(90deg,#15171b,#1c1f24,#15171b);background-size:200% 100%;animation:adms 1.2s infinite}
@keyframes adms{to{background-position:-200% 0}}
@media(max-width:860px){
  #adm .a-side{position:absolute;inset:0 auto 0 0;z-index:40;transform:translateX(-100%);transition:transform .2s;box-shadow:20px 0 60px rgba(0,0,0,.5)}#adm.nav-on .a-side{transform:none}
  #adm .a-head{padding:16px 16px 14px}#adm .a-head .a-burger{display:inline-flex}#adm .a-body{padding:6px 16px 40px}
  #adm .a-hm{display:none}#adm th,#adm td{padding-left:12px;padding-right:12px}#adm .a-row2{grid-template-columns:1fr}#adm .a-kv{grid-template-columns:108px 1fr}
}`;
  document.head.appendChild(st);
}

const S = { tab: 'dash', admin: false, user: null, q: '', subs: [], counts: {}, cSubs: [] };
const unsub = () => { while (S.subs.length) try { S.subs.pop()(); } catch {} };
const by = () => (auth.currentUser && (auth.currentUser.email || auth.currentUser.uid)) || '';
const log = (act, target, extra) => push(ref(db, 'logs'), { act, target: target || '', by: by(), at: serverTimestamp(), ...(extra || {}) }).catch(() => {});
const val = async (p) => { try { return (await get(ref(db, p))).val(); } catch (e) { toast('불러오지 못했어요 · ' + (e.code || e.message), 1); return null; } };
const initial = (s) => String(s || '?').trim().slice(0, 1).toUpperCase();

function toast(msg, bad) {
  let w = root.querySelector('.a-toasts'); if (!w) { w = document.createElement('div'); w.className = 'a-toasts'; root.appendChild(w); }
  const t = document.createElement('div'); t.className = 'a-toast' + (bad ? ' a-bad' : ''); t.innerHTML = `<i></i><span>${E(msg)}</span>`; w.appendChild(t);
  setTimeout(() => { t.style.transition = 'opacity .2s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 220); }, 2600);
}
const fail = (e) => toast('실패했어요 · ' + (e.code || e.message), 1);

function dd(id, opts, value) {
  const cur = opts.find((o) => String(o[1]) === String(value)) || opts[0];
  return `<div class="a-dd" data-dd="${id}" data-v="${E(cur[1])}"><button type="button"><span>${E(cur[0])}</span>${ic('chev', 15)}</button><ul>${opts.map(([n, v]) => `<li data-v="${E(v)}" class="${String(v) === String(cur[1]) ? 'a-sel' : ''}"><span>${E(n)}</span>${ic('check', 14)}</li>`).join('')}</ul></div>`;
}
const ddVal = (scope, id) => { const d = scope.querySelector(`[data-dd="${id}"]`); return d ? d.dataset.v : ''; };
function bindDD(scope, onChange) {
  scope.querySelectorAll('.a-dd').forEach((d) => {
    const b = d.querySelector('button'), ul = d.querySelector('ul'), items = [...ul.children];
    let kb = -1;
    const close = () => { d.classList.remove('a-open'); kb = -1; items.forEach((x) => x.classList.remove('a-kb')); };
    const pick = (li) => { d.dataset.v = li.dataset.v; b.querySelector('span').textContent = li.textContent; items.forEach((x) => x.classList.toggle('a-sel', x === li)); close(); onChange && onChange(d.dataset.dd, li.dataset.v); };
    b.onclick = (e) => { e.stopPropagation(); const o = !d.classList.contains('a-open'); root.querySelectorAll('.a-dd.a-open').forEach((x) => x.classList.remove('a-open')); if (o) { const r = b.getBoundingClientRect(); d.classList.toggle('a-up', innerHeight - r.bottom < 260 && r.top > 260); d.classList.add('a-open'); } };
    b.onkeydown = (e) => {
      if (!d.classList.contains('a-open') && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); b.click(); kb = items.findIndex((x) => x.classList.contains('a-sel')); }
      else if (d.classList.contains('a-open')) {
        if (e.key === 'Escape') { e.preventDefault(); close(); return; }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); kb = (kb + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items.forEach((x, i) => x.classList.toggle('a-kb', i === kb)); }
        if ((e.key === 'Enter' || e.key === ' ') && kb >= 0) { e.preventDefault(); pick(items[kb]); }
      }
    };
    items.forEach((li) => li.onclick = (e) => { e.stopPropagation(); pick(li); });
  });
}
root.addEventListener('click', () => root.querySelectorAll('.a-dd.a-open').forEach((x) => x.classList.remove('a-open')));

function modal({ title, text, body, ok = '확인', danger, cancel = '취소', onOpen }) {
  return new Promise((res) => {
    const o = document.createElement('div'); o.className = 'a-ov';
    o.innerHTML = `<div class="a-md" role="dialog" aria-modal="true"><h3>${E(title)}</h3>${text ? `<div class="a-tx">${text}</div>` : ''}${body ? `<div class="a-fm">${body}</div>` : ''}<div class="a-ft">${cancel ? `<button class="a-btn a-ghost" data-x>${E(cancel)}</button>` : ''}<button class="a-btn ${danger ? 'a-dng' : 'a-pri'}" data-ok>${E(ok)}</button></div></div>`;
    root.appendChild(o); bindDD(o);
    const done = (v) => { o.remove(); removeEventListener('keydown', key, true); res(v); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA' && !e.target.closest('.a-dd')) { e.preventDefault(); o.querySelector('[data-ok]').click(); } };
    addEventListener('keydown', key, true);
    o.onclick = (e) => { if (e.target === o || e.target.closest('[data-x]')) done(null); };
    o.querySelector('[data-ok]').onclick = () => done(o);
    onOpen && onOpen(o);
    const f = o.querySelector('input,textarea') || o.querySelector('[data-ok]'); setTimeout(() => f.focus(), 30);
  });
}
const confirmBox = async (title, text, ok, danger = true) => !!(await modal({ title, text, ok, danger }));
async function reasonBox(title, text, def, withDur) {
  const o = await modal({
    title, text, ok: withDur ? '정지하기' : '확인', danger: true,
    body: `<div><label class="a-lb">사유 <span class="a-mut">· 플레이어에게 보여요</span></label><div class="a-field"><input data-r maxlength="80" value="${E(def || '')}" placeholder="예: 비매너 플레이"></div></div>${withDur ? `<div><label class="a-lb">기간</label>${dd('dur', DUR.map(([n, v]) => [n, v]), 6048e5)}</div>` : ''}`,
  });
  if (!o) return null;
  return { reason: o.querySelector('[data-r]').value.trim(), dur: withDur ? +ddVal(o, 'dur') : 0 };
}

function show(on) { root.classList.toggle('on', on); document.body.style.overflow = on ? 'hidden' : ''; if (!on) { unsub(); stopCounts(); } else if (S.admin) startCounts(); }
addEventListener('hashchange', () => { if (location.hash === '#@admin') { show(true); draw(); } else show(false); });
const leave = () => { history.replaceState(null, '', location.pathname + location.search); show(false); };

const BRAND = `<div class="a-brand"><div class="a-mono">SSO</div><div><b>Singmingsang Soccer</b><small>Admin Console</small></div></div>`;
function drawLogin() {
  root.innerHTML = `<div class="a-login"><div class="a-lbox">${BRAND}<div class="a-card"><h2>로그인</h2><p>관리자 계정으로 계속하세요</p>
  <form id="admF" autocomplete="on"><div class="a-field"><input id="admE" type="email" placeholder="이메일" autocomplete="username" required></div><div class="a-field"><input id="admP" type="password" placeholder="비밀번호" autocomplete="current-password" required></div>
  <p class="a-err" id="admErr"></p><button class="a-btn a-pri" id="admGo">로그인</button></form></div><div class="a-foot"><a href="#" id="admX">게임으로 돌아가기</a></div></div></div>`;
  const er = root.querySelector('#admErr'), go = root.querySelector('#admGo');
  root.querySelector('#admF').onsubmit = async (e) => {
    e.preventDefault(); er.textContent = ''; go.disabled = true; go.textContent = '확인 중…';
    try { await signInWithEmailAndPassword(auth, root.querySelector('#admE').value.trim(), root.querySelector('#admP').value); }
    catch (x) { er.textContent = { 'auth/invalid-credential': '이메일 또는 비밀번호가 맞지 않아요', 'auth/invalid-email': '이메일 형식을 확인해 주세요', 'auth/too-many-requests': '시도가 너무 많아요. 잠시 후 다시 해주세요', 'auth/operation-not-allowed': 'Firebase에서 이메일 로그인이 꺼져 있어요', 'auth/network-request-failed': '네트워크 연결을 확인해 주세요' }[x.code] || '로그인하지 못했어요'; go.disabled = false; go.textContent = '로그인'; }
  };
  root.querySelector('#admX').onclick = (e) => { e.preventDefault(); leave(); };
  setTimeout(() => root.querySelector('#admE') && root.querySelector('#admE').focus(), 50);
}
function drawDenied() {
  const u = auth.currentUser;
  root.innerHTML = `<div class="a-login"><div class="a-lbox">${BRAND}<div class="a-card"><h2>권한이 없어요</h2><p>${E(u.email || '')} 계정은 관리자로 등록되어 있지 않아요. Realtime Database에 아래 항목을 추가하면 들어올 수 있어요.</p>
  <div class="a-field" style="height:auto;padding:12px;margin-bottom:16px"><span class="a-mono-t" style="overflow-wrap:anywhere">admins / ${E(u.uid)} : true</span></div>
  <div style="display:flex;gap:8px"><button class="a-btn" id="admCp" style="flex:1;margin:0">UID 복사</button><button class="a-btn" id="admO" style="flex:1;margin:0">로그아웃</button></div></div><div class="a-foot"><a href="#" id="admX">게임으로 돌아가기</a></div></div></div>`;
  root.querySelector('#admO').onclick = () => signOut(auth);
  root.querySelector('#admCp').onclick = async () => { try { await navigator.clipboard.writeText(u.uid); toast('복사했어요'); } catch { toast('복사하지 못했어요', 1); } };
  root.querySelector('#admX').onclick = (e) => { e.preventDefault(); leave(); };
}

const NAV = [
  ['', [['dash', '개요', 'grid'], ['users', '플레이어', 'users'], ['rooms', '경기방', 'room']]],
  ['심사', [['names', '이름 · 구단명', 'type', 'nq'], ['logos', '로고', 'image', 'lq']]],
  ['운영', [['bans', '정지 · 차단', 'ban'], ['ops', '공지 · 점검', 'bell'], ['logs', '활동 기록', 'list']]],
];
const TITLE = { dash: ['개요', '지금 서버 상태를 한눈에 봐요'], users: ['플레이어', '최근 접속한 플레이어를 검색하고 관리해요'], rooms: ['경기방', '열려 있는 방을 실시간으로 보여줘요'], names: ['이름 · 구단명 심사', '승인 전까지 다른 플레이어에게는 마지막으로 승인된 이름이 보여요'], logos: ['로고 심사', '승인 전까지 업로드한 로고는 본인에게만 보여요'], bans: ['정지 · 차단', '계정 정지와 IP 차단 목록이에요'], ops: ['공지 · 점검', '모든 플레이어에게 바로 적용돼요'], logs: ['활동 기록', '관리자가 한 작업이 남아요'] };

function startCounts() {
  stopCounts();
  for (const k of ['nameQ', 'logoQ']) S.cSubs.push(onValue(ref(db, k), (s) => { S.counts[k === 'nameQ' ? 'nq' : 'lq'] = s.size || 0; paintCounts(); }, () => {}));
}
function stopCounts() { while (S.cSubs.length) try { S.cSubs.pop()(); } catch {} }
function paintCounts() { root.querySelectorAll('[data-cnt]').forEach((el) => { const n = S.counts[el.dataset.cnt] || 0; el.textContent = n; el.style.display = n ? '' : 'none'; }); }

function frame(body, tools = '') {
  const [h, p] = S.user ? ['플레이어 상세', ''] : TITLE[S.tab] || ['', ''];
  const em = (auth.currentUser && auth.currentUser.email) || '';
  root.innerHTML = `<aside class="a-side">${BRAND}<nav class="a-nav">${NAV.map(([g, it]) => `${g ? `<div class="a-grp">${g}</div>` : ''}${it.map(([k, n, i, c]) => `<button data-tab="${k}" class="${S.tab === k ? 'on' : ''}">${ic(i)}<span>${n}</span>${c ? `<em class="a-cnt" data-cnt="${c}" style="display:none"></em>` : ''}</button>`).join('')}`).join('')}</nav>
  <div class="a-me"><div class="a-av">${E(initial(em))}</div><span title="${E(em)}">${E(em)}</span><button id="admO" title="로그아웃">${ic('out')}</button></div></aside>
  <main class="a-main"><div class="a-head"><button class="a-btn a-ghost a-burger" id="admB">${ic('menu')}</button>${S.user ? `<button class="a-btn a-ghost" id="admBk" style="padding:0 8px">${ic('back')}</button>` : ''}<div><h1>${E(h)}</h1>${p ? `<p>${E(p)}</p>` : ''}</div><div class="a-sp"></div>${tools}<button class="a-btn a-ghost" id="admX" title="닫기">${ic('x')}</button></div><div class="a-body">${body}</div></main>`;
  root.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { S.tab = b.dataset.tab; S.user = null; root.classList.remove('nav-on'); draw(); });
  root.querySelector('#admO').onclick = async () => { if (await confirmBox('로그아웃할까요?', '', '로그아웃', false)) signOut(auth); };
  root.querySelector('#admX').onclick = leave;
  root.querySelector('#admB').onclick = (e) => { e.stopPropagation(); root.classList.toggle('nav-on'); };
  const bk = root.querySelector('#admBk'); if (bk) bk.onclick = () => { S.user = null; draw(); };
  const mn = root.querySelector('.a-main'), hd = root.querySelector('.a-head'); mn.onscroll = () => hd.classList.toggle('a-sc', mn.scrollTop > 4);
  root.querySelector('.a-main').addEventListener('click', () => root.classList.remove('nav-on'));
  paintCounts();
}
const $ = (s) => root.querySelector(s);
const skel = (n = 4) => `<div class="a-card"><div class="a-in" style="display:grid;gap:14px">${Array.from({ length: n }, (_, i) => `<div class="a-skel" style="width:${90 - i * 12}%"></div>`).join('')}</div></div>`;

function whoCell(code, s, on) {
  const nm = s && s.name ? s.name : '이름 없음';
  return `<div class="a-who a-lnk" data-u="${E(code)}"><div class="a-av ${on ? 'on' : ''}">${E(initial(nm))}</div><div style="min-width:0"><b>${E(nm)}</b><small>${E(code)}</small></div></div>`;
}
function userRows(rows, pres, bans) {
  const bu = (bans && bans.uid) || {}, bi = (bans && bans.ip) || {};
  if (!rows.length) return '<div class="a-empty">조건에 맞는 플레이어가 없어요</div>';
  return `<table><thead><tr><th>플레이어</th><th class="a-hm">IP</th><th class="a-hm">기기</th><th>마지막 접속</th><th class="a-r">상태</th></tr></thead><tbody>${rows.map(([c, s]) => {
    const ban = bu[c], ipb = s.ip && bi[IPK(s.ip)], on = pres && pres[c], dev = /iPad|Macintosh.*Mobile/.test(s.ua || '') ? 'iPad' : /iPhone/.test(s.ua || '') ? 'iPhone' : /Android/.test(s.ua || '') ? 'Android' : /Windows/.test(s.ua || '') ? 'Windows' : /Mac/.test(s.ua || '') ? 'Mac' : '—';
    return `<tr><td>${whoCell(c, s, on)}</td><td class="a-hm a-mono-t">${E(s.ip || '—')}</td><td class="a-hm a-mut">${dev}</td><td class="a-mut">${ago(s.at)}</td><td><div class="a-pills" style="justify-content:flex-end">${on ? '<span class="a-pill a-ok">접속 중</span>' : ''}${ban ? '<span class="a-pill a-bad">정지</span>' : ''}${ipb ? '<span class="a-pill a-bad">IP 차단</span>' : ''}${!on && !ban && !ipb ? '<span class="a-mut">—</span>' : ''}</div></td></tr>`;
  }).join('')}</tbody></table>`;
}
function bindUsers(scope = root) { scope.querySelectorAll('[data-u]').forEach((a) => a.onclick = (e) => { e.preventDefault(); e.stopPropagation(); S.tab = 'users'; S.user = a.dataset.u; root.querySelectorAll('.a-ov').forEach((o) => o.remove()); draw(); }); }
const seenQ = (n) => get(query(ref(db, 'seen'), orderByChild('at'), limitToLast(n))).then((s) => s.val() || {}).catch((e) => { fail(e); return {}; });

async function draw() {
  unsub();
  if (!auth.currentUser) return drawLogin();
  if (!S.admin) return drawDenied();
  if (S.user) return drawUser(S.user);
  const tab = S.tab;

  if (tab === 'dash') {
    frame(`<div class="a-stats" id="dc">${Array.from({ length: 4 }, () => '<div class="a-stat"><span>&nbsp;</span><b><div class="a-skel" style="width:50%;height:26px"></div></b></div>').join('')}</div><div class="a-card"><header><h3>최근 접속</h3><div class="a-sp"></div><button class="a-btn a-sm" data-tab2="users">전체 보기</button></header><div id="dr">${'<div class="a-in"><div class="a-skel"></div></div>'}</div></div>`);
    $('[data-tab2]').onclick = () => { S.tab = 'users'; draw(); };
    const [pres, rooms, seen, bans] = await Promise.all([val('presence'), val('rooms'), seenQ(300), val('bans')]);
    if (S.tab !== 'dash' || S.user) return;
    const day = Date.now() - 864e5, sv = Object.values(seen), n = (o) => Object.keys(o || {}).length, live = Object.values(rooms || {}).filter((r) => r && r.state === 'play').length;
    $('#dc').innerHTML = [['지금 접속 중', n(pres), '', 1], ['경기방', n(rooms), `진행 ${live}`], ['24시간 방문', sv.filter((s) => s.at > day).length, ''], ['정지 · 차단', n(bans && bans.uid) + n(bans && bans.ip), ''], ['심사 대기', (S.counts.nq || 0) + (S.counts.lq || 0), '']].map(([a, b, c, h]) => `<div class="a-stat ${h ? 'a-hl' : ''}"><span>${a}</span><b>${NUM(b)}${c ? `<small>${c}</small>` : ''}</b></div>`).join('');
    $('#dr').innerHTML = userRows(Object.entries(seen).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, 8), pres, bans); bindUsers();
    return;
  }

  if (tab === 'users') {
    frame(`<div class="a-bar"><div class="a-field a-grow">${ic('search')}<input id="uq" placeholder="이름, 코드, IP로 검색" value="${E(S.q)}"></div>${dd('uf', [['전체', 'all'], ['접속 중', 'on'], ['정지됨', 'ban'], ['최근 24시간', 'day']], S.uf || 'all')}<button class="a-btn" id="uopen">코드로 바로 열기</button></div><div class="a-card" id="ul">${skel()}</div>`);
    let cache = null;
    const paint = () => {
      if (!cache) return; const q = S.q.toLowerCase(), f = S.uf || 'all', day = Date.now() - 864e5, bu = (cache.bans && cache.bans.uid) || {};
      const rows = Object.entries(cache.seen).filter(([c, s]) => (!q || c.toLowerCase().includes(q) || String(s.name || '').toLowerCase().includes(q) || String(s.ip || '').includes(q)) && (f === 'all' || (f === 'on' && cache.pres && cache.pres[c]) || (f === 'ban' && bu[c]) || (f === 'day' && s.at > day))).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, 300);
      $('#ul').innerHTML = userRows(rows, cache.pres, cache.bans); bindUsers();
    };
    bindDD(root, (id, v) => { S.uf = v; paint(); });
    let tq = 0; $('#uq').oninput = (e) => { clearTimeout(tq); tq = setTimeout(() => { S.q = e.target.value.trim(); paint(); }, 120); };
    $('#uopen').onclick = async () => { const o = await modal({ title: '코드로 열기', ok: '열기', body: '<div class="a-field"><input data-c placeholder="플레이어 코드 또는 복구 코드"></div>' }); if (!o) return; const c = K(o.querySelector('[data-c]').value.trim().split('-')[0]); if (c) { S.user = c; draw(); } };
    const [seen, pres, bans] = await Promise.all([seenQ(1000), val('presence'), val('bans')]);
    cache = { seen, pres, bans }; if (S.tab === 'users' && !S.user) paint();
    return;
  }

  if (tab === 'rooms') {
    frame(`<div class="a-card" id="rl">${skel()}</div>`);
    S.subs.push(onValue(ref(db, 'rooms'), (s) => {
      const all = s.val() || {}, r = Object.entries(all).sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0)), el = $('#rl'); if (!el) return;
      el.innerHTML = r.length ? `<table><thead><tr><th>방</th><th>상태</th><th>인원</th><th class="a-hm">방장</th><th class="a-hm">만든 시각</th><th></th></tr></thead><tbody>${r.map(([id, v]) => `<tr><td><b style="font-weight:600">${E(v.name || '이름 없는 방')}</b><div class="a-mut a-mono-t" style="font-size:11.5px">${E(id)} · ${E(v.kind || '')}${v.rk ? ' · 랭크' : ''}</div></td><td>${v.state === 'play' ? '<span class="a-pill a-ok">경기 중</span>' : '<span class="a-pill">대기</span>'}</td><td style="font-variant-numeric:tabular-nums">${Object.keys(v.players || {}).length}${v.spec ? ` <span class="a-mut">· 관전 ${Object.keys(v.spec).length}</span>` : ''}</td><td class="a-hm"><span class="a-lnk" data-u="${E(v.host)}"><b style="font-weight:500">${E(v.hostName || v.host)}</b></span></td><td class="a-hm a-mut">${ago(v.createdAt)}</td><td><div class="a-acts"><button class="a-btn a-sm" data-pl="${E(id)}">참가자</button><button class="a-btn a-sm a-dng" data-rd="${E(id)}">닫기</button></div></td></tr>`).join('')}</tbody></table>` : '<div class="a-empty">지금 열린 방이 없어요</div>';
      el.querySelectorAll('[data-rd]').forEach((b) => b.onclick = async () => { if (!(await confirmBox('방을 닫을까요?', '안에 있는 플레이어는 모두 로비로 돌아가요.', '방 닫기'))) return; await remove(ref(db, `rooms/${b.dataset.rd}`)).then(() => { log('room.close', b.dataset.rd); toast('방을 닫았어요'); }).catch(fail); });
      el.querySelectorAll('[data-pl]').forEach((b) => b.onclick = async () => {
        const id = b.dataset.pl, v = all[id] || {}, ps = Object.entries(v.players || {});
        const o = modal({ title: v.name || '참가자', ok: '닫기', cancel: '', body: ps.length ? `<div style="display:grid;gap:4px;margin:-4px 0">${ps.map(([u, p]) => `<div style="display:flex;align-items:center;gap:10px;padding:6px 0">${whoCell(u, p)}<span class="a-pill" style="margin-left:auto">${p.team ? '어웨이' : '홈'}${p.pos ? ' · ' + E(p.pos) : ''}</span><button class="a-btn a-sm a-dng" data-kick="${E(u)}">강퇴</button></div>`).join('')}</div>` : '<div class="a-empty" style="padding:20px">참가자가 없어요</div>', onOpen: (ov) => { bindUsers(ov); ov.querySelectorAll('[data-kick]').forEach((k) => k.onclick = async () => { await remove(ref(db, `rooms/${id}/players/${k.dataset.kick}`)).then(() => { log('room.kick', k.dataset.kick, { room: id }); toast('강퇴했어요'); k.closest('div').remove(); }).catch(fail); }); } });
        await o;
      });
      bindUsers(el);
    }, fail));
    return;
  }

  if (tab === 'names') {
    frame(`<div class="a-card" id="nq">${skel()}</div>`);
    S.subs.push(onValue(ref(db, 'nameQ'), async (s) => {
      const q = Object.entries(s.val() || {}).sort((a, b) => (a[1].at || 0) - (b[1].at || 0)), ok = q.length ? (await val('names')) || {} : {}, el = $('#nq'); if (!el) return;
      el.innerHTML = q.length ? `<table><thead><tr><th>플레이어</th><th>변경 내용</th><th class="a-hm">신청</th><th></th></tr></thead><tbody>${q.map(([c, v]) => { const o = ok[c] || {}; const df = (a, b) => a === b ? `<span>${E(b)}</span>` : `<span class="a-old">${E(a)}</span><span class="a-arw">→</span><b style="font-weight:600">${E(b)}</b>`; return `<tr><td>${whoCell(c, { name: o.name || v.name })}</td><td><div class="a-diff">${df(o.name || '신인 심민성', v.name)}</div><div class="a-diff" style="margin-top:2px">${df(o.club || '신인 FC', v.club)}</div></td><td class="a-hm a-mut">${ago(v.at)}</td><td><div class="a-acts"><button class="a-btn a-sm a-dng" data-nno="${E(c)}">거절</button><button class="a-btn a-sm a-pri" data-nok="${E(c)}">승인</button></div></td></tr>`; }).join('')}</tbody></table>` : '<div class="a-empty">대기 중인 신청이 없어요</div>';
      el.querySelectorAll('[data-nok]').forEach((b) => b.onclick = async () => { const c = b.dataset.nok, v = (s.val() || {})[c]; await update(ref(db), { [`names/${c}`]: { name: v.name, club: v.club, rawName: v.rawName || '', rawClub: v.rawClub || '', at: Date.now() }, [`nameQ/${c}`]: null, [`nameRej/${c}`]: null }).then(() => { log('name.ok', c, { text: `${v.name} · ${v.club}` }); toast('승인했어요'); }).catch(fail); });
      el.querySelectorAll('[data-nno]').forEach((b) => b.onclick = async () => { const c = b.dataset.nno, v = (s.val() || {})[c], r = await reasonBox('이름 변경 거절', `<b style="color:var(--tx)">${E(v.name)} · ${E(v.club)}</b>`, '실명이나 실제 구단명은 쓸 수 없어요'); if (!r) return; await update(ref(db), { [`nameQ/${c}`]: null, [`nameRej/${c}`]: { at: Date.now(), reason: r.reason.slice(0, 60) } }).then(() => { log('name.reject', c, { reason: r.reason, text: `${v.name} · ${v.club}` }); toast('거절했어요'); }).catch(fail); });
      bindUsers(el);
    }, fail));
    return;
  }

  if (tab === 'logos') {
    frame(`<div class="a-bar"><div class="a-seg" id="lseg"><button data-s="q" class="${S.ls !== 'a' ? 'on' : ''}">대기</button><button data-s="a" class="${S.ls === 'a' ? 'on' : ''}">승인됨</button></div></div><div class="a-card" id="lw">${skel()}</div>`);
    root.querySelectorAll('#lseg button').forEach((b) => b.onclick = () => { S.ls = b.dataset.s; draw(); });
    const tile = (code, v, img, btns) => `<div class="a-lc"><div class="a-img"><img src="${E(img)}" alt=""></div><div class="a-meta"><b>${E(v.club || '구단 이름 없음')}</b><small><span class="a-lnk" data-u="${E(code)}">${E(v.name || code)}</span>${v.at ? ' · ' + ago(v.at) : ''}</small></div><div class="a-acts">${btns}</div></div>`;
    if (S.ls === 'a') {
      S.subs.push(onValue(ref(db, 'logos'), (s) => {
        const a = Object.entries(s.val() || {}), el = $('#lw'); if (!el) return;
        el.innerHTML = a.length ? `<div class="a-lgrid">${a.map(([c, img]) => tile(c, { name: c }, img, `<button class="a-btn a-sm a-dng" data-rv="${E(c)}">승인 취소</button>`)).join('')}</div>` : '<div class="a-empty">승인된 로고가 없어요</div>';
        el.querySelectorAll('[data-rv]').forEach((b) => b.onclick = async () => { const c = b.dataset.rv; if (!(await confirmBox('승인을 취소할까요?', '이 플레이어의 로고가 기본 엠블럼으로 돌아가요.', '승인 취소'))) return; await update(ref(db), { [`logos/${c}`]: null, [`logoRej/${c}`]: { at: Date.now(), reason: '운영 정책에 따라 승인이 취소됐어요' } }).then(() => { log('logo.revoke', c); toast('승인을 취소했어요'); }).catch(fail); });
        bindUsers(el);
      }, fail));
    } else {
      S.subs.push(onValue(ref(db, 'logoQ'), (s) => {
        const q = Object.entries(s.val() || {}).filter(([, v]) => v && typeof v.logo === 'string' && v.logo.startsWith('data:image/')).sort((a, b) => (a[1].at || 0) - (b[1].at || 0)), el = $('#lw'); if (!el) return;
        el.innerHTML = q.length ? `<div class="a-lgrid">${q.map(([c, v]) => tile(c, v, v.logo, `<button class="a-btn a-sm a-dng" data-no="${E(c)}" style="flex:1">거절</button><button class="a-btn a-sm a-pri" data-ok="${E(c)}" style="flex:1">승인</button>`)).join('')}</div>` : '<div class="a-empty">대기 중인 로고가 없어요</div>';
        el.querySelectorAll('[data-ok]').forEach((b) => b.onclick = async () => { const c = b.dataset.ok, v = (s.val() || {})[c]; await update(ref(db), { [`logos/${c}`]: v.logo, [`logoQ/${c}`]: null, [`logoRej/${c}`]: null }).then(() => { log('logo.ok', c); toast('승인했어요'); }).catch(fail); });
        el.querySelectorAll('[data-no]').forEach((b) => b.onclick = async () => { const c = b.dataset.no, r = await reasonBox('로고 거절', '', '실제 구단 엠블럼은 쓸 수 없어요'); if (!r) return; await update(ref(db), { [`logoQ/${c}`]: null, [`logoRej/${c}`]: { at: Date.now(), reason: r.reason.slice(0, 60) } }).then(() => { log('logo.reject', c, { reason: r.reason }); toast('거절했어요'); }).catch(fail); });
        bindUsers(el);
      }, fail));
    }
    return;
  }

  if (tab === 'bans') {
    frame(`<div class="a-bar"><div class="a-seg" id="bseg"><button data-s="u" class="${S.bs !== 'i' ? 'on' : ''}">계정 정지</button><button data-s="i" class="${S.bs === 'i' ? 'on' : ''}">IP 차단</button></div><div style="flex:1"></div><button class="a-btn" id="bip">IP 직접 차단</button></div><div class="a-card" id="bl">${skel()}</div>`);
    root.querySelectorAll('#bseg button').forEach((b) => b.onclick = () => { S.bs = b.dataset.s; draw(); });
    $('#bip').onclick = async () => {
      const o = await modal({ title: 'IP 차단', ok: '차단하기', danger: true, body: `<div><label class="a-lb">IP 주소</label><div class="a-field"><input data-ip placeholder="예: 203.0.113.7"></div></div><div><label class="a-lb">사유</label><div class="a-field"><input data-r maxlength="80" placeholder="예: 부계정 반복 생성"></div></div><div><label class="a-lb">기간</label>${dd('dur', DUR, 6048e5)}</div>` });
      if (!o) return; const ip = o.querySelector('[data-ip]').value.trim(); if (!/^[0-9a-f.:]{3,45}$/i.test(ip)) return toast('IP 주소 형식이 아니에요', 1);
      await banIP(ip, o.querySelector('[data-r]').value.trim(), +ddVal(o, 'dur'));
    };
    S.subs.push(onValue(ref(db, 'bans'), (s) => {
      const b = s.val() || {}, kind = S.bs === 'i' ? 'ip' : 'uid', o = b[kind] || {}, el = $('#bl'); if (!el) return;
      const rows = Object.entries(o).sort((a, c) => (c[1].at || 0) - (a[1].at || 0));
      el.innerHTML = rows.length ? `<table><thead><tr><th>${kind === 'ip' ? 'IP' : '플레이어'}</th><th>사유</th><th>기한</th><th class="a-hm">처리</th><th></th></tr></thead><tbody>${rows.map(([k, v]) => { const exp = v.until && v.until < Date.now(); return `<tr><td>${kind === 'ip' ? `<span class="a-mono-t">${E(k.replace(/_/g, '.'))}</span>${v.name ? `<div class="a-mut" style="font-size:12px">${E(v.name)}</div>` : ''}` : whoCell(k, v)}</td><td>${E(v.reason || '—')}</td><td>${!v.until ? '<span class="a-pill a-bad">영구</span>' : exp ? '<span class="a-pill">만료</span>' : `<span class="a-mut">${T(v.until)}까지</span>`}</td><td class="a-hm a-mut" style="font-size:12.5px">${E(v.by || '')}<br>${ago(v.at)}</td><td><div class="a-acts"><button class="a-btn a-sm" data-un="${kind}:${E(k)}">해제</button></div></td></tr>`; }).join('')}</tbody></table>` : `<div class="a-empty">${kind === 'ip' ? '차단된 IP가 없어요' : '정지된 계정이 없어요'}</div>`;
      el.querySelectorAll('[data-un]').forEach((x) => x.onclick = async () => { const [kd, k] = x.dataset.un.split(':'); if (kd === 'uid') await unbanUid(k); else { await remove(ref(db, `bans/ip/${k}`)).then(() => { log('unban.ip', k); toast('차단을 풀었어요'); }).catch(fail); } });
      bindUsers(el);
    }, fail));
    return;
  }

  if (tab === 'ops') {
    frame(skel(3));
    const [notice, maint] = await Promise.all([val('config/notice'), val('config/maint')]);
    if (S.tab !== 'ops' || S.user) return;
    frame(`<div class="a-row2"><div class="a-card"><header><div><h3>전체 공지</h3><p>메뉴 화면 아래쪽에 띠로 떠요</p></div><div class="a-sp"></div>${notice && notice.text ? '<span class="a-pill a-ok">게시 중</span>' : '<span class="a-pill">없음</span>'}</header><div class="a-in"><textarea id="nt" maxlength="140" placeholder="예: 오늘 밤 11시부터 30분간 점검이 있어요">${E(notice && notice.text || '')}</textarea><div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px"><span class="a-mut" id="ntc" style="font-size:12px">${(notice && notice.text || '').length}/140</span><div style="display:flex;gap:8px"><button class="a-btn" id="ntx" ${notice && notice.text ? '' : 'disabled'}>내리기</button><button class="a-btn a-pri" id="nts">게시</button></div></div></div></div>
    <div class="a-card"><header><div><h3>점검 모드</h3><p>켜면 모든 플레이어의 접속과 경기가 막혀요</p></div></header><div class="a-in"><div class="a-tg"><div><b style="font-weight:600">${maint ? '점검 중' : '정상 운영 중'}</b><div class="a-mut" style="font-size:12.5px">${maint ? '플레이어에게 점검 화면이 보이고 있어요' : '모든 플레이어가 평소처럼 접속할 수 있어요'}</div></div><button class="a-sw ${maint ? 'on' : ''}" id="mt" aria-label="점검 모드"></button></div></div></div></div>
    <div class="a-card"><header><div><h3>오래된 방 정리</h3><p>만든 지 2시간이 넘은 방을 모두 지워요</p></div><div class="a-sp"></div><button class="a-btn a-dng" id="rc">정리하기</button></header></div>`);
    $('#nt').oninput = () => { $('#ntc').textContent = `${$('#nt').value.length}/140`; };
    $('#nts').onclick = async () => { const t = $('#nt').value.trim(); if (!t) return toast('공지 내용을 입력해 주세요', 1); await set(ref(db, 'config/notice'), { text: t, at: serverTimestamp() }).then(() => { log('notice.set', '', { text: t }); toast('공지를 게시했어요'); draw(); }).catch(fail); };
    $('#ntx').onclick = async () => { await remove(ref(db, 'config/notice')).then(() => { log('notice.clear'); toast('공지를 내렸어요'); draw(); }).catch(fail); };
    $('#mt').onclick = async () => { const on = !maint; if (!(await confirmBox(on ? '점검을 시작할까요?' : '점검을 끝낼까요?', on ? '관리자를 뺀 모든 플레이어가 바로 차단되고, 경기 중인 플레이어도 나가게 돼요.' : '플레이어들이 다시 접속할 수 있어요.', on ? '점검 시작' : '점검 종료', on))) return; await set(ref(db, 'config/maint'), on).then(() => { log(on ? 'maint.on' : 'maint.off'); toast(on ? '점검을 시작했어요' : '점검을 끝냈어요'); draw(); }).catch(fail); };
    $('#rc').onclick = async () => { const r = (await val('rooms')) || {}, old = Date.now() - 72e5, ids = Object.entries(r).filter(([, v]) => !v.createdAt || v.createdAt < old).map(([k]) => k); if (!ids.length) return toast('정리할 방이 없어요'); if (!(await confirmBox(`방 ${ids.length}개를 지울까요?`, '', '지우기'))) return; await update(ref(db, 'rooms'), Object.fromEntries(ids.map((k) => [k, null]))).then(() => { log('room.cleanup', '', { n: ids.length }); toast(`방 ${ids.length}개를 정리했어요`); }).catch(fail); };
    return;
  }

  if (tab === 'logs') {
    frame(`<div class="a-card" id="lg">${skel()}</div>`);
    const l = await get(query(ref(db, 'logs'), orderByChild('at'), limitToLast(300))).then((s) => s.val()).catch((e) => { fail(e); return null; });
    if (S.tab !== 'logs' || S.user) return;
    const rows = Object.values(l || {}).sort((a, b) => (b.at || 0) - (a.at || 0));
    $('#lg').innerHTML = rows.length ? `<table><thead><tr><th>시각</th><th>작업</th><th>대상</th><th class="a-hm">내용</th><th class="a-hm">관리자</th></tr></thead><tbody>${rows.map((v) => `<tr><td class="a-mut" style="font-variant-numeric:tabular-nums;white-space:nowrap">${T(v.at)}</td><td><span class="a-pill ${/ban|reject|revoke|wipe|close|kick|maint.on/.test(v.act) ? 'a-bad' : /a-ok|unban|off/.test(v.act) ? 'a-ok' : ''}">${E(ACT[v.act] || v.act)}</span></td><td>${v.target ? `<span class="a-lnk a-mono-t" data-u="${E(v.target)}">${E(v.target)}</span>` : '<span class="a-mut">—</span>'}</td><td class="a-hm a-mut">${E(v.reason || v.text || (v.n != null ? v.n + '개' : '')) || '—'}</td><td class="a-hm a-mut" style="font-size:12.5px">${E(v.by)}</td></tr>`).join('')}</tbody></table>` : '<div class="a-empty">아직 기록이 없어요</div>';
    $('#lg').querySelectorAll('[data-u]').forEach((a) => { if (/[.:]/.test(a.dataset.u) || a.dataset.u.length > 24) a.removeAttribute('data-u'); }); bindUsers($('#lg'));
  }
}

const banRec = (reason, dur, extra) => ({ reason: reason || '운영 정책 위반', at: Date.now(), until: dur ? Date.now() + dur : 0, by: by(), ...(extra || {}) });
async function banUid(code, reason, dur) {
  const s = (await val(`seen/${code}`)) || {}, rec = banRec(reason, dur, { name: s.name || '', a: s.a || '' }), up = { [`bans/uid/${code}`]: rec };
  if (s.a) up[`bans/auth/${s.a}`] = rec;
  await update(ref(db), up).then(() => { log('ban.uid', code, { reason: rec.reason }); toast('계정을 정지했어요'); }).catch(fail);
}
async function unbanUid(code) {
  const b = await val(`bans/uid/${code}`), up = { [`bans/uid/${code}`]: null }; if (b && b.a) up[`bans/auth/${b.a}`] = null;
  await update(ref(db), up).then(() => { log('unban.uid', code); toast('정지를 풀었어요'); }).catch(fail);
}
async function banIP(ip, reason, dur, name) { await set(ref(db, `bans/ip/${IPK(ip)}`), banRec(reason, dur, { name: name || '' })).then(() => { log('ban.ip', ip, { reason }); toast('IP를 차단했어요'); }).catch(fail); }

async function drawUser(code) {
  frame(skel(5));
  const [seen, user, ban, pres, owners, nm, lg] = await Promise.all([val(`seen/${code}`), val(`users/${code}`), val(`bans/uid/${code}`), val(`presence/${code}`), val(`owners/${code}`), val(`names/${code}`), val(`logos/${code}`)]);
  if (S.user !== code) return;
  const s = seen || {}, ipb = s.ip ? await val(`bans/ip/${IPK(s.ip)}`) : null;
  let career = null; try { career = user && user.data ? JSON.parse(user.data) : null; } catch {}
  const coins = career && (career.coins ?? career.wallet), cards = career && (career.cards || (career.club && career.club.cards)), dname = (nm && nm.name) || s.name || '이름 없음';
  frame(`<div class="a-card"><div class="a-in" style="display:flex;align-items:center;gap:16px;flex-wrap:wrap">
    ${lg ? `<img src="${E(lg)}" alt="" style="width:56px;height:56px;object-fit:contain;border-radius:12px;background:var(--bg);border:1px solid var(--ln)">` : `<div class="a-who"><div class="a-av ${pres ? 'on' : ''}" style="width:56px;height:56px;font-size:20px">${E(initial(dname))}</div></div>`}
    <div style="flex:1;min-width:200px"><div style="font-size:19px;font-weight:700;letter-spacing:-.03em">${E(dname)}</div><div class="a-mut" style="font-size:13px">${E((nm && nm.club) || '신인 FC')} · <span class="a-mono-t">${E(code)}</span></div><div class="a-pills" style="margin-top:8px">${pres ? '<span class="a-pill a-ok">접속 중</span>' : `<span class="a-pill">${ago(s.at)} 접속</span>`}${ban ? '<span class="a-pill a-bad">정지</span>' : ''}${ipb ? '<span class="a-pill a-bad">IP 차단</span>' : ''}</div></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">${ban ? '<button class="a-btn" id="xub">정지 해제</button>' : '<button class="a-btn a-dng" id="xb">계정 정지</button>'}${s.ip ? (ipb ? '<button class="a-btn" id="xuip">IP 차단 해제</button>' : '<button class="a-btn a-dng" id="xip">IP 차단</button>') : ''}${dd('more', [['더보기', ''], ['기기 연결 초기화', 'own'], ['저장 데이터 삭제', 'del']], '')}</div></div></div>
  <div class="a-row2"><div class="a-card"><header><h3>접속 정보</h3></header><div class="a-kv"><div>IP</div><div class="a-mono-t">${E(s.ip || '—')}</div><div>마지막 접속</div><div>${T(s.at)} <span class="a-mut">· ${ago(s.at)}</span></div><div>기기</div><div class="a-mut" style="font-size:12.5px">${E(s.ua || '—')}</div><div>인증 UID</div><div class="a-mono-t">${E(s.a || '—')}</div><div>연결된 기기</div><div>${Object.keys(owners || {}).length}대</div></div></div>
  <div class="a-card"><header><h3>게임 정보</h3></header><div class="a-kv"><div>클라우드 저장</div><div>${user ? T(user.at) : '<span class="a-mut">없음</span>'}</div><div>코인</div><div style="font-variant-numeric:tabular-nums">${coins != null ? NUM(coins) : '—'}</div><div>보유 카드</div><div>${Array.isArray(cards) ? cards.length + '장' : '—'}</div><div>승인된 이름</div><div>${nm ? E(nm.name) + ' · ' + E(nm.club) : '<span class="a-mut">없음</span>'}</div>${ban ? `<div>정지 사유</div><div>${E(ban.reason)} <span class="a-mut">· ${ban.until ? T(ban.until) + '까지' : '영구'}</span></div>` : '<div>로고</div><div>' + (lg ? '승인됨' : '<span class="a-mut">없음</span>') + '</div>'}</div></div></div>
  ${career ? `<div class="a-card"><header><h3>저장 데이터</h3><div class="a-sp"></div><button class="a-btn a-sm" id="xcp">JSON 복사</button></header><pre>${E(JSON.stringify(career, null, 2).slice(0, 30000))}</pre></div>` : ''}`);
  const q = (id) => $(id), re = () => drawUser(code);
  q('#xb') && (q('#xb').onclick = async () => { const r = await reasonBox(`${dname} 계정 정지`, '', '', true); if (!r) return; await banUid(code, r.reason, r.dur); re(); });
  q('#xub') && (q('#xub').onclick = async () => { await unbanUid(code); re(); });
  q('#xip') && (q('#xip').onclick = async () => { const r = await reasonBox(`IP ${s.ip} 차단`, '같은 IP의 모든 기기에서 접속이 막혀요.', '', true); if (!r) return; await banIP(s.ip, r.reason, r.dur, dname); re(); });
  q('#xuip') && (q('#xuip').onclick = async () => { await remove(ref(db, `bans/ip/${IPK(s.ip)}`)).then(() => { log('unban.ip', s.ip); toast('차단을 풀었어요'); }).catch(fail); re(); });
  q('#xcp') && (q('#xcp').onclick = async () => { try { await navigator.clipboard.writeText(JSON.stringify(career, null, 2)); toast('복사했어요'); } catch { toast('복사하지 못했어요', 1); } });
  bindDD(root, async (id, v) => {
    const d = root.querySelector('[data-dd="more"]'); d.dataset.v = ''; d.querySelector('button span').textContent = '더보기';
    if (v === 'own') { if (!(await confirmBox('기기 연결을 초기화할까요?', '다음에 처음 접속하는 기기가 이 계정을 다시 가져가요. 복구 키도 새로 만들어져요.', '초기화'))) return; await update(ref(db), { [`owners/${code}`]: null, [`sec/${code}`]: null }).then(() => { log('user.reset_owner', code); toast('초기화했어요'); }).catch(fail); re(); }
    if (v === 'del') { if (!(await confirmBox('저장 데이터를 삭제할까요?', '클라우드에 저장된 코인·선수·로고가 지워지고 되돌릴 수 없어요.', '삭제'))) return; await remove(ref(db, `users/${code}`)).then(() => { log('user.wipe', code); toast('삭제했어요'); }).catch(fail); re(); }
  });
}

onAuthStateChanged(auth, async (u) => {
  S.admin = false;
  if (u) { try { S.admin = (await get(ref(db, `admins/${u.uid}`))).val() === true; } catch { S.admin = false; } }
  if (S.admin && root.classList.contains('on')) startCounts(); else stopCounts();
  if (location.hash === '#@admin') draw();
});
if (location.hash === '#@admin') { show(true); draw(); }
try { document.exitPointerLock(); } catch {}

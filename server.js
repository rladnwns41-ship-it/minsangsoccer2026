// 1인칭 야간 풋살 — 멀티플레이 서버
// 실행: npm install && npm start  →  http://localhost:3000  (같은 와이파이 친구는 http://내IP:3000)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Sim } from './public/js/sim.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT) || 3000;
const HALF = Number(process.env.HALF_SECONDS) || 240;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.png': 'image/png', '.hdr': 'application/octet-stream', '.wasm': 'application/wasm', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml' };

let sim = new Sim({ halfSeconds: HALF, seed: (Math.random() * 1e9) | 0 });
const clients = new Map(); // id -> { ws, name, team }
let nextId = 1, events = [], tick = 0, emptySince = Date.now();

const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (url === '/api/perf' && req.method === 'POST') { let d = ''; req.on('data', c => { d += c; if (d.length > 4000) req.destroy(); }); req.on('end', () => { console.log('[perf]', new Date().toLocaleTimeString(), d); res.writeHead(204); res.end(); }); return; }
  if (url === '/api/ping') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: true, players: clients.size })); return; }
  let file = path.normalize(path.join(PUBLIC, url === '/' ? 'index.html' : url));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); res.end(); return; }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': /\.(glb|hdr|webp|jpg|png|wasm)$/.test(file) ? 'public, max-age=86400' : 'no-cache' }); // 큰 3D 에셋은 하루 캐시 (매번 수십 MB 다시 받지 않게)
    fs.createReadStream(file).pipe(res);
  });
});

const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', (ws) => {
  const id = 'p' + (nextId++);
  ws.on('message', (raw) => {
    let d; try { d = JSON.parse(raw); } catch { return; }
    if (d.t === 'join') {
      if (clients.size === 0 && Date.now() - emptySince > 5000) sim = new Sim({ halfSeconds: HALF, seed: (Math.random() * 1e9) | 0 });
      const counts = [0, 0]; for (const c of clients.values()) counts[c.team]++;
      let team = d.team === 1 ? 1 : 0;
      let idx = sim.addHuman(id, team, String(d.name || '선수').slice(0, 12), d.stats);
      if (idx < 0) { team = 1 - team; idx = sim.addHuman(id, team, String(d.name || '선수').slice(0, 12), d.stats); }
      clients.set(id, { ws, name: String(d.name || '선수').slice(0, 12), team, stats: d.stats });
      ws.send(JSON.stringify({ t: 'welcome', id, idx }));
      console.log(`[입장] ${d.name} → ${team === 0 ? '홈' : '원정'} (${clients.size}명)`);
    } else if (d.t === 'ping') ws.send(JSON.stringify({ t: 'pong', c: d.c }));
    else if (d.t === 'in') sim.setHumanState(id, d);
    else if (d.t === 'act' && d.a) sim.humanAction(id, d.a);
    else if (d.t === 'restart' && sim.m.phase === 'fulltime') {
      const old = [...clients.entries()]; sim = new Sim({ halfSeconds: HALF, seed: (Math.random() * 1e9) | 0 });
      for (const [cid, c] of old) sim.addHuman(cid, c.team, c.name, c.stats);
    }
  });
  ws.on('close', () => { const c = clients.get(id); clients.delete(id); sim.removeHuman(id); if (!clients.size) emptySince = Date.now(); if (c) console.log(`[퇴장] ${c.name} (${clients.size}명)`); });
});

// 60Hz 시뮬, 20Hz 전송
setInterval(() => {
  if (!clients.size) { events = []; return; } // 접속자 없으면 시뮬 쉼 (서버 CPU 절약)
  sim.step(1 / 60); tick++;
  if (sim.events.length) { events.push(...sim.events); sim.events.length = 0; }
  if (tick % 3 === 0 && clients.size) {
    const list = [...clients.values()].map(c => ({ name: c.name, team: c.team }));
    const msg = JSON.stringify({ t: 's', s: sim.snapshot(), ev: events, list });
    events = [];
    for (const c of clients.values()) if (c.ws.readyState === 1) c.ws.send(msg);
  } else if (!clients.size) events = [];
}, 1000 / 60);

server.listen(PORT, () => {
  console.log(`\n  STADIUM 1인칭 축구 서버 실행 중`);
  console.log(`  내 컴퓨터:   http://localhost:${PORT}`);
  console.log(`  같은 와이파이 친구: http://<내 IP>:${PORT}  (ipconfig로 IPv4 확인)\n`);
});

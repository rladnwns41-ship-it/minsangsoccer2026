import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Sim } from './public/js/sim.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT) || 3000;
const STEP = 1 / 60, SEND_EVERY = 2, GRACE_MS = 8000, IDLE_MS = 60000, MAX_ROOMS = 200, MAX_MSG = 64 * 1024;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.png': 'image/png', '.hdr': 'application/octet-stream', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' };

const rooms = new Map();

const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); res.end(); return; }
  if (url === '/api/perf') { req.resume(); res.writeHead(204, CORS); res.end(); return; }
  if (url === '/ping') { res.writeHead(200, { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ ok: true, rooms: rooms.size, t: Date.now() })); return; }
  const file = path.normalize(path.join(PUBLIC, url === '/' ? 'index.html' : url));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); res.end(); return; }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, CORS); res.end('not found'); return; }
    const ext = path.extname(file), gz = /\.(js|css|html|json|svg)$/.test(ext) && /gzip/.test(req.headers['accept-encoding'] || '');
    const head = { ...CORS, 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': /\.(glb|hdr|webp|jpg|png)$/.test(ext) ? 'public, max-age=604800' : 'no-cache' };
    if (gz) { res.writeHead(200, { ...head, 'Content-Encoding': 'gzip' }); fs.createReadStream(file).pipe(zlib.createGzip()).pipe(res); }
    else { res.writeHead(200, { ...head, 'Content-Length': st.size }); fs.createReadStream(file).pipe(res); }
  });
});

const str = (v, n) => String(v ?? '').slice(0, n);
const num = (v, a, b, d) => { const x = Number(v); return Number.isFinite(x) ? Math.max(a, Math.min(b, x)) : d; };

function makeRoom(key, spec) {
  const kind = ['11', '1v1', '3v3', '5v5', '7v7'].includes(spec.kind) ? spec.kind : '11';
  const squads = Array.isArray(spec.squads) ? spec.squads.slice(0, 2).map(t => Array.isArray(t) ? t.slice(0, 11).map(c => c && { name: str(c.name, 30), stats: c.stats }) : []) : undefined;
  const sim = new Sim({ halfSeconds: num(spec.half, 30, 1200, 240), seed: num(spec.seed, 1, 2 ** 31, 7) | 0, mode: kind, teamNames: Array.isArray(spec.teamNames) ? spec.teamNames.slice(0, 2).map(n => str(n, 40)) : undefined, squads });
  const humans = Array.isArray(spec.humans) ? spec.humans.slice(0, 22) : [];
  for (const h of humans) if (Array.isArray(h)) sim.addHuman(str(h[0], 40), h[1] ? 1 : 0, str(h[2], 30), h[3], h[4] === 'GK' ? 'GK' : undefined);
  const r = { key, sim, conns: new Map(), names: new Map(humans.filter(Array.isArray).map(h => [str(h[0], 40), { name: str(h[2], 30), team: h[1] ? 1 : 0 }])), gone: new Map(), events: [], tick: 0, acc: 0, emptyAt: 0 };
  r.startTeams = [0, 1].map(t => [...r.names.values()].filter(p => p.team === t).length);
  rooms.set(key, r);
  return r;
}

function forfeitCheck(r) {
  const m = r.sim.m; if (m.forfeit || m.phase === 'fulltime') return;
  const now = [0, 1].map(t => [...r.conns.keys()].filter(u => (r.names.get(u) || {}).team === t).length);
  for (const t of [0, 1]) if (r.startTeams[t] > 0 && now[t] === 0 && now[1 - t] > 0) { r.sim.forfeit(t); return; }
}

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: MAX_MSG, perMessageDeflate: false });
wss.on('connection', (ws) => {
  ws._socket && ws._socket.setNoDelay(true);
  let room = null, uid = null;
  ws.on('message', (raw) => {
    let d; try { d = JSON.parse(raw); } catch { return; }
    if (!d || typeof d !== 'object') return;
    if (d.t === 'join') {
      const key = str(d.room, 80) + ':' + str(d.start, 20);
      uid = str(d.uid, 40); if (!uid) return;
      room = rooms.get(key);
      if (!room) { if (rooms.size >= MAX_ROOMS || !d.spec) { ws.close(); return; } room = makeRoom(key, d.spec); }
      const old = room.conns.get(uid); if (old && old !== ws) try { old.close(); } catch {}
      room.conns.set(uid, ws); room.gone.delete(uid); room.emptyAt = 0;
      if (room.sim.humanIndex(uid) < 0) {
        const team = d.team ? 1 : 0, name = str(d.name, 30) || '선수';
        room.sim.addHuman(uid, team, name, d.stats, d.pos === 'GK' ? 'GK' : undefined); room.names.set(uid, { name, team });
      }
      ws.send(JSON.stringify({ t: 'welcome', id: uid, idx: room.sim.humanIndex(uid) }));
      return;
    }
    if (!room || !uid) return;
    if (d.t === 'in') room.sim.setHumanState(uid, d);
    else if (d.t === 'act' && d.a && typeof d.a === 'object') room.sim.humanAction(uid, d.a);
    else if (d.t === 'ping') ws.send(JSON.stringify({ t: 'pong', c: d.c }));
  });
  ws.on('close', () => { if (room && uid && room.conns.get(uid) === ws) { room.conns.delete(uid); room.gone.set(uid, Date.now()); if (!room.conns.size) room.emptyAt = Date.now(); } });
  ws.on('error', () => {});
});

let last = process.hrtime.bigint();
setInterval(() => {
  const now = process.hrtime.bigint(), dt = Math.min(0.1, Number(now - last) / 1e9); last = now;
  const wall = Date.now();
  for (const [key, r] of rooms) {
    if (!r.conns.size) { if (wall - r.emptyAt > IDLE_MS) rooms.delete(key); continue; }
    for (const [u, t] of r.gone) if (wall - t > GRACE_MS) { r.gone.delete(u); r.sim.removeHuman(u); forfeitCheck(r); }
    r.acc += dt; let n = 0;
    while (r.acc >= STEP && n < 6) {
      r.sim.step(STEP); r.acc -= STEP; n++; r.tick++;
      if (r.sim.events.length) { r.events.push(...r.sim.events); r.sim.events.length = 0; }
      if (r.tick % SEND_EVERY === 0) {
        const list = [...r.conns.keys()].map(u => r.names.get(u)).filter(Boolean);
        const msg = JSON.stringify({ t: 's', s: r.sim.snapshot(), ev: r.events, list }); r.events = [];
        for (const ws of r.conns.values()) if (ws.readyState === 1 && ws.bufferedAmount < 512 * 1024) ws.send(msg);
      }
    }
    if (n >= 6) r.acc = 0;
  }
}, 1000 / 120);

server.listen(PORT, () => console.log(`game server :${PORT}`));

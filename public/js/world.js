import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PITCH, BALL_R } from './sim.js';

const HL = PITCH.HL, HW = PITCH.HW;

// ───────── 잔디 (줄무늬 + 골문 앞 마모 + 라인) ─────────
export function buildPitch(scene, tex, renderer, q) {
  const aniso = renderer.capabilities.getMaxAnisotropy();
  for (const t of [tex.col, tex.nrm, tex.rgh]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, aniso); } // 16x → 8x: 잔디 결은 그대로, 텍스처 읽기 비용 절반
  tex.col.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(HL * 2 + 22, HW * 2 + 20, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ map: tex.col, normalMap: tex.nrm, roughnessMap: tex.rgh, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 1, metalness: 0 });
  const lmU = { uLM: { value: tex.lm || new THREE.Texture() }, uHasLM: { value: tex.lm ? 1 : 0 }, uDmg: { value: tex.dmg || new THREE.DataTexture(new Uint8Array(4), 1, 1) }, uBake: { value: null } };
  // 최적화: 경기장 전체에 고정된 '큰 무늬'(넓은 얼룩 노이즈 + 마모 구역 + 블렌더 구운 지붕 그림자)를 시작할 때 한 번 텍스처로 구워둠
  // → 매 픽셀 노이즈 계산 4개 + 조명맵 읽기 1개가 텍스처 1번 읽기로. 잔디 결·줄무늬·파인 자리 같은 세밀한 부분은 그대로 실시간
  {
    const W = 1024, H = 704;
    const rt = new THREE.WebGLRenderTarget(W, H, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    const bm = new THREE.ShaderMaterial({ uniforms: { uLM: lmU.uLM, uHasLM: lmU.uHasLM },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D uLM; uniform float uHasLM; varying vec2 vUv;
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
void main(){ vec2 w = vUv * vec2(128.0, 88.0) - vec2(64.0, 44.0);
  float n = vnoise(w * 0.05) * 0.6 + vnoise(w * 0.23) * 0.4;
  vec3 c = vec3(0.92 + n * 0.14);
  if (uHasLM > 0.5) c *= texture2D(uLM, vUv).rgb * 0.78;
  float wear = 0.0;
  for (int s = -1; s <= 1; s += 2) { vec2 d = w - vec2(float(s) * 50.6, 0.0); wear = max(wear, smoothstep(5.0, 0.6, length(d * vec2(1.0, 0.8)))); }
  wear = max(wear, smoothstep(2.6, 0.0, length(w)) * 0.5);
  gl_FragColor = vec4(c, wear); }` });
    const q2 = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bm), sc = new THREE.Scene(); sc.add(q2);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), prev = renderer.getRenderTarget(), prevAuto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(prev); renderer.shadowMap.autoUpdate = prevAuto;
    q2.geometry.dispose(); bm.dispose();
    lmU.uBake.value = rt.texture;
  }
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, lmU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvW = (modelMatrix * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW; uniform sampler2D uLM; uniform float uHasLM; uniform sampler2D uDmg; uniform sampler2D uBake;
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }`)
      .replace('#include <map_fragment>', `
  // 두 스케일로 샘플해서 타일 반복 티 안 나게
  vec2 uA = vW.xz / 4.0, uB = vW.xz / 13.7 + vec2(0.31, 0.77);
  vec3 g1 = texture2D(map, uA).rgb, g2 = texture2D(map, uB).rgb;
  vec3 g = mix(g1, g2, 0.35);
  // 스캔 잔디(갈색 섞임)를 관리된 경기장 잔디 색으로 보정
  float lum = dot(g, vec3(0.299, 0.587, 0.114));
  vec3 turf = vec3(0.085, 0.19, 0.045) * (0.55 + lum * 2.0); // 실제 경기장 잔디: 덜 쨍한 올리브 그린
  g = mix(g * 0.6, turf, 0.8);
  // 잔디 깎은 줄무늬 (방향에 따라 밝기 다름)
  // 잔디 깎은 줄무늬: 실제처럼 잎이 눕힌 방향이 줄마다 반대 → 보는 방향에 따라 밝고 어두운 줄이 뒤바뀜
  float stripe = mod(floor((vW.x + 52.5) / 5.833), 2.0);
  vec2 vd = normalize(vW.xz - cameraPosition.xz + 1e-4);
  float mowk = vd.x * (stripe * 2.0 - 1.0);
  g *= mix(0.94, 1.0, stripe) * (0.91 + 0.13 * mowk);
  vec2 duv = (vW.xz + vec2(64.0, 44.0)) / vec2(128.0, 88.0);
  vec4 bk = texture2D(uBake, duv); // 구운 큰 무늬: rgb = 얼룩 × 지붕 그림자, a = 마모 구역
  // 골문 앞 / 센터 마모 (마모 구역 안에서만 세밀한 노이즈 계산)
  if (bk.a > 0.003) {
    float wear = bk.a * smoothstep(0.35, 0.75, vnoise(vW.xz * 1.9) * 0.7 + vnoise(vW.xz * 7.0) * 0.3);
    g = mix(g, vec3(0.30, 0.24, 0.15) * (0.8 + 0.4 * lum * 3.0), wear * 0.6);
  }
  if (abs(vW.x) > 52.6 || abs(vW.z) > 34.1) g *= 0.9;
  // 슬라이딩으로 파인 자리: 흙 + 뜯긴 잔디 가장자리 (파인 곳에서만 계산)
  float dmg = texture2D(uDmg, duv).r;
  if (dmg > 0.002) {
    float dn2 = vnoise(vW.xz * 22.0) * 0.6 + vnoise(vW.xz * 60.0) * 0.4;
    float dn3 = vnoise(vW.xz * 7.0);
    float soil = smoothstep(0.45, 0.7, dmg * (0.55 + dn3 * 0.9) + (dn2 - 0.5) * 0.5);
    float torn = smoothstep(0.08, 0.3, dmg + (dn2 - 0.5) * 0.3) * (1.0 - soil);
    vec3 dirt = vec3(0.12, 0.085, 0.05) * (0.55 + 0.9 * dn2) * (1.0 - 0.35 * smoothstep(0.5, 1.0, dmg));
    g = mix(g, g * vec3(1.3, 1.18, 0.62) * (0.8 + 0.4 * dn2), torn * 0.85); // 뒤집히고 짓눌린 잎
    g = mix(g, dirt, soil);
  }
  g *= bk.rgb; // 넓은 얼룩 + 블렌더에서 구운 경기장 그림자
  diffuseColor.rgb *= g;`)
      .replace('#include <normal_fragment_maps>', `
  vec3 mapN0 = mix(texture2D(normalMap, vW.xz / 4.0).xyz, texture2D(normalMap, vW.xz / 13.7 + vec2(0.31,0.77)).xyz, 0.35) * 2.0 - 1.0;
  vec3 mapN = mapN0; mapN.xy *= normalScale;
  normal = normalize(tbn * mapN);
  { // 파인 홈: 깊이 텍스처 기울기로 움푹 들어간 법선
    float hD = -texture2D(uDmg, (vW.xz + vec2(64.0, 44.0)) / vec2(128.0, 88.0)).r * 0.05;
    vec3 sp = -vViewPosition, sx = dFdx(sp), sy = dFdy(sp);
    vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
    normal = normalize(abs(det) * normal - sign(det) * (dFdx(hD) * r1 + dFdy(hD) * r2));
  }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = 0.75 + 0.25 * texture2D(roughnessMap, vW.xz / 4.0).g;
  roughnessFactor = mix(roughnessFactor, 0.97, smoothstep(0.3, 0.55, texture2D(uDmg, (vW.xz + vec2(64.0, 44.0)) / vec2(128.0, 88.0)).r));`)
      ;
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
  scene.add(buildLines());
  return mat;
}

function buildLines() {
  const W = 0.12, pos = [], idx = [], spots = [];
  const quad = (x1, z1, x2, z2) => { // 선분 → 사각형
    const dx = x2 - x1, dz = z2 - z1, l = Math.hypot(dx, dz), nx = -dz / l * W / 2, nz = dx / l * W / 2, b = pos.length / 3;
    pos.push(x1 + nx, 0, z1 + nz, x1 - nx, 0, z1 - nz, x2 - nx, 0, z2 - nz, x2 + nx, 0, z2 + nz);
    idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
  };
  const arc = (cx, cz, r, a0, a1, n = 64) => { for (let i = 0; i < n; i++) { const t0 = a0 + (a1 - a0) * i / n, t1 = a0 + (a1 - a0) * (i + 1) / n; quad(cx + Math.cos(t0) * r, cz + Math.sin(t0) * r, cx + Math.cos(t1) * r, cz + Math.sin(t1) * r); } };
  const e = W / 2;
  quad(-HL - e, -HW, HL + e, -HW); quad(-HL - e, HW, HL + e, HW); quad(-HL, -HW, -HL, HW); quad(HL, -HW, HL, HW); quad(0, -HW, 0, HW);
  arc(0, 0, PITCH.CIRCLE, 0, Math.PI * 2, 96);
  for (const s of [-1, 1]) {
    const gx = s * HL;
    const bx = gx - s * PITCH.BOX_D, sx = gx - s * PITCH.SIX_D;
    quad(gx, -PITCH.BOX_HW, bx, -PITCH.BOX_HW); quad(gx, PITCH.BOX_HW, bx, PITCH.BOX_HW); quad(bx, -PITCH.BOX_HW - e, bx, PITCH.BOX_HW + e);
    quad(gx, -PITCH.SIX_HW, sx, -PITCH.SIX_HW); quad(gx, PITCH.SIX_HW, sx, PITCH.SIX_HW); quad(sx, -PITCH.SIX_HW - e, sx, PITCH.SIX_HW + e);
    const px = gx - s * PITCH.PEN;
    // 페널티 아크 (박스 밖 부분만)
    const ang = Math.acos((PITCH.BOX_D - PITCH.PEN) / PITCH.CIRCLE);
    if (s > 0) arc(px, 0, PITCH.CIRCLE, Math.PI - ang, Math.PI + ang, 40); else arc(px, 0, PITCH.CIRCLE, -ang, ang, 40);
    spots.push([px, 0]);
    for (const sz of [-1, 1]) { const a0 = s > 0 ? Math.PI : 0; const cz = sz * HW; if (s > 0) arc(gx, cz, 1, sz > 0 ? Math.PI : Math.PI / 2, sz > 0 ? Math.PI * 1.5 : Math.PI, 10); else arc(gx, cz, 1, sz > 0 ? Math.PI * 1.5 : 0, sz > 0 ? Math.PI * 2 : Math.PI / 2, 10); }
  }
  spots.push([0, 0]);
  // 센터/페널티 스팟: 꽉 찬 원
  for (const [sx, sz] of spots) { const b = pos.length / 3; pos.push(sx, 0, sz); for (let i = 0; i <= 24; i++) { const t = i / 24 * Math.PI * 2; pos.push(sx + Math.cos(t) * 0.11, 0, sz + Math.sin(t) * 0.11); if (i > 0) idx.push(b, b + i + 1, b + i); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xcfd1cb, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.position.y = 0.006; m.receiveShadow = true;
  return m;
}

// ───────── 잔디 파임 (슬라이딩·다이빙 자국) ─────────
// 경기장 전체를 12.5 cm 칸 텍스처로 덮고, 미끄러진 자리를 파서 흙이 드러나게 함 (경기 끝날 때까지 남음)
// 바닥 셰이더: 흙색 + 움푹 들어간 법선 + 찢긴 가장자리, 잔디 잎: 그 자리 잎이 뽑혀 짧아짐, 그리고 뜯겨나간 잔디 덩어리가 튐
export function buildTurfDamage(scene) {
  const W = 1024, H = 704; // 128 x 88 m
  const data = new Uint8Array(W * H);
  const tex = new THREE.DataTexture(data, W, H, THREE.RedFormat, THREE.UnsignedByteType);
  tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  const F = new Float32Array(W * H);
  let dirty = false, upAcc = 0;
  // 흙/잔디 덩어리 (튀어 올랐다가 떨어져 굴러감)
  const NC = 160;
  const cg = new THREE.DodecahedronGeometry(1, 0); cg.scale(1, 0.55, 0.8);
  const cm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  const clods = new THREE.InstancedMesh(cg, cm, NC);
  clods.instanceMatrix.setUsage(THREE.DynamicDrawUsage); clods.frustumCulled = false; clods.castShadow = false; clods.receiveShadow = true; clods.count = 0;
  const cDirt = new THREE.Color(0x3a2a1a), cTurf = new THREE.Color(0x2f4a1c);
  for (let i = 0; i < NC; i++) clods.setColorAt(i, i % 3 ? cDirt : cTurf);
  scene.add(clods);
  const cs = []; let ci = 0;
  const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  function spawn(x, z, dx, dz, sp) {
    const c = cs[ci % NC] || (cs[ci % NC] = {}); ci++;
    const a = Math.atan2(dz, dx) + (Math.random() - 0.5) * 1.4, v = sp * (0.35 + Math.random() * 0.5);
    Object.assign(c, { x: x + (Math.random() - 0.5) * 0.3, y: 0.03, z: z + (Math.random() - 0.5) * 0.3, vx: Math.cos(a) * v, vy: 1.2 + Math.random() * 2.2, vz: Math.sin(a) * v,
      rx: Math.random() * 6, ry: Math.random() * 6, wx: (Math.random() - 0.5) * 20, wy: (Math.random() - 0.5) * 20, s: 0.018 + Math.random() * 0.035, life: 25 + Math.random() * 10, rest: false });
  }
  // 선분 (x0,z0)→(x1,z1) 을 폭 w(m) 로 파기
  function carve(x0, z0, x1, z1, w, amt) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / 0.06));
    const R = w * 8; // 칸 단위 반지름
    for (let k = 0; k <= n; k++) {
      const t = k / n, cx = (x0 + (x1 - x0) * t + 64) * 8, cz = (z0 + (z1 - z0) * t + 44) * 8;
      const r = R * (0.8 + Math.random() * 0.4);
      for (let j = Math.floor(cz - r); j <= Math.ceil(cz + r); j++) for (let i = Math.floor(cx - r); i <= Math.ceil(cx + r); i++) {
        if (i < 0 || j < 0 || i >= W || j >= H) continue;
        const d = Math.hypot(i - cx, j - cz) / r; if (d > 1) continue;
        const o = j * W + i; F[o] = Math.min(1, F[o] + amt * (1 - d * d) * (0.6 + Math.random() * 0.4));
      }
    }
    dirty = true;
  }
  const last = [];
  // players: view.players, pos: smooth.players (같은 순서)
  function update(dt, players, pos) {
    for (let i = 0; i < players.length; i++) {
      const p = players[i], s = pos[i]; if (!s) continue;
      const digging = p.dive > 0 && p.role === 'GK'; // 태클은 서서 하므로 잔디를 파지 않음 (골키퍼 다이빙만)
      const L = last[i];
      if (digging && L) {
        const dx = s.x - L.x, dz = s.z - L.z, d = Math.hypot(dx, dz);
        if (d > 0.04 && d < 3) {
          const sp = d / Math.max(dt, 1e-3);
          // 슬라이딩: 엉덩이/다리 닿는 자리 (몸 뒤쪽) 를 길게 파고, 끝부분일수록 깊음
          const bx = -dx / d * 0.5, bz = -dz / d * 0.5;
          carve(L.x + bx, L.z + bz, s.x + bx, s.z + bz, p.slideT > 0 ? 0.24 : 0.32, Math.min(0.5, sp * 0.06));
          if (Math.random() < Math.min(0.5, sp * 0.06)) for (let k = 0; k < 2; k++) spawn(s.x + dx / d * 0.3, s.z + dz / d * 0.3, dx / d, dz / d, sp);
        }
      }
      last[i] = { x: s.x, z: s.z };
    }
    upAcc += dt;
    if (dirty && upAcc > 0.1) { upAcc = 0; dirty = false; for (let i = 0; i < F.length; i++) data[i] = F[i] * 255; tex.needsUpdate = true; }
    // 덩어리 물리
    let n = 0;
    for (const c of cs) {
      if (!c || c.life <= 0) continue;
      c.life -= dt;
      if (!c.rest) {
        c.vy -= 9.8 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.rx += c.wx * dt; c.ry += c.wy * dt;
        if (c.y < c.s * 0.5) { c.y = c.s * 0.5; c.vy *= -0.25; c.vx *= 0.5; c.vz *= 0.5; c.wx *= 0.5; c.wy *= 0.5; if (Math.abs(c.vy) < 0.3 && Math.hypot(c.vx, c.vz) < 0.2) c.rest = true; }
      }
      const k = Math.min(1, c.life / 3);
      e.set(c.rx, c.ry, 0); qq.setFromEuler(e); sc.setScalar(c.s * k); ps.set(c.x, c.y, c.z);
      m4.compose(ps, qq, sc); clods.setMatrixAt(n, m4); clods.setColorAt(n, cs.indexOf(c) % 3 ? cDirt : cTurf); n++;
    }
    clods.count = n; if (n) { clods.instanceMatrix.needsUpdate = true; clods.instanceColor.needsUpdate = true; }
  }
  function reset() { F.fill(0); data.fill(0); tex.needsUpdate = true; for (const c of cs) if (c) c.life = 0; }
  return { tex, update, reset };
}

// ───────── 잔디 잎 (한 포기씩 3D 로 심고, 선수·공에 밟히고 다시 일어나는 물리) ─────────
// 카메라 주변 R m 안에 포기(잎 3장 묶음)를 깔고, 카메라가 움직이면 감싸서 재배치 (GPU 인스턴싱, CPU 비용 거의 0)
// · 즉시 반응: 선수 발/공 주변 잎이 바깥으로 눕혀짐 (uActors)
// · 지속 흔적: 달린 자리에 잔디가 진행 방향으로 누운 자국이 남고 몇 초에 걸쳐 스프링처럼 다시 일어남 (trample 텍스처)
// · 흰 선 위 잎은 하얗게 칠해짐 (선 마스크), 색은 바닥과 같은 줄무늬 + 블렌더 구운 그림자
function lineMaskTexture() {
  const S = 16; // 1 m = 16 px (6 cm)
  const c = document.createElement('canvas'); c.width = 128 * S; c.height = 88 * S; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.setTransform(S, 0, 0, S, 64 * S, 44 * S); g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 0.13;
  g.strokeRect(-HL, -HW, HL * 2, HW * 2);
  g.beginPath(); g.moveTo(0, -HW); g.lineTo(0, HW); g.stroke();
  g.beginPath(); g.arc(0, 0, PITCH.CIRCLE, 0, Math.PI * 2); g.stroke();
  for (const s of [-1, 1]) {
    const gx = s * HL;
    g.strokeRect(Math.min(gx, gx - s * PITCH.BOX_D), -PITCH.BOX_HW, PITCH.BOX_D, PITCH.BOX_HW * 2);
    g.strokeRect(Math.min(gx, gx - s * PITCH.SIX_D), -PITCH.SIX_HW, PITCH.SIX_D, PITCH.SIX_HW * 2);
    const px = gx - s * PITCH.PEN, ang = Math.acos((PITCH.BOX_D - PITCH.PEN) / PITCH.CIRCLE);
    g.beginPath(); if (s > 0) g.arc(px, 0, PITCH.CIRCLE, Math.PI - ang, Math.PI + ang); else g.arc(px, 0, PITCH.CIRCLE, -ang, ang); g.stroke();
    g.beginPath(); g.arc(px, 0, 0.11, 0, Math.PI * 2); g.fill();
    for (const sz of [-1, 1]) { g.beginPath(); g.arc(gx, sz * HW, 1, 0, Math.PI * 2); g.stroke(); }
  }
  g.beginPath(); g.arc(0, 0, 0.11, 0, Math.PI * 2); g.fill();
  // 코너 아크가 경기장 밖으로 나간 부분 지우기
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000';
  const ix = (64 - HL - 0.07) * S, iz = (44 - HW - 0.07) * S, iw = (HL * 2 + 0.14) * S, ih = (HW * 2 + 0.14) * S;
  g.fillRect(0, 0, c.width, iz); g.fillRect(0, iz + ih, c.width, c.height); g.fillRect(0, 0, ix, c.height); g.fillRect(ix + iw, 0, c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter;
  return t;
}

export function buildGrassBlades(scene, count, lmTex, dmgTex) {
  if (!count) return null;
  // 포기 하나 = 잎 3장, 잎 하나 = 2마디(정점 5개, 삼각형 3개), 끝으로 갈수록 가늘고 앞으로 휨
  const v = [], idx = [], bl = [];
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1 + (k === 2 ? 0.6 : 0), ca = Math.cos(a), sa = Math.sin(a);
    // 단위: 잎 높이 5 cm = 1 (셰이더에서 실제 높이로 확대)
    const lean = [0.05, 0.11, 0.08][k], hk = [1.0, 0.78, 0.9][k], w = 0.11;
    const ox = [0, 0.24, -0.2][k], oz = [0, -0.18, 0.22][k];
    const rows = [[-w, 0], [w, 0], [-w * 0.72, 0.5], [w * 0.72, 0.5], [0, 1]];
    const b0 = v.length / 3;
    for (const [px, py] of rows) {
      const fwd = lean * py * py * 3.0; // 앞으로 휘는 곡선
      v.push(ox + px * ca + fwd * sa, py * hk, oz - px * sa + fwd * ca); bl.push(py, k);
    }
    idx.push(b0, b0 + 1, b0 + 3, b0, b0 + 3, b0 + 2, b0 + 2, b0 + 3, b0 + 4);
  }
  const base = new THREE.BufferGeometry();
  base.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  base.setAttribute('aBl', new THREE.Float32BufferAttribute(bl, 2));
  base.setIndex(idx);
  const geo = new THREE.InstancedBufferGeometry().copy(base);
  geo.instanceCount = count;
  const R = 12, RN = 4.5;
  // 앞 55% 는 카메라 바로 앞 4.5 m 안에 촘촘히 (m² 당 잎 약 1000장), 나머지는 12 m 까지. aOff.z 의 정수부 = 반경 구분
  const off = new Float32Array(count * 4), nNear = Math.floor(count * 0.55);
  for (let i = 0; i < count; i++) { const r = i < nNear ? RN : R; off[i * 4] = Math.random() * r * 2; off[i * 4 + 1] = Math.random() * r * 2; off[i * 4 + 2] = Math.random() * 0.999 + (i < nNear ? 1 : 0); off[i * 4 + 3] = Math.random() * 6.2832; }
  geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);

  // 밟힌 자국 텍스처: 128 x 88 m 를 0.5 m 칸으로. R=눌림 정도, G,B=누운 방향
  const TW = 256, TH = 176, tdat = new Uint8Array(TW * TH * 4);
  for (let i = 0; i < TW * TH; i++) { tdat[i * 4 + 1] = 128; tdat[i * 4 + 2] = 128; tdat[i * 4 + 3] = 255; }
  const tramp = new THREE.DataTexture(tdat, TW, TH, THREE.RGBAFormat, THREE.UnsignedByteType);
  tramp.minFilter = tramp.magFilter = THREE.LinearFilter; tramp.needsUpdate = true;
  const tF = new Float32Array(TW * TH * 3); // 정밀 누적값 (x=눌림, y,z=방향)

  const NA = 24;
  const uni = { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uR: { value: R }, uLM: { value: lmTex || new THREE.Texture() }, uHasLM: { value: lmTex ? 1 : 0 },
    uLines: { value: lineMaskTexture() }, uDmg: { value: dmgTex || new THREE.DataTexture(new Uint8Array(4), 1, 1) }, uTramp: { value: tramp }, uActors: { value: Array.from({ length: NA }, () => new THREE.Vector4(0, 0, 0, 0)) }, uNA: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aOff; attribute vec2 aBl;
uniform vec3 uCam; uniform float uTime; uniform float uR; uniform sampler2D uLM; uniform float uHasLM; uniform sampler2D uLines; uniform sampler2D uTramp; uniform sampler2D uDmg;
uniform vec4 uActors[${NA}]; uniform int uNA;
varying vec3 vGrass; varying float vTip;`)
      .replace('#include <begin_vertex>', `
  float near = floor(aOff.z); float rnd = fract(aOff.z);
  float RR = near > 0.5 ? ${RN.toFixed(1)} : uR;
  vec2 rel = mod(aOff.xy - uCam.xz + RR, RR * 2.0) - RR; // 카메라 주변으로 감싸기
  vec2 wp = uCam.xz + rel;
  float dist = length(rel);
  float fade = near > 0.5 ? smoothstep(RR, RR * 0.7, dist) : smoothstep(uR, uR * 0.6, dist);
  float inPitch = step(abs(wp.x), 59.0) * step(abs(wp.y), 40.0);
  float dmgv = textureLod(uDmg, (wp + vec2(64.0, 44.0)) / vec2(128.0, 88.0), 0.0).r;
  float h = (0.68 + rnd * 0.64) * 0.05 * fade * inPitch * (1.0 - 0.85 * smoothstep(0.3, 0.6, dmgv + (rnd - 0.5) * 0.3)); // 파인 자리는 잎이 뽑힘
  float cr = cos(aOff.w), sr = sin(aOff.w);
  vec3 p = vec3(position.x * cr - position.z * sr, position.y, position.x * sr + position.z * cr);
  float t = aBl.x, bend = t * t; // 끝으로 갈수록 많이 휨
  vec2 tuv = (wp + vec2(64.0, 44.0)) / vec2(128.0, 88.0);
  // 바람: 큰 돌풍 물결이 잔디밭을 쓸고 지나감 + 잎마다 잔떨림
  float gust = 0.5 + 0.5 * sin(dot(wp, vec2(0.13, 0.07)) - uTime * 1.1) * sin(dot(wp, vec2(-0.05, 0.11)) - uTime * 0.7);
  vec2 disp = vec2(sin(uTime * 2.3 + wp.x * 0.9 + wp.y * 0.6 + aOff.w) * 0.16 + 0.1, cos(uTime * 1.7 + wp.y * 0.9 + aOff.w) * 0.09) * (0.35 + gust) + sin(uTime * 9.0 + aOff.w * 7.0 + aBl.y) * 0.03;
  // 선수 발 / 공: 바깥쪽으로 밀어 눕힘 (즉시)
  float push = 0.0; vec2 pdir = vec2(0.0);
  if (t > 0.01) for (int i = 0; i < ${NA}; i++) { if (i >= uNA) break; vec4 a = uActors[i]; // 뿌리 정점은 안 움직이므로 생략, 화면 근처 액터만
    vec2 d = wp - a.xy; float l = length(d); float f = smoothstep(a.z, a.z * 0.25, l) * a.w;
    if (f > push) { push = f; pdir = l > 1e-3 ? d / l : vec2(cr, sr); } }
  // 밟힌 자국: 진행 방향으로 누움, 시간이 지나면 다시 일어남
  vec4 tr = textureLod(uTramp, tuv, 0.0);
  float trm = tr.r * (0.65 + 0.35 * rnd);
  vec2 tdir = tr.gb * 2.0 - 1.0; tdir = length(tdir) > 0.05 ? normalize(tdir) : vec2(cr, sr);
  float stripeL = mod(floor((wp.x + 52.5) / 5.833), 2.0);
  disp += vec2(stripeL * 2.0 - 1.0, 0.0) * 0.32; // 깎을 때 롤러가 눕힌 방향 (줄마다 반대)
  float lay = max(push, trm);
  vec2 ldir = push > trm ? pdir : tdir;
  disp = mix(disp, ldir * 1.35, lay);
  float H = h * mix(1.0, 0.95, lay);
  vec3 transformed = vec3(p.x * H, p.y * H, p.z * H);
  transformed.xz += disp * bend * H * (1.0 + lay * 0.6);
  transformed.y -= length(disp) * bend * H * (0.28 + 0.55 * lay); // 휜 만큼 키가 줄어 (잎 길이 유지)
  transformed.y = max(transformed.y, 0.002 * t);
  transformed.xz += wp;
  // 색: 바닥과 같은 관리 잔디색 + 깎은 줄무늬 + 블렌더 그림자 + 흰 선
  float stripe = mod(floor((wp.x + 52.5) / 5.833), 2.0);
  vec3 turf = vec3(0.085, 0.19, 0.045) * 0.92 * mix(0.8, 1.08, stripe);
  turf *= mix(0.55, 1.0, t) * (0.82 + rnd * 0.32);           // 뿌리 쪽은 자기 그늘로 어두움
  turf = mix(turf, turf * vec3(1.18, 1.1, 0.78), t * t * 0.6);  // 끝은 살짝 노랗게
  turf *= 1.0 + lay * 0.22;                                      // 누운 잎은 빛을 더 받아 밝게 (줄무늬 원리)
  if (uHasLM > 0.5) turf *= textureLod(uLM, tuv, 0.0).rgb * 0.78;
  float ln = textureLod(uLines, tuv, 0.0).r;
  turf = mix(turf, vec3(0.62, 0.63, 0.6) * mix(0.7, 1.0, t), smoothstep(0.25, 0.7, ln));
  if (abs(wp.x) > 52.6 || abs(wp.y) > 34.1) turf *= 0.9;
  vGrass = turf; vTip = t;`)
      .replace('#include <beginnormal_vertex>', `
  vec3 objectNormal = normalize(vec3(cos(aOff.w) * 0.25, 1.0, sin(aOff.w) * 0.25)); // 바닥과 비슷하게 받되 잎마다 살짝 다르게`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGrass; varying float vTip;')
      .replace('#include <color_fragment>', `#include <color_fragment>
  diffuseColor.rgb = vGrass;`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(vNormal); // 앞뒷면 모두 위쪽 법선 (뒷면이 시커멓지 않게)\n#include <normal_fragment_maps>')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(0.95, 0.7, vTip);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  // 얇은 잎을 통과한 햇빛 (역광일 때 잎 끝이 연두색으로 빛남)
  #if NUM_DIR_LIGHTS > 0
  { vec3 L = directionalLights[0].direction; float back = pow(clamp(dot(normalize(-vViewPosition), L), 0.0, 1.0), 3.0);
    reflectedLight.directDiffuse += directionalLights[0].color * vGrass * vec3(0.9, 1.25, 0.5) * back * vTip * 0.6; }
  #endif`);
  };
  mat.customProgramCacheKey = () => 'grassBlades3';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false;
  scene.add(mesh);

  const prev = [];
  let acc = 0;
  // actors: [{x, z, y?, r, s}] — 선수·공 위치. 매 프레임 호출
  function update(dt, actors) {
    // 잔디가 깔린 카메라 주변(12 m)에 있는 것만 셰이더로 보냄 → 정점마다 도는 반복 횟수가 보통 2~6 번
    const A = uni.uActors.value, cx = uni.uCam.value.x, cz = uni.uCam.value.z; let na = 0;
    for (let i = 0; i < actors.length && na < NA; i++) {
      const a = actors[i]; if (Math.abs(a.x - cx) > R + 1 || Math.abs(a.z - cz) > R + 1) continue;
      A[na++].set(a.x, a.z, a.r, a.s);
    }
    uni.uNA.value = na;
    acc += dt; if (acc < 1 / 20) return; const st = acc; acc = 0;
    // 밟힘 누적: 움직인 선수 자리에 진행 방향으로 찍고, 전체는 천천히 회복 (스프링처럼 다시 섬)
    const rec = Math.exp(-st / 3.2);
    let dirty = false;
    for (let i = 0; i < tF.length; i += 3) if (tF[i] > 0.004) { tF[i] *= rec; dirty = true; } else if (tF[i] > 0) { tF[i] = 0; dirty = true; }
    for (let i = 0; i < actors.length; i++) {
      const a = actors[i]; if (!a || !a.foot) continue;
      const pr = prev[i]; prev[i] = { x: a.x, z: a.z };
      if (!pr) continue;
      const vx = (a.x - pr.x) / st, vz = (a.z - pr.z) / st, sp = Math.hypot(vx, vz);
      if (sp < 0.8 || sp > 20) continue;
      const amt = Math.min(1, sp / 7) * 0.32;
      const cx = (a.x + 64) * 2, cz = (a.z + 44) * 2;
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
        const X = Math.floor(cx) + dx, Z = Math.floor(cz) + dz; if (X < 0 || Z < 0 || X >= TW || Z >= TH) continue;
        const d = Math.hypot(X + 0.5 - cx, Z + 0.5 - cz); if (d > 1.6) continue;
        const w = amt * (1 - d / 1.6), j = (Z * TW + X) * 3;
        tF[j] = Math.min(1, tF[j] + w); tF[j + 1] += (vx / sp - tF[j + 1]) * Math.min(1, w * 3); tF[j + 2] += (vz / sp - tF[j + 2]) * Math.min(1, w * 3);
        dirty = true;
      }
    }
    if (!dirty) return;
    for (let i = 0, j = 0; i < tF.length; i += 3, j += 4) { tdat[j] = tF[i] * 255; tdat[j + 1] = (tF[i + 1] * 0.5 + 0.5) * 255; tdat[j + 2] = (tF[i + 2] * 0.5 + 0.5) * 255; }
    tramp.needsUpdate = true;
  }
  return { mesh, uni, update };
}

// ───────── 경기장 (스탠드, 지붕, 조명, 관중, 광고판) ─────────
function roundedRectPath(hx, hz, r, n = 220) {
  // 둘레를 따라 같은 간격 점들 (중심 기준 외곽선) + 바깥 방향 법선
  const pts = [];
  const segs = [];
  const sx = hx - r, sz = hz - r;
  const per = 4 * sx + 4 * sz + 2 * Math.PI * r;
  for (let i = 0; i < n; i++) {
    let t = i / n * per; let x, z, nx, nz;
    const L = [2 * sx, Math.PI * r / 2, 2 * sz, Math.PI * r / 2, 2 * sx, Math.PI * r / 2, 2 * sz, Math.PI * r / 2];
    let k = 0; while (t > L[k] && k < 7) { t -= L[k]; k++; }
    switch (k) {
      case 0: x = -sx + t; z = hz; nx = 0; nz = 1; break;
      case 1: { const a = Math.PI / 2 - t / r; x = sx + Math.cos(a) * r; z = sz + Math.sin(a) * r; nx = Math.cos(a); nz = Math.sin(a); break; }
      case 2: x = hx; z = sz - t; nx = 1; nz = 0; break;
      case 3: { const a = -t / r; x = sx + Math.cos(a) * r; z = -sz + Math.sin(a) * r; nx = Math.cos(a); nz = Math.sin(a); break; }
      case 4: x = sx - t; z = -hz; nx = 0; nz = -1; break;
      case 5: { const a = -Math.PI / 2 - t / r; x = -sx + Math.cos(a) * r; z = -sz + Math.sin(a) * r; nx = Math.cos(a); nz = Math.sin(a); break; }
      case 6: x = -hx; z = -sz + t; nx = -1; nz = 0; break;
      default: { const a = Math.PI - t / r; x = -sx + Math.cos(a) * r; z = sz + Math.sin(a) * r; nx = Math.cos(a); nz = Math.sin(a); }
    }
    pts.push({ x, z, nx, nz });
  }
  return pts;
}

// 계단식 관중석 단면을 둘레로 쓸어서 만들기. 좌석 위치 목록도 반환
function buildTier(path, d0, y0, rows, rowD, rowH, seatColors) {
  const pos = [], col = [], idx = [];
  const seats = [];
  const n = path.length;
  const prof = []; // [outward, y]
  for (let r = 0; r < rows; r++) { const o = d0 + r * rowD, y = y0 + r * rowH; prof.push([o, y], [o, y + rowH], [o + rowD, y + rowH]); }
  prof.push([d0 + rows * rowD, y0 + rows * rowH + 1.2], [d0 + rows * rowD + 0.4, y0 + rows * rowH + 1.2], [d0 + rows * rowD + 0.4, y0 - 6]);
  const pc = prof.length;
  const cA = new THREE.Color(), tmp = new THREE.Color();
  for (let i = 0; i <= n; i++) {
    const p = path[i % n];
    const sector = Math.floor(i / n * 16) % seatColors.length;
    cA.set(seatColors[sector]);
    for (let k = 0; k < pc; k++) {
      const [o, y] = prof[k];
      pos.push(p.x + p.nx * o, y, p.z + p.nz * o);
      const isTread = k % 3 === 0 || k % 3 === 2;
      tmp.copy(cA).multiplyScalar(k >= rows * 3 ? 0.25 : isTread ? 0.55 : 1.0);
      col.push(tmp.r, tmp.g, tmp.b);
    }
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < pc - 1; k++) {
    const a = i * pc + k, b = (i + 1) * pc + k;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  // 좌석(관중) 위치
  for (let i = 0; i < n; i++) {
    const p = path[i], q = path[(i + 1) % n];
    const segL = Math.hypot(q.x - p.x, q.z - p.z);
    const per = Math.max(1, Math.round(segL / 0.62));
    for (let s = 0; s < per; s++) {
      const t = s / per;
      const x = p.x + (q.x - p.x) * t, z = p.z + (q.z - p.z) * t;
      const nx = p.nx + (q.nx - p.nx) * t, nz = p.nz + (q.nz - p.nz) * t;
      for (let r = 0; r < rows; r++) {
        const o = d0 + r * rowD + rowD * 0.45, y = y0 + (r + 1) * rowH;
        seats.push(x + nx * o, y, z + nz * o, Math.atan2(-nx, -nz));
      }
    }
  }
  return { geo: g, seats };
}

function makeCanvasTex(w, h, draw) {
  const c = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { tex: t, ctx: g, canvas: c };
}

function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const byMat = new Map(); const remove = [];
  root.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && o.material && !o.material.name.includes('bangtiso')) { const k = o.material.uuid; if (!byMat.has(k)) byMat.set(k, { mat: o.material, geos: [] }); byMat.get(k).geos.push(o.geometry.clone().applyMatrix4(o.matrixWorld)); remove.push(o); } });
  const out = new THREE.Group(); out.name = 'stadiumMerged';
  for (const { mat, geos } of byMat.values()) {
    // 속성 맞추기 (일부만 uv/색이 있는 경우)
    const names = new Set(geos[0] ? Object.keys(geos[0].attributes) : []); for (const g of geos) for (const n of [...names]) if (!g.attributes[n]) names.delete(n);
    for (const g of geos) { for (const n of Object.keys(g.attributes)) if (!names.has(n)) g.deleteAttribute(n); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); }
    const merged = geos.length > 1 ? mergeGeometries(geos, false) : geos[0];
    if (!merged) continue;
    const m = new THREE.Mesh(merged, mat); m.name = mat.name; out.add(m);
  }
  for (const o of remove) o.parent.remove(o);
  root.add(out);
}

export function setupStadium(scene, gltf, q, info) {
  info = info || {};
  const group = gltf.scene; scene.add(group);
  // 블렌더 Cycles로 미리 구운 조명(정점 색)이 있으면 실시간 조명 대신 그걸 씀 → 사진 같은 빛 + 조명 계산 0
  const bakeK = info.bakeK ?? 0.62;
  let baked = 0; const bakeMats = new Map();
  // 실시간 정적 해그림자: 경기장 전체를 해 방향에서 한 번 깊이맵으로 찍고(4096²), 구운 조명의 '햇빛 닿음' 부분만 선명한 실제 그림자로 교체
  const sshU = { uSS: { value: null }, uSM: { value: new THREE.Matrix4() }, uSunW: { value: new THREE.Vector3(0, 1, 0) }, uSOn: { value: info.night ? 1 : 0 }, uSTx: { value: 1 / 4096 }, uNight: { value: info.night ? 1 : 0 } };
  group.userData.sshU = sshU;
  group.traverse(o => {
    if (!o.isMesh || !o.geometry.getAttribute('color')) return;
    const src = o.material; if (!src || src.name === 'bangtiso' || src.name === 'maiche' || (src.emissiveMap && src.emissiveIntensity > 0)) return;
    if (bakeMats.has(src.uuid)) { o.material = bakeMats.get(src.uuid); baked++; return; }
    const seatDim = (info.seatMats || []).includes(src.name) ? 0.78 : 1;
    const nm = src.name || '';
    const kind = /Stal|Srebro|Alumin|Metal|steel/i.test(nm) ? 'metal' : /Tworzywo|plast/i.test(nm) ? 'plastic' : /Beton|Kostka|concrete/i.test(nm) ? 'concrete' : /Glass|Szko/i.test(nm) ? 'glass' : /Wood/i.test(nm) ? 'wood' : 'paint';
    const P = { metal: [0.6, 0.3], plastic: [0.0, 0.32], concrete: [0.0, 0.92], glass: [0.1, 0.05], wood: [0.0, 0.6], paint: [0.0, 0.55] }[kind];
    // MeshStandard 이지만 '확산광'은 블렌더에서 구운 값만 쓰고, 실시간으로는 반사(햇빛 하이라이트 + 하늘 반사)만 더함
    // 좌석 색: 원래 모델은 흰 의자 + 거의 검은 부속 → 흑백으로만 보임. 실제 경기장처럼 팀색(빨강) 의자 + 진회색 부속으로
    const isSeat = nm === 'Tworzywo_sztuczne_01', isSeatDark = nm === 'Color_M07';
    const baseCol = isSeat ? new THREE.Color(0.3, 0.018, 0.026) : isSeatDark ? new THREE.Color(0.075, 0.08, 0.09) : (src.color ? src.color.clone() : new THREE.Color(1, 1, 1));
    const m = new THREE.MeshStandardMaterial({ map: src.map || null, color: baseCol.multiplyScalar(bakeK * seatDim * (isSeat ? 1.45 : 1)), vertexColors: true, side: src.side, transparent: src.transparent, opacity: src.opacity, alphaTest: src.alphaTest, metalness: P[0], roughness: P[1], flatShading: true, envMapIntensity: kind === 'metal' ? 1.4 : 1.0 });
    m.name = src.name;
    const lvl = { uBS: { value: 0.2 }, uBL: { value: 0.8 }, uSeat: { value: isSeat ? 1 : 0 } }; m.userData.lvl = lvl;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, sshU, lvl);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWp;
uniform sampler2D uSS; uniform mat4 uSM; uniform vec3 uSunW; uniform float uSOn; uniform float uSTx; uniform float uBS; uniform float uBL; uniform float uNight; uniform float uSeat;
float sunVis(vec3 wp, vec3 nW){
  vec4 c = uSM * vec4(wp + nW * 0.12 + uSunW * 0.05, 1.0); vec3 sc = c.xyz * 0.5 + 0.5;
  if (sc.x < 0.0 || sc.x > 1.0 || sc.y < 0.0 || sc.y > 1.0) return 1.0;
  float v = 0.0;
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { vec2 o = (vec2(float(x), float(y)) - 0.5) * uSTx * 1.5; v += step(sc.z - 0.0004, textureLod(uSS, sc.xy + o, 0.0).r); } // textureLod: 분기 안 텍스처 읽기 경고(X3595) 없음, 밉맵 없는 그림자맵이라 결과 동일 · 4탭 (16 → 4, 경기장 전체 픽셀 비용 큰 폭 감소)
  return v / 4.0;
}
float hh(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hh(i), hh(i + vec3(1,0,0)), f.x), mix(hh(i + vec3(0,1,0)), hh(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hh(i + vec3(0,0,1)), hh(i + vec3(1,0,1)), f.x), mix(hh(i + vec3(0,1,1)), hh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
  float dn = vn(vWp * 0.7) * 0.55 + vn(vWp * 3.1) * 0.3 + 0.075; // 8 cm 짜리 셋째 노이즈는 관중석 거리에선 한 픽셀보다 작아 안 보임 → 생략 (해시 8개 절약)
  diffuseColor.rgb *= ${m.map ? '0.94 + dn * 0.12' : '0.86 + dn * 0.28'};
  float bakeLum = clamp(dot(vColor.rgb, vec3(0.3333)) * 1.6, 0.0, 1.0); // 구운 밝기 = 그늘이면 반사도 줄임 (반사 가림)
  if (uSeat > 0.5) {
    // 좌석 구역 무늬: 윗층은 짙은 와인색, 아래층은 선명한 빨강
    float upper = smoothstep(12.5, 14.5, vWp.y);
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.55, 0.62), upper);
    diffuseColor.rgb *= 0.93 + 0.14 * hh(floor(vWp * 1.6)); // 의자마다 바랜 정도 차이
  }
  // 구운 그림자 바닥 올리기: 완전 검정 그늘이 없게 (실제는 하늘·바닥에서 튄 빛이 들어옴)
  { float L0 = dot(vColor.rgb, vec3(0.3333)); float lift = max(0.0, uBL * 0.42 - L0); diffuseColor.rgb += diffuse * lift * ${isSeat ? '1.0' : '0.75'}; }
  if (uSOn > 0.5) {
    // 구운 값 = 간접광(그늘 밝기 uBS) + 햇빛 × 구운 가시성. 구운 가시성은 의자 단위로 깍두기 → 실시간 그림자맵 가시성으로 바꿔 끼움
    vec3 nW = normalize(cross(dFdx(vWp), dFdy(vWp))); if (dot(nW, cameraPosition - vWp) < 0.0) nW = -nW;
    float lum = dot(vColor.rgb, vec3(0.3333));
    float visB = clamp((lum - uBS) / max(uBL - uBS, 0.05), 0.0, 1.0);
    float visR = uNight > 0.5 ? 0.38 + 0.25 * smoothstep(8.0, 22.0, vWp.y) * step(0.0, nW.y) : mix(0.3, 1.0, sunVis(vWp, nW)) * smoothstep(-0.02, 0.3, dot(nW, uSunW)); // 밤: 해 무늬 없이 조명탑 빛이 고르게 (위쪽은 지붕 조명에 더 밝음)
    float nl = (lum + (uBL - uBS) * (visR - visB)) / max(lum, 0.02);
    diffuseColor.rgb *= uNight > 0.5 ? clamp(nl, 0.1, 4.0) * 0.62 : clamp(nl, 0.5, 4.0);
    bakeLum = clamp(bakeLum * nl, 0.0, 1.0);
  }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = clamp(roughnessFactor + (dn - 0.5) * 0.25, 0.04, 1.0); // 표면마다 거칠기 얼룩`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  reflectedLight.directDiffuse = vec3(0.0);
  reflectedLight.indirectDiffuse = material.diffuseColor;
  reflectedLight.directSpecular *= bakeLum;
  reflectedLight.indirectSpecular *= 0.35 + 0.65 * bakeLum;`);
    };
    m.customProgramCacheKey = () => 'bakedPBR' + (m.map ? 'm' : '') + (isSeat ? 's' : '');
    o.material = m; bakeMats.set(src.uuid, m); baked++;
  });
  group.userData.baked = baked;
  // 그래픽 메모리 절약: 구운 재질(조명 계산 없음)은 법선이 필요 없고, 텍스처 없는 재질은 UV도 필요 없음. 색은 8비트로
  const seatSet = new Set((info && info.seatMats) || ['Tworzywo_sztuczne_01']);
  group.traverse(o => {
    if (!o.isMesh || !o.material || !o.material.vertexColors) return;
    const g = o.geometry;
    if (g.attributes.normal) g.deleteAttribute('normal');
    if (!o.material.map && g.attributes.uv) g.deleteAttribute('uv');
    const c = g.attributes.color;
    // 좌석: 구운 그림자가 의자 하나 단위로 깍두기처럼 끊겨 보임 → 주변 0.75 m 안 정점끼리 부드럽게 섞어 실제 그림자 경계처럼
    // (stadium4.glb 는 이 블러를 미리 구워 둠 → seatBlurred 이면 건너뜀: 로딩 0.5초 절약)
    if (c && !(info && info.seatBlurred) && !(c.array instanceof Uint8Array) && seatSet.has(o.material.name)) {
      const t0 = performance.now(), P = g.attributes.position, n = c.count, wp = new Float32Array(n * 3), v = new THREE.Vector3();
      o.updateMatrixWorld(true);
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); wp[i * 3] = v.x; wp[i * 3 + 1] = v.y; wp[i * 3 + 2] = v.z; }
      const CS = 0.75, key = (x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) | 0, cells = new Map();
      for (let i = 0; i < n; i++) { const k = key(Math.floor(wp[i * 3] / CS), Math.floor(wp[i * 3 + 1] / CS), Math.floor(wp[i * 3 + 2] / CS)); let a = cells.get(k); if (!a) cells.set(k, a = { r: 0, g: 0, b: 0, w: 0 }); a.r += c.getX(i); a.g += c.getY(i); a.b += c.getZ(i); a.w++; }
      const src = new Float32Array(n * 3); for (let i = 0; i < n; i++) { src[i * 3] = c.getX(i); src[i * 3 + 1] = c.getY(i); src[i * 3 + 2] = c.getZ(i); }
      for (let i = 0; i < n; i++) {
        const fx = wp[i * 3] / CS, fy = wp[i * 3 + 1] / CS, fz = wp[i * 3 + 2] / CS, cx = Math.floor(fx), cy = Math.floor(fy), cz = Math.floor(fz);
        let r = 0, gg = 0, bb = 0, w = 0;
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
          const a = cells.get(key(cx + dx, cy + dy, cz + dz)); if (!a) continue;
          const d2 = (cx + dx + 0.5 - fx) ** 2 + (cy + dy + 0.5 - fy) ** 2 + (cz + dz + 0.5 - fz) ** 2, k = Math.exp(-d2 * 1.4);
          r += a.r * k; gg += a.g * k; bb += a.b * k; w += a.w * k;
        }
        // 의자 자체의 음영(등받이 아래 그늘 등)은 일부 남김
        if (w > 0) { const m = 0.7; c.setXYZ(i, src[i * 3] * (1 - m) + r / w * m, src[i * 3 + 1] * (1 - m) + gg / w * m, src[i * 3 + 2] * (1 - m) + bb / w * m); }
      }
    }
    if (c && !(c.array instanceof Uint8Array)) {
      const n = c.count, out = new Uint8Array(n * 4);
      const lift = (v) => Math.round(Math.min(1, Math.pow(Math.max(0, v), 0.72)) * 255);
      for (let i = 0; i < n; i++) { out[i * 4] = lift(c.getX(i)); out[i * 4 + 1] = lift(c.getY(i)); out[i * 4 + 2] = lift(c.getZ(i)); out[i * 4 + 3] = 255; }
      g.setAttribute('color', new THREE.BufferAttribute(out, 4, true));
    }
    const ca = g.attributes.color, L = o.material.userData.lvl;
    if (ca && ca.array instanceof Uint8Array && L) {
      const hist = new Uint32Array(256); const a = ca.array, st = ca.itemSize;
      for (let i = 0; i < a.length; i += st) hist[Math.round((a[i] + a[i + 1] + a[i + 2]) / 3)]++;
      const tot = a.length / st, pct = (p) => { let c = 0; for (let k = 0; k < 256; k++) { c += hist[k]; if (c >= tot * p) return k / 255; } return 1; };
      const S = pct(0.25), Lt = pct(0.92);
      // 여러 조각이 한 재질을 쓰면 넓게 잡음
      if (!L.set) { L.uBS.value = S; L.uBL.value = Lt; L.set = true; } else { L.uBS.value = Math.min(L.uBS.value, S); L.uBL.value = Math.max(L.uBL.value, Lt); }
    }
  });
  // 막 지붕: 햇빛이 비쳐 은은하게 밝은 느낌
  group.traverse(o => { if (o.isMesh && o.material && o.material.name === 'maiche') { o.material.emissive = info.night ? new THREE.Color(0.012, 0.014, 0.02) : new THREE.Color(0.32, 0.32, 0.33); o.material.roughness = 0.9; o.material.side = THREE.DoubleSide; } });
  // 경기장 모델 자체의 바닥(잔디 밑 콘크리트 판 등)이 게임 잔디를 덮지 않게: 경기장 안쪽 낮은 평면 제거
  if (info.removeFloor !== false) {
    const bb = new THREE.Box3(), rm = [];
    group.updateMatrixWorld(true);
    group.traverse(o => { if (!o.isMesh) return; bb.setFromObject(o); if (bb.max.y < 0.25 && bb.min.x < -HL + 5 && bb.max.x > HL - 5 && bb.min.z < -HW + 5 && bb.max.z > HW - 5) rm.push(o); });
    for (const o of rm) o.parent.remove(o);
    group.userData.removedFloors = rm.map(o => o.name + ':' + (o.material && o.material.name));
  }
  try { mergeStatic(group); } catch (e) { console.warn('merge', e); }
  let board = null;
  const seatMeshes = [];
  group.traverse(o => {
    if (!o.isMesh) return;
    o.receiveShadow = false; o.castShadow = false; // 선수 그림자는 관중석까지 안 닿음 → 그림자 계산 생략
    const m = o.material;
    if (m && m.name === 'bangtiso') board = o;
    if (m && (info.seatMats || ['candghe', 'trang', 'material_8']).includes(m.name)) seatMeshes.push(o);
    if (m && m.map) m.map.anisotropy = 8;
  });
  group.updateMatrixWorld(true);
  // 관중 자리: 관중석 경사면 위에 면적 비례로 무작위 점 뽑기
  const tris = []; let total = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  for (const o of seatMeshes) {
    const g = o.geometry, pos = g.attributes.position, idx = g.index;
    const tri = idx ? idx.count / 3 : pos.count / 3;
    for (let t = 0; t < tri; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(pos, i1).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(pos, i2).applyMatrix4(o.matrixWorld);
      n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)); const area = n.length() / 2; if (area < 1e-4) continue; n.normalize();
      if (Math.abs(n.y) < 0.45) continue;
      const cy = (a.y + b.y + c.y) / 3, cx = (a.x + b.x + c.x) / 3, cz = (a.z + b.z + c.z) / 3;
      if (cy < 0.9 || cy > (info.seatMaxY || 21)) continue;
      if (Math.abs(cx) < HL + 7 && Math.abs(cz) < HW + 5) continue;
      total += area; tris.push(total, a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    }
  }
  const seats = [];
  const want = Math.min(32000, Math.floor(total / 0.5));
  for (let k = 0; k < want && tris.length; k++) {
    const r = Math.random() * total; let lo = 0, hi = tris.length / 10 - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (tris[mid * 10] < r) lo = mid + 1; else hi = mid; }
    const o = lo * 10; let u = Math.random(), v = Math.random(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const x = tris[o + 1] + (tris[o + 4] - tris[o + 1]) * u + (tris[o + 7] - tris[o + 1]) * v;
    const y = tris[o + 2] + (tris[o + 5] - tris[o + 2]) * u + (tris[o + 8] - tris[o + 2]) * v;
    const z = tris[o + 3] + (tris[o + 6] - tris[o + 3]) * u + (tris[o + 9] - tris[o + 3]) * v;
    seats.push(x, y, z, Math.atan2(-x, -z));
  }
  const crowd = buildCrowd(group, [info.crowd ? seats : []], 1, true);
  crowd.mesh.visible = !!info.crowd;
  return { group, crowd, board, seatCount: seats.length / 4, sshU };
}

// 관중: 사람 실루엣 그림(8종 × 팔 내림/올림) 빌보드 인스턴싱 — 가볍고 멀리서 사람처럼 보임
function crowdAtlas() {
  const W = 64, H = 128, N = 8;
  const c = document.createElement('canvas'); c.width = W * N; c.height = H * 2; const g = c.getContext('2d');
  const skins = ['#e9c4a2', '#d9a77f', '#b98157', '#8d5a3b', '#f1d2b6', '#c99a74', '#6f4630', '#e0b48d'];
  const hairs = ['#1b1410', '#3a2618', '#0e0e0e', '#6b4a2b', '#2a1d14', '#a77b4c', '#141414', '#4b3521'];
  for (let f = 0; f < 2; f++) for (let i = 0; i < N; i++) {
    const x0 = i * W, y0 = f * H, cx = x0 + W / 2;
    const wide = 1 + (i % 3) * 0.08, cap = i === 3 || i === 6;
    // 바지/다리 (진한 색, 약간 채도 → 셔츠색 안 입음)
    g.fillStyle = ['#23263a', '#2b2b2b', '#3a3226', '#1f2b3f'][i % 4];
    g.fillRect(cx - 13 * wide, y0 + 86, 26 * wide, 40);
    // 몸통 (회색 = 인스턴스 색으로 칠해짐)
    const grd = g.createLinearGradient(cx - 18, 0, cx + 18, 0); grd.addColorStop(0, '#9a9a9a'); grd.addColorStop(0.5, '#f0f0f0'); grd.addColorStop(1, '#a8a8a8');
    g.fillStyle = grd; g.beginPath(); g.moveTo(cx - 17 * wide, y0 + 42); g.quadraticCurveTo(cx, y0 + 34, cx + 17 * wide, y0 + 42); g.lineTo(cx + 15 * wide, y0 + 92); g.lineTo(cx - 15 * wide, y0 + 92); g.closePath(); g.fill();
    // 팔
    g.strokeStyle = '#c8c8c8'; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath();
    if (f === 0) { g.moveTo(cx - 16 * wide, y0 + 46); g.lineTo(cx - 19 * wide, y0 + 80); g.moveTo(cx + 16 * wide, y0 + 46); g.lineTo(cx + 19 * wide, y0 + 80); }
    else { g.moveTo(cx - 15 * wide, y0 + 46); g.lineTo(cx - 24, y0 + 10); g.moveTo(cx + 15 * wide, y0 + 46); g.lineTo(cx + 24, y0 + 10); }
    g.stroke();
    g.fillStyle = skins[i]; g.beginPath(); if (f === 1) { g.arc(cx - 24, y0 + 8, 4.5, 0, 7); g.arc(cx + 24, y0 + 8, 4.5, 0, 7); } g.fill();
    // 목, 머리
    g.fillStyle = skins[i]; g.fillRect(cx - 4, y0 + 30, 8, 8);
    g.beginPath(); g.ellipse(cx, y0 + 22, 10, 12, 0, 0, 7); g.fill();
    g.fillStyle = cap ? '#b01020' : hairs[i]; g.beginPath(); g.ellipse(cx, y0 + 15, 10.5, cap ? 7 : 6.5, 0, Math.PI, 0); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  return t;
}

function buildCrowd(group, seatLists, density, dedupe) {
  const all = []; const grid = new Set();
  for (const s of seatLists) for (let i = 0; i < s.length; i += 4) {
    if (dedupe) { const key = Math.round(s[i] / 0.55) + ',' + Math.round(s[i + 1] / 0.35) + ',' + Math.round(s[i + 2] / 0.55); if (grid.has(key)) continue; grid.add(key); }
    all.push(s[i], s[i + 1], s[i + 2]);
  }
  const count = all.length / 3;
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(0.62, 1.24).translate(0, 0.5, 0));
  geo.instanceCount = count;
  const off = new Float32Array(count * 4), col = new Float32Array(count * 3);
  const shirt = ['#d0182c', '#d0182c', '#d0182c', '#ffffff', '#1d2a4d', '#0f0f0f', '#f2f2f2', '#e8e8e8', '#f0c400', '#7a7a7a', '#3a3a3a', '#2a6fd0'];
  const cc = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const x = all[i * 3], y = all[i * 3 + 1], z = all[i * 3 + 2];
    off[i * 4] = x; off[i * 4 + 1] = y - 0.18; off[i * 4 + 2] = z; off[i * 4 + 3] = Math.random();
    let s = shirt[Math.floor(Math.random() * shirt.length)];
    if (x < -30 && Math.random() < 0.55) s = '#d0182c'; if (x > 30 && Math.random() < 0.55) s = '#f4f4f4';
    cc.set(s).multiplyScalar(0.8 + Math.random() * 0.3); col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b;
  }
  geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
  geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(col, 3));
  const uni = { uTime: { value: 0 }, uHype: { value: 0.15 }, uMap: { value: crowdAtlas() }, uCam: { value: new THREE.Vector3() }, uLight: { value: 0.78 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: uni, transparent: false, alphaToCoverage: false,
    vertexShader: `attribute vec4 aOff; attribute vec3 aCol; uniform float uTime; uniform float uHype; uniform vec3 uCam;
varying vec2 vUv; varying vec3 vCol; varying float vShade;
void main(){
  float seed = aOff.w;
  float ph = uTime * (2.2 + seed * 3.0) + seed * 40.0;
  float jump = max(0.0, sin(ph)) * uHype * (0.06 + 0.3 * step(0.45, fract(seed * 7.3)));
  vec3 base = aOff.xyz + vec3(0.0, jump, 0.0);
  // 카메라 쪽으로 세로축 회전 (원통형 빌보드)
  vec3 toCam = uCam - base; toCam.y = 0.0; toCam = normalize(toCam);
  vec3 right = vec3(toCam.z, 0.0, -toCam.x);
  vec3 p = base + right * position.x + vec3(0.0, position.y, 0.0);
  float variant = floor(fract(seed * 13.7) * 8.0);
  float armsUp = step(0.55, uHype * (0.6 + 0.6 * sin(ph * 0.5 + seed * 9.0)) + step(0.92, fract(seed * 3.3)) * 0.0);
  vUv = vec2((variant + uv.x) / 8.0, (uv.y + (1.0 - armsUp)) * 0.5);
  vCol = aCol; vShade = 0.75 + 0.25 * fract(seed * 5.1);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: `uniform sampler2D uMap; uniform float uLight; varying vec2 vUv; varying vec3 vCol; varying float vShade;
void main(){
  vec4 t = texture2D(uMap, vUv);
  if (t.a < 0.5) discard;
  float sat = max(t.r, max(t.g, t.b)) - min(t.r, min(t.g, t.b));
  vec3 c = sat < 0.05 ? t.rgb * vCol : t.rgb;
  gl_FragColor = vec4(c * vShade * uLight * 0.82, 1.0);
  #include <colorspace_fragment>
}`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
  group.add(mesh);
  // count 호환 (품질 설정에서 줄이기)
  mesh.instanceMatrix = { count };
  Object.defineProperty(mesh, 'count', { get: () => geo.instanceCount, set: (v) => { geo.instanceCount = v; } });
  return { mesh, uni };
}

function mergeGeos(list) {
  let pos = [], nor = [], part = [], idx = [], off = 0;
  for (const g of list) {
    const gi = g.index.array; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); part.push(...g.attributes.aPart.array);
    for (const i of gi) idx.push(i + off); off += g.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1)); g.setIndex(idx);
  return g;
}

function buildAdBoards(group) {
  const brands = [['AOAO STUDIO', '#0b0b0b', '#ffd400'], ['NEXUS', '#101a3a', '#5cc8ff'], ['우준은행', '#003b2e', '#ffffff'], ['MCLAW AI', '#1a0b2e', '#ff4fa3'], ['HL AIR', '#ffffff', '#c8102e'], ['PIXEL PLANET', '#062b4f', '#7cff6b'], ['CRAZY SUSHI', '#c8102e', '#ffffff'], ['NYX VPN', '#000000', '#00ffd0']];
  const { tex, ctx, canvas } = makeCanvasTex(2048, 64, () => {});
  const draw = (shift) => {
    const w = canvas.width, h = canvas.height, bw = w / brands.length;
    brands.forEach((b, i) => {
      const [name, bg, fg] = brands[(i + shift) % brands.length];
      ctx.fillStyle = bg; ctx.fillRect(i * bw, 0, bw, h);
      ctx.fillStyle = fg; ctx.font = 'bold 40px "Arial Black", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(name, i * bw + bw / 2, h / 2 + 2);
    });
    tex.needsUpdate = true;
  };
  draw(0);
  tex.wrapS = THREE.RepeatWrapping;
  const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.4 });
  const pos = [], uv = [], idx = [];
  const H = 0.95, y0 = 0.05;
  const seg = (x1, z1, x2, z2) => { const b = pos.length / 3, l = Math.hypot(x2 - x1, z2 - z1) / 22; const u0 = seg.u || 0; pos.push(x1, y0, z1, x2, y0, z2, x2, y0 + H, z2, x1, y0 + H, z1); uv.push(u0, 0, u0 + l, 0, u0 + l, 1, u0, 1); seg.u = u0 + l; idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  const ox = HL + 4.5, oz = HW + 3.5;
  seg(-ox, oz, ox, oz); seg(ox, -oz, -ox, -oz); seg(ox, oz, ox, 4.5); seg(ox, -4.5, ox, -oz); seg(-ox, -oz, -ox, -4.5); seg(-ox, 4.5, -ox, oz);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.material.side = THREE.DoubleSide; group.add(m);
  // 뒷면 받침
  return { tex, draw, mesh: m, t: 0, shift: 0 };
}

// FIFA 처럼 경기장 둘레 LED 광고판 (실제 LED 픽셀 느낌, 흐르는 광고)
// LED 패널 재질 (광고판·전광판 공용): 볼록한 렌즈 소자 + RGB 서브픽셀 + 무광 틈, 거리 따라 자연스럽게 섞임
// N = 패널 전체(uv 0..1)에 들어가는 소자 수 [가로, 세로]
export function ledMaterial(tex, N, uni, scroll = 0, gain = 1.6, live = null) {
  // live: { tex, rect: Vector4(u0, v0, u1, v1), gain } → 그 영역에 실시간 중계 화면을 깔고, 캔버스(알파)를 그 위에 덮음
  const mat = new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 0.32, metalness: 0.0, emissive: 0xffffff, emissiveMap: tex, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLed;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvLed = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vLed; uniform float uT; uniform float uOn;${live ? '\nuniform sampler2D uLive; uniform vec4 uLiveR; uniform float uLiveK;' : ''}
// 소자 격자: 가로 24 m 당 2200 개, 세로 0.9 m 당 80 개 → 약 1.1 cm 피치 (실제 경기장 P10 LED)
const vec2 LEDN = vec2(${N[0].toFixed(1)}, ${N[1].toFixed(1)});
float ledH(vec2 uv){ vec2 c = fract(uv * LEDN) - 0.5; return sqrt(max(0.0, 0.16 - dot(c, c))); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { // 소자마다 둥근 렌즈가 볼록 → 햇빛·하늘이 점점이 반짝임 (멀어지면 부드럽게 사라짐)
    float fw = length(fwidth(vLed * LEDN));
    float k = (1.0 - smoothstep(0.35, 0.9, fw)) * 0.012;
    float Hh = ledH(vLed) * k;
    vec3 sp = -vViewPosition, sx = dFdx(sp), sy = dFdy(sp);
    vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
    vec3 gr = sign(det) * (dFdx(Hh) * r1 + dFdy(Hh) * r2);
    normal = normalize(abs(det) * normal - gr);
  }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  vec2 lc = fract(vLed * LEDN) - 0.5; float lens = smoothstep(0.42, 0.3, length(lc));
  lens = mix(lens, 0.45, smoothstep(0.2, 0.55, length(fwidth(vLed * LEDN)))); // 멀리선 평균값 (물결무늬 방지)
  roughnessFactor = mix(0.7, 0.18, lens); // 렌즈는 매끈, 사이 틈(검은 마스크)은 무광`)
      .replace('#include <emissivemap_fragment>', `
  vec2 luv = vLed; luv.x += uT * ${scroll.toFixed(4)};
  vec4 ov = texture2D(emissiveMap, luv);
  vec3 img = ov.rgb * uOn;${live ? `
  { vec2 lv = (vLed - uLiveR.xy) / (uLiveR.zw - uLiveR.xy); vec3 lc = vec3(0.0);
    if (lv.x > 0.0 && lv.x < 1.0 && lv.y > 0.0 && lv.y < 1.0) { lc = texture2D(uLive, lv).rgb * uLiveK; lc = lc / (1.0 + lc * 0.6); } // 중계 화면 (밝은 부분 살짝 압축)
    img = mix(lc, ov.rgb, ov.a); }` : ''}
  // RGB 소자 (빨/초/파가 나란히) + 소자 사이 검은 틈. 멀리선 섞여서 원래 색
  float fwE = length(fwidth(vLed * LEDN));
  float sub = fract(vLed.x * LEDN.x) * 3.0;
  vec3 rgb = vec3(step(sub, 1.0), step(1.0, sub) * step(sub, 2.0), step(2.0, sub)) * 2.6;
  vec3 mask = mix(rgb * lens, vec3(0.75), smoothstep(0.4, 1.2, fwE));
  totalEmissiveRadiance = img * mask * ${gain.toFixed(2)};
  diffuseColor.rgb *= mix(1.0, 0.6, lens);`);
  };
  if (live) Object.assign(uni, { uLive: { value: live.tex }, uLiveR: { value: live.rect }, uLiveK: { value: live.gain || 1 } });
  mat.customProgramCacheKey = () => 'led' + N[0] + 'x' + N[1] + scroll + (live ? 'live' : '');
  return mat;
}

// 광고 LED 보드: 지금은 광고 없이 꺼진 검은 LED 패널 (소자 하나하나 볼록 튀어나온 재질)
// 광고 이미지 넣는 법: public/assets/ads/ 에 이미지(가로로 긴 png/jpg, 권장 1024x128 비율)를 넣고
//   public/assets/ads/list.json 에 ["ad1.png", "ad2.png"] 처럼 파일 이름을 적으면 자동으로 흘러감
export function buildLedBoards(group, LF = [true, false, true, true]) {
  const c = document.createElement('canvas'); c.width = 4096; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.anisotropy = 8;
  const uni = { uT: { value: 0 }, uOn: { value: 1 } };
  // 기본 화면: 중계 경기장처럼 불 켜진 LED 그래픽 (광고 이미지를 넣으면 그걸로 바뀜)
  const W = 1024, CH = 128;
  function txt(x, t, col, size, italic) { g.save(); g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; let fs = size; do { g.font = `${italic ? 'italic ' : ''}900 ${fs}px Oswald, "Arial Black", "Noto Sans KR", sans-serif`; fs -= 4; } while (g.measureText(t).width > W * 0.86 && fs > 20); g.fillText(t, x + W / 2, CH / 2 + 4); g.restore(); }
  const designs = [
    (x) => { const gr = g.createLinearGradient(x, 0, x + W, 0); gr.addColorStop(0, '#031a3a'); gr.addColorStop(0.5, '#0a4fb4'); gr.addColorStop(1, '#031a3a'); g.fillStyle = gr; g.fillRect(x, 0, W, CH);
      g.fillStyle = 'rgba(80,200,255,0.25)'; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(x + i * 140 - 40, CH); g.lineTo(x + i * 140 + 20, 0); g.lineTo(x + i * 140 + 50, 0); g.lineTo(x + i * 140 - 10, CH); g.fill(); }
      txt(x, 'STADIUM FC', '#ffffff', 86, true); },
    (x) => { g.fillStyle = '#d4ff00'; g.fillRect(x, 0, W, CH); g.fillStyle = '#0b1220'; g.fillRect(x, CH - 14, W, 14); txt(x, 'AOAO STUDIO', '#0b1220', 80, true); },
    (x) => { const gr = g.createLinearGradient(x, 0, x + W, 0); gr.addColorStop(0, '#5a0714'); gr.addColorStop(1, '#d0182c'); g.fillStyle = gr; g.fillRect(x, 0, W, CH);
      g.fillStyle = 'rgba(255,255,255,0.18)'; for (let i = 0; i < 6; i++) { const cx = x + 60 + i * 34; g.beginPath(); g.moveTo(cx, 20); g.lineTo(cx + 26, 64); g.lineTo(cx, 108); g.lineTo(cx + 12, 108); g.lineTo(cx + 38, 64); g.lineTo(cx + 12, 20); g.fill(); }
      txt(x + 110, 'FC SEOUL', '#ffffff', 84, true); },
    (x) => { g.fillStyle = '#05080f'; g.fillRect(x, 0, W, CH); const gr = g.createLinearGradient(x, 0, x, CH); gr.addColorStop(0, '#36d1ff'); gr.addColorStop(1, '#0a6cff');
      g.fillStyle = gr; g.fillRect(x, 0, 16, CH); g.fillRect(x + W - 16, 0, 16, CH); txt(x, 'RIVERSIDE  ·  PLAY FAIR', '#7fe3ff', 58, false); },
    (x) => { const gr = g.createLinearGradient(x, 0, x + W, 0); gr.addColorStop(0, '#00b36b'); gr.addColorStop(1, '#00e0c6'); g.fillStyle = gr; g.fillRect(x, 0, W, CH); txt(x, '1인칭 축구 · LIVE', '#ffffff', 70, true); },
  ];
  for (let i = 0; i < 4; i++) designs[i](i * W);
  tex.needsUpdate = true;
  let page = 0; setInterval(() => { if (uni.custom) return; page++; for (let i = 0; i < 4; i++) designs[(i + page) % designs.length](i * W); tex.needsUpdate = true; }, 7000); // 7초마다 화면 바뀜
  fetch('assets/ads/list.json').then(r => r.ok ? r.json() : []).then(async (list) => {
    if (!Array.isArray(list) || !list.length) return;
    const imgs = (await Promise.all(list.map(n => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = 'assets/ads/' + n; })))).filter(Boolean);
    if (!imgs.length) return;
    const bw = c.width / Math.max(imgs.length, Math.ceil(c.width / 1024));
    for (let i = 0, x = 0; x < c.width; i++, x += bw) g.drawImage(imgs[i % imgs.length], x, 0, bw, c.height);
    tex.needsUpdate = true; uni.uOn.value = 1; uni.custom = true;
  }).catch(() => {});
  const mat = ledMaterial(tex, [2200, 80], uni, 0.012);
  const H = 0.9, y0 = 0.06, ox = HL + 3.0, oz = HW + 3.0;
  const pos = [], uv = [], idx = []; let u = 0;
  const seg = (x1, z1, x2, z2, f) => { const b = pos.length / 3, l = Math.hypot(x2 - x1, z2 - z1) / 24; const a0 = f ? u + l : u, a1 = f ? u : u + l; pos.push(x1, y0, z1, x2, y0, z2, x2, y0 + H, z2, x1, y0 + H, z1); uv.push(a0, 0, a1, 0, a1, 1, a0, 1); u += l; idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  seg(-ox, oz, ox, oz, LF[0]); seg(ox, -oz, -ox, -oz, LF[1]);
  seg(ox, oz, ox, 5.5, LF[2]); seg(ox, -5.5, ox, -oz, LF[2]); seg(-ox, -oz, -ox, -5.5, LF[3]); seg(-ox, 5.5, -ox, oz, LF[3]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  // 법선은 항상 경기장 안쪽을 보게
  const nrm = []; for (let i = 0; i < pos.length; i += 3) { const x = pos[i], z = pos[i + 2]; const ax = Math.abs(x) / ox, az = Math.abs(z) / oz; nrm.push(ax > az ? -Math.sign(x) : 0, 0, ax > az ? 0 : -Math.sign(z)); }
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; group.add(m);
  // 광고판 뒤 몸체 (검은 알루미늄 프레임 + 위아래 테두리)
  const body = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.45, metalness: 0.7 });
  const box = (x1, z1, x2, z2) => { const l = Math.hypot(x2 - x1, z2 - z1); const b = new THREE.Mesh(new THREE.BoxGeometry(l, H + 0.08, 0.16), body); b.position.set((x1 + x2) / 2, y0 + H / 2, (z1 + z2) / 2); b.rotation.y = -Math.atan2(z2 - z1, x2 - x1); const nx = -(z2 - z1) / l, nz = (x2 - x1) / l; const o = 0.09 * (Math.sign((x1 + x2) * nx + (z1 + z2) * nz) || 1); b.position.x += nx * o; b.position.z += nz * o; b.castShadow = true; b.receiveShadow = true; group.add(b); };
  box(-ox, oz, ox, oz); box(ox, -oz, -ox, -oz); box(ox, oz, ox, 5.5); box(ox, -5.5, ox, -oz); box(-ox, -oz, -ox, -5.5); box(-ox, 5.5, -ox, oz);
  return { update(dt) { uni.uT.value += dt; }, tex, canvas: c };
}

function buildScreens(group) {
  const list = [];
  for (const sx of [-1, 1]) {
    const { tex, ctx, canvas } = makeCanvasTex(512, 256, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.6, 8, 15), new THREE.MeshStandardMaterial({ color: 0x15171b, metalness: 0.6, roughness: 0.4 }));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(14, 7), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    scr.material.color.setScalar(1.4);
    const x = sx * (HL + 9 + 22 * 0.82 + 3.2 + 6);
    frame.position.set(x + sx * 0.35, 21, 0); scr.position.set(x, 21, 0); scr.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
    group.add(frame, scr);
    list.push({ tex, ctx, canvas });
  }
  return list;
}

function netTexture() {
  const { tex } = makeCanvasTex(128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.strokeStyle = 'rgba(255,255,255,1)'; c.lineWidth = 7;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(w, h); c.moveTo(w, 0); c.lineTo(0, h); c.stroke();
    c.beginPath(); c.moveTo(w / 2, -h / 2); c.lineTo(w * 1.5, h / 2); c.moveTo(-w / 2, h / 2); c.lineTo(w / 2, h * 1.5); c.moveTo(w / 2, h * 1.5); c.lineTo(w * 1.5, h / 2); c.moveTo(-w / 2, h / 2); c.lineTo(w / 2, -h / 2); c.stroke();
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

function netShader(mat, uni, farFade) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    // 멀리서 그물 눈이 몇 픽셀보다 작아지면 실이 뭉쳐 회색 판처럼 보임 → 그만큼 옅게
    if (farFade) sh.fragmentShader = sh.fragmentShader.replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\n  { float fw = length(fwidth(vAlphaMapUv)); diffuseColor.a *= mix(1.0, 0.4, smoothstep(0.12, 0.45, fw)); }');
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uHit; uniform float uHitT; uniform float uSide; uniform float uTime; uniform vec3 uBall; uniform float uBallIn; uniform vec3 uPush; uniform vec3 uHitN; uniform float uHitA;')
      .replace('#include <begin_vertex>', `vec3 transformed = position;
  vec3 wp0 = (modelMatrix * vec4(position, 1.0)).xyz;
  float depth = clamp((abs(wp0.x) - ${PITCH.HL.toFixed(2)}) / ${PITCH.GOAL_D.toFixed(2)}, 0.0, 1.0); // 골라인 0 → 뒤그물 1
  float edge = smoothstep(0.0, 0.35, min(${PITCH.GOAL_H.toFixed(2)} - wp0.y, wp0.y + 0.22)) * smoothstep(0.0, 0.4, ${PITCH.GOAL_HW.toFixed(2)} - abs(wp0.z));
  vec3 dW = vec3(0.0);
  // 공이 맞은 곳: 크게 밀렸다가 출렁이며 잦아듦 (감쇠 진동)
  float dd = distance(wp0, uHit);
  // 맞은 뒤 출렁임: 맞은 면의 바깥 방향(uHitN)으로, 세기는 공 속도에 비례, 물결이 바깥으로 퍼지며 잦아듦
  float amp = exp(-uHitT * 3.2) * smoothstep(1.8, 0.0, dd) * 0.22 * uHitA * edge;
  dW += uHitN * amp * sin(uHitT * 14.0 - dd * 6.0 + 1.57);
  // 공이 그물을 밀고 있는 동안: 공에 닿은 곳이 공이 들어간 깊이만큼 밀려나고, 주변은 깔때기 모양으로 따라 늘어남
  float pl = length(uPush);
  if (pl > 0.001) { float db = distance(wp0, uBall); float w = smoothstep(0.35 + pl * 1.6, 0.11, db); dW += uPush * (w * w * (3.0 - 2.0 * w)) * 1.12 * edge; }
  // 바람에 살랑 (가장자리는 고정, 가운데·뒤쪽이 더 움직임)
  float wind = sin(uTime * 1.3 + wp0.z * 1.7 + wp0.y * 2.3) * 0.016 + sin(uTime * 3.1 + wp0.z * 4.3 - wp0.y * 1.1) * 0.006;
  dW.x += uSide * wind * (0.3 + depth) * edge;
  dW.z += sin(uTime * 1.1 + wp0.y * 3.0) * 0.006 * depth * edge;
  // 그물 처짐
  dW.y -= 0.05 * sin(depth * 3.14) * edge;
  transformed += transpose(mat3(modelMatrix)) * dW;`);
  };
}

// 실제 골대 에셋 (Sketchfab 'Soccer Goal' — 실제 그물 실 3D 모델 + 뒤 지지대 + 고정 로프)
function buildGoalAsset(group, side, asset, g) {
  const m = asset.scene.clone(true);
  m.rotation.y = -side * Math.PI / 2; m.position.set(side * PITCH.HL, 0, 0);
  m.scale.set(1.012, 1, 1); // 안쪽 폭 7.32 m 에 맞춤
  const uni = { uHit: { value: new THREE.Vector3(0, -10, 0) }, uHitT: { value: 99 }, uSide: { value: side }, uTime: { value: 0 }, uBall: { value: new THREE.Vector3(0, -10, 0) }, uBallIn: { value: 0 }, uPush: { value: new THREE.Vector3() }, uHitN: { value: new THREE.Vector3(side, 0, 0) }, uHitA: { value: 0 } };
  const netMat = new THREE.MeshStandardMaterial({ color: 0xf2f2f0, roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  netShader(netMat, uni);
  m.traverse(o => {
    if (!o.isMesh) return;
    const n = o.material.name || '';
    if (/Net_unique/.test(n)) { o.visible = false; } // 두꺼운 격자 그물 → 아래 얇은 실 그물로 교체
    else if (/^Material\.020/.test(n)) { o.material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0.15 }); o.castShadow = true; } // 흰 골대 (도장 알루미늄)
    else if (/Pole/.test(n)) { o.material = new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.45, metalness: 0.75 }); o.castShadow = true; }
    else { o.material = new THREE.MeshStandardMaterial({ color: 0xd8d8d4, roughness: 0.9 }); }
  });
  g.add(m);
  // 얇은 육각 그물 (실 두께 약 4 mm, 눈 12 cm) — 위·뒤·양옆, 가운데가 살짝 처짐
  netMat.alphaMap = hexNetTexture(); netMat.alphaTest = 0.03; netMat.transparent = true; netMat.depthWrite = false; netMat.color.set(0xffffff); netMat.emissive = new THREE.Color(0x3a3d40); // 그늘진 골대 안에서도 그물이 하얗게 보이게 // 반투명: 멀리선 실이 옅게 섞여 보임 (깜빡임 없음)
  const gx = side * PITCH.HL, H = PITCH.GOAL_H - 0.02, HW = PITCH.GOAL_HW, D = PITCH.GOAL_D - 0.02, MS = 0.12;
  const panel = (nu, nv, lu, lv, fn) => {
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn(i / nu, j / nv); pos.push(p[0], p[1], p[2]); uv.push(i / nu * lu / MS, j / nv * lv / MS); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const mm = new THREE.Mesh(geo, netMat); mm.castShadow = true; g.add(mm);
  };
  const sag = (u, v) => Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
  panel(12, 40, D, HW * 2, (u, v) => [gx + side * u * D, H - 0.1 * sag(u, v), (v * 2 - 1) * HW]);                      // 지붕 (처짐)
  panel(40, 20, HW * 2, H, (u, v) => [gx + side * (D - 0.07 * sag(u, v)), v * H, (u * 2 - 1) * HW]);                    // 뒤
  for (const sz of [-1, 1]) panel(12, 20, D, H, (u, v) => [gx + side * u * D, v * H, sz * (HW - 0.05 * sag(u, v))]); // 옆
  group.add(g);
  return { group: g, uni };
}
function hexNetTexture(lw = 15) {
  // 육각 그물 한 칸(가로 1, 세로 √3) 을 타일로. 실은 가늘게
  const W = 128, Hh = Math.round(128 * Math.sqrt(3));
  const c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d');
  g.clearRect(0, 0, W, Hh); g.strokeStyle = '#fff'; g.lineWidth = lw; g.lineCap = 'round'; // 실을 굵게: 예전엔 멀리서 그물이 거의 안 보여서 공이 그물을 밀고 들어가는 게 안 보였음
  const s = W / 2, h = Hh / 2;
  const seg = (a, b, c2, d) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c2, d); g.stroke(); };
  seg(s * 0.5, 0, s * 1.5, 0); seg(s * 0.5, Hh, s * 1.5, Hh);
  seg(s * 1.5, 0, W, h); seg(W, h, s * 1.5, Hh); seg(s * 0.5, 0, 0, h); seg(0, h, s * 0.5, Hh);
  seg(0, h, -s * 0.5, 0); seg(W, h, W + s * 0.5, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; return t;
}

// ───────── 경기장용 골대 (실제 프로 경기 골대 구조) ─────────
// 타원 단면 흰 골대(12×10 cm, 클리어코트 도장) + 뒤로 뻗었다 둥글게 꺾여 내려가는 흰 지지대(스탠션) + 바닥 프레임
// 그물: 지붕→뒤로 둥글게 이어지는 한 장 + 양옆, 실 두께 얇은 육각 그물, 가운데가 처지고 바닥에 살짝 깔림, 멀리선 옅게
function buildGoalPro(group, side) {
  const g = new THREE.Group();
  const gx = side * PITCH.HL, H = PITCH.GOAL_H, HW = PITCH.GOAL_HW, D = PITCH.GOAL_D, R = 0.06, BR = 0.42; // BR: 지지대 꺾이는 반지름
  const paint = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.32, metalness: 0.05, clearcoat: 0.7, clearcoatRoughness: 0.18 });
  const steel = new THREE.MeshPhysicalMaterial({ color: 0xf4f4f2, roughness: 0.38, metalness: 0.2, clearcoat: 0.4, clearcoatRoughness: 0.3 });
  const px = gx + side * R; // 골대 중심선 (골라인 뒤쪽 면에 맞춤)
  // 골대·크로스바: 타원 단면 (앞뒤 12 cm, 옆 10 cm)
  for (const sz of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H + R, 28), paint); m.scale.set(1, 1, 0.85); m.position.set(px, (H + R) / 2, sz * (HW + R * 0.85)); m.castShadow = true; m.receiveShadow = true; g.add(m);
    const j = new THREE.Mesh(new THREE.SphereGeometry(R, 24, 16), paint); j.scale.set(1, 1, 0.85); j.position.set(px, H + R, sz * (HW + R * 0.85)); j.castShadow = true; g.add(j); // 모서리 이음새 둥글게
  }
  { const m = new THREE.Mesh(new THREE.CylinderGeometry(R, R, HW * 2 + R * 1.7, 28), paint); m.rotation.x = Math.PI / 2; m.scale.set(1, 1, 0.85); m.position.set(px, H + R, 0); m.castShadow = true; m.receiveShadow = true; g.add(m); }
  // 지지대(스탠션): 크로스바 끝에서 뒤로 → 둥글게 꺾여 → 바닥까지 (양쪽) + 위 뒤 연결대 + 바닥 프레임
  const tube = (pts, r) => { const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); const m = new THREE.Mesh(new THREE.TubeGeometry(c, 48, r, 12, false), steel); m.castShadow = true; g.add(m); return m; };
  const prof = []; // 옆에서 본 지지대 모양 (x 깊이, y 높이)
  const xb = D - BR;
  prof.push([0.1, H + 0.02]); prof.push([xb * 0.5, H + 0.02]); prof.push([xb, H + 0.02]);
  for (let k = 1; k < 8; k++) { const a = k / 8 * Math.PI / 2; prof.push([xb + Math.sin(a) * BR, H + 0.02 - BR + Math.cos(a) * BR]); }
  prof.push([D, H - BR]); prof.push([D, (H - BR) * 0.5]); prof.push([D, 0.035]);
  for (const sz of [-1, 1]) tube(prof.map(([x, y]) => new THREE.Vector3(gx + side * x, y, sz * (HW + 0.05))), 0.024);
  tube([new THREE.Vector3(gx + side * D, H - BR, -HW - 0.05), new THREE.Vector3(gx + side * D, H - BR, HW + 0.05)], 0.02); // 위 뒤 연결대
  tube([new THREE.Vector3(gx + side * D, 0.03, -HW - 0.05), new THREE.Vector3(gx + side * D, 0.03, HW + 0.05)], 0.022); // 바닥 뒤
  for (const sz of [-1, 1]) tube([new THREE.Vector3(px, 0.03, sz * (HW + 0.05)), new THREE.Vector3(gx + side * D, 0.03, sz * (HW + 0.05))], 0.022); // 바닥 옆
  // 그물
  const uni = { uHit: { value: new THREE.Vector3(0, -10, 0) }, uHitT: { value: 99 }, uSide: { value: side }, uTime: { value: 0 }, uBall: { value: new THREE.Vector3(0, -10, 0) }, uBallIn: { value: 0 }, uPush: { value: new THREE.Vector3() }, uHitN: { value: new THREE.Vector3(side, 0, 0) }, uHitA: { value: 0 } };
  const netMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0, side: THREE.DoubleSide, alphaMap: hexNetTexture(9), alphaTest: 0.02, transparent: true, depthWrite: false, emissive: new THREE.Color(0x2c2f33) });
  netShader(netMat, uni, true);
  const MS = 0.12; // 그물 눈 12 cm
  const panel = (nu, nv, lu, lv, fn) => {
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn(i / nu, j / nv); pos.push(p[0], p[1], p[2]); uv.push(i / nu * lu / MS, j / nv * lv / MS); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const mm = new THREE.Mesh(geo, netMat); mm.castShadow = true; mm.renderOrder = 2; g.add(mm);
  };
  // 지붕→뒤: 지지대 모양을 따라가는 한 장. s(0~1) 는 지지대 길이 방향, 가운데(z=0)일수록 처짐/불룩
  const Lr = xb, La = Math.PI / 2 * BR, Lb = H - BR, Lt = Lr + La + Lb;
  const along = (t) => { let l = t * Lt; if (l < Lr) return [l, H]; l -= Lr; if (l < La) { const a = l / BR; return [xb + Math.sin(a) * BR, H - BR + Math.cos(a) * BR]; } l -= La; return [D, H - BR - l]; };
  panel(40, 46, HW * 2, Lt, (u, v) => {
    const [x, y] = along(v), w = Math.sin(Math.PI * u); // w: 가로 가운데일수록 1
    const roofSag = y > H - 0.01 ? 0.13 * w * Math.sin(Math.PI * Math.min(1, x / xb)) : 0; // 지붕 처짐
    const bulge = x > D - 0.01 ? 0.1 * w * Math.sin(Math.PI * Math.min(1, (H - BR - y) / (H - BR))) : 0; // 뒤 그물 불룩
    const foot = x > D - 0.01 && y < 0.25 ? (0.25 - y) * 0.5 * (0.5 + 0.5 * w) : 0; // 바닥에 깔리는 자락
    return [gx + side * (Math.min(x, D - 0.015) + bulge + foot), Math.max(0.015, y - roofSag), (u * 2 - 1) * (HW - 0.02)];
  });
  // 옆 그물: 골대~지지대 사이 판. 지지대의 둥근 모서리 밖은 모서리 위로 붙임
  for (const sz of [-1, 1]) panel(20, 22, D, H, (u, v) => {
    let x = u * (D - 0.015), y = v * H;
    if (x > xb && y > H - BR) { const cx = x - xb, cy = y - (H - BR), r = Math.hypot(cx, cy); if (r > BR - 0.015) { x = xb + cx / r * (BR - 0.015); y = H - BR + cy / r * (BR - 0.015); } }
    const w = Math.sin(Math.PI * Math.min(1, x / D)) * Math.sin(Math.PI * Math.min(1, y / H));
    return [gx + side * Math.max(R * 2, x), Math.max(0.015, y), sz * (HW - 0.02 + 0.06 * w)];
  });
  group.add(g);
  return { group: g, uni };
}
export function buildGoal(group, side, asset) {
  if (!asset) return buildGoalPro(group, side);
  const g = new THREE.Group();
  if (asset) return buildGoalAsset(group, side, asset, g);
  const gx = side * PITCH.HL, R = 0.06, H = PITCH.GOAL_H, HWg = PITCH.GOAL_HW, D = PITCH.GOAL_D;
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.1 });
  const post = new THREE.CylinderGeometry(R, R, H + R, 16);
  for (const sz of [-1, 1]) { const m = new THREE.Mesh(post, white); m.position.set(gx + side * R, (H + R) / 2, sz * (HWg + R)); m.castShadow = true; g.add(m); }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(R, R, HWg * 2 + R * 4, 16), white); bar.rotation.x = Math.PI / 2; bar.position.set(gx + side * R, H + R, 0); bar.castShadow = true; g.add(bar);
  // 뒤 프레임: 실제 골대처럼 위쪽은 짧게(DT) 뒤로 나왔다가 사선으로 바닥까지 → 그물이 이 프레임에 정확히 걸림
  const DT = 0.9;
  const grey = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.45, metalness: 0.2 });
  const tube = (ax, ay, az, bx, by, bz, r = 0.022) => {
    const A = new THREE.Vector3(ax, ay, az), B = new THREE.Vector3(bx, by, bz), L = A.distanceTo(B);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 8), grey); m.position.copy(A).add(B).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); m.castShadow = true; g.add(m);
  };
  for (const sz of [-1, 1]) {
    const z = sz * HWg;
    tube(gx, H, z, gx + side * DT, H, z);                 // 위 옆 막대
    tube(gx + side * DT, H, z, gx + side * D, 0.02, z);   // 사선 지지대
    tube(gx, 0.02, z, gx + side * D, 0.02, z);            // 바닥 옆 막대
  }
  tube(gx + side * DT, H, -HWg, gx + side * DT, H, HWg);  // 위 뒤 막대
  tube(gx + side * D, 0.02, -HWg, gx + side * D, 0.02, HWg); // 바닥 뒤 막대
  // 그물 (세분화된 면, 버텍스 셰이더로 출렁임)
  const nt = netTexture();
  const uni = { uHit: { value: new THREE.Vector3(0, -10, 0) }, uHitT: { value: 99 }, uSide: { value: side }, uTime: { value: 0 }, uBall: { value: new THREE.Vector3(0, -10, 0) }, uBallIn: { value: 0 }, uPush: { value: new THREE.Vector3() }, uHitN: { value: new THREE.Vector3(side, 0, 0) }, uHitA: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, alphaMap: nt, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.9, depthWrite: true });
  netShader(mat, uni);
  const netGroup = new THREE.Group();
  // 격자 판: fn(u, v) → 위치. 그물 눈 13cm 기준 UV
  const panel = (nu, nv, lu, lv, fn) => {
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn(i / nu, j / nv); pos.push(p[0], p[1], p[2]); uv.push(i / nu * lu / 0.13, j / nv * lv / 0.13); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); netGroup.add(m);
  };
  const slope = Math.hypot(D - DT, H);
  panel(10, 28, DT, HWg * 2, (u, v) => [gx + side * u * DT, H, (v * 2 - 1) * HWg]);                          // 지붕
  panel(16, 28, slope, HWg * 2, (u, v) => [gx + side * (DT + u * (D - DT)), H * (1 - u), (v * 2 - 1) * HWg]); // 뒤 사선
  for (const sz of [-1, 1]) panel(14, 14, D, H, (u, v) => [gx + side * u * (DT + (D - DT) * (1 - v)), v * H, sz * HWg]); // 옆 (사다리꼴)
  g.add(netGroup);
  group.add(g);
  return { group: g, uni };
}

// ───────── 공 (클래식 깎은 정이십면체 패턴, 셰이더) ─────────
export function buildBall(scene) {
  const geo = new THREE.SphereGeometry(BALL_R, 48, 32);
  const phi = (1 + Math.sqrt(5)) / 2;
  const ico = [[-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0], [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi], [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1]].map(v => new THREE.Vector3(...v).normalize());
  const faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const hex = faces.map(f => new THREE.Vector3().add(ico[f[0]]).add(ico[f[1]]).add(ico[f[2]]).normalize());
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.0 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uP = { value: ico }; sh.uniforms.uH = { value: hex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = normalize(position);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj; uniform vec3 uP[12]; uniform vec3 uH[20];')
      .replace('#include <color_fragment>', `#include <color_fragment>
  float b1 = -2.0, b2 = -2.0; int isP = 0;
  for (int i = 0; i < 12; i++) { float d = dot(vObj, uP[i]); if (d > b1) { b2 = b1; b1 = d; isP = 1; } else if (d > b2) b2 = d; }
  for (int i = 0; i < 20; i++) { float d = dot(vObj, uH[i]) - 0.0085; if (d > b1) { b2 = b1; b1 = d; isP = 0; } else if (d > b2) b2 = d; }
  float seam = smoothstep(0.0, 0.006, b1 - b2);
  vec3 c = isP == 1 ? vec3(0.04, 0.04, 0.05) : vec3(0.95, 0.95, 0.93);
  diffuseColor.rgb = c * mix(0.35, 1.0, seam);`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  scene.add(mesh);
  // 접지 그림자 (블롭) — 높이 감 잡기용
  const sh = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false }));
  sh.position.y = 0.012; scene.add(sh);
  return { mesh, shadow: sh };
}

// ───────── 하늘 ─────────
export function buildSky(scene) {
  const geo = new THREE.SphereGeometry(900, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: {},
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vD;
float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
void main(){
  float y = vD.y;
  vec3 top = vec3(0.01, 0.015, 0.04), mid = vec3(0.05, 0.07, 0.16), hor = vec3(0.32, 0.2, 0.22);
  vec3 c = mix(hor, mid, smoothstep(-0.02, 0.18, y)); c = mix(c, top, smoothstep(0.18, 0.7, y));
  vec3 g = floor(vD * 400.0); float s = step(0.9975, h(g)) * smoothstep(0.1, 0.4, y);
  c += s * 0.8;
  gl_FragColor = vec4(c, 1.0);
}`,
  });
  const m = new THREE.Mesh(geo, mat); m.renderOrder = -1; scene.add(m); return m;
}

// 경기장 정적 해그림자 굽기 (게임 시작 때 한 번, GPU 로 0.1초 정도). 반투명 막 지붕·유리는 그림자 안 만듦
export function bakeStadiumShadow(renderer, stadium, sunDir, size = 4096) {
  const U = stadium.sshU; if (!U) return;
  const g = stadium.group; g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g), sph = box.getBoundingSphere(new THREE.Sphere());
  const r = Math.min(sph.radius, 200);
  const cam = new THREE.OrthographicCamera(-r, r, r, -r, 1, r * 4);
  cam.position.copy(sph.center).addScaledVector(sunDir, r * 2); cam.up.set(0, 1, 0); if (Math.abs(sunDir.y) > 0.99) cam.up.set(0, 0, 1);
  cam.lookAt(sph.center); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
  const rt = new THREE.WebGLRenderTarget(size, size, { depthTexture: new THREE.DepthTexture(size, size, THREE.UnsignedIntType) });
  rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter;
  const hidden = [];
  g.traverse(o => { if (o.isMesh && o.visible && (!o.material || /maiche|Glass|Szk|Translucent|bangtiso/i.test(o.material.name || '') || o.material.transparent)) { o.visible = false; hidden.push(o); } });
  const tmp = new THREE.Scene(); const par = g.parent; tmp.add(g);
  const dm = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); tmp.overrideMaterial = dm;
  const prevT = renderer.getRenderTarget(), prevAuto = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(rt); renderer.clear(); renderer.render(tmp, cam); renderer.setRenderTarget(prevT);
  renderer.shadowMap.autoUpdate = prevAuto;
  tmp.remove(g); par.add(g); for (const o of hidden) o.visible = true;
  U.uSS.value = rt.depthTexture; U.uSM.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  U.uSunW.value.copy(sunDir).normalize(); U.uSTx.value = 1 / size; U.uSOn.value = 1;
}

// 야간 조명: 지붕 가장자리에 투광등 '무리'(클러스터) 16개. 각 무리 = 램프 여러 개 + 강한 빛 번짐(플레어 스프라이트) + 아래로 떨어지는 빛줄기
function flareTex() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const r = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.06, 'rgba(240,255,250,0.95)'); r.addColorStop(0.18, 'rgba(160,255,225,0.35)'); r.addColorStop(0.5, 'rgba(60,200,170,0.08)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, S, S);
  // 십자 별빛 (카메라 렌즈 회절)
  g.globalCompositeOperation = 'lighter';
  for (const [w, a] of [[S, 0], [S, Math.PI / 2], [S * 0.6, Math.PI / 4], [S * 0.6, -Math.PI / 4]]) {
    g.save(); g.translate(S / 2, S / 2); g.rotate(a); const lg = g.createLinearGradient(-w / 2, 0, w / 2, 0);
    lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(230,255,248,0.75)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = lg; g.fillRect(-w / 2, -1.5, w, 3); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function beamTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d');
  const lg = g.createLinearGradient(0, 0, 0, 256); lg.addColorStop(0, 'rgba(200,255,240,0.55)'); lg.addColorStop(0.5, 'rgba(120,230,210,0.12)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = lg; g.fillRect(0, 0, 64, 256);
  const im = g.getImageData(0, 0, 64, 256); for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++) { const k = Math.pow(Math.sin(Math.PI * x / 63), 2); im.data[(y * 64 + x) * 4 + 3] *= k; } g.putImageData(im, 0, 0);
  return new THREE.CanvasTexture(c);
}
export function buildFloodlights(scene) {
  const grp = new THREE.Group();
  const path = roundedRectPath(65.2, 45.2, 9, 220);
  const N = 16, clusters = [];
  for (let k = 0; k < N; k++) clusters.push(path[Math.floor((k + 0.5) / N * path.length)]);
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1.05, 1.02).multiplyScalar(30), toneMapped: true });
  const body = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.5, metalness: 0.7 });
  const per = 12; // 무리당 램프 4 x 3
  const lamps = new THREE.InstancedMesh(new THREE.CircleGeometry(0.32, 16), lampMat, N * per), cases = new THREE.InstancedMesh(new THREE.BoxGeometry(4.2, 2.6, 0.6), body, N);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1), o = new THREE.Vector3();
  const fl = flareTex(), bt = beamTex();
  const flMat = new THREE.SpriteMaterial({ map: fl, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const beamMat = new THREE.MeshBasicMaterial({ map: bt, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, opacity: 0.22 });
  clusters.forEach((pt, i) => {
    const yaw = Math.atan2(-pt.nx, -pt.nz);
    e.set(-0.6, yaw, 0, 'YXZ'); q.setFromEuler(e);
    const cx = pt.x + pt.nx * 1.2, cz = pt.z + pt.nz * 1.2, cy = 26.2;
    p.set(cx, cy, cz); m.compose(p, q, sc); cases.setMatrixAt(i, m);
    for (let r = 0; r < 3; r++) for (let cI = 0; cI < 4; cI++) {
      o.set((cI - 1.5) * 0.95, (r - 1) * 0.75, 0.32).applyQuaternion(q);
      p.set(cx + o.x, cy + o.y, cz + o.z); m.compose(p, q, sc); lamps.setMatrixAt(i * per + r * 4 + cI, m);
    }
    o.set(0, 0, 1.2).applyQuaternion(q);
    // (큰 플레어 스프라이트 제거: 빛 번짐은 블룸이 자연스럽게 만듦)
    // 빛줄기: 램프에서 경기장 쪽 아래로 (공기 중 먼지에 비친 빛)
    const L = 34, bm = new THREE.Mesh(new THREE.PlaneGeometry(7, L), beamMat);
    const tgt = new THREE.Vector3(pt.x * 0.45, 0, pt.z * 0.45), src = new THREE.Vector3(cx, cy, cz), dir = tgt.clone().sub(src).normalize();
    bm.position.copy(src).addScaledVector(dir, L / 2);
    bm.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
    // (빛줄기 판 제거)
  });
  lamps.frustumCulled = cases.frustumCulled = false;
  grp.add(cases, lamps); scene.add(grp);
  return { lamps, cases, grp };
}

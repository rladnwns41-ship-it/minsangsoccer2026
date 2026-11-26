// 야간 인조잔디 풋살장 — 철망 펜스, 투광등 6기(실제 스포트라이트), 벤치, 전광판
// 경기장이 작아서(40x20m) 남는 그래픽 예산을 빛/그림자/재질에 씀
import * as THREE from 'three';
import { PITCH } from './sim.js';

const { HL, HW, FX, FZ, FENCE_H } = PITCH;
export const POLE_H = 9.6;
// 투광등 기둥: 양쪽 긴 변에 3개씩. aim = 비추는 바닥 지점
export const POLES = [];
for (const sz of [-1, 1]) for (const x of [-14, 0, 14]) POLES.push({ x, z: sz * (FZ + 0.45), aim: [x * 0.72, -sz * 2.5] });

const COMMON = `
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }`;

// ───────── 인조잔디 ─────────
function buildTurf(scene, tex, renderer) {
  const aniso = renderer.capabilities.getMaxAnisotropy();
  for (const t of [tex.col, tex.nrm, tex.rgh]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; }
  tex.col.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(FX * 2, FZ * 2, 1, 1); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ map: tex.col, normalMap: tex.nrm, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.62, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvW = (modelMatrix * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;${COMMON}`)
      .replace('#include <map_fragment>', `
  vec2 w = vW.xz;
  float inP = step(abs(w.x), ${HL.toFixed(2)}) * step(abs(w.y), ${HW.toFixed(2)});
  // 사진 잔디의 결(밝기)만 빌려오고 색은 인조잔디 초록으로
  float lum = dot(mix(texture2D(map, w / 1.1).rgb, texture2D(map, w / 3.7 + 0.37).rgb, 0.4), vec3(0.299, 0.587, 0.114));
  vec3 g = vec3(0.030, 0.165, 0.040) * (0.45 + lum * 1.9);
  // 롤 단위 투톤 줄무늬 (4m) + 롤 이음매
  float stripe = mod(floor((w.x + ${HL.toFixed(1)}) / 4.0), 2.0);
  g *= mix(0.82, 1.06, stripe);
  float seam = 1.0 - smoothstep(0.0, 0.03, abs(fract((w.x + ${HL.toFixed(1)}) / 4.0 + 0.5) - 0.5) * 4.0);
  g *= 1.0 - seam * 0.12;
  // 경기장 밖 런오프는 살짝 다른 롤
  g = mix(g * vec3(0.9, 0.86, 0.9), g, inP);
  float n = vnoise(w * 0.22) * 0.6 + vnoise(w * 1.3) * 0.4;
  g *= 0.86 + n * 0.26;
  // 고무칩(검은 충진재) 점점이
  float chip = step(0.82, h21(floor(w * 210.0))) * (0.5 + 0.5 * vnoise(w * 6.0));
  // 골문 앞/센터/코너: 잎이 눕고 고무칩이 드러남
  float wear = 0.0;
  for (int s = -1; s <= 1; s += 2) { vec2 d = w - vec2(float(s) * ${(HL - 1.6).toFixed(2)}, 0.0); wear = max(wear, smoothstep(3.2, 0.3, length(d * vec2(1.0, 0.75)))); }
  wear = max(wear, smoothstep(1.8, 0.0, length(w)) * 0.6);
  wear *= smoothstep(0.3, 0.75, vnoise(w * 2.3) * 0.7 + vnoise(w * 8.0) * 0.3);
  g = mix(g, g * 1.18 + vec3(0.006, 0.010, 0.004), wear * 0.5);
  g = mix(g, vec3(0.016, 0.017, 0.016), clamp(chip * (0.35 + wear * 0.6), 0.0, 1.0));
  diffuseColor.rgb = g;`)
      .replace('#include <normal_fragment_maps>', `
  vec3 mapN = mix(texture2D(normalMap, vW.xz / 1.1).xyz, texture2D(normalMap, vW.xz / 3.7 + 0.37).xyz, 0.4) * 2.0 - 1.0;
  mapN.xy *= normalScale;
  normal = normalize(tbn * mapN);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness + 0.18 * vnoise(vW.xz * 3.0);');
  };
  const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; scene.add(mesh);
  return mesh;
}

// ───────── 라인 (풋살 규격, 8cm) ─────────
function buildLines(scene) {
  const W = 0.08, pos = [], idx = [];
  const quad = (x1, z1, x2, z2, w = W) => {
    const dx = x2 - x1, dz = z2 - z1, l = Math.hypot(dx, dz), nx = -dz / l * w / 2, nz = dx / l * w / 2, b = pos.length / 3;
    pos.push(x1 + nx, 0, z1 + nz, x1 - nx, 0, z1 - nz, x2 - nx, 0, z2 - nz, x2 + nx, 0, z2 + nz);
    idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
  };
  const arc = (cx, cz, r, a0, a1, n = 48) => { for (let i = 0; i < n; i++) { const t0 = a0 + (a1 - a0) * i / n, t1 = a0 + (a1 - a0) * (i + 1) / n; quad(cx + Math.cos(t0) * r, cz + Math.sin(t0) * r, cx + Math.cos(t1) * r, cz + Math.sin(t1) * r); } };
  const disc = (cx, cz, r) => { const b = pos.length / 3; pos.push(cx, 0, cz); for (let i = 0; i <= 20; i++) { const t = i / 20 * Math.PI * 2; pos.push(cx + Math.cos(t) * r, 0, cz + Math.sin(t) * r); if (i > 0) idx.push(b, b + i + 1, b + i); } };
  const e = W / 2;
  quad(-HL - e, -HW, HL + e, -HW); quad(-HL - e, HW, HL + e, HW); quad(-HL, -HW, -HL, HW); quad(HL, -HW, HL, HW); quad(0, -HW, 0, HW);
  arc(0, 0, PITCH.CIRCLE, 0, Math.PI * 2, 72); disc(0, 0, 0.1);
  for (const s of [-1, 1]) {
    const gx = s * HL, R = PITCH.BOX_R, Z = PITCH.BOX_Z;
    // 페널티 구역: 골포스트 중심 6m 사분원 두 개 + 3.16m 직선
    quad(gx - s * R, -Z, gx - s * R, Z);
    if (s > 0) { arc(gx, Z, R, Math.PI / 2, Math.PI, 36); arc(gx, -Z, R, Math.PI, Math.PI * 1.5, 36); }
    else { arc(gx, Z, R, 0, Math.PI / 2, 36); arc(gx, -Z, R, -Math.PI / 2, 0, 36); }
    disc(gx - s * PITCH.PEN, 0, 0.1); disc(gx - s * PITCH.PEN2, 0, 0.1);
    // 제2 페널티마크 옆 5m 표시
    for (const sz of [-1, 1]) quad(gx - s * PITCH.PEN2, sz * 5, gx - s * PITCH.PEN2, sz * 5 + sz * 0.08 * 0 + sz * 0.4, 0.08);
    // 코너 아크 25cm
    for (const sz of [-1, 1]) { const a0 = s > 0 ? (sz > 0 ? Math.PI : Math.PI / 2) : (sz > 0 ? 1.5 * Math.PI : 0); arc(gx, sz * HW, 0.25, a0, a0 + Math.PI / 2, 8); }
    // 골라인 5m 표시 (코너킥 수비 거리)
    for (const sz of [-1, 1]) quad(gx, sz * (HW - 5), gx + s * 0.4, sz * (HW - 5));
    // 교체 구역 (하프라인에서 5m, 길이 5m) — 벤치 쪽 터치라인
    for (const k of [5, 10]) quad(s * k, -HW, s * k, -HW - 0.4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xbfc2bc, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.position.y = 0.005; m.receiveShadow = true; scene.add(m);
  return m;
}

// ───────── 철망 (셰이더로 마름모 와이어를 그림: 가까이선 선명, 멀리선 평균 투명도) ─────────
function meshMaterial({ color, spacing, thick, metal, rough, diamond, opacity = 1 }) {
  const mat = new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, side: THREE.DoubleSide, transparent: true, depthWrite: false });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aFence; varying vec2 vF;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = aFence;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vF;')
      .replace('#include <alphamap_fragment>', `
  float S = ${spacing.toFixed(3)}, T = ${thick.toFixed(4)};
  vec2 q = ${diamond ? 'vec2(vF.x + vF.y, vF.x - vF.y) * 0.70710678' : 'vF'};
  vec2 f = abs(fract(q / S + 0.5) - 0.5) * S;          // 가장 가까운 와이어까지 거리
  vec2 pw = max(fwidth(q), vec2(1e-5));                  // 픽셀 하나 크기 (월드)
  vec2 te = max(vec2(T), pw);
  vec2 c = (1.0 - smoothstep(te * 0.5 - pw * 0.5, te * 0.5 + pw * 0.5, f)) * (T / te);
  float cov = max(c.x, c.y);
  float avg = 2.0 * T / S - (T / S) * (T / S);
  float far = smoothstep(S * 0.35, S * 0.9, max(pw.x, pw.y));
  diffuseColor.a = mix(cov, avg, far) * ${opacity.toFixed(2)};
  if (diffuseColor.a < 0.004) discard;`);
  };
  return mat;
}
function fencePanels(segs, y0, y1, mat) {
  // segs: [x1,z1,x2,z2]. aFence = (둘레 길이, 높이)
  const pos = [], fu = [], nor = [], idx = []; let u = 0;
  for (const [x1, z1, x2, z2] of segs) {
    const L = Math.hypot(x2 - x1, z2 - z1), nx = -(z2 - z1) / L, nz = (x2 - x1) / L, b = pos.length / 3;
    pos.push(x1, y0, z1, x2, y0, z2, x2, y1, z2, x1, y1, z1); fu.push(u, y0, u + L, y0, u + L, y1, u, y1);
    for (let k = 0; k < 4; k++) nor.push(nx, 0, nz);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3); u += L;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aFence', new THREE.Float32BufferAttribute(fu, 2)); g.setIndex(idx);
  // 실제 철망 스캔 텍스처용 UV (Poly Haven 'Modular Chainlink Fence', 타일 1장 = 1.26m, 90° 회전)
  g.setAttribute('uv', new THREE.Float32BufferAttribute(fu.map((v, i) => fu[i % 2 === 0 ? i + 1 : i - 1] / 1.26), 2));
  const m = new THREE.Mesh(g, mat); m.renderOrder = 2; return m;
}

function adTexture() {
  const brands = [['AOAO STUDIO', '#0b0b0b', '#ffd400'], ['NEXUS', '#101a3a', '#5cc8ff'], ['우준은행', '#003b2e', '#ffffff'], ['MCLAW AI', '#1a0b2e', '#ff4fa3'], ['HL AIR', '#f2f2f2', '#c8102e'], ['PIXEL PLANET', '#062b4f', '#7cff6b'], ['CRAZY SUSHI', '#c8102e', '#ffffff'], ['NYX VPN', '#000000', '#00ffd0']];
  const c = document.createElement('canvas'); c.width = 2048; c.height = 96; const g = c.getContext('2d');
  const bw = c.width / brands.length;
  brands.forEach(([name, bg, fg], i) => {
    g.fillStyle = bg; g.fillRect(i * bw, 0, bw, c.height);
    g.fillStyle = fg; g.font = 'bold 46px "Arial Black", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, i * bw + bw / 2, c.height / 2 + 2);
    g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(i * bw, 0, 3, c.height);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

function buildFence(group, wireTex) {
  const segs = [[-FX, FZ, FX, FZ], [FX, FZ, FX, -FZ], [FX, -FZ, -FX, -FZ], [-FX, -FZ, -FX, FZ]];
  const BOARD = 1.0;
  // 아래 1m: 광고 킥보드, 그 위: 마름모 철망, 맨 위: 검은 그물망
  let wire;
  if (wireTex) {
    wireTex.wrapS = wireTex.wrapT = THREE.RepeatWrapping; wireTex.colorSpace = THREE.SRGBColorSpace; wireTex.anisotropy = 8;
    wire = new THREE.MeshStandardMaterial({ map: wireTex, transparent: true, depthWrite: false, alphaTest: 0.02, side: THREE.DoubleSide, metalness: 0.55, roughness: 0.42 });
  } else wire = meshMaterial({ color: 0x8d949b, spacing: 0.06, thick: 0.0042, metal: 0.75, rough: 0.42, diamond: true });
  group.add(fencePanels(segs, BOARD, FENCE_H, wire));
  const net = meshMaterial({ color: 0x0c0c0c, spacing: 0.1, thick: 0.0032, metal: 0, rough: 0.9, diamond: false, opacity: 0.9 });
  group.add(fencePanels(segs, FENCE_H, 7.5, net));
  // 킥보드 (안쪽 면에 광고)
  const at = adTexture();
  const pos = [], uv = [], nor = [], idx = []; let u = 0;
  for (const [x1, z1, x2, z2] of segs) {
    const L = Math.hypot(x2 - x1, z2 - z1), inX = -(z2 - z1) / L, inZ = (x2 - x1) / L, o = 0.06, b = pos.length / 3;
    const ax = x1 + inX * o, az = z1 + inZ * o, bx = x2 + inX * o, bz = z2 + inZ * o;
    pos.push(ax, 0, az, bx, 0, bz, bx, BOARD, bz, ax, BOARD, az); uv.push(u + L / 16, 0, u, 0, u, 1, u + L / 16, 1); u += L / 16;
    for (let k = 0; k < 4; k++) nor.push(-inX, 0, -inZ);
    idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
  }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); bg.setIndex(idx);
  const boards = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ map: at, roughness: 0.45, metalness: 0.0, side: THREE.DoubleSide }));
  boards.receiveShadow = true; group.add(boards);
  // 기둥 + 가로 파이프 (아연도금 강관)
  const steel = new THREE.MeshStandardMaterial({ color: 0x9ea4aa, metalness: 0.85, roughness: 0.38 });
  const pts = [];
  for (const [x1, z1, x2, z2] of segs) { const L = Math.hypot(x2 - x1, z2 - z1), n = Math.round(L / 2.5); for (let i = 0; i < n; i++) pts.push([x1 + (x2 - x1) * i / n, z1 + (z2 - z1) * i / n]); }
  const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.038, 0.038, 7.5, 10).translate(0, 3.75, 0), steel, pts.length);
  const mtx = new THREE.Matrix4(); pts.forEach(([x, z], i) => { mtx.makeTranslation(x, 0, z); post.setMatrixAt(i, mtx); });
  post.castShadow = true; post.receiveShadow = true; group.add(post);
  const railGeo = [];
  for (const [x1, z1, x2, z2] of segs) for (const y of [BOARD, 2.6, FENCE_H]) {
    const L = Math.hypot(x2 - x1, z2 - z1); const c = new THREE.CylinderGeometry(0.024, 0.024, L, 8); c.rotateZ(Math.PI / 2); c.rotateY(-Math.atan2(z2 - z1, x2 - x1)); c.translate((x1 + x2) / 2, y, (z1 + z2) / 2); railGeo.push(c);
  }
  const rails = new THREE.Mesh(mergeGeos(railGeo), steel); rails.castShadow = true; group.add(rails);
}
function mergeGeos(list) {
  let pos = [], nor = [], idx = [], off = 0;
  for (const g of list) { const gi = g.index.array; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (const i of gi) idx.push(i + off); off += g.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

// ───────── 바깥 바닥 (콘크리트) ─────────
function buildGround(scene) {
  const geo = new THREE.CircleGeometry(170, 64); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ color: 0x6b6d70, roughness: 0.92, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvW = (modelMatrix * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;${COMMON}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float n = vnoise(vW.xz * 0.4) * 0.5 + vnoise(vW.xz * 3.0) * 0.3 + h21(floor(vW.xz * 60.0)) * 0.2;
  diffuseColor.rgb *= 0.55 + n * 0.55;
  // 보도블럭 줄눈
  vec2 tl = abs(fract(vW.xz / 1.2) - 0.5); diffuseColor.rgb *= 1.0 - 0.25 * (1.0 - smoothstep(0.47, 0.49, max(tl.x, tl.y)));`);
  };
  const m = new THREE.Mesh(geo, mat); m.position.y = -0.02; m.receiveShadow = true; scene.add(m);
}

// ───────── 투광등 기둥 + 빛 ─────────
function glareTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.08, 'rgba(255,250,235,.85)'); r.addColorStop(0.3, 'rgba(255,240,210,.18)'); r.addColorStop(1, 'rgba(255,240,210,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  // 가로 스트릭 (렌즈 플레어 느낌)
  const s = g.createLinearGradient(0, 0, 128, 0); s.addColorStop(0, 'rgba(255,245,230,0)'); s.addColorStop(0.5, 'rgba(255,245,230,.5)'); s.addColorStop(1, 'rgba(255,245,230,0)');
  g.fillStyle = s; g.fillRect(0, 62, 128, 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function buildPoles(scene, lampGltf, q) {
  const group = new THREE.Group(); scene.add(group);
  const steel = new THREE.MeshStandardMaterial({ color: 0x7d838a, metalness: 0.8, roughness: 0.45 });
  const poleGeo = new THREE.CylinderGeometry(0.09, 0.15, POLE_H, 14).translate(0, POLE_H / 2, 0);
  const lights = [], glares = [], beams = [];
  const gTex = glareTexture();
  const lampSrc = lampGltf ? lampGltf.scene : null;
  if (lampSrc) lampSrc.traverse(o => { if (o.isMesh && /glass/i.test(o.material.name)) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(1, 0.96, 0.88); o.material.emissiveIntensity = 14; o.material.toneMapped = true; } });
  // 그림자 낼 기둥: 대각선으로 퍼지게
  const shadowOrder = [0, 5, 2, 3, 1, 4];
  POLES.forEach((P, i) => {
    const pole = new THREE.Mesh(poleGeo, steel); pole.position.set(P.x, 0, P.z); pole.castShadow = true; group.add(pole);
    const aim = new THREE.Vector3(P.aim[0], 0, P.aim[1]);
    const head = new THREE.Group(); head.position.set(P.x, POLE_H, P.z); group.add(head);
    const hd = new THREE.Vector3(aim.x - P.x, 0, aim.z - P.z).normalize(), perp = new THREE.Vector3(-hd.z, 0, hd.x);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.08), steel); bar.rotation.y = Math.atan2(-perp.z, perp.x); head.add(bar);
    const dir = aim.clone().sub(head.position).normalize();
    for (const k of [-0.8, 0, 0.8]) {
      const lp = perp.clone().multiplyScalar(k).addScaledVector(hd, 0.2).add(new THREE.Vector3(0, -0.12, 0));
      let lamp;
      if (lampSrc) { lamp = lampSrc.clone(true); lamp.scale.setScalar(3.4); }
      else { lamp = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.12), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff4e0, emissiveIntensity: 6 })); }
      lamp.position.copy(lp); head.add(lamp);
      // 램프 앞면(+z)이 aim 쪽을 보게 기울이기
      head.updateMatrixWorld(true);
      const wp = lamp.getWorldPosition(new THREE.Vector3());
      lamp.lookAt(wp.clone().add(dir));
      lamp.traverse(o => { if (o.isMesh) { o.castShadow = false; } });
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: gTex, color: 0xfff1dc, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      sp.position.copy(wp).addScaledVector(dir, 0.35); sp.scale.setScalar(2.6); sp.renderOrder = 5; group.add(sp);
      glares.push({ sp, dir: dir.clone(), pos: sp.position.clone() });
    }
    // 실제 빛: 기둥 하나당 스포트라이트 1개 (램프 3개 합친 것)
    const L = new THREE.SpotLight(0xfff2de, 1, 0, 0.92, 0.75, 2);
    L.position.copy(head.position).addScaledVector(dir, 0.4); L.target.position.copy(aim);
    L.shadow.mapSize.set(q.shadowMap || 1024, q.shadowMap || 1024);
    L.shadow.camera.near = 3; L.shadow.camera.far = 45; L.shadow.bias = -0.00025; L.shadow.normalBias = 0.025; L.shadow.radius = 3;
    scene.add(L, L.target); lights.push({ L, pos: L.position.clone(), real: false, order: shadowOrder.indexOf(i) });
    // 안개 속 빛줄기 (고품질)
    {
      const len = head.position.distanceTo(aim) * 0.85;
      const cone = new THREE.ConeGeometry(len * Math.tan(0.62), len, 32, 1, true); cone.translate(0, -len / 2, 0);
      const bm = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
        uniforms: { uLen: { value: len }, uI: { value: 0.0045 } },
        vertexShader: 'varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY = -position.y; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform float uLen; uniform float uI; varying float vY; varying vec3 vN; varying vec3 vV; void main(){ float t = clamp(vY / uLen, 0.0, 1.0); float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.5); gl_FragColor = vec4(vec3(1.0, 0.95, 0.86) * uI * (1.0 - t) * (1.0 - t) * edge, 1.0); }',
      });
      const beam = new THREE.Mesh(cone, bm); beam.position.copy(L.position);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir); beam.renderOrder = 4; group.add(beam); beams.push(beam);
    }
  });
  return { group, lights, glares, beams };
}

// ───────── 여러 조명에서 생기는 부드러운 그림자 (실제 그림자 안 쓰는 조명들 몫) + 발밑 접촉 그림자 ─────────
function buildDecals(scene, maxActors, nLights) {
  const per = nLights + 1, count = maxActors * per;
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  const ig = new THREE.InstancedBufferGeometry().copy(geo); ig.instanceCount = count;
  const a = new Float32Array(count * 4), o = new Float32Array(count * 2);
  ig.setAttribute('aT', new THREE.InstancedBufferAttribute(a, 4)); // x, z, rot, len
  ig.setAttribute('aO', new THREE.InstancedBufferAttribute(o, 2)); // opacity, width
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 aT; attribute vec2 aO; varying vec2 vUv; varying float vA; varying float vK;
void main(){ vUv = uv; vA = aO.x; vK = aT.w;
  vec3 p = position; p.x *= aO.y; p.z *= aT.w;
  float c = cos(aT.z), s = sin(aT.z); vec3 r = vec3(p.x * c + p.z * s, 0.0, -p.x * s + p.z * c);
  gl_Position = projectionMatrix * viewMatrix * vec4(r + vec3(aT.x, 0.014, aT.y), 1.0); }`,
    fragmentShader: `varying vec2 vUv; varying float vA; varying float vK;
void main(){ vec2 d = vUv * 2.0 - 1.0;
  float l = length(vec2(d.x, d.y * 1.0));
  float a = (1.0 - smoothstep(0.35, 1.0, l));
  // 발쪽(시작)은 진하고 끝으로 갈수록 흐려짐
  a *= mix(1.0, smoothstep(-1.0, 0.6, -d.y * 0.9 + 0.1), step(1.2, vK));
  if (vA * a < 0.004) discard;
  gl_FragColor = vec4(0.0, 0.0, 0.0, vA * a); }`,
  });
  const mesh = new THREE.Mesh(ig, mat); mesh.frustumCulled = false; mesh.renderOrder = 1; scene.add(mesh);
  return { mesh, a, o, ig, per, maxActors };
}

// ───────── 전체 조립 ─────────
export function buildFutsal(scene, assets, renderer, q) {
  buildGround(scene);
  const turf = buildTurf(scene, assets.tex, renderer);
  buildLines(scene);
  const fenceGroup = new THREE.Group(); scene.add(fenceGroup); buildFence(fenceGroup, assets.wire);
  const poles = buildPoles(scene, assets.lamp, q);
  // 벤치 (교체 구역 쪽)
  if (assets.bench) {
    const src = assets.bench.scene; src.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    for (const x of [-9, -7.6, 7.6, 9]) { const b = src.clone(true); b.scale.setScalar(1.15); b.position.set(x, 0, -FZ + 0.65); b.rotation.y = 0; scene.add(b); }
  }
  // 타임키퍼 테이블
  { const t = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.75, 0.7).translate(0, 0.375, 0), new THREE.MeshStandardMaterial({ color: 0x1c2a44, roughness: 0.6 })); t.position.set(0, 0, -FZ + 0.9); t.castShadow = true; t.receiveShadow = true; scene.add(t); }
  // 전광판: 반대편 펜스 위
  const boardCanvas = document.createElement('canvas'); boardCanvas.width = 512; boardCanvas.height = 256;
  const boardTex = new THREE.CanvasTexture(boardCanvas); boardTex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.9, 0.18), new THREE.MeshStandardMaterial({ color: 0x111316, metalness: 0.5, roughness: 0.5 }));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.7), new THREE.MeshBasicMaterial({ map: boardTex, toneMapped: false }));
  scr.material.color.setScalar(1.6); scr.position.z = -0.1; scr.rotation.y = Math.PI;
  board.add(frame, scr); board.position.set(0, FENCE_H + 1.5, FZ + 0.1); scene.add(board);
  for (const sx of [-1.2, 1.2]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, FENCE_H + 1.5, 8).translate(0, (FENCE_H + 1.5) / 2, 0), new THREE.MeshStandardMaterial({ color: 0x555a60, metalness: 0.7, roughness: 0.5 })); leg.position.set(sx, 0, FZ + 0.25); scene.add(leg); }
  const decals = buildDecals(scene, 16, POLES.length);
  const _v = new THREE.Vector3();
  return {
    turf, poles, decals,
    setShadowCount(n) { for (const l of poles.lights) { l.real = l.order < n; l.L.castShadow = l.real; } },
    setBeams(on) { for (const b of poles.beams) b.visible = !!on; }, screens: [{ tex: boardTex, ctx: boardCanvas.getContext('2d'), canvas: boardCanvas }],
    // actors: [{x, z, on}]
    updateShadows(actors) {
      const { a, o, ig, per } = decals; let n = 0;
      const lights = poles.lights;
      for (const ac of actors) {
        if (n + per > decals.maxActors * per) break;
        if (!ac.on) continue;
        // 접촉 그림자
        a[n * 4] = ac.x; a[n * 4 + 1] = ac.z; a[n * 4 + 2] = 0; a[n * 4 + 3] = 0.85 * (ac.s || 1); o[n * 2] = 0.42; o[n * 2 + 1] = 0.85 * (ac.s || 1); n++;
        for (const l of lights) {
          if (l.real) continue;
          const dx = ac.x - l.pos.x, dz = ac.z - l.pos.z, dh = Math.hypot(dx, dz), h = l.pos.y;
          const len = Math.min(7, 1.75 * dh / (h - 1.75)) * (ac.s || 1);
          const nx = dx / dh, nz = dz / dh;
          const d2 = dh * dh + h * h;
          a[n * 4] = ac.x + nx * (len * 0.5 + 0.05); a[n * 4 + 1] = ac.z + nz * (len * 0.5 + 0.05); a[n * 4 + 2] = Math.atan2(nx, nz); a[n * 4 + 3] = len + 0.25;
          o[n * 2] = Math.min(0.34, 70 / d2) * (ac.s ? 0.6 : 1); o[n * 2 + 1] = 0.5 * (ac.s || 1); n++;
        }
      }
      ig.instanceCount = n;
      ig.attributes.aT.needsUpdate = true; ig.attributes.aO.needsUpdate = true;
    },
    // 램프 눈부심: 램프 정면을 볼수록 강하게
    updateGlare(cam) {
      for (const g of poles.glares) {
        _v.copy(cam.position).sub(g.pos); const d = _v.length(); _v.multiplyScalar(1 / d);
        const f = Math.max(0, _v.dot(g.dir));
        g.sp.material.opacity = 0.04 + 0.9 * Math.pow(f, 4);
        g.sp.scale.setScalar(0.7 + 2.4 * Math.pow(f, 4));
      }
    },
  };
}

import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { Sim, PITCH, BALL_R, applySnapshot, stepHumanMove, contactReach, assistReach, predictKick, SMALL, FIELD_ORDER, FORMS, FORM_POS } from './sim.js';
import { buildPitch, buildGrassBlades, setupStadium, buildGoal, buildBall, buildLedBoards, ledMaterial, buildTurfDamage, bakeStadiumShadow, buildFloodlights } from './world.js';
import { loadCharacterAssets, createCharacter, updateCharacter, setFirstPerson, setLOD, fpCam, fpRad, kitTime } from './characters.js';
import { Audio } from './audio.js';
import { myLogoSmall, dispClub, dispCode } from './career.js';
import { badClub } from './filter.js';
import { career, crestSVG, cardHTML, loadLogo, SHEET_TIERS, ovrOf, STAT_KEYS, STAT_LABEL, STAT_KO, MAX_LV, LV_BONUS, SLOT_POS, ME_SLOT, OPP_CLUBS, DIFF_NAMES, oppSquad, oppLogo, myLogo, tierOf } from './career.js';
import { initHub } from './hub.js';
import * as UT from './ut.js';

{
const $ = (id) => document.getElementById(id);
const QUALITY = {
  low: { pr: 1, shadows: false, crowd: 0.45, blades: 14000, bloom: true, aa: true, samples: 2, halfBloom: true },
  medium: { pr: 1, shadows: true, crowd: 0.6, blades: 40000, bloom: true, aa: true, samples: 2, shadowMap: 2048, grain: true, halfBloom: true, ao: true, aoSamples: 8, softShadow: true },
  ultra: { pr: window.devicePixelRatio || 1, shadows: true, crowd: 1, blades: 110000, bloom: true, aa: true, samples: 4, shadowMap: 4096, grain: true, fixed: true, ao: false, softShadow: true, halfBloom: true },
  high: { pr: Math.min(1.25, window.devicePixelRatio || 1), shadows: true, crowd: 1, blades: 60000, bloom: true, aa: true, shadowMap: 2048, grain: true, ao: true, softShadow: true, halfBloom: true },
};
const gpuName = (() => { try { const g = document.createElement('canvas').getContext('webgl2'); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; } catch { return ''; } })();
const MOBILE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const weakGPU = MOBILE || /Intel|UHD|Iris|Basic Render|SwiftShader|llvmpipe|Mali|Adreno/i.test(gpuName);
const settings = { team: 0, quality: weakGPU ? 'low' : 'medium', fpsCap: 30, half: 240, name: '김선수', time: 'day' };
try { const saved = JSON.parse(localStorage.getItem('stadium-fps') || '{}'); if (saved.v === 7 || saved.v === 8) { const dq = settings.quality; Object.assign(settings, saved); if (saved.v === 7) settings.quality = dq; } } catch {}
if (weakGPU && !settings.picked) settings.quality = 'low';
else if (!weakGPU && !settings.picked && settings.quality === 'medium' && !settings.hiDefault) { settings.quality = 'high'; settings.hiDefault = 1; }
if (!settings.name || settings.name === '앙까라') settings.name = '김선수';
settings.v = 8;
const saveSettings = () => { try { localStorage.setItem('stadium-fps', JSON.stringify(settings)); } catch {} };

const canvas = $('c');
const fitGPU = (qq) => weakGPU ? Object.assign({}, qq, MOBILE ? { crowd: Math.min(qq.crowd, 0.35), grain: false } : {}, { pr: Math.min(qq.pr, MOBILE && Math.min(screen.width, screen.height) < 600 ? 0.8 : 1), aa: false, samples: 0, smaa: true, ao: false, shadowMap: Math.min(qq.shadowMap || 1024, 1024), softShadow: false, blades: Math.min(qq.blades, MOBILE ? 5000 : 14000), fixed: false }) : qq;
let q = fitGPU(QUALITY[settings.quality] || QUALITY.medium);
if (settings.safe && settings.quality === 'low') q = Object.assign({}, q, { shadows: false, blades: 6000, samples: 0, aa: false });
const NIGHT = settings.time === 'night';
const outPR = weakGPU ? 1 : (window.devicePixelRatio || 1);
const startPR = (qq) => qq.pr;
let dynPR = startPR(q), perfAcc = 0, perfN = 0, lowFps = 0, goodFps = 0;
function gpuScreen(title, body) {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;background:#05070a;color:#fff;z-index:99;font:500 16px/1.6 "Noto Sans KR",sans-serif;text-align:center;padding:24px';
  d.innerHTML = `<div style="max-width:560px"><div style="font:800 26px sans-serif;margin-bottom:14px">${title}</div><div style="color:#b8c2d0">${body}</div><button style="margin-top:22px;padding:12px 30px;border:0;border-radius:6px;background:#00e676;color:#04140a;font:800 16px sans-serif;cursor:pointer">다시 시도</button></div>`;
  d.querySelector('button').addEventListener('click', () => location.reload());
  document.body.appendChild(d);
}
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: q.aa, powerPreference: 'high-performance' }); }
catch (err) {
  settings.quality = 'low'; settings.safe = true; saveSettings();
  gpuScreen('3D 그래픽을 켤 수 없어요', '그래픽카드가 한 번 멈춘 뒤 크롬이 이 사이트의 3D를 잠시 막아 둔 상태예요.<br><br><b>① 크롬 창을 전부 닫고 다시 열기</b> (주소창에 <code>chrome://restart</code> 입력해도 됨)<br><b>② 그래도 안 되면</b> 설정 → 시스템 → <b>그래픽 가속 사용</b> 켜기<br><br>다시 열면 가벼운 화질로 시작해요.');
  throw err;
}
renderer.setPixelRatio(outPR);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = q.shadows; renderer.shadowMap.type = THREE.PCFShadowMap;
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  const order = ['ultra', 'high', 'medium', 'low']; const i = Math.max(0, order.indexOf(settings.quality));
  settings.quality = order[Math.min(3, i + 1)]; if (settings.quality === 'low') settings.safe = true; settings.fpsCap = 30; saveSettings();
  gpuScreen('그래픽카드가 잠깐 멈췄어요', `화질을 <b>${{ high: '높음', medium: '보통', low: '낮음' }[settings.quality]}</b>(으)로 낮췄어요. 아래 버튼을 눌러 다시 시작하세요.`);
}, { once: true });
const scene = new THREE.Scene();
scene.fog = NIGHT ? new THREE.Fog(0x0d2a2c, 60, 420) : new THREE.Fog(0xb4c2d0, 110, 620);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.06, 1200);
camera.rotation.order = 'YXZ';

const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x3a4a2a, 0.7); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe6c8, 3.2); const sunDir = new THREE.Vector3(-0.7, 0.5, 0.4).normalize(); scene.add(sun); scene.add(sun.target);
sun.castShadow = q.shadows; sun.shadow.mapSize.set(q.shadowMap || 1024, q.shadowMap || 1024); sun.shadow.radius = 2;
Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 1, far: 420 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
const fill = new THREE.DirectionalLight(0xdfe8ff, 0.6); fill.position.set(40, 55, -30); scene.add(fill);
const fill2 = new THREE.DirectionalLight(0xffffff, 0.3); fill2.position.set(10, 40, -60); scene.add(fill2);

const lb = $('lb'), ringFg = $('ringFg'), ringPct = $('ringPct'); let loaded = 0;
const setLoad = (v) => { loaded = Math.max(loaded, v); lb.style.width = (loaded * 100).toFixed(0) + '%'; if (ringFg) ringFg.style.strokeDashoffset = (201.06 * (1 - loaded)).toFixed(2); if (ringPct) ringPct.textContent = Math.round(loaded * 100) + '%'; };
const texLoader = new THREE.TextureLoader();
const loadTex = (u) => new Promise((res) => texLoader.load(u, res, undefined, () => res(new THREE.Texture())));
const [gCol, gNrm, gRgh] = await Promise.all([loadTex('assets/grass_col.jpg'), loadTex('assets/grass_nrm.jpg'), loadTex('assets/grass_rgh.jpg')]);
let bakeInfo = null; try { const r = await fetch('assets/stadium_bake.json'); if (r.ok) bakeInfo = await r.json(); } catch {}
let pitchLM = null;
if (NIGHT) { pitchLM = new THREE.DataTexture(new Uint8Array([232, 236, 245, 255]), 1, 1); pitchLM.needsUpdate = true; }
else { const t = await loadTex('assets/pitch_light.png'); if (t.image && t.image.width) { pitchLM = t; pitchLM.colorSpace = THREE.LinearSRGBColorSpace; pitchLM.flipY = false; pitchLM.needsUpdate = true; } }
setLoad(0.12);
try {
  const hdr = await new RGBELoader().loadAsync(NIGHT ? 'assets/city_night.hdr' : 'assets/sky_day.hdr');
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  if (NIGHT) { sunDir.set(0.18, 1, 0.12).normalize(); sun.intensity = 3.2; sun.color.set(0xe8fff6); }
  else if (bakeInfo && bakeInfo.sun) sunDir.set(...bakeInfo.sun).normalize();
  if (NIGHT) {}
  else if (bakeInfo && bakeInfo.sunI) { sun.intensity = bakeInfo.sunI * 0.9; sun.color.setRGB(...bakeInfo.sunColor); }
  else { const im = hdr.image, d = im.data, W = im.width, H = im.height; let best = -1, bi = 0;
    const f = d instanceof Uint16Array ? THREE.DataUtils.fromHalfFloat : (v) => v;
    for (let i = 0; i < W * H; i += 3) { const l = f(d[i * 4]) + f(d[i * 4 + 1]) + f(d[i * 4 + 2]); if (l > best) { best = l; bi = i; } }
    const u = (bi % W) / W, v = Math.floor(bi / W) / H; const phi = (u - 0.5) * Math.PI * 2, th = (0.5 - v) * Math.PI;
    sunDir.set(-Math.cos(th) * Math.cos(phi), Math.max(0.35, Math.sin(th)), -Math.cos(th) * Math.sin(phi)).normalize(); }
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(hdr).texture; pm.dispose();
  { const d = hdr.image.data, half = d instanceof Uint16Array, tf = THREE.DataUtils.toHalfFloat, ff = THREE.DataUtils.fromHalfFloat;
    for (let i = 0; i < d.length; i += 4) { const r = half ? ff(d[i]) : d[i], g = half ? ff(d[i + 1]) : d[i + 1], b = half ? ff(d[i + 2]) : d[i + 2]; const m = Math.max(r, g, b);
      if (m > 12) { const k = (12 + Math.log(m - 11)) / m; if (half) { d[i] = tf(r * k); d[i + 1] = tf(g * k); d[i + 2] = tf(b * k); } else { d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; } } }
    hdr.needsUpdate = true; }
  scene.background = hdr; scene.backgroundIntensity = 1.0; scene.backgroundRotation.y = Math.PI; scene.environmentRotation.y = Math.PI;
  scene.environmentIntensity = NIGHT ? 0.22 : 0.45;
  if (NIGHT) {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 1024); gr.addColorStop(0, '#000305'); gr.addColorStop(0.36, '#03111a'); gr.addColorStop(0.5, '#0e3a3c'); gr.addColorStop(0.56, '#08191c'); gr.addColorStop(1, '#030708');
    g.fillStyle = gr; g.fillRect(0, 0, 2048, 1024);
    for (let i = 0; i < 1400; i++) { const y = Math.pow(Math.random(), 1.6) * 470, a = Math.random() * 0.7 * (1 - y / 520); g.fillStyle = `rgba(220,230,255,${a})`; const r = Math.random() < 0.04 ? 1.4 : 0.7; g.fillRect(Math.random() * 2048, y, r, r); }
    const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
    scene.background = t; scene.backgroundIntensity = 1.0;
  }
} catch (e) { console.warn('hdr', e); }
setLoad(0.2);
const draco = new DRACOLoader(); draco.setDecoderPath('vendor/addons/libs/draco/gltf/');
const gltfLoader = new GLTFLoader(); gltfLoader.setDRACOLoader(draco);
const loadGLB = (u, from, to) => new Promise((res, rej) => gltfLoader.load(u, res, (e) => { if (e.total) setLoad(from + (to - from) * e.loaded / e.total); }, rej));
const stadiumGltf = await loadGLB('assets/stadium4.glb', 0.2, 0.45);
const goalGltf = null;
let ballGltf = null; try { ballGltf = await loadGLB('assets/ball.glb', 0.45, 0.5); } catch (e) { console.warn('ball', e); }
await loadCharacterAssets((e) => { if (e.total) setLoad(0.5 + 0.4 * e.loaded / e.total); });
setLoad(0.9);

const turfDmg = buildTurfDamage(scene);
buildPitch(scene, { col: gCol, nrm: gNrm, rgh: gRgh, lm: pitchLM, dmg: turfDmg.tex }, renderer, q);
let lmData = null;
if (pitchLM && pitchLM.image) { try { const cv = document.createElement('canvas'); cv.width = pitchLM.image.width; cv.height = pitchLM.image.height; const g = cv.getContext('2d'); g.drawImage(pitchLM.image, 0, 0); lmData = { w: cv.width, h: cv.height, d: g.getImageData(0, 0, cv.width, cv.height).data }; } catch {} }
function shadeAt(x, z) {
  if (!lmData) return 1;
  const u = Math.min(lmData.w - 1, Math.max(0, Math.round((x + 64) / 128 * (lmData.w - 1)))), v = Math.min(lmData.h - 1, Math.max(0, Math.round((z + 44) / 88 * (lmData.h - 1))));
  const i = (v * lmData.w + u) * 4; const l = (lmData.d[i] * 0.3 + lmData.d[i + 1] * 0.59 + lmData.d[i + 2] * 0.11) / 255;
  return 0.42 + 0.58 * Math.min(1, l * 1.05);
}
const grassActors = [];
let blades = buildGrassBlades(scene, q.blades, pitchLM, turfDmg.tex);
const stadium = setupStadium(scene, stadiumGltf, q, Object.assign({}, bakeInfo, { bakeK: ((bakeInfo && bakeInfo.bakeK) || 1.7) * 0.88, crowd: false, night: NIGHT }));
const flood = NIGHT ? buildFloodlights(scene) : null;
if (!NIGHT) try { bakeStadiumShadow(renderer, stadium, sunDir, renderer.capabilities.maxTextureSize >= 8192 && !weakGPU ? 8192 : 4096); } catch (e) { console.warn('stadium shadow', e); }
stadium.group.traverse(o => { if (!o.isMesh) return; o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
  if (bb.max.y < 3.2 && bb.min.y < 0.5 && Math.abs(bb.max.x) > 50 && Math.abs(bb.max.x) < 57 && Math.max(Math.abs(bb.min.z), Math.abs(bb.max.z)) < 4.5) o.visible = false; });
stadium.goals = [buildGoal(scene, -1, goalGltf), buildGoal(scene, 1, goalGltf)];
const ballObj = buildBall(scene);
const trail = (() => {
  const N = 30, pos = new Float32Array(N * 3), al = new Float32Array(N), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aA', new THREE.BufferAttribute(al, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uH: { value: 800 } },
    vertexShader: 'attribute float aA; varying float vA; uniform float uH; void main(){ vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = max(1.0, 0.2 * (0.35 + 0.65 * aA) * projectionMatrix[1][1] * uH * 0.5 / max(0.1, -mv.z)); }',
    fragmentShader: 'varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard; gl_FragColor = vec4(vec3(1.0, 1.0, 0.96), vA * 0.28 * (1.0 - r)); }' });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);
  const hist = [];
  return { update(x, y, z, sp) {
    const k = Math.min(1, Math.max(0, (sp - 15) / 12));
    const last = hist[0];
    if (k > 0) { if (last) { const n = 3; for (let i = 1; i <= n; i++) { const t = i / n; hist.unshift([last[0] + (x - last[0]) * t, last[1] + (y - last[1]) * t, last[2] + (z - last[2]) * t, k]); } } else hist.unshift([x, y, z, k]); }
    else if (hist.length) hist.pop();
    while (hist.length > N) hist.pop();
    for (let i = 0; i < N; i++) { const h = hist[i]; if (h) { pos[i * 3] = h[0]; pos[i * 3 + 1] = h[1]; pos[i * 3 + 2] = h[2]; al[i] = h[3] * (1 - i / N); } else al[i] = 0; }
    g.attributes.position.needsUpdate = true; g.attributes.aA.needsUpdate = true; m.uniforms.uH.value = renderer.domElement.height;
  }, clear() { hist.length = 0; } };
})();
const blobs = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,0.55)'); r.addColorStop(0.5, 'rgba(0,0,0,0.3)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), 28);
  m.frustumCulled = false; m.renderOrder = 1; scene.add(m); return m;
})();
const _bm = new THREE.Matrix4();
const dshadows = (() => {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
  const lg = g.createLinearGradient(0, 0, 0, 128); lg.addColorStop(0, 'rgba(0,0,0,0.5)'); lg.addColorStop(0.75, 'rgba(0,0,0,0.32)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = lg; g.beginPath(); g.ellipse(32, 64, 26, 62, 0, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateX(-Math.PI / 2);
  const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, opacity: NIGHT ? 0.42 : 1 }), 26 * 4);
  m.frustumCulled = false; m.renderOrder = 1; scene.add(m); return m;
})();
const _q = new THREE.Quaternion(), _sc = new THREE.Vector3(), _ps = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
if (ballGltf) {
  const g = ballGltf.scene; const box = new THREE.Box3().setFromObject(g); const size = box.getSize(new THREE.Vector3()); const c = box.getCenter(new THREE.Vector3());
  const s = (BALL_R * 2) / Math.max(size.x, size.y, size.z);
  g.position.sub(c).multiplyScalar(s); g.scale.setScalar(s);
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; if (o.material.map) o.material.map.anisotropy = 8; if (!/FootBall/i.test(o.name) && !/FootBall/i.test(o.material.name)) o.visible = false; } });
  ballObj.mesh.material.visible = false; ballObj.mesh.castShadow = false; ballObj.mesh.add(g); ballObj.shadow.visible = false;
}
const boardCanvas = document.createElement('canvas'); boardCanvas.width = 512; boardCanvas.height = 256;
const boardTex = new THREE.CanvasTexture(boardCanvas); boardTex.colorSpace = THREE.SRGBColorSpace; boardTex.flipY = false;
if (stadium.board) { const m = stadium.board.material; m.map = null; m.emissiveMap = null; m.emissive = new THREE.Color(0); m.color = new THREE.Color(0x060708); m.roughness = 0.35; m.needsUpdate = true; }
stadium.screens = [];
stadium.group.traverse(o => { if (o.isMesh && o.material && (o.material.emissiveMap || /^auto_397|^Color_B01/.test(o.material.name || ''))) { const m = o.material = o.material.clone(); m.map = null; m.emissiveMap = null; m.emissive = new THREE.Color(0); m.color = new THREE.Color(0x060708); m.vertexColors = false; m.onBeforeCompile = () => {}; m.customProgramCacheKey = () => 'offscreen'; m.roughness = 0.3; m.needsUpdate = true; } });
{
  const _v = new THREE.Vector3(), work = [];
  stadium.group.updateMatrixWorld(true);
  stadium.group.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && o.geometry.index && o.geometry.index.count > 60000 && !Array.isArray(o.material)) work.push(o); });
  for (const o of work) {
    const g = o.geometry, idx = g.index.array, pos = g.attributes.position, SEC = 8, buckets = Array.from({ length: SEC }, () => []);
    for (let t = 0; t < idx.length; t += 3) {
      let cx = 0, cz = 0;
      for (let k = 0; k < 3; k++) { _v.fromBufferAttribute(pos, idx[t + k]).applyMatrix4(o.matrixWorld); cx += _v.x; cz += _v.z; }
      const a = Math.atan2(cz, cx), b = Math.min(SEC - 1, Math.floor((a + Math.PI) / (2 * Math.PI) * SEC));
      buckets[b].push(idx[t], idx[t + 1], idx[t + 2]);
    }
    const parent = o.parent;
    buckets.forEach((list, i) => {
      if (!list.length) return;
      const ng = new THREE.BufferGeometry();
      for (const [n, at] of Object.entries(g.attributes)) ng.setAttribute(n, at);
      ng.setIndex(new THREE.BufferAttribute(idx.length > 65535 && idx instanceof Uint32Array ? new Uint32Array(list) : new (idx.constructor)(list), 1));
      const bb = new THREE.Box3(); for (let j = 0; j < list.length; j++) bb.expandByPoint(_v.fromBufferAttribute(pos, list[j]));
      ng.boundingBox = bb; ng.boundingSphere = bb.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(ng, o.material); m.name = o.name + '_part' + i;
      m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale);
      m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.renderOrder = o.renderOrder; m.layers.mask = o.layers.mask; m.visible = o.visible;
      parent.add(m);
    });
    parent.remove(o);
  }
}
const tvCam = new THREE.PerspectiveCamera(24, 16 / 9, 1, 900);
const tvRT = new THREE.WebGLRenderTarget(640, 360, { type: THREE.HalfFloatType });
const tvLook = new THREE.Vector3();
let tvN = 0;
function renderTV() {
  if (++tvN % 3 !== 0) return;
  const b = smooth.ball; tvLook.lerp(_tvT.set(b.x * 0.92, 0.5, b.z * 0.6), tvN < 4 ? 1 : 0.35);
  tvCam.position.set(tvLook.x * 0.85, 15, -PITCH.HW - 15); tvCam.lookAt(tvLook);
  const bv = blades && blades.mesh.visible; if (bv) blades.mesh.visible = false;
  const sa = renderer.shadowMap.autoUpdate, sn = renderer.shadowMap.needsUpdate; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false;
  const prevT = renderer.getRenderTarget(); renderer.setRenderTarget(tvRT); renderer.render(scene, tvCam); renderer.setRenderTarget(prevT);
  renderer.shadowMap.autoUpdate = sa; renderer.shadowMap.needsUpdate = sn;
  if (bv) blades.mesh.visible = true;
}
const _tvT = new THREE.Vector3(), _shF = new THREE.Vector3();
const ledBoards = { update() {} };

let sim = new Sim({ halfSeconds: settings.half });
const chars = sim.players.map(p => {
  const kit = p.role === 'GK' ? (p.team === 0 ? 'gk0' : 'gk1') : (p.team === 0 ? 'home' : 'away');
  const ch = createCharacter({ kit, num: p.num, name: p.name, role: p.role });
  scene.add(ch.root); return ch;
});
const refCh = createCharacter({ kit: 'ref', prop: 'card' }); scene.add(refCh.root);
const lineChs = [createCharacter({ kit: 'ref', prop: 'flag' }), createCharacter({ kit: 'ref', prop: 'flag' })]; lineChs.forEach(c => scene.add(c.root));
camera.position.set(0, 20, -60); camera.lookAt(0, 0, 0);
if (weakGPU) {
  const seen = new Set(), MAX = 1024;
  scene.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of ms) for (const k in m) { const t = m[k]; if (!t || !t.isTexture || seen.has(t) || t.isDataTexture || t.isRenderTargetTexture) continue; seen.add(t);
      const im = t.image, w = im && (im.width || im.videoWidth), h = im && (im.height || im.videoHeight); if (!w || !h || Math.max(w, h) <= MAX) continue;
      try { const k2 = MAX / Math.max(w, h), c = document.createElement('canvas'); c.width = Math.round(w * k2); c.height = Math.round(h * k2);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); if (im.close) im.close(); t.image = c; t.needsUpdate = true; } catch (e) {} } });
}
try { await renderer.compileAsync(scene, camera); } catch (e) { console.warn(e); }
setLoad(1);
const hideLoad = () => { const l = $('load'); if (l.style.display !== 'none') l.style.display = 'none'; };
setTimeout(hideLoad, 20000);

let composer = null;
function setupComposer() {
  composer = null;
  if (!q.bloom) return;
  const big4k = innerWidth * innerHeight * dynPR * dynPR > 5e6;
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: q.aa && !big4k ? (q.samples || 4) : 0 });
  composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(dynPR); composer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(outPR);
  composer.addPass(new RenderPass(scene, camera));
  if (q.ao && !big4k) {
    const ao = new GTAOPass(scene, camera, innerWidth * dynPR, innerHeight * dynPR);
    ao.output = GTAOPass.OUTPUT.Default; ao.blendIntensity = 0.55;
    ao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 2.0, thickness: 0.8, scale: 1.0, samples: q.aoSamples || 12, distanceFallOff: 1.0, screenSpaceRadius: false });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 8 });
    const aoSet = ao.setSize.bind(ao); ao.setSize = (w, h) => aoSet(Math.max(1, Math.round(w * 0.5)), Math.max(1, Math.round(h * 0.5)));
    ao.setSize(innerWidth * dynPR, innerHeight * dynPR);
    const aoRender = ao.render.bind(ao);
    ao.render = (...a) => { const bv = blades && blades.mesh.visible, sv = stadium.group.visible; if (bv) blades.mesh.visible = false; stadium.group.visible = false; aoRender(...a); stadium.group.visible = sv; if (bv) blades.mesh.visible = true; };
    composer.addPass(ao);
  }
  composer.addPass(sanitizePass);
  { const bl = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), NIGHT ? 0.85 : 0.42, NIGHT ? 0.75 : 0.65, NIGHT ? 0.95 : 1.05);
    if (q.halfBloom) { const bs = bl.setSize.bind(bl); bl.setSize = (w, h) => bs(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2))); }
    composer.addPass(bl); }
  composer.addPass(new OutputPass());
  grainPass.uniforms.uGrain.value = q.grain ? 1 : 0; composer.addPass(grainPass); applyRes();
  if (q.smaa) composer.addPass(new SMAAPass(innerWidth * dynPR, innerHeight * dynPR));
}
const BODY_SEG = [['Hips', 'Neck', 0.15], ['Neck', 'Head', 0.11], ['Spine2', 'LeftArm', 0.08], ['Spine2', 'RightArm', 0.08], ['LeftUpLeg', 'LeftLeg', 0.085], ['LeftLeg', 'LeftFoot', 0.062], ['LeftFoot', 'LeftToeBase', 0.05], ['RightUpLeg', 'RightLeg', 0.085], ['RightLeg', 'RightFoot', 0.062], ['RightFoot', 'RightToeBase', 0.05]];
const _sa = new THREE.Vector3(), _sb = new THREE.Vector3();
function pushBallOut(s) {
  if (s.y > 2.4) return;
  for (let it = 0; it < 2; it++) for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]; if (!ch || !ch.root.visible) continue; const rp = ch.root.position;
    if (Math.abs(rp.x - s.x) > 1.7 || Math.abs(rp.z - s.z) > 1.7) continue;
    const B = ch.bones;
    for (const [na, nb, r] of BODY_SEG) {
      const A = B[na], C = B[nb]; if (!A || !C) continue; A.getWorldPosition(_sa); C.getWorldPosition(_sb);
      const ex = _sb.x - _sa.x, ey = _sb.y - _sa.y, ez = _sb.z - _sa.z, L = ex * ex + ey * ey + ez * ez || 1;
      let t = ((s.x - _sa.x) * ex + (s.y - _sa.y) * ey + (s.z - _sa.z) * ez) / L; t = t < 0 ? 0 : t > 1 ? 1 : t;
      let dx = s.x - (_sa.x + ex * t), dy = s.y - (_sa.y + ey * t), dz = s.z - (_sa.z + ez * t); const d = Math.hypot(dx, dy, dz), need = r + BALL_R;
      if (d >= need) continue;
      if (d < 1e-4) { const yw = smooth.players[i] ? smooth.players[i].yaw : 0; dx = Math.sin(yw); dy = 0; dz = Math.cos(yw); } else { dx /= d; dy /= d; dz /= d; }
      const k = need - Math.min(d, need); s.x += dx * k; s.y = Math.max(BALL_R, s.y + dy * k); s.z += dz * k;
    }
  }
}
function applyRes() {
  if (composer) { renderer.setPixelRatio(outPR); composer.setPixelRatio(dynPR); composer.setSize(innerWidth, innerHeight); }
  else renderer.setPixelRatio(dynPR);
  const w = Math.max(1, Math.floor(innerWidth * dynPR)), h = Math.max(1, Math.floor(innerHeight * dynPR));
  grainPass.uniforms.uTexel.value.set(1 / w, 1 / h); grainPass.uniforms.uSrc.value.set(w, h);
  grainPass.uniforms.uUp.value = Math.min(1, Math.max(0, outPR / Math.max(0.1, dynPR) - 1));
}
const sanitizePass = new ShaderPass({
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); if (!(c.r == c.r && c.g == c.g && c.b == c.b) || max(c.r, max(c.g, c.b)) > 6e4) c = vec4(0.0, 0.0, 0.0, 1.0); gl_FragColor = vec4(min(c.rgb, vec3(40.0)), 1.0); }',
});
const grainPass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uNight: { value: NIGHT ? 1 : 0 }, uGrain: { value: 1 }, uTexel: { value: new THREE.Vector2(1 / 1920, 1 / 1080) }, uSrc: { value: new THREE.Vector2(1920, 1080) }, uUp: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform float uNight; uniform float uGrain; uniform vec2 uTexel; uniform vec2 uSrc; uniform float uUp; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime) * 43758.5453); }
vec3 bicubic(vec2 uv){
  vec2 sp = uv * uSrc, tp = floor(sp - 0.5) + 0.5, f = sp - tp;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2, o12 = w2 / w12;
  vec2 t0 = (tp - 1.0) / uSrc, t3 = (tp + 2.0) / uSrc, t12 = (tp + o12) / uSrc;
  vec3 r = vec3(0.0);
  r += texture2D(tDiffuse, vec2(t0.x, t0.y)).rgb * w0.x * w0.y; r += texture2D(tDiffuse, vec2(t12.x, t0.y)).rgb * w12.x * w0.y; r += texture2D(tDiffuse, vec2(t3.x, t0.y)).rgb * w3.x * w0.y;
  r += texture2D(tDiffuse, vec2(t0.x, t12.y)).rgb * w0.x * w12.y; r += texture2D(tDiffuse, vec2(t12.x, t12.y)).rgb * w12.x * w12.y; r += texture2D(tDiffuse, vec2(t3.x, t12.y)).rgb * w3.x * w12.y;
  r += texture2D(tDiffuse, vec2(t0.x, t3.y)).rgb * w0.x * w3.y; r += texture2D(tDiffuse, vec2(t12.x, t3.y)).rgb * w12.x * w3.y; r += texture2D(tDiffuse, vec2(t3.x, t3.y)).rgb * w3.x * w3.y;
  return max(r, vec3(0.0));
}
void main(){ vec2 d = vUv - 0.5; float r2 = dot(d, d);
  vec2 ca = d * r2 * 0.012;
  vec3 c = uUp > 0.01 ? bicubic(vUv) : texture2D(tDiffuse, vUv).rgb;
  { vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y)).rgb, so = texture2D(tDiffuse, vUv - vec2(0.0, uTexel.y)).rgb, e = texture2D(tDiffuse, vUv + vec2(uTexel.x, 0.0)).rgb, w = texture2D(tDiffuse, vUv - vec2(uTexel.x, 0.0)).rgb;
    vec3 mn = min(c, min(min(n, so), min(e, w))), mx = max(c, max(max(n, so), max(e, w)));
    vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, vec3(1e-4)), 0.0, 1.0));
    vec3 wg = -amp * (0.1 + 0.09 * uUp);
    c = clamp((c + (n + so + e + w) * wg) / (1.0 + 4.0 * wg), 0.0, 1.0); }
  float L = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(L), c, 0.8);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.12);
  c += vec3(-0.006, 0.0, 0.012) * (1.0 - L);
  c *= mix(vec3(1.0), vec3(1.03, 1.0, 0.96), smoothstep(0.4, 1.0, L));
  c *= 1.0 - r2 * 0.32;
  if (uNight < 0.5) {
    float Ld = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(Ld), c, 1.14);
    c = mix(c, c * c * (3.0 - 2.0 * c), 0.14);
    c += vec3(-0.012, 0.004, 0.016) * (1.0 - smoothstep(0.0, 0.45, Ld));
    c *= mix(vec3(1.0), vec3(1.06, 1.02, 0.92), smoothstep(0.45, 1.0, Ld));
    c.g *= 1.0 + 0.04 * smoothstep(0.05, 0.35, c.g - max(c.r, c.b));
    c *= 1.0 - r2 * 0.1;
  }
  {
    vec2 o4 = uTexel * 4.0;
    float Lc = dot(texture2D(tDiffuse, vUv).rgb, vec3(0.2126, 0.7152, 0.0722));
    float La = dot(texture2D(tDiffuse, vUv + vec2(o4.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(o4.x, 0.0)).rgb + texture2D(tDiffuse, vUv + vec2(0.0, o4.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, o4.y)).rgb, vec3(0.2126, 0.7152, 0.0722)) * 0.25;
    float dL = clamp((Lc - La) * 0.35, -0.05, 0.05) * smoothstep(0.03, 0.2, Lc) * (1.0 - smoothstep(0.75, 1.0, Lc));
    c = max(c + c / max(Lc, 1e-3) * dL, vec3(0.0));
  }
  if (uNight > 0.5) {
    float Ln = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(c, c * vec3(0.78, 1.04, 1.02) + vec3(0.0, 0.018, 0.024) * (1.0 - Ln), 0.85);
    c = mix(vec3(Ln), c, 1.12);
    c = pow(c, vec3(1.06));
    c *= 1.0 - r2 * 0.6;
  }
  float g = h(vUv * 1000.0) - 0.5; c += g * 0.022 * uGrain * (1.0 - dot(c, vec3(0.33)) * 0.7);
  gl_FragColor = vec4(c, 1.0); }`,
});
setupComposer();
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); applyRes(); });

const audio = new Audio();
let mode = 'menu';
let view = sim;
let myIdx = -1, myId = 'local';
let me = null;
let ws = null, netConnected = false, lastSnapAt = 0, onlineList = [];
const pz = { on: false, end: 0, name: '', self: false, kick: 0, guest: {}, away: {}, t0: 0, done: false, kicked: {}, selfAt: 0 };
const PZ_MS = 10000, PZ_STALE = 2000;
function freezeNet() {
  if (net.p) for (const n of net.p) { n.vx = 0; n.vz = 0; }
  if (net.r) { net.r.vx = 0; net.r.vz = 0; }
  if (net.l) for (const n of net.l) n.vx = 0;
  Object.assign(predBall, { vx: 0, vy: 0, vz: 0 });
}
function setPause(on, left, name, self) {
  const el = $('pzOv');
  if (!on) { if (pz.on) { pz.on = false; el.classList.remove('on'); } return; }
  if (!pz.on) freezeNet();
  pz.on = true; pz.self = !!self; pz.name = name || ''; pz.end = performance.now() + Math.max(0, left);
  el.classList.add('on');
  const l = Math.max(0, pz.end - performance.now());
  $('pzTx').textContent = self ? '연결이 끊겼어요 · 다시 연결하는 중' : `${String(pz.name || '상대').replace(/</g, '')} 님 연결 대기 중 · 돌아오면 바로 이어서 진행`;
  $('pzN').textContent = Math.ceil(l / 1000);
  $('pzBar').style.setProperty('--w', (l / PZ_MS * 100).toFixed(1) + '%');
}
function pzEnd(win) {
  if (pz.done || view.m.phase === 'fulltime' || myIdx < 0 || !view.players[myIdx]) return;
  pz.done = true; setPause(false);
  const my = view.players[myIdx].team;
  view.forfeit(win ? 1 - my : my);
  for (const e of view.events) handleEvent(e); view.events.length = 0;
  setTimeout(() => { if (mode === 'online') leaveMatch(win ? '상대 연결이 끊겨 기권승' : '연결이 끊겨 기권패'); }, 7000);
}
function pzReset() { pz.on = false; pz.done = false; pz.guest = {}; pz.away = {}; pz.kicked = {}; pz.selfAt = 0; pz.t0 = performance.now(); pz.kick = 0; lastSnapAt = 0; $('pzOv').classList.remove('on'); }
let rtt = 60, pingTimer = 0, localKickAt = -1e9;
const net = { p: [], b: null, r: null, l: [], at: 0 };
const predBall = { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, held: -1, ctrl: -1, inGoal: false };
const ballPhys = { ball: predBall, players: [], emit() {}, netPhys: Sim.prototype.netPhys, netGuard: Sim.prototype.netGuard, boards: Sim.prototype.boards };
function stepPredBall(dt) {
  const P = PITCH, b = predBall;
  let left = dt; while (left > 1e-4) { const h = Math.min(1 / 180, left); Sim.prototype.integrateBall.call(ballPhys, h, false); left -= h; }
  if (Math.abs(b.x) > P.HL + BALL_R && Math.abs(b.z) < P.GOAL_HW && b.y < P.GOAL_H) b.inGoal = true;
}

const prevState = { p: Array.from({ length: 22 }, () => ({ x: 0, z: 0, yaw: 0 })), b: { x: 0, y: 0, z: 0 }, r: { x: 0, z: 0 }, l: [0, 0] };
function capturePrev() { sim.players.forEach((p, i) => { const q = prevState.p[i]; q.x = p.x; q.z = p.z; q.yaw = p.yaw; }); prevState.b.x = sim.ball.x; prevState.b.y = sim.ball.y; prevState.b.z = sim.ball.z; prevState.r.x = sim.ref.x; prevState.r.z = sim.ref.z; prevState.l[0] = sim.lines[0].x; prevState.l[1] = sim.lines[1].x; }
const lerpAng = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; };
const smooth = { players: sim.players.map(p => ({ x: p.x, z: p.z, yaw: p.yaw })), ball: { x: 0, y: BALL_R, z: 0 }, ref: { x: 0, z: 0, yaw: 0 }, lines: [{ x: 0, z: 0 }, { x: 0, z: 0 }] };
const input = { f: false, b: false, l: false, r: false, sprint: false, walk: false, yaw: Math.PI / 2, pitch: -0.15 };
let charge = null;
let soloKind = '11';
let pendingKick = null;
let camSpd = 0;
let thirdPerson = true, showTags = false;
const ballRot = new THREE.Quaternion();

function seg(id, key, cast = (v) => v) {
  const el = $(id); const btns = [...el.querySelectorAll('button')];
  const sync = () => btns.forEach(b => b.classList.toggle('on', String(settings[key]) === b.dataset.v));
  btns.forEach(b => b.addEventListener('click', () => { settings[key] = cast(b.dataset.v); if (key === 'quality') settings.picked = true; sync(); saveSettings(); if (key === 'quality') applyQuality(); if (key === 'time' && mode === 'menu') location.reload(); }));
  sync();
}
settings.team = 0;
seg('quality', 'quality'); seg('fpscap', 'fpsCap', Number); seg('timeofday', 'time'); seg('halflen', 'half', Number); if (!settings.weather) settings.weather = 'clear'; seg('weather', 'weather'); if (!settings.keys) settings.keys = 'std'; seg('keyset', 'keys');
$('name').value = settings.name; $('name').addEventListener('input', () => { settings.name = $('name').value; saveSettings(); renderCareer(); cloudPush(); });

let myStats = career.stats();
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const ov = (id, on) => $(id).classList.toggle('on', on);
const fmt = (n) => n.toLocaleString();
const clubName = () => dispClub(career.data.club.name, settings.name);
function renderCareer() {
  const C = career.data, nm = settings.name || '선수';
  myStats = career.stats();
  $('cvCoins').textContent = fmt(C.coins);
  $('cvCard').innerHTML = cardHTML(career.meCard(nm), { team: clubName() });
  $('tierInfo').innerHTML = SHEET_TIERS.map(([k, t, from]) => `<span class="${career.sheetGroup === k ? 'on' : ''}">${t} +${from}</span>`).join('');
  const max = C.level >= MAX_LV;
  $('enhFrom').textContent = '+' + C.level; $('enhTo').textContent = max ? 'MAX' : '+' + (C.level + 1);
  $('enhMeta').innerHTML = max ? '최고 단계예요!' : `성공 확률 <b>${Math.round(career.enhRate() * 100)}%</b> · 비용 ${fmt(career.enhCost())} 코인<br>성공하면 모든 능력치 +${LV_BONUS[C.level + 1] - LV_BONUS[C.level]}` + (C.level >= 4 ? ' · <span style="color:#ff7b7b">실패하면 한 단계 내려가요</span>' : '');
  $('enhBtn').disabled = max || C.coins < career.enhCost();
  $('trn').innerHTML = STAT_KEYS.map(k => `<div class="t"><span class="l">${STAT_LABEL[k]}<small>${STAT_KO[k]}</small></span><span class="v"><span class="bar" style="flex:1"><i style="width:${myStats[k]}%"></i></span><span style="font:700 15px Oswald;margin-left:8px;min-width:22px">${myStats[k]}</span></span><button data-k="${k}" ${career.canTrain(k) ? '' : 'disabled'}>+1 · ${career.trainCost(k)}</button></div>`).join('');
  $('recM').textContent = C.matches; $('recW').textContent = C.wins; $('recG').textContent = C.goals;
  if (hub) hub.refresh();
}
let hub = null;
hub = initHub({
  name: () => settings.name || '선수',
  live: () => inMatch(),
  resume: () => { audio.start(); hideMenu(); },
  play: (m) => { audio.start(); if (inMatch()) { hideMenu(); return; } if (/^duel\d$/.test(m)) startDuel(+m.slice(4)); else if (m === 'season' || m === 'cup') openComp(m); else if (m === 'rivals') openRivals(); else openRooms(); },
  train: () => { audio.start(); startLocalTest('train'); requestLock(); },
  onPlayer: () => renderCareer(),
  changed: () => renderCareer(),
});
renderCareer();
$('trn').addEventListener('click', (e) => { const b = e.target.closest('button[data-k]'); if (b && career.train(b.dataset.k)) renderCareer(); });
let enhBusy = false;
$('enhBtn').addEventListener('click', () => {
  if (enhBusy) return; const card = $('cvCard').firstElementChild; enhBusy = true; $('enhBtn').disabled = true;
  if (card) { card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); }
  setTimeout(() => {
    const r = career.enhance(); enhBusy = false; renderCareer(); if (!r) return;
    const el = $('enhRes'); el.className = 'enhRes on ' + (r.ok ? 'ok' : 'no');
    el.innerHTML = r.ok ? `강화 성공! +${r.to}<small>OVR ${career.ovr()}</small>` : `강화 실패${r.to < r.from ? ` · +${r.to}` : ''}<small>${r.to < r.from ? '한 단계 내려갔어요' : '단계는 그대로예요'}</small>`;
    setTimeout(() => { el.className = 'enhRes'; }, 1600);
  }, 900);
});
const bcast = { on: false, timers: [] };
function endBroadcast() { if (!bcast.on) return; bcast.on = false; bcast.timers.forEach(clearTimeout); bcast.timers = []; $('bcast').classList.remove('on'); if (mode !== 'menu') requestLock(); }
$('bcast').addEventListener('click', endBroadcast);
function startBroadcast(lineup) {
  const kind = lineup.kind, [H, A] = lineup.teams;
  const avg = (a) => a.length ? Math.round(a.reduce((x, c) => x + c.ovr, 0) / a.length) : 0;
  const esc = (x) => String(x || '').replace(/</g, '&lt;');
  const st = $('bcStage'), T = (ms, f) => bcast.timers.push(setTimeout(f, ms));
  bcast.on = true; $('bcast').classList.add('on');
  st.innerHTML = `<div class="bc-vs"><div class="bc-team l"><img src="${H.logo}" alt=""><div class="tn">${esc(H.name)}</div><div class="to">OVR ${avg(H.cards)}</div></div>
    <div class="bc-mid"><span>MATCHDAY</span><b>VS</b><span>${kind !== '11' ? KIND_LABEL[kind] || '1 VS 1' : 'ONLINE MATCH'}</span></div>
    <div class="bc-team r"><img src="${A.logo}" alt=""><div class="tn">${esc(A.name)}</div><div class="to">OVR ${avg(A.cards)}</div></div></div>`;
  T(60, () => { $$('.bc-team', st).forEach(e => e.classList.add('in')); $$('.bc-mid', st).forEach(e => e.classList.add('in')); });
  const lineupAt = (t, label, at) => {
    T(at, () => {
      st.innerHTML = `<div class="bc-lineup"><div class="bc-lh"><img src="${t.logo}" alt=""><div><div class="s">${label}</div><div class="t">${esc(t.name)}</div></div><div class="o">OVR ${avg(t.cards)}</div></div>
        <div class="bc-cards" style="${t.cards.length <= 2 ? 'grid-template-columns:repeat(2,minmax(0,200px));justify-content:center' : ''}">${t.cards.map(c => cardHTML(c)).join('')}</div></div>`;
      $$('.bc-cards .fcard', st).forEach((c, i) => T(80 + i * 140, () => c.classList.add('in')));
    });
  };
  const L = kind !== '11' ? 1600 + Math.min(1000, (H.cards.length - 2) * 200) : 2600;
  lineupAt(H, 'STARTING XI · HOME', 2600);
  lineupAt(A, 'STARTING XI · AWAY', 2600 + L + 600);
  T(2600 + 2 * (L + 600), () => { st.innerHTML = '<div class="bc-ko">KICK OFF</div>'; T(40, () => $$('.bc-ko', st).forEach(e => e.classList.add('in'))); });
  T(2600 + 2 * (L + 600) + 1300, endBroadcast);
}
let myGoals = 0, rewarded = false;

function applyQuality() {
  q = fitGPU(QUALITY[settings.quality]);
  dynPR = startPR(q); applyRes();
  renderer.shadowMap.enabled = q.shadows; sun.castShadow = q.shadows;
  renderer.shadowMap.type = q.softShadow ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap; renderer.shadowMap.needsUpdate = true;
  if (sun.shadow.map && sun.shadow.mapSize.x !== (q.shadowMap || 1024)) { sun.shadow.map.dispose(); sun.shadow.map = null; } sun.shadow.mapSize.set(q.shadowMap || 1024, q.shadowMap || 1024);
  scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  if (blades && q.blades > blades.mesh.geometry.attributes.aOff.count) { scene.remove(blades.mesh); blades.mesh.geometry.dispose(); blades = null; }
  if (blades) { blades.mesh.geometry.instanceCount = q.blades; blades.mesh.visible = q.blades > 0; }
  else if (q.blades) blades = buildGrassBlades(scene, q.blades, pitchLM, turfDmg.tex);
  stadium.crowd.mesh.count = Math.floor(stadium.crowd.mesh.instanceMatrix.count * q.crowd);
  setupComposer();
}
applyQuality();

$('play').addEventListener('click', () => { if (inMatch()) { audio.start(); hideMenu(); return; } hub.playMode('rivals'); });
$('ctrlBtn').addEventListener('click', () => $('ctrls').classList.add('on'));
$('ctrlClose').addEventListener('click', () => $('ctrls').classList.remove('on'));
$('ctrls').addEventListener('click', (e) => { if (e.target === $('ctrls')) $('ctrls').classList.remove('on'); });

function hideMenu() { $('menu').style.display = 'none'; document.body.classList.remove('menu-on'); requestLock(); }
function showMenu() {
  if (hlPlaying) return;
  $('menu').style.display = 'grid'; document.body.classList.add('menu-on');
  if (!inMatch()) { try { fx.hold = 0; fx.get = 0; hadBall = false; getEl.style.opacity = '0'; } catch {} }
  renderCareer();
  const live = inMatch(), m = view.m, sc = live ? `${m.score[0]} : ${m.score[1]} · ${Math.floor(m.clock / 60)}분` : '';
  $('playH').textContent = live ? '경기 계속하기' : '디비전 라이벌스';
  $('playP').textContent = live ? `진행 중 ${sc}` : '친구와 온라인 랭크 매치 · 이기면 디비전이 올라가요';
  $('leaveBtn').style.display = live ? '' : 'none';
  $('resumeBtn').style.display = live ? '' : 'none'; $('resumeBtn').lastChild.textContent = live ? ` ${m.score[0]}:${m.score[1]} · 경기 계속하기` : '';
}
function requestLock() { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch {} }

function startLocalTest(kind = '11', oppSq) {
  const aiF = Object.keys(FORMS)[((compCur && compCur.opp) || 0) % 5];
  sim = new Sim({ halfSeconds: riv.ai ? 240 : settings.half, seed: riv.ai || compCur ? (Math.random() * 1e9) | 0 : 7, mode: kind, squads: [career.simSquad(settings.name), oppSq || oppSquad(1)], knockout: !!(compCur && compCur.ko), forms: [career.data.form, kind === '11' && oppSq ? aiF : '4-3-3'], tacs: [career.data.tac, {}] });
  if (kind !== 'train') applyWeather(settings.weather);
  turfDmg.reset(); view = sim; mode = 'solo'; myId = 'local'; soloKind = kind; MS.reset(); mgrClose();
  { const oc = compCur ? OPP_CLUBS[compCur.opp] : riv.ai && riv.oppInfo ? { name: riv.oppInfo.name, code: riv.oppInfo.code } : OPP_CLUBS[1]; setHudTeams([clubName(), oc.name], [career.data.club.code, oc.code]); }
  myIdx = sim.addHuman(myId, 0, SMS(settings.name), career.stats()); rebuildNames();
  const p = sim.players[myIdx]; input.yaw = p.yaw; input.pitch = -0.12; $('menu').style.display = 'none';
}
let swCd = 0;
function soloSwitchOK() { return mode === 'solo' && !hosting && soloKind !== 'train' && myIdx >= 0 && view === sim && sim.players[myIdx] && sim.m.phase !== 'fulltime'; }
function nearestMate() {
  const me0 = sim.players[myIdx], b = sim.ball; let best = -1, bd = 1e9;
  for (const q of sim.players) { if (q === me0 || q.team !== me0.team || q.role === 'GK' || !sim.active(q) || q.downT > 0 || q.human) continue; const d = Math.hypot(q.x - b.x, q.z - b.z) + (Math.abs(b.x - q.x) * 0); if (d < bd) { bd = d; best = q.i; } }
  return best;
}
function switchTo(j, manual) {
  if (j < 0 || j === myIdx) return;
  const old = myIdx, k = sim.switchHuman(myId, j); if (k < 0) return;
  myIdx = k; swCd = manual ? 0.4 : 0.8;
  if (chars[old]) setFirstPerson(chars[old], false);
  if (chars[k]) setFirstPerson(chars[k], !thirdPerson);
  const p = sim.players[k]; input.yaw = p.yaw; localDive.t = 0;
  showPrompt(`${p.num} ${p.name}`, 0.9);
}
function inMatch() { return (mode === 'solo' && (hosting || riv.ai || (soloKind !== 'train' && sim.m.phase !== 'fulltime'))) || mode === 'online'; }
const SMS = (n) => { n = String(n || '선수').trim().replace(/\s*신민성$/, '') || '선수'; return /심민성$/.test(n) ? n : n + ' 심민성'; };
let NET = null, hosting = false, roomUnsub = null, roomsUnsub = null, pubAcc = 0, hostEvents = [], lastRoomState = '';
async function getNet() { if (!NET) NET = await import('./net.js'); return NET; }
const GAME_SERVER = (new URLSearchParams(location.search).get('server') || 'https://minsangsoccer2026-server.onrender.com').replace(/\/$/, '');
let serverMode = false, serverWarmAt = 0;
function warmServer() { if (Date.now() - serverWarmAt < 60000) return; serverWarmAt = Date.now(); fetch(GAME_SERVER + '/ping', { cache: 'no-store', mode: 'no-cors' }).catch(() => {}); }
async function serverAlive(ms = 4000) { try { const c = new AbortController(); const t = setTimeout(() => c.abort(), ms); const r = await fetch(GAME_SERVER + '/ping', { cache: 'no-store', signal: c.signal }); clearTimeout(t); return r.ok; } catch { return false; } }
function serverSpec(r) {
  const L = JSON.parse(r.lineup || '{}'), kind = r.kind;
  const sq = (t) => { const c = L.teams[t].cards, ks = kindSlots(kind); return kind === '11' ? c : SLOT_POS.map((_, i) => ks.includes(i) ? c[ks.indexOf(i)] : null); };
  const humans = Object.entries(r.players || {}).sort((a, b) => (b[1].pos === 'GK') - (a[1].pos === 'GK')).map(([u, p]) => [u, p.team ? 1 : 0, SMS(p.name), p.stats, p.pos || null]);
  return { kind, half: r.half || settings.half, seed: r.seed || 7, teamNames: [L.teams[0].name, L.teams[1].name], squads: [sq(0).map(c => c && { name: c.name, stats: c.stats }), sq(1).map(c => c && { name: c.name, stats: c.stats })], humans, ko: !!roomOpts(r).ko, forms: [L.teams[0].form || '', L.teams[1].form || ''], tacs: [L.teams[0].tac || {}, L.teams[1].tac || {}] };
}
function startServerMatch(r) {
  serverMode = true; soloKind = r.kind; turfDmg.reset();
  const meP = (r.players || {})[NET.uid] || {}, spec = serverSpec(r);
  let tries = 0, sock = null, lostAt = 0;
  const tp = { readyState: 0, onmessage: null, send(m) { if (sock && sock.readyState === 1) sock.send(m); }, close() { tries = 99; if (sock) try { sock.close(); } catch {} }, kick() { if (sock && sock.readyState <= 1) try { sock.close(); } catch {} } };
  const connect = () => {
    sock = new WebSocket(GAME_SERVER.replace(/^http/, 'ws') + '/ws');
    sock.onopen = () => { tries = 0; lostAt = 0; tp.readyState = 1; sock.send(JSON.stringify({ t: 'join', room: NET.room.id, start: r.startAt, uid: NET.uid, spec, team: meP.team ? 1 : 0, name: meP.name || pubName(), stats: meP.stats, pos: meP.pos || null })); };
    sock.onmessage = (e) => tp.onmessage && tp.onmessage(e);
    sock.onclose = () => {
      tp.readyState = 0; if (ws !== tp || tries >= 99) return;
      if (!lostAt) lostAt = performance.now();
      if (view.m.phase === 'fulltime' && performance.now() - lostAt > 3000) { leaveToWait(); return; }
      tries++; setTimeout(() => { if (ws === tp) connect(); }, Math.min(1000, 150 * tries));
    };
  };
  startOnline(tp); myId = NET.uid; NET.matchHold(); connect();
  startBroadcast(lineupForView(r.lineup));
}
let logoOK = null, nameOK = null;
const DEF_NAME = '신인 심민성', DEF_CLUB = '신인 FC';
const pubName = () => (nameOK && nameOK.name) || DEF_NAME;
const pubClub = () => (nameOK && nameOK.club) || DEF_CLUB;
async function nameSync(N) {
  const st = await N.nameStatus(); nameOK = st.ok && typeof st.ok.name === 'string' ? st.ok : null;
  let req = { name: SMS(settings.name), club: clubName(), rawName: settings.name, rawClub: career.data.club.name || '' };
  const same = (a) => a && a.name === req.name && a.club === req.club;
  if (st.rej) {
    if (!same(nameOK)) { settings.name = (nameOK && nameOK.rawName) || '김선수'; $('name').value = settings.name; saveSettings(); career.setClub({ name: (nameOK && nameOK.rawClub) || '내 클럽' }); renderCareer(); hub && hub.toast(`이름 변경이 승인되지 않았어요${st.rej.reason ? ' · ' + st.rej.reason : ''}`, 'bad'); req = { name: SMS(settings.name), club: clubName(), rawName: settings.name, rawClub: career.data.club.name || '' }; }
    await N.clearNameRej();
  }
  if (!same(nameOK) && !same(st.q)) await N.submitName(req).catch(() => {});
  if (same(nameOK) && st.q) await N.submitName(null).catch(() => {});
  const el = $('nameSt'); if (el) { const pend = !same(nameOK); el.textContent = pend ? `이름 심사 중 · 승인 전엔 다른 사람에게 ‘${pubName()} · ${pubClub()}’로 보여요` : ''; }
  if (soc.N) soc.N.setPresence(presInfo()).catch(() => {});
}
function remoteCeleb(p) { const rp = p && p.human && NET && NET.room && NET.room.data && NET.room.data.players ? NET.room.data.players[p.human] : null; return rp && typeof rp.celeb === 'string' ? rp.celeb.slice(0, 16) : undefined; }
function myEntry() { let lg = myLogoSmall(); if (lg && lg !== logoOK) lg = null; return { name: pubName(), stats: career.stats(), club: { name: pubClub(), code: career.data.club.code }, form: career.data.form, tac: career.data.tac, celeb: career.data.celeb || 'auto', ...(lg ? { logo: lg } : {}) }; }
async function openRooms() {
  ov('roomsView', true); warmServer();
  { const C = career.data; $('rmMe').innerHTML = `<img src="${myLogo()}" alt=""><div><b>${String(clubName()).replace(/</g, '')}</b><span>감독 ${SMS(settings.name).replace(/</g, '')} · 팀 OVR ${career.teamOvr(SMS(settings.name))}</span></div>`; }
  $('rmName').value = $('rmName').value || `${settings.name || '선수'}의 방`;
  let N; try { N = await getNet(); } catch (e) { $('rmList').innerHTML = '<div class="rm-empty">인터넷 연결을 확인해 주세요</div>'; return; }
  if (roomsUnsub) roomsUnsub();
  roomsUnsub = N.watchRooms((list, err) => {
    if (!list) { $('rmList').innerHTML = `<div class="rm-empty">방 목록을 못 불러왔어요 (${err && err.code || '권한'})</div>`; return; }
    lastRooms = list; drawRooms();
  });
}
const riv = { size: 1, lead: true, solo: false, duoReady: false, on: false, t0: 0, tick: null, scan: null, starting: false, opp: null, rp0: 0, ai: false };
function rivEntry() {
  const nm = SMS(settings.name), d = UT.divOf(UT.rivals().rp);
  return { ...myEntry(), div: d.div, ovr: career.teamOvr(nm), sq: career.squadCards(nm).map(c => ({ name: c.name, pos: c.pos, stats: c.stats, ovr: c.ovr })) };
}
const rivSide = (club, logo, div, ovr, who) => `<img src="${logo}" alt=""><b>${String(club || '클럽').replace(/</g, '')}</b><span class="sub">${String(who || '').replace(/</g, '')}</span><div class="st"><div><small>디비전</small><em>${div === 0 ? 'E' : div}</em></div><div><small>팀 OVR</small><em>${ovr}</em></div></div>`;
const rivGhost = '<div class="ghost"></div><div class="bar"></div><div class="bar s"></div><span class="sub">상대 찾는 중</span>';
function rivReset(msg) {
  riv.opp = null; riv.starting = false; $('rivRing').classList.remove('vs'); $('rivOp').classList.remove('found'); $('rivOp').classList.add('search'); $('rivOp').dataset.tag = 'AWAY';
  $('rivOp').innerHTML = rivGhost; $('rivMsg').textContent = msg || '비슷한 디비전의 상대를 찾는 중';
}
async function openRivals() {
  if (riv.on) return; riv.on = true; riv.ai = false; riv.size = riv2() ? 2 : 1; riv.lead = !soc.party || soc.party.leader; riv.solo = false; ov('rivView', true); warmServer(); setState('queue');
  $('rivQ').innerHTML = `<span class="${riv.size === 1 ? 'on' : ''}">1인큐</span><span class="${riv.size === 2 ? 'on' : ''}">2인큐${riv.size === 2 ? ' · 파티' : ''}</span>`;
  const rv = UT.rivals(), d = UT.divOf(rv.rp), nm = SMS(settings.name);
  $('rivMe').innerHTML = rivSide(clubName(), myLogo(), d.div, career.teamOvr(nm), `감독 ${nm}`); $('rivMe').dataset.tag = 'HOME';
  $('rivHex').innerHTML = d.elite ? '<em>E</em>엘리트' : `<em>${d.div}</em>DIV`; $('rivSub').textContent = `디비전 ${d.name} · ${d.stage}/${d.of} 포인트 · 승 +3 · 무 +1 · 패 −1`;
  $('rivRules').innerHTML = `<span>경기 시간<b>하프 4분</b></span><span>방식<b>${riv.size === 2 ? '2 : 2 · 듀오' : '1 : 1'} · 11 VS 11</b></span><span>스쿼드<b>내 클럽 그대로</b></span><span>이번 주<b>${Math.min(3, rv.wm)}/3 경기</b></span>`;
  rivReset(); riv.t0 = Date.now(); $('rivAI').classList.remove('on');
  clearInterval(riv.tick); riv.tick = setInterval(() => {
    if (riv.opp) { if (NET && NET.room.id && !riv.starting) return; if (NET && NET.room.id) { const li = NET.linkInfo(); $('rivMsg').textContent = li.ok ? '상대를 찾았어요! 직접 연결(P2P) 성공 · 곧 시작해요' : '상대를 찾았어요! 연결 상태 확인 중'; } return; } const s = Math.floor((Date.now() - riv.t0) / 1000); $('rivT').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (s >= (riv.size === 2 ? 20 : 15) && riv.lead && (riv.size === 1 || riv.duoReady)) { $('rivAI').classList.add('on'); $('rivAI').textContent = riv.size === 2 ? '파티원과 AI 라이벌 경기' : 'AI 라이벌과 바로 경기'; if (s === 15 || s === 20) $('rivMsg').textContent = '접속한 상대가 적어요 · 계속 찾거나 AI 라이벌과 경기할 수 있어요'; }
  }, 500);
  let N; try { N = await getNet(); } catch { $('rivMsg').textContent = '온라인 매칭에 연결하지 못했어요 · AI 라이벌과 경기할 수 있어요'; riv.size = 1; $('rivAI').classList.add('on'); return; }
  if (!riv.lead) { const pd = soc.party && soc.party.data; $('rivMsg').textContent = '파티장이 매칭을 시작하면 함께 들어가요'; if (pd && pd.room) rivFollow(pd.room, pd.team || 0); return; }
  riv.duoReady = false; await rivSearch(N);
}
const riv2 = () => !!(soc.party && soc.party.data && Object.keys(soc.party.data.members || {}).length === 2);
async function rivSearch(N) {
  if (!riv.on) return;
  const size = riv.size;
  try {
    const open = await N.findRanked(N.room.id, size);
    if (!riv.on) return;
    if (open.length) { await N.joinRoom(open[0].id, rivEntry(), 1); if (size === 2) await N.setParty(soc.party.id, { room: open[0].id, team: 1 }); rivEnter(N); return; }
    await N.createRoom('RANKED', '11', rivEntry());
    await N.markRanked({ size, div: UT.divOf(UT.rivals().rp).div, opts: { half: 240, sqH: 'p:' + N.uid, sqA: 'auto' } });
    if (size === 2) await N.setParty(soc.party.id, { room: N.room.id, team: 0 });
    rivEnter(N);
    clearInterval(riv.scan); riv.scan = setInterval(async () => {
      if (!riv.on || riv.opp || !N.room.host || riv.solo) return;
      const o = await N.findRanked(N.room.id, size).catch(() => []);
      if (o.length && o[0].id < N.room.id && riv.on && !riv.opp) {
        clearInterval(riv.scan); if (roomUnsub) { roomUnsub(); roomUnsub = null; } await N.leaveRoom(); await N.joinRoom(o[0].id, rivEntry(), 1);
        if (size === 2) await N.setParty(soc.party.id, { room: o[0].id, team: 1 }); rivEnter(N);
      }
    }, 3000);
  } catch (e) { $('rivMsg').textContent = '매칭 서버에 연결하지 못했어요 (' + (e.code || e.message) + ')'; if (size === 1) $('rivAI').classList.add('on'); }
}
async function rivFollow(roomId, team) {
  const N = await getNet(); if (!riv.on || !soc.party) return;
  if (N.room.id === roomId) return;
  if (N.room.id) { if (roomUnsub) { roomUnsub(); roomUnsub = null; } await N.leaveRoom().catch(() => {}); }
  try { await N.joinRoom(roomId, rivEntry(), team); rivEnter(N); $('rivMsg').textContent = '파티장과 같이 상대를 찾는 중'; } catch (e) { $('rivMsg').textContent = '파티장 방에 들어가지 못했어요'; }
}
function rivEnter(N) {
  lastRoomState = 'wait';
  if (roomUnsub) roomUnsub();
  roomUnsub = N.watchRoom((r) => {
    if (!r) { if (lastRoomState === 'play') { leaveMatch('상대가 나가서 경기가 끝났어요 (기권승)'); return; } if (riv.on && riv.lead) { rivReset('상대가 나갔어요 · 다시 찾는 중'); rivSearch(N); } else if (riv.on) rivReset('파티장이 다시 찾는 중'); return; }
    const size = r.size || 1, ps = Object.entries(r.players || {}), mine = (r.players || {})[N.uid];
    if (!mine) return;
    const myT = mine.team ? 1 : 0, opps = ps.filter(([, p]) => (p.team ? 1 : 0) !== myT), mates = ps.filter(([u, p]) => u !== N.uid && (p.team ? 1 : 0) === myT);
    const full = opps.length >= size && mates.length >= size - 1;
    if (size === 2) $('rivMsg').textContent = riv.opp ? $('rivMsg').textContent : mates.length ? '파티원과 함께 상대 듀오를 찾는 중' : '파티원이 들어오는 중';
    if (ps.length >= 2 && r.state === 'wait') N.prewarm();
    if (opps.length && !riv.opp && r.state === 'wait' && (full || size === 1)) {
      const opp = opps[0]; riv.opp = opp; clearInterval(riv.scan); const o = opp[1];
      riv.oppInfo = { name: dispClub(o.club && o.club.name, o.name), logo: (typeof o.logo === 'string' && o.logo.startsWith('data:image/')) ? o.logo : crestSVG('#2a4bb0', '#fff', String((o.club && o.club.code) || 'FC').slice(0, 3)) };
      $('rivOp').innerHTML = rivSide(riv.oppInfo.name, riv.oppInfo.logo, o.div ?? '-', o.ovr || '-', size === 2 ? `${opps.map(([, q]) => SMS(q.name)).join(' · ')}` : `감독 ${SMS(o.name)}`);
      $('rivOp').classList.remove('search'); $('rivOp').classList.add('found');
      if (!(typeof o.logo === 'string' && o.logo.startsWith('data:image/'))) N.cloudLogo(opp[0]).then(l => { if (typeof l === 'string' && l.startsWith('data:image/') && riv.opp === opp) { riv.oppInfo.logo = l; const im = $('rivOp').querySelector('img'); if (im) im.src = l; } }).catch(() => {});
      $('rivRing').classList.add('vs'); $('rivT').textContent = 'VS'; $('rivAI').classList.remove('on');
      $('rivMsg').textContent = '상대를 찾았어요! 곧 경기가 시작돼요';
      if (N.room.host && !riv.starting) { riv.starting = true; setTimeout(() => rivStart(N), 3800); }
    } else if (!opps.length && riv.opp && r.state === 'wait') { rivReset('상대가 나갔어요 · 다시 찾는 중'); riv.t0 = Date.now(); }
    if (size === 2 && N.room.host && !riv.opp && mates.length >= 1) riv.duoReady = true;
    if (r.state === 'play' && lastRoomState === 'play' && r.net === 'server' && !serverMode) switchToServer(r);
    if (r.state === 'play' && lastRoomState !== 'play') {
      lastRoomState = 'play'; riv.rp0 = UT.rivals().rp; UT.setMode('rivals'); rivClose(false); setState('match');
      if (r.opts && typeof r.opts.sqA === 'number' && OPP_CLUBS[r.opts.sqA]) riv.oppInfo = { name: OPP_CLUBS[r.opts.sqA].name, logo: oppLogo(r.opts.sqA) };
      if (r.net === 'server') startServerMatch(r); else if (N.room.host) startHostMatch(r); else startClientMatch(r);
    }
    if (N.room.host && hosting && r.state === 'play') syncRemoteHumans(r);
  });
}
async function rivStart(N, ai) {
  const r = N.room.data; if (!r || r.state !== 'wait' || (!riv.opp && !ai)) { riv.starting = false; return; }
  const ps = Object.entries(r.players || {}), t1 = ps.filter(([, p]) => p.team).sort((a, b) => (a[1].joinedAt || 0) - (b[1].joinedAt || 0));
  const d = UT.divOf(UT.rivals().rp), lv = d.elite ? 12 : Math.round((10 - d.div) * 2 - 8), oi = Math.max(0, Math.min(OPP_CLUBS.length - 1, Math.floor((10 - (d.elite ? 0 : d.div)) / 3)));
  const opts = ai ? { half: 240, sqH: 'p:' + N.uid, sqA: oi, aiA: lv } : { half: 240, sqH: 'p:' + N.uid, sqA: t1.length ? 'p:' + t1[0][0] : 'auto' };
  const r2 = { ...r, opts, players: Object.fromEntries(ps.map(([u, p]) => [u, { ...p, pos: null }])) };
  if (ai) { riv.oppInfo = { name: OPP_CLUBS[oi].name, logo: oppLogo(oi) }; await N.markRanked({ solo: 1 }); }
  const alive = await serverAlive();
  await N.markRanked({ opts, players: r2.players });
  await netStart(buildLineup(r2), 240, alive, ps.length);
}
async function netStart(lineup, half, alive, humans) {
  const p2pFirst = humans >= 2 && humans <= 4;
  if (p2pFirst) { NET.prewarm(); for (let i = 0; i < 15 && !NET.linkInfo().ok; i++) await new Promise(r => setTimeout(r, 200)); }
  const direct = p2pFirst && NET.linkInfo().ok;
  if (!direct) { await NET.startMatch(lineup, alive ? { net: 'server', half, seed: (Math.random() * 1e9) | 0 } : { net: 'p2p', half }); return; }
  await NET.startMatch(lineup, { net: 'p2p', half });
  const id = NET.room.id;
  setTimeout(async () => {
    const r = NET.room.data; if (!r || NET.room.id !== id || r.state !== 'play' || r.net !== 'p2p') return;
    if (NET.fastLink()) return;
    if (!(await serverAlive())) return;
    showMsg('직접 연결이 안 돼서 경기 서버로 옮겨요', '', 2.5, { tag: 'NETWORK' });
    await NET.startMatch(lineup, { net: 'server', half, seed: (Math.random() * 1e9) | 0 });
  }, 6000);
}
function switchToServer(r) {
  if (ws) { ws.onmessage = null; try { ws.close(); } catch {} }
  hosting = false; ws = null; try { NET.stopP2P(); } catch {} endBroadcast();
  startServerMatch(r);
}
function rivClose(leave) {
  riv.on = false; clearInterval(riv.tick); clearInterval(riv.scan); ov('rivView', false);
  if (leave) { if (roomUnsub) { roomUnsub(); roomUnsub = null; } if (NET) NET.leaveRoom().catch(() => {}); if (soc.party && soc.party.leader && NET) NET.setParty(soc.party.id, { room: null }).catch(() => {}); setState('lobby'); }
}
$('rivX').addEventListener('click', () => { rivClose(true); showMenu(); });
$('rivAI').addEventListener('click', async () => {
  if (riv.size === 2 && NET && NET.room.host) { $('rivAI').classList.remove('on'); riv.solo = true; clearInterval(riv.scan); riv.starting = true; $('rivMsg').textContent = 'AI 라이벌과 경기를 준비하는 중'; await rivStart(NET, true); return; }
  rivClose(true); riv.ai = true; riv.rp0 = UT.rivals().rp; UT.setMode('rivals');
  const d = UT.divOf(riv.rp0), lv = d.elite ? 12 : Math.round((10 - d.div) * 2 - 8), oi = Math.max(0, Math.min(OPP_CLUBS.length - 1, Math.floor((10 - (d.elite ? 0 : d.div)) / 3)));
  riv.oppInfo = { name: OPP_CLUBS[oi].name, code: OPP_CLUBS[oi].code, logo: oppLogo(oi) };
  startLocalTest('11', oppSquad(oi).map(c => aiBoost(c, lv)));
  myGoals = 0; rewarded = false; audio.start(); hideMenu();
});
function rivResult(sc, my, pens) {
  const tie = sc[my] === sc[1 - my], win = sc[my] > sc[1 - my] || (tie && !!pens && pens[my] > pens[1 - my]), draw = tie && !pens, rv = UT.rivals(), rp1 = rv.rp, d0 = UT.divOf(riv.rp0), d1 = UT.divOf(rp1), gain = rp1 - riv.rp0;
  const el = $('rivRes'); el.classList.remove('w', 'l', 'd'); el.classList.add(win ? 'w' : draw ? 'd' : 'l');
  $('rvrH').textContent = win ? 'VICTORY' : draw ? 'DRAW' : 'DEFEAT';
  $('rvrSc').textContent = `${sc[my]} - ${sc[1 - my]}${pens ? ` (PK ${pens[my]}-${pens[1 - my]})` : ''}`;
  const o = riv.oppInfo || { name: '상대 클럽', logo: crestSVG('#2a4bb0', '#fff', 'FC') };
  $('rvrMe').innerHTML = `<img src="${myLogo()}" alt=""><b>${String(clubName()).replace(/</g, '')}</b>`;
  $('rvrOp').innerHTML = `<img src="${o.logo}" alt=""><b>${String(o.name).replace(/</g, '')}</b>`;
  $('rvrBadge').innerHTML = d1.elite ? '<em>E</em>엘리트' : `<em>${d1.div}</em>디비전`;
  $('rvrDivName').textContent = d1.elite ? '엘리트 디비전' : `디비전 ${d1.name}`;
  $('rvrPts').textContent = `${gain > 0 ? '+' : ''}${gain} 포인트`;
  const N = d1.of, same = d1.div === d0.div, from = same ? d0.stage : gain > 0 ? 0 : N, to = d1.stage;
  $('rvrPips').innerHTML = Array.from({ length: N }, (_, i) => `<i class="${i < Math.min(from, to) ? 'on' : ''}" data-i="${i}"></i>`).join('');
  const pips = [...$('rvrPips').children];
  if (to > from) for (let i = from; i < to; i++) setTimeout(() => pips[i] && pips[i].classList.add('new'), 500 + (i - from) * 180);
  else if (to < from) for (let i = to; i < from; i++) setTimeout(() => pips[i] && pips[i].classList.add('lost'), 500 + (from - 1 - i) * 180);
  $('rvrNext').textContent = d1.elite ? '최고 디비전이에요' : `승급까지 ${N - d1.stage}포인트`;
  $('rvrWeek').textContent = rv.wm >= 3 ? '이번 주 보상 받을 수 있어요' : `주간 보상까지 ${3 - rv.wm}경기`;
  const up = d1.div < d0.div || (d1.elite && !d0.elite), down = d1.div > d0.div && !d1.elite;
  const u = $('rvrUp'); u.className = 'rvr-up' + (down ? ' down' : ''); u.textContent = up ? `승급! 디비전 ${d1.name}에 올라갔어요` : down ? `강등 · 디비전 ${d1.name}` : '';
  ov('rivRes', true);
}
$('rvrHome').addEventListener('click', () => { ov('rivRes', false); leaveMatch(); });
$('rvrAgain').addEventListener('click', async () => { ov('rivRes', false); await leaveMatch(); hideMenu(); hub.playMode('rivals'); });
let cloudT = null;
async function logoSync(N, lg) {
  const st = await N.logoStatus(); logoOK = typeof st.ok === 'string' ? st.ok : null;
  if (st.rej && lg && lg !== logoOK) { career.setClub({ logo: null }); await N.clearLogoRej(); hub && hub.toast(`로고가 승인되지 않았어요${st.rej.reason ? ' · ' + st.rej.reason : ''} · 기본 엠블럼으로 바뀌었어요`, 'bad'); lg = null; }
  else if (st.rej) await N.clearLogoRej();
  if (lg && lg !== logoOK && !(st.q && st.q.logo === lg)) await N.submitLogo(lg, { name: SMS(settings.name), club: clubName() }).catch(() => {});
  if (!lg && st.q) await N.submitLogo(null).catch(() => {});
  const el = $('logoSt'); if (el) { const pend = lg && lg !== logoOK; el.textContent = !lg ? '' : pend ? '심사 중 · 승인 전엔 나만 보여요' : '승인됨'; el.className = 'logoSt' + (!lg ? '' : pend ? '' : ' ok'); }
}
function cloudPush() { clearTimeout(cloudT); cloudT = setTimeout(async () => { try { const N = await getNet(); const lg = myLogoSmall(); await N.cloudSave(localStorage.getItem('stadium-career') || '', lg); logoSync(N, lg).catch(() => {}); nameSync(N).catch(() => {}); $('tmCode').textContent = N.uid + '-' + N.key; const el = $('tmCloud'); if (el) el.textContent = `코인, 선수, 클럽 로고가 서버에 저장됐어요 · ${new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}`; } catch (e) { const el = $('tmCloud'); if (el) el.textContent = '서버 저장 실패 (' + (e.code || e.message) + ') · 기기에는 저장돼 있어요'; } }, 4000); }
career.on('save', cloudPush); setTimeout(cloudPush, 3000); myLogoSmall();
try { const k = localStorage.getItem('stadium-key'); $('tmCode').textContent = (localStorage.getItem('stadium-uid') || '-') + (k ? '-' + k : ''); } catch {}
$('tmCopy').addEventListener('click', async () => { const c = $('tmCode').textContent; try { await navigator.clipboard.writeText(c); hub && hub.toast('복구 코드를 복사했어요 · 남에게 알려주지 마세요', 'ok'); } catch { prompt('복구 코드', c); } });
$('tmLoad').addEventListener('click', async () => {
  const code = $('tmLoadIn').value.trim(); if (!code) return;
  try { const N = await getNet(); const [c0, k0] = code.split('-'); if (!confirm('이 기기의 클럽·코인·선수를 불러온 데이터로 바꿀까요?')) return;
    const r = await N.adopt(c0, k0); const v = r.data; if (!v || !v.data) { hub && hub.toast('그 코드로 저장된 데이터가 없어요', 'bad'); return; }
    localStorage.setItem('stadium-career', v.data); localStorage.setItem('stadium-uid', r.code); localStorage.setItem('stadium-key', r.key); location.reload();
  } catch (e) { hub && hub.toast('불러오지 못했어요: ' + (e.code || e.message), 'bad'); }
});
const soc = { N: null, inbox: {}, pres: {}, unsub: {}, party: null, pUnsub: null, state: 'lobby' };
const esc2 = (v) => String(v == null ? '' : v).replace(/[<&"']/g, '');
const friends = () => (career.data.friends = career.data.friends || []);
function presInfo() { return { name: pubName(), club: pubClub(), state: soc.state, div: UT.divOf(UT.rivals().rp).div, party: soc.party ? 1 : 0, room: soc.state === 'match' && NET && NET.room.id && !spect.on ? NET.room.id : null }; }
function setState(st) { soc.state = st; if (soc.N) soc.N.setPresence(presInfo()).catch(() => {}); }
function meParty() { return { name: pubName(), club: pubClub(), code: career.data.club.code || 'MYC' }; }
async function socInit() {
  try { soc.N = await getNet(); } catch { $('frList').innerHTML = '<p class="fr-empty">온라인에 연결하지 못했어요</p>'; return; }
  $('frMy').textContent = soc.N.uid;
  soc.N.setPresence(presInfo()).catch(() => {});
  setInterval(() => { if (soc.N) soc.N.setPresence(presInfo()).catch(() => {}); }, 45000);
  soc.N.watchInbox((k, m) => onInbox(k, m));
  friends().forEach(watchFr); drawFriends(); drawParty();
}
try { $('frMy').textContent = localStorage.getItem('stadium-uid') || '-'; } catch {}
setTimeout(socInit, 2500);
function watchFr(f) { if (!soc.N || soc.unsub[f.code]) return; soc.unsub[f.code] = soc.N.watchPresence(f.code, (v) => { soc.pres[f.code] = v && Date.now() - (v.at || 0) < 120000 ? v : null; if (v && v.name && v.name !== f.name) { f.name = v.name; career.persist(); } drawFriends(); }); }
function addFriend(code, name) { if (!code || code === (soc.N && soc.N.uid)) return false; if (friends().some(f => f.code === code)) return false; friends().push({ code, name: name || '친구' }); career.persist(); watchFr(friends()[friends().length - 1]); drawFriends(); return true; }
function onInbox(k, m) {
  if (!m || !m.from) { soc.N.dropInbox(k); return; }
  if (Date.now() - (m.at || 0) > 7 * 864e5) { soc.N.dropInbox(k); return; }
  if (m.type === 'friendOk') { addFriend(m.from, m.name); hub && hub.toast(`${esc2(m.name)}님과 친구가 됐어요`, 'ok'); soc.N.dropInbox(k); return; }
  if (m.type === 'friend' && friends().some(f => f.code === m.from)) { soc.N.sendInbox(m.from, { type: 'friendOk', name: pubName() }); soc.N.dropInbox(k); return; }
  if (m.type === 'party' && Date.now() - (m.at || 0) > 10 * 60000) { soc.N.dropInbox(k); return; }
  soc.inbox[k] = m; drawFriends();
  hub && hub.toast(m.type === 'party' ? `${esc2(m.name)}님이 파티에 초대했어요` : `${esc2(m.name)}님이 친구 요청을 보냈어요`, 'ok');
}
const stTxt = (v) => !v ? ['오프라인', ''] : v.state === 'match' ? ['경기 중', 'busy'] : v.state === 'queue' ? ['매칭 중', 'busy'] : ['온라인 · 로비', 'on'];
function drawFriends() {
  const reqs = Object.entries(soc.inbox);
  $('frReqWrap').style.display = reqs.length ? '' : 'none';
  $('frReq').innerHTML = reqs.map(([k, m]) => `<div class="fr-it"><div class="av"><img src="${crestSVG('#2a2d34', '#fff', esc2(String(m.name || '?')).slice(0, 2))}" alt=""></div><div class="nm"><b>${esc2(m.name)}</b><small>${m.type === 'party' ? '파티 초대' : '친구 요청'}</small></div><button class="acc" data-fa="ok" data-k="${k}">수락</button><button class="x" data-fa="no" data-k="${k}">✕</button></div>`).join('');
  const fl = friends().slice().sort((a, b) => (soc.pres[b.code] ? 1 : 0) - (soc.pres[a.code] ? 1 : 0));
  const on = fl.filter(f => soc.pres[f.code]).length, pm = soc.party && soc.party.data ? soc.party.data.members || {} : {};
  $('frCnt').textContent = `${on}/${fl.length}`; $('frOn').textContent = on; $('frDot').classList.toggle('on', reqs.length > 0);
  $('frList').innerHTML = fl.length ? fl.map(f => { const v = soc.pres[f.code], [t, c] = stTxt(v), inP = !!pm[f.code], full = Object.keys(pm).length >= 2;
    return `<div class="fr-it"><div class="av"><img src="${crestSVG(v ? '#1d3a8a' : '#2a2d34', '#fff', esc2(String(f.name || '?')).slice(0, 2))}" alt=""><i class="${c}"></i></div><div class="nm"><b>${esc2(f.name)}</b><small>${t}${v && v.club && !badClub(v.club) ? ' · ' + esc2(v.club) : ''}${v && v.div ? ' · 디비전 ' + v.div : ''}</small></div>${inP ? '<button disabled>파티 중</button>' : `<button data-fa="inv" data-c="${f.code}" ${v && v.state === 'lobby' && !full && (!soc.party || soc.party.leader) ? '' : 'disabled'}>파티 초대</button>`}${v && v.state === 'match' && v.room ? `<button data-fa="watch" data-r="${esc2(v.room)}">관전</button>` : ''}<button class="x" data-fa="del" data-c="${f.code}" title="친구 삭제">✕</button></div>`; }).join('') : '<p class="fr-empty">친구 코드를 넣어 친구를 추가해 보세요</p>';
}
function drawParty() {
  const pd = soc.party && soc.party.data, ms = pd ? Object.entries(pd.members || {}) : [];
  if (!pd) { $('frParty').innerHTML = `<h5>파티</h5><div class="pt-row"><div class="pt-slot"><img src="${myLogo()}" alt=""><div><b>${esc2(SMS(settings.name))}</b><small>나</small></div></div><div class="pt-slot empty">친구를 초대해 2인큐</div></div>`; return; }
  const me = soc.N && soc.N.uid, lead = pd.leader;
  const slot = ([u, m]) => `<div class="pt-slot"><img src="${u === me ? myLogo() : crestSVG('#1d3a8a', '#fff', esc2(m.code || 'FC').slice(0, 3))}" alt=""><div><b>${esc2(m.name)}</b><small>${u === lead ? '파티장' : '파티원'}</small></div></div>`;
  $('frParty').innerHTML = `<h5>파티 · ${ms.length}/2</h5><div class="pt-row">${ms.map(slot).join('')}${ms.length < 2 ? '<div class="pt-slot empty">초대 기다리는 중</div>' : ''}</div><div class="pt-act">${soc.party.leader && ms.length === 2 ? '<button class="acc" data-fa="duo">2인큐 라이벌스</button>' : ''}<button data-fa="leave">파티 나가기</button></div>`;
}
function bindParty(id, leader) {
  if (soc.pUnsub) soc.pUnsub(); soc.party = { id, leader, data: null }; setState(soc.state);
  soc.pUnsub = soc.N.watchParty(id, (v) => {
    if (!soc.party || soc.party.id !== id) return;
    if (!v || !v.members || (!leader && !v.members[soc.N.uid])) { const was = soc.party; soc.party = null; if (soc.pUnsub) { soc.pUnsub(); soc.pUnsub = null; } drawParty(); drawFriends(); setState(soc.state); if (was && !leader) { hub && hub.toast('파티가 해산됐어요', 'bad'); if (riv.on && !riv.lead) { rivClose(true); showMenu(); } } return; }
    const prevN = soc.party.data ? Object.keys(soc.party.data.members || {}).length : 0; soc.party.data = v; drawParty(); drawFriends();
    if (leader && prevN < 2 && Object.keys(v.members).length === 2) hub && hub.toast('파티원이 들어왔어요 · 2인큐로 라이벌스를 할 수 있어요', 'ok');
    if (!leader && v.room) { if (!riv.on && mode === 'menu') { hub.playMode('rivals'); } else if (riv.on) rivFollow(v.room, v.team || 0); }
    if (!leader && !v.room && riv.on && !riv.lead && lastRoomState !== 'play') { if (roomUnsub) { roomUnsub(); roomUnsub = null; } if (NET && NET.room.id) NET.leaveRoom().catch(() => {}); rivReset('파티장이 매칭을 취소했어요'); }
  });
}
$('frBtn').addEventListener('click', () => { $('frPanel').classList.toggle('on'); drawFriends(); drawParty(); });
$('frX').addEventListener('click', () => $('frPanel').classList.remove('on'));
$('frMy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('frMy').textContent); hub && hub.toast('내 코드를 복사했어요', 'ok'); } catch {} });
$('frAdd').addEventListener('click', async () => {
  const code = $('frIn').value.trim().replace(/[^a-z0-9]/gi, ''); if (!code || !soc.N) return;
  if (code === soc.N.uid) { $('frIn').value = ''; hub && hub.toast('나는 나의 영원한 친구이자 떠나지 않는 기둥입니다', 'ok'); return; }
  if (friends().some(f => f.code === code)) { hub && hub.toast('이미 친구예요', 'bad'); return; }
  try { await soc.N.sendInbox(code, { type: 'friend', name: pubName() }); $('frIn').value = ''; hub && hub.toast('친구 요청을 보냈어요 · 상대가 수락하면 목록에 떠요', 'ok'); } catch (e) { hub && hub.toast('요청을 못 보냈어요: ' + (e.code || e.message), 'bad'); }
});
$('frPanel').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-fa]'); if (!b || !soc.N) return; const a = b.dataset.fa;
  if (a === 'ok' || a === 'no') { const k = b.dataset.k, m = soc.inbox[k]; delete soc.inbox[k]; soc.N.dropInbox(k); drawFriends(); if (!m || a === 'no') return;
    if (m.type === 'friend') { addFriend(m.from, m.name); soc.N.sendInbox(m.from, { type: 'friendOk', name: pubName() }); hub && hub.toast(`${esc2(m.name)}님과 친구가 됐어요`, 'ok'); }
    else if (m.type === 'party') { if (soc.party) await leaveParty(); const ok = await soc.N.joinParty(m.pid, meParty()).catch(() => false); if (ok) { bindParty(m.pid, false); if (!friends().some(f => f.code === m.from)) addFriend(m.from, m.name); hub && hub.toast('파티에 들어갔어요 · 파티장이 매칭을 시작하면 같이 들어가요', 'ok'); } else hub && hub.toast('파티가 이미 끝났거나 꽉 찼어요', 'bad'); }
    return; }
  if (a === 'inv') { const code = b.dataset.c; if (!soc.party) { const id = await soc.N.createParty(meParty()); bindParty(id, true); } await soc.N.sendInbox(code, { type: 'party', pid: soc.party.id, name: pubName() }); b.disabled = true; b.textContent = '초대함'; hub && hub.toast('파티 초대를 보냈어요', 'ok'); return; }
  if (a === 'del') { const code = b.dataset.c; if (!confirm('친구에서 삭제할까요?')) return; career.data.friends = friends().filter(f => f.code !== code); career.persist(); if (soc.unsub[code]) { soc.unsub[code](); delete soc.unsub[code]; } drawFriends(); return; }
  if (a === 'leave') { await leaveParty(); return; }
  if (a === 'watch') { if (inMatch()) { hub && hub.toast('경기 중에는 관전할 수 없어요', 'bad'); return; } spectStart(b.dataset.r); return; }
  if (a === 'duo') { $('frPanel').classList.remove('on'); hub.playMode('rivals'); }
});
async function leaveParty() { if (!soc.party) return; const p = soc.party; soc.party = null; if (soc.pUnsub) { soc.pUnsub(); soc.pUnsub = null; } await soc.N.leaveParty(p.id, p.leader).catch(() => {}); drawParty(); drawFriends(); setState(soc.state); }
const KIND_LABEL = { '1v1': '1 VS 1', '3v3': '3 VS 3', '5v5': '5 VS 5', '7v7': '7 VS 7', '11': '11 VS 11' };
const kindSlots = (kind) => kind === '1v1' ? [0, 9] : SMALL[kind] ? [0, ...FIELD_ORDER.slice(0, SMALL[kind] - 1)] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const kindMax = (kind) => kind === '1v1' ? 2 : kindSlots(kind).length * 2;
function seatHumans(kind, list) {
  const keep = kindSlots(kind), field = [9, 8, 10, 5, 6, 7, 1, 2, 3, 4].filter(k => keep.includes(k)), seat = {};
  const gkFirst = [...list.filter(([, p]) => p.pos === 'GK'), ...list.filter(([, p]) => p.pos !== 'GK')];
  for (const h of gkFirst) { const want = h[1].pos === 'GK' && seat[0] === undefined ? 0 : field.find(k => seat[k] === undefined); const k = want !== undefined ? want : seat[0] === undefined ? 0 : undefined; if (k !== undefined) seat[k] = h; }
  return seat;
}
let lastRooms = [], rmFilter = 'all';
setInterval(() => { if (!NET || !NET.room.id || !$('waitView').classList.contains('on')) return; const r = NET.room.data; if (!r || Object.keys(r.players || {}).length < 2) { $('wtNet').textContent = ''; return; } const li = NET.linkInfo(); $('wtNet').textContent = li.ok ? '직접 연결(P2P) 됨 · 지연 적음' : '직접 연결 확인 중 · 안 되면 경기 서버 사용'; $('wtNet').className = li.ok ? 'ok' : ''; }, 1000);
function drawRooms() {
  const e = (v) => String(v == null ? '' : v).replace(/[<&"]/g, '');
  const full = (r) => r.n >= kindMax(r.kind);
  const list = lastRooms.filter(r => rmFilter === 'all' || (rmFilter === 'wait' ? r.state !== 'play' : rmFilter === '1v1' ? r.kind === '1v1' : r.kind !== '1v1'));
  $$('#rmTabs button').forEach(b => { b.classList.toggle('on', b.dataset.f === rmFilter); const c = b.querySelector('em'); if (c) c.textContent = lastRooms.filter(r => b.dataset.f === 'all' || (b.dataset.f === 'wait' ? r.state !== 'play' : b.dataset.f === '1v1' ? r.kind === '1v1' : r.kind !== '1v1')).length; });
  $('rmCount').textContent = `방 ${lastRooms.length}개 · 대기 중 ${lastRooms.filter(r => r.state !== 'play').length}개`;
  $('rmList').innerHTML = list.length ? list.map((r, k) => {
    const one = r.kind === '1v1', max = kindMax(r.kind), play = r.state === 'play', lock = r.n >= max;
    return `<div class="rc${play ? ' play' : ''}${lock ? ' full' : ''}">
      <div class="rc-no">${String(k + 1).padStart(3, '0')}</div>
      <div class="rc-main"><div class="rc-top"><span class="k${r.kind !== '11' ? ' k1' : ''}">${KIND_LABEL[r.kind] || '11 VS 11'}</span><span class="st${play ? ' on' : ''}">${play ? '경기 중' : '대기 중'}</span></div>
        <b class="t">${e(r.name) || '이름 없는 방'}</b>
        <div class="rc-host"><i>${e(r.hostName).slice(0, 1) || '?'}</i><span>${e(r.hostName)}</span></div></div>
      <div class="rc-side"><div class="rc-n"><b>${r.n}</b><small>/ ${max}</small></div><div class="rc-bar"><i style="width:${Math.min(100, r.n / max * 100)}%"></i></div>
        <button class="mx-join" data-room="${e(r.id)}" ${lock ? 'disabled' : ''}>${lock ? '꽉 참' : play ? '관전 참가' : '참가'}</button></div></div>`;
  }).join('') : `<div class="rm-empty"><b>${lastRooms.length ? '조건에 맞는 방이 없어요' : '열린 방이 없어요'}</b>오른쪽에서 방을 만들고 친구를 불러 보세요</div>`;
}
$$('#rmTabs button').forEach(b => b.addEventListener('click', () => { rmFilter = b.dataset.f; drawRooms(); }));
$('rmQuick').addEventListener('click', () => { const r = lastRooms.find(x => x.state !== 'play' && x.n < kindMax(x.kind)); const btn = r && $('rmList').querySelector(`button[data-room="${CSS.escape(r.id)}"]`); if (btn) btn.click(); else hub && hub.toast('들어갈 수 있는 방이 없어요. 방을 만들어 보세요', 'bad'); });
$('rmRefresh').addEventListener('click', () => drawRooms());
document.addEventListener('click', (e) => { const h = e.target.closest('.hk[data-hk]'); if (h) { const b = $(h.dataset.hk); if (b && !b.disabled) b.click(); } });
document.addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('input,textarea,select') || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const view = $('waitView').classList.contains('on') ? 'waitView' : $('roomsView').classList.contains('on') ? 'roomsView' : null; if (!view) return;
  const map = view === 'waitView' ? { KeyX: 'wtSwap', KeyG: 'wtGK', KeyI: 'wtInvite', KeyO: 'wtOptBtn', KeyB: 'wtLeave', Escape: 'wtLeave', Enter: 'wtStart' } : { KeyA: 'rmQuick', KeyB: 'rmClose', Escape: 'rmClose' };
  const id = map[e.code]; if (!id) return; const b = $(id); if (b && !b.disabled && b.offsetParent !== null) { e.preventDefault(); b.click(); }
});
window.__rooms = (l) => { lastRooms = l; drawRooms(); };
$('rmClose').addEventListener('click', () => { ov('roomsView', false); if (roomsUnsub) { roomsUnsub(); roomsUnsub = null; } });
$$('#rmKind button').forEach(b => b.addEventListener('click', () => $$('#rmKind button').forEach(x => x.classList.toggle('on', x === b))));
$('rmCreate').addEventListener('click', async () => {
  const N = await getNet(); const kind = $$('#rmKind button').find(b => b.classList.contains('on')).dataset.v;
  try { await N.createRoom($('rmName').value.trim() || '방', kind, myEntry()); enterWait(); } catch (e) { alert('방을 만들지 못했어요: ' + (e.code || e.message)); }
});
$('rmList').addEventListener('click', async (e) => { const b = e.target.closest('button[data-room]'); if (!b) return; const N = await getNet(); try { await N.joinRoom(b.dataset.room, myEntry()); enterWait(); } catch (err) { alert('들어가지 못했어요: ' + (err.code || err.message)); } });
function drawLineup(r, ps, myUid) {
    const esc = (v) => String(v == null ? '' : v).replace(/[<&"]/g, '');
    const LXY = [[50, 88], [85, 68], [62, 72], [38, 72], [15, 68], [72, 46], [50, 54], [28, 46], [82, 22], [50, 15], [18, 22]];
    const FILL = [9, 10, 8, 6, 5, 7, 2, 3, 1, 4, 0];
    const side = (list, away) => {
      const mine = list.some(([u]) => u === myUid), one = r.kind !== '11';
      const O = roomOpts(r), pk = away ? O.sqA : O.sqH, dAi = away ? O.aiA : O.aiH, oc = pk !== 'my' && pk !== 'auto' ? OPP_CLUBS[+pk] : null;
      const sq = oc ? oppSquad(+pk) : pk === 'my' && myUid === r.host ? career.squadCards(pubName()) : mine ? career.squadCards(pubName()) : null;
      const who = seatHumans(r.kind, list); void FILL;
      const ovrs = list.map(([, p]) => p.stats ? ovrOf(p.stats, 'CM') : 60);
      const ovr = ovrs.length ? Math.round(ovrs.reduce((a, b) => a + b, 0) / ovrs.length) : 0;
      const first = list[0] && list[0][1], cl = oc ? { name: oc.name, code: oc.code } : (first && first.club) || {};
      const crest = oc ? oppLogo(+pk) : mine ? myLogo() : first && typeof first.logo === 'string' && first.logo.startsWith('data:image/') ? first.logo : crestSVG(away ? '#0b4ea2' : '#c8102e', '#fff', dispCode(cl.code, 'FC').slice(0, 3));
      const head = `<img src="${crest}" alt=""><b class="o">${list.length ? ovr : oc ? oc.ovr + dAi : '-'}</b><div class="n"><b>${list.length || oc ? esc(oc ? cl.name : dispClub(cl.name, first && first.name)) : '빈 자리'}</b><span>${first ? '감독 ' + esc(SMS(first.name)) : '상대를 기다리는 중…'}</span></div><em>${away ? 'AWAY' : 'HOME'}</em>`;
      const dots = kindSlots(r.kind).map(i => {
        const h = who[i], [x, y] = LXY[i];
        const nm = h ? SMS(h[1].name) : sq ? SMS(sq[i].name) : '스쿼드 선수';
        const ov = h ? (h[1].stats ? ovrOf(h[1].stats, SLOT_POS[i]) : '') : sq ? Math.max(20, Math.min(99, sq[i].ovr + dAi)) : '';
        return `<div class="lu-p${h ? ' hu' : ''}${h && h[0] === myUid ? ' me' : ''}" style="left:${50 + (x - 50) * (0.74 + 0.26 * y / 90)}%;top:${30 + (y - 10) / 80 * 62}%"><i>${esc(SLOT_POS[i])}</i><b>${esc(nm)}</b>${ov ? `<span>${ov}</span>` : ''}${h && h[0] === r.host ? '<em>방장</em>' : ''}</div>`;
      }).join('');
      const foot = `<div><small>감독</small><b>${first ? esc(SMS(first.name)) : '-'}</b></div><div><small>사람</small><b>${list.length}명</b></div><div><small>빈 자리</small><b>${list.length >= kindSlots(r.kind).length ? '-' : 'AI 선수'}</b></div><div class="r"><small>포메이션</small><b>${one ? KIND_LABEL[r.kind] : '4-3-3'}</b></div>`;
      return { head, dots, foot };
    };
    const H = side(ps.filter(([, p]) => !p.team), false), A = side(ps.filter(([, p]) => p.team), true);
    $('wtName').textContent = r.name || '방'; $('wtKind').textContent = KIND_LABEL[r.kind] || '11 VS 11';
    $('wtHomeH').innerHTML = H.head; $('wtHome').innerHTML = H.dots; $('wtHomeF').innerHTML = H.foot;
    $('wtAwayH').innerHTML = A.head; $('wtAway').innerHTML = A.dots; $('wtAwayF').innerHTML = A.foot;
    try { const bg = $('lobbyBg') && $('lobbyBg').src; if (bg) $('waitView').style.setProperty('--lbg', `url("${bg}")`); } catch {}
}
window.__drawLineup = drawLineup; window.__drawOpts = (r) => drawOpts(r);
function drawOpts(r) {
  const O = roomOpts(r), host = NET && NET.room.host, lk = host ? '' : 'disabled';
  const seg = (k, list) => `<div class="wo-s" style="grid-template-columns:repeat(${list.length <= 5 ? list.length : 2},1fr)">${list.map(([v, l, x]) => `<button data-ok="${k}" data-ov="${v}" class="${String(O[k]) === String(v) ? 'on' : ''}" ${lk}>${x || ''}${l}</button>`).join('')}</div>`;
  const clubs = [['my', '방장 클럽'], ['auto', '기본'], ...OPP_CLUBS.map((o, i) => [i, `${o.name} <em>${o.ovr}</em>`, `<i style="--c1:${o.c1};--c2:${o.c2}"></i>`])];
  const row = (t, sub, body) => `<div class="wo-r"><div class="wo-l"><b>${t}</b><small>${sub}</small></div>${body}</div>`;
  $('wtOptWho').textContent = host ? '방장만 바꿀 수 있어요 · 모두에게 바로 적용' : '방장이 정한 설정이에요';
  $('wtOptBody').innerHTML = row('경기 시간', '하프당 실제 시간', seg('half', HALF_LV)) +
    row('홈 팀 스쿼드', 'AI가 채우는 자리의 선수', seg('sqH', clubs)) + row('홈 AI 수준', 'AI 선수 능력치', seg('aiH', AI_LV)) +
    row('원정 팀 스쿼드', 'AI가 채우는 자리의 선수', seg('sqA', clubs)) + row('원정 AI 수준', 'AI 선수 능력치', seg('aiA', AI_LV)) +
    row('연장 · 승부차기', '비기면 연장전 뒤 승부차기', seg('ko', [[0, '없음'], [1, '사용']])) + row('날씨', '경기장 날씨', seg('wx', [[0, '맑음'], [1, '비'], [2, '눈']]));
  const nm = (v) => v === 'my' ? '방장 클럽' : v === 'auto' ? '기본' : (OPP_CLUBS[+v] || {}).name, lv = (d) => (AI_LV.find(a => a[0] === d) || AI_LV[2])[1];
  $('wtOptSum').innerHTML = `<span>경기 시간<b>하프 ${(HALF_LV.find(h => h[0] === O.half) || [0, Math.round(O.half / 60) + '분'])[1]}</b></span><span>홈<b>${nm(O.sqH)} · ${lv(O.aiH)}</b></span><span>원정<b>${nm(O.sqA)} · ${lv(O.aiA)}</b></span>`;
}
$('wtOptBtn').addEventListener('click', () => $('wtOpt').classList.toggle('on'));
$('wtOptX').addEventListener('click', () => $('wtOpt').classList.remove('on'));
$('wtOptBody').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-ok]'); if (!b || b.disabled || !NET || !NET.room.host) return;
  const k = b.dataset.ok, raw = b.dataset.ov, v = k === 'sqH' || k === 'sqA' ? (raw === 'my' || raw === 'auto' ? raw : +raw) : +raw;
  b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
  NET.setOpts({ [k]: v }).catch(err => hub && hub.toast('설정을 저장하지 못했어요: ' + (err.code || err.message), 'bad'));
});
function enterWait() {
  warmServer(); ov('roomsView', false); if (roomsUnsub) { roomsUnsub(); roomsUnsub = null; } ov('waitView', true); lastRoomState = 'wait';
  roomUnsub = NET.watchRoom((r) => {
    if (!r) { leaveMatch(lastRoomState === 'play' ? '방장이 나가서 경기가 끝났어요 (기권승)' : '방이 닫혔어요'); return; }
    const ps = Object.entries(r.players || {}).sort((a, b) => (a[1].joinedAt || 0) - (b[1].joinedAt || 0));
    drawLineup(r, ps, NET.uid); drawOpts(r);
    if (ps.length >= 2 && r.state === 'wait') NET.prewarm();
    const cnt = [ps.filter(([, p]) => !p.team).length, ps.filter(([, p]) => p.team).length], cap = kindSlots(r.kind).length;
    const okStart = r.kind === '1v1' ? cnt[0] === 1 && cnt[1] === 1 : ps.length >= 1 && cnt[0] <= cap && cnt[1] <= cap;
    const meP = (r.players || {})[NET.uid]; $('wtGK').classList.toggle('on', !!(meP && meP.pos === 'GK')); $('wtGK').textContent = meP && meP.pos === 'GK' ? '골키퍼 그만하기' : '골키퍼 하기';
    $('wtStart').style.display = NET.room.host ? '' : 'none'; $('wtStart').disabled = !okStart;
    $('wtMsg').textContent = NET.room.host ? (okStart ? '준비 완료!' : r.kind === '1v1' ? '양쪽 팀에 한 명씩 있어야 시작할 수 있어요' : `한 팀은 ${cap}명까지예요 · 팀 바꾸기로 맞춰 주세요`) : '방장이 시작하면 경기가 열려요';
    if (r.state === 'play' && lastRoomState === 'play' && r.net === 'server' && !serverMode) switchToServer(r);
    if (r.state === 'play' && lastRoomState !== 'play') { lastRoomState = 'play'; ov('waitView', false); if (r.net === 'server') startServerMatch(r); else if (NET.room.host) startHostMatch(r); else startClientMatch(r); }
    else if (r.state === 'wait' && lastRoomState === 'play') { lastRoomState = 'wait'; leaveToWait(); }
    if (NET.room.host && hosting && r.state === 'play') syncRemoteHumans(r);
  });
}
$('wtGK').addEventListener('click', () => { const r = NET.room.data; if (!r) return; const me = (r.players || {})[NET.uid]; if (me) NET.setPos(me.pos === 'GK' ? null : 'GK'); });
$('wtInvite').addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}?room=${encodeURIComponent(NET.room.id)}`;
  try { await navigator.clipboard.writeText(url); hub && hub.toast('초대 링크를 복사했어요. 친구에게 보내 주세요', 'ok'); } catch { prompt('이 링크를 친구에게 보내 주세요', url); }
});
$('wtSwap').addEventListener('click', () => { const r = NET.room.data; if (!r) return; const me = (r.players || {})[NET.uid]; if (me) NET.setTeam(me.team ? 0 : 1); });
$('wtStart').addEventListener('click', async () => {
  const r = NET.room.data; if (!r) return;
  $('wtStart').disabled = true; $('wtMsg').textContent = '경기 서버 연결 중...';
  const alive = await serverAlive();
  const half = roomOpts(r).half;
  await netStart(buildLineup(r), half, alive, Object.keys(r.players || {}).length);
});
$('wtLeave').addEventListener('click', () => leaveMatch());
$('leaveBtn').addEventListener('click', () => leaveMatch());
$('resumeBtn').addEventListener('click', () => { if (inMatch()) { audio.start(); hideMenu(); } });
function leaveToWait() { pzReset(); if (NET) NET.matchRelease(); hosting = false; serverMode = false; endBroadcast(); if (ws && ws.close) try { ws.close(); } catch {} ws = null; mode = 'menu'; view = sim; myIdx = -1; me = null; try { document.exitPointerLock(); } catch {} $('menu').style.display = 'grid'; renderCareer(); ov('waitView', true); }
async function leaveMatch(msg) {
  if (spect.on) { spectStop(); return; }
  mgrClose();
  const wasIn = inMatch(); pzReset(); if (typeof setState === 'function') setState('lobby');
  hosting = false; if (roomUnsub) { roomUnsub(); roomUnsub = null; }
  try { if (NET) await NET.leaveRoom(); } catch {}
  ov('waitView', false); endBroadcast();
  if (ws && ws.close) try { ws.close(); } catch {}
  ws = null; serverMode = false;
  mode = 'menu'; view = sim; myIdx = -1; me = null;
  if (msg && wasIn) showMsg(msg, '', 3);
  showMenu();
}
const AI_LV = [[-12, '아마추어'], [-6, '세미프로'], [0, '프로'], [6, '월드클래스'], [12, '레전드']];
const HALF_LV = [[120, '2분'], [180, '3분'], [240, '4분'], [360, '6분'], [480, '8분'], [600, '10분']];
function roomOpts(r) {
  const o = (r && r.opts) || {}, ht = (((r && r.players) || {})[r && r.host] || {}).team ? 1 : 0;
  return { half: +o.half || settings.half, sqH: o.sqH ?? (ht === 0 ? 'my' : 'auto'), sqA: o.sqA ?? (ht === 1 ? 'my' : 'auto'), aiH: +o.aiH || 0, aiA: +o.aiA || 0, ko: +o.ko || 0, wx: +o.wx || 0 };
}
const squadPick = (v, r) => typeof v === 'string' && v.startsWith('p:') ? ((((r && r.players) || {})[v.slice(2)] || {}).sq || oppSquad(1)) : v === 'my' ? career.squadCards(settings.name) : oppSquad(v === 'auto' || v === undefined ? 1 : +v);
function aiBoost(c, d) { if (!d || !c || c.uid) return c; const st = {}; for (const k in c.stats) st[k] = Math.max(20, Math.min(99, Math.round(c.stats[k] + d))); return { ...c, stats: st, ovr: ovrOf(st, c.pos) }; }
function buildLineup(r) {
  const ps = Object.entries(r.players || {}), kind = r.kind;
  const home = ps.filter(([, p]) => !p.team), away = ps.filter(([, p]) => p.team);
  const hostP = (r.players || {})[r.host] || {}, awayCap = (away[0] || [])[1] || {};
  const hostTeam = hostP.team ? 1 : 0;
  const O = roomOpts(r), pickT = [O.sqH, O.sqA];
  const squads = pickT.map(v => squadPick(v, r).map(c => ({ name: SMS(c.name), pos: c.pos, stats: c.stats, ovr: c.ovr })));
  const humans = [home, away];
  const teams = [0, 1].map(t => {
    const cards = squads[t].map(c => ({ ...c }));
    const seat = seatHumans(kind, humans[t]);
    for (const [k, [u, p]] of Object.entries(seat)) { const slot = +k; cards[slot] = { name: SMS(p.name), pos: SLOT_POS[slot], stats: p.stats, ovr: ovrOf(p.stats || {}, SLOT_POS[slot]), uid: u }; }
    for (let k = 0; k < cards.length; k++) cards[k] = aiBoost(cards[k], t ? O.aiA : O.aiH);
    const pk = pickT[t], pp = typeof pk === 'string' && pk.startsWith('p:') ? (r.players || {})[pk.slice(2)] : null, oc = !pp && pk !== 'my' && pk !== 'auto' ? OPP_CLUBS[+pk] : null;
    const club = pp ? { name: dispClub(pp.club && pp.club.name, pp.name), code: dispCode(pp.club && pp.club.code, t ? 'AWY' : 'HOM') } : pk === 'my' ? { name: clubName(), code: career.data.club.code } : oc ? { name: oc.name, code: oc.code } : (() => { const h = (humans[t][0] || [])[1]; return h && h.club ? { name: dispClub(h.club.name, h.name), code: h.club.code || (t ? 'AWY' : 'HOM') } : { name: t ? 'AWAY FC' : 'HOME FC', code: t ? 'AWY' : 'HOM' }; })();
    const ft = pp ? { form: pp.form, tac: pp.tac } : pk === 'my' ? { form: career.data.form, tac: career.data.tac } : oc ? { form: Object.keys(FORMS)[(+pk) % 5], tac: {} } : (() => { const h = (humans[t][0] || [])[1]; return h ? { form: h.form, tac: h.tac } : { form: '4-3-3', tac: {} }; })();
    return { name: club.name, code: club.code, form: ft.form || '4-3-3', tac: ft.tac || {}, cards: kind === '11' ? cards : kindSlots(kind).map(k => cards[k]) };
  });
  void awayCap;
  return JSON.stringify({ kind, teams });
}
function lineupForView(lu) {
  const L = JSON.parse(lu);
  L.teams.forEach((t, i) => {
    const oi = OPP_CLUBS.findIndex(o => o.code === t.code && o.name === t.name);
    const hp = Object.values(((NET && NET.room.data) || {}).players || {}).find(p => (p.team ? 1 : 0) === i && p.club && p.club.code === t.code && typeof p.logo === 'string' && p.logo.startsWith('data:image/'));
    const mineT = NET && NET.uid ? t.cards.some(c => c && c.uid === NET.uid) : i === 0;
    t.logo = mineT ? myLogo() : hp ? hp.logo : oi >= 0 ? oppLogo(oi) : shieldLogo(t.code, i ? '#f2f2f2' : '#c8102e', i ? '#1b2a55' : '#ffffff');
    t.cards = t.cards.map(c => c.uid === (NET && NET.uid) ? { ...career.meCard(pubName()), pos: c.pos } : c);
  });
  return L;
}
function shieldLogo(code, c1, c2) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 120"><path d="M50 4 L94 18 V60 C94 88 72 106 50 116 C28 106 6 88 6 60 V18 Z" fill="${c1}" stroke="${c2}" stroke-width="5"/><text x="50" y="70" text-anchor="middle" font-family="Oswald,Arial" font-weight="700" font-size="28" fill="${c2}">${String(code || '').replace(/[<&"]/g, '')}</text></svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}
function startHostMatch(r) {
  const L = JSON.parse(r.lineup || '{}'); const kind = r.kind;
  const sq = (t) => { const c = L.teams[t].cards, ks = kindSlots(kind); return kind === '11' ? c : SLOT_POS.map((_, i) => ks.includes(i) ? c[ks.indexOf(i)] : null); };
  sim = new Sim({ halfSeconds: r.half || settings.half, seed: (Math.random() * 1e9) | 0, mode: kind, teamNames: [L.teams[0].name, L.teams[1].name], squads: [sq(0).map(c => c && { name: c.name, stats: c.stats }), sq(1).map(c => c && { name: c.name, stats: c.stats })], knockout: !!roomOpts(r).ko, forms: [L.teams[0].form, L.teams[1].form], tacs: [L.teams[0].tac, L.teams[1].tac] });
  applyWeather(roomOpts(r).wx);
  turfDmg.reset(); soloKind = kind; MS.reset(); setState('match'); setHudTeams([L.teams[0].name, L.teams[1].name], [L.teams[0].code, L.teams[1].code]);
  view = sim; mode = 'solo'; myId = NET.uid; hosting = true; hostEvents = []; pubAcc = 0;
  const ps = r.players || {};
  for (const [u, p] of Object.entries(ps).sort((a, b) => (b[1].pos === 'GK') - (a[1].pos === 'GK'))) sim.addHuman(u, p.team ? 1 : 0, SMS(p.name), p.stats, p.pos);
  startTeams = [0, 1].map(t => Object.values(ps).filter(p => (p.team ? 1 : 0) === t).length);
  myIdx = sim.humanIndex(myId);
  pzReset(); NET.matchHold();
  NET.hostListen((u, d) => { pz.guest[u] = performance.now(); sim.setHumanState(u, d); }, (u, a) => { pz.guest[u] = performance.now(); sim.humanAction(u, a); });
  myGoals = 0; rewarded = false; rebuildNames();
  if (myIdx >= 0) { const p = sim.players[myIdx]; input.yaw = p.yaw; input.pitch = -0.12; }
  $('menu').style.display = 'none'; startBroadcast(lineupForView(r.lineup));
}
function syncRemoteHumans(r) {
  const ps = r.players || {};
  for (const [u, p] of Object.entries(ps)) if (sim.humanIndex(u) < 0 && !pz.kicked[u]) { sim.addHuman(u, p.team ? 1 : 0, SMS(p.name), p.stats, p.pos); rebuildNames(); }
  for (const pl of sim.players) if (pl.human && !ps[pl.human]) { sim.removeHuman(pl.human); rebuildNames(); }
  if (!sim.m.forfeit && sim.m.phase !== 'fulltime' && startTeams) {
    const now = [0, 1].map(t => Object.values(ps).filter(p => (p.team ? 1 : 0) === t).length);
    for (const t of [0, 1]) if (startTeams[t] > 0 && now[t] === 0 && now[1 - t] > 0) { sim.forfeit(t); break; }
  }
}
let startTeams = null;
const _tv = new THREE.Vector3();
let hlRec = null, hlQ = [], hlPlaying = false, pressAcc = 0;
function ctlTick(dt) {
  if (myIdx < 0 || !view.players[myIdx] || (mode !== 'solo' && mode !== 'online')) { input.jk = false; return; }
  const b = view.ball, h = b.held >= 0 ? b.held : b.ctrl, hp = h >= 0 ? view.players[h] : null;
  input.jk = !!input.walk && !!hp && hp.team !== view.players[myIdx].team && view.m.phase === 'play';
  if (mode === 'solo' && sim.players[myIdx]) sim.players[myIdx].jk = input.jk;
  pressAcc += dt;
  if (input.press && pressAcc > 0.3 && hp && hp.team !== view.players[myIdx].team) { pressAcc = 0; act({ a: 'press' }); if (!input._pr) showPrompt('<b style="color:#5ac8fa">협력 압박</b>', 0.6); }
  input._pr = !!input.press;
}
const MS = {
  P: [], T: [], pend: null, shot: null, lastPass: null, poss: [0, 0], hl: [], last: null,
  reset() { this.P = []; this.T = [0, 1].map(() => ({ sh: 0, on: 0, pass: 0, ok: 0, tk: 0, fl: 0, off: 0 })); this.pend = this.shot = this.lastPass = null; this.poss = [0, 0]; this.hl = []; hlRec = null; this.last = null; },
  ensure() { const n = view.players.length; if (this.P.length !== n) { this.P = Array.from({ length: n }, () => ({ pass: 0, ok: 0, sh: 0, on: 0, g: 0, a: 0, tk: 0, sv: 0, fl: 0, yc: 0, rc: 0 })); if (!this.T.length) this.reset(); } },
  ev(e) {
    if (mode === 'menu') return; this.ensure();
    const P = this.P, T = this.T, pl = (i) => view.players[i];
    switch (e.type) {
      case 'kickoff': break;
      case 'kick': { const p = pl(e.p); if (!p || !P[e.p]) break; this.pend = null;
        if (e.k === 'shot' || e.k === 'header' || e.k === 'chip' || e.k === 'lowshot') { P[e.p].sh++; T[p.team].sh++; this.shot = { p: e.p, t: p.team }; }
        else if (e.k !== 'throw') { P[e.p].pass++; T[p.team].pass++; this.pend = { p: e.p, t: p.team }; }
        break; }
      case 'touch': { const p = pl(e.p); if (!p) break;
        if (this.pend) { if (p.team === this.pend.t && e.p !== this.pend.p) { P[this.pend.p].ok++; T[this.pend.t].ok++; this.lastPass = { p: this.pend.p, t: this.pend.t, at: performance.now() }; } this.pend = null; }
        if (this.shot && p.team !== this.shot.t) this.shot = null;
        break; }
      case 'save': if (this.shot) { P[this.shot.p].on++; T[this.shot.t].on++; this.shot = null; } if (P[e.p]) P[e.p].sv++; break;
      case 'tackle': if (P[e.p] && pl(e.p)) { P[e.p].tk++; T[pl(e.p).team].tk++; } break;
      case 'foul': if (P[e.off] && pl(e.off)) { P[e.off].fl++; T[pl(e.off).team].fl++; } break;
      case 'card': if (P[e.p]) { if (e.color === 'red') P[e.p].rc++; else P[e.p].yc++; } break;
      case 'offside': T[e.team].off++; this.pend = null; break;
      case 'goal': { if (!e.own && P[e.p]) { P[e.p].g++; P[e.p].on++; T[e.team].on++; } this.shot = null;
        const lp = this.lastPass; if (!e.own && lp && lp.t === e.team && lp.p !== e.p && performance.now() - lp.at < 12000 && P[lp.p]) P[lp.p].a++; this.lastPass = null; break; }
    }
  },
  tick(dt) { if (mode === 'menu' || view.m.phase !== 'play') return; const b = view.ball, h = b.held >= 0 ? b.held : b.ctrl; if (h >= 0 && view.players[h]) this.poss[view.players[h].team] += dt; },
  rate(i, sc) {
    const s = this.P[i], p = view.players[i]; if (!s || !p) return 6; const ga = sc[1 - p.team], gf = sc[p.team];
    let r = 6.2 + s.g * 1.1 + s.a * 0.7 + s.on * 0.2 + (s.sh - s.on) * 0.04 + s.ok * 0.035 - (s.pass - s.ok) * 0.07 + s.tk * 0.18 + s.sv * 0.4 - s.fl * 0.12 - s.yc * 0.4 - s.rc * 1.6 + (gf > ga ? 0.3 : gf < ga ? -0.3 : 0);
    if (p.role === 'GK' || p.role === 'DF') r += ga === 0 ? 0.6 : -0.25 * ga;
    return Math.max(3, Math.min(10, r));
  },
  cardReport(my) {
    this.ensure(); const cards = {}, played = [];
    view.players.forEach((p, i) => { if (p.team !== my || p.gone) return; played.push(p.k); const s = this.P[i]; if (s.rc) cards[p.k] = 'red'; else if (s.yc) cards[p.k] = 'yellow'; });
    return { cards, played };
  },
  show(o) {
    this.ensure(); this.last = o; const sc = o.sc, my = o.my;
    if (!$('mst')) { const st = document.createElement('style'); st.textContent = `#mst{position:fixed;inset:0;z-index:60;display:none;align-items:center;justify-content:center;background:rgba(4,7,12,.72);backdrop-filter:blur(8px);color:#fff;font-family:"Noto Sans KR",sans-serif}#mst.on{display:flex}
#mst .mc{width:min(980px,94vw);max-height:92vh;overflow:auto;background:linear-gradient(160deg,#141b28,#0b0f17);border:1px solid rgba(255,255,255,.08);border-radius:16px;padding:22px 26px;box-shadow:0 30px 80px rgba(0,0,0,.6)}
#mst h2{margin:0;font:italic 700 15px Oswald,sans-serif;letter-spacing:.4em;color:#d4ff00}#mst .sb{display:flex;align-items:center;justify-content:center;gap:26px;margin:10px 0 4px}#mst .sb b{font:italic 700 54px/1 Oswald,sans-serif}#mst .sb span{font:700 18px Oswald,sans-serif;letter-spacing:.08em;min-width:170px}#mst .sb span:first-child{text-align:right}
#mst .mpk{text-align:center;color:#d4ff00;font:700 14px Oswald,sans-serif;letter-spacing:.2em;min-height:18px}#mst .gr{display:grid;grid-template-columns:1fr 1.15fr;gap:22px;margin-top:14px}
#mst .row{display:grid;grid-template-columns:42px 1fr 42px;align-items:center;gap:10px;margin:7px 0;font-size:13px}#mst .row b{font:700 16px Oswald,sans-serif}#mst .row b:last-child{text-align:right}#mst .row div{position:relative;text-align:center;color:rgba(255,255,255,.75)}
#mst .bar{display:flex;height:5px;border-radius:3px;overflow:hidden;margin-top:4px;background:rgba(255,255,255,.1)}#mst .bar i{background:var(--c0)}#mst .bar s{background:var(--c1);margin-left:auto}
#mst .pls{max-height:260px;overflow:auto}#mst .pl{display:grid;grid-template-columns:34px 1fr auto 46px;gap:8px;align-items:center;padding:6px 8px;border-radius:8px;font-size:13px}#mst .pl:nth-child(odd){background:rgba(255,255,255,.03)}#mst .pl em{font-style:normal;color:rgba(255,255,255,.5);font-size:11px}#mst .pl .rt{font:700 16px Oswald,sans-serif;text-align:center;border-radius:6px;padding:2px 0}
#mst .motm{display:flex;align-items:center;gap:14px;margin-top:14px;padding:12px 16px;border-radius:12px;background:linear-gradient(90deg,rgba(212,255,0,.16),rgba(212,255,0,.02));border:1px solid rgba(212,255,0,.3)}#mst .motm small{display:block;font:700 11px Oswald,sans-serif;letter-spacing:.35em;color:#d4ff00}#mst .motm b{font-size:20px}#mst .motm .rt{margin-left:auto;font:italic 700 34px Oswald,sans-serif;color:#d4ff00}
#mst .rep{margin-top:12px;font-size:13px;color:#ffb35a}#mst .rep div{margin:3px 0}#mst .cmp{margin-top:10px;font-size:14px;color:#9fe8ff}#mst .ft{display:flex;justify-content:flex-end;gap:10px;margin-top:18px}#mst button{font:700 14px "Noto Sans KR",sans-serif;padding:11px 20px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:#fff;cursor:pointer}#mst button.acc{background:#d4ff00;color:#0b1220;border-color:#d4ff00}#mst button:disabled{opacity:.35;cursor:default}
#mst .tb{display:flex;gap:6px;margin-bottom:8px}#mst .tb button{padding:6px 12px;font-size:12px}#mst .tb button.on{background:rgba(212,255,0,.15);border-color:#d4ff00}`;
      document.head.appendChild(st); const d = document.createElement('div'); d.id = 'mst'; document.body.appendChild(d);
      d.addEventListener('click', (e) => { const b = e.target.closest('button[data-m]'); if (!b) return; const a = b.dataset.m;
        if (a === 'ok') { d.classList.remove('on'); const n = this.last && this.last.next; if (this.last) this.last.next = null; if (n) n(); }
        else if (a === 'hl') { d.classList.remove('on'); hlStart(); }
        else if (a === 'tm') { this.tab = +b.dataset.t; this.render(); } }); }
    this.tab = my; this.render(); $('mst').classList.add('on'); try { document.exitPointerLock(); } catch {}
  },
  reopen() { if (this.last) { this.render(); $('mst').classList.add('on'); } },
  render() {
    const o = this.last, sc = o.sc, T = this.T, P = this.P, t0 = teamInfo(0), t1 = teamInfo(1), tot = (this.poss[0] + this.poss[1]) || 0; if (!tot) this.poss = [1, 1];
    const pct = (a, b) => (a + b) ? Math.round(a / (a + b) * 100) : 50;
    const rows = [['점유율', Math.round(this.poss[0] / (tot || 2) * 100) + '%', Math.round(this.poss[1] / (tot || 2) * 100) + '%', this.poss[0] / (tot || 2)],
      ['슈팅', T[0].sh, T[1].sh], ['유효 슈팅', T[0].on, T[1].on], ['패스', T[0].pass, T[1].pass],
      ['패스 성공률', (T[0].pass ? Math.round(T[0].ok / T[0].pass * 100) : 0) + '%', (T[1].pass ? Math.round(T[1].ok / T[1].pass * 100) : 0) + '%', (T[0].pass ? T[0].ok / T[0].pass : 0) / (((T[0].pass ? T[0].ok / T[0].pass : 0) + (T[1].pass ? T[1].ok / T[1].pass : 0)) || 1)],
      ['태클 성공', T[0].tk, T[1].tk], ['파울', T[0].fl, T[1].fl], ['오프사이드', T[0].off, T[1].off]];
    const rowH = rows.map(([n, a, b, f]) => { const k = f ?? pct(+a || 0, +b || 0) / 100; return `<div class="row"><b>${a}</b><div>${n}<div class="bar"><i style="width:${(k * 100).toFixed(0)}%"></i><s style="width:${(100 - k * 100).toFixed(0)}%"></s></div></div><b>${b}</b></div>`; }).join('');
    const all = view.players.map((p, i) => ({ p, i, r: this.rate(i, sc) })).filter(x => !x.p.gone && P[x.i] && (x.p.k !== undefined));
    const motm = all.slice().sort((a, b) => b.r - a.r)[0];
    const col = (r) => r >= 8 ? '#2fd36b' : r >= 7 ? '#a6e22e' : r >= 6 ? '#f2d24b' : '#ff7b5a';
    const list = all.filter(x => x.p.team === this.tab).sort((a, b) => b.r - a.r).map(x => { const s = P[x.i], st = [s.g && `골 ${s.g}`, s.a && `도움 ${s.a}`, s.sh && `슈팅 ${s.sh}`, s.pass && `패스 ${s.ok}/${s.pass}`, s.tk && `태클 ${s.tk}`, s.sv && `선방 ${s.sv}`, s.yc && '경고', s.rc && '퇴장'].filter(Boolean).join(' · ');
      return `<div class="pl"><em>${esc2(x.p.role)}</em><span>${esc2(x.p.num)} ${esc2(x.p.name)}${x.i === myIdx ? ' <em>(나)</em>' : ''}<br><em>${st || '-'}</em></span><span>${motm && x.i === motm.i ? '<em style="color:#d4ff00">MOTM</em>' : ''}</span><span class="rt" style="background:${col(x.r)}22;color:${col(x.r)}">${x.r.toFixed(1)}</span></div>`; }).join('');
    $('mst').innerHTML = `<div class="mc" style="--c0:${t0.c || '#c8102e'};--c1:${t1.c || '#2a4bb0'}"><h2>MATCH REPORT</h2>
      <div class="sb"><span>${esc2(t0.n)}</span><b>${sc[0]} - ${sc[1]}</b><span>${esc2(t1.n)}</span></div><div class="mpk">${o.pens ? `승부차기 ${o.pens[0]} - ${o.pens[1]}` : ''}</div>
      ${motm ? `<div class="motm"><div><small>MAN OF THE MATCH</small><b>${esc2(motm.p.num)} ${esc2(motm.p.name)}</b></div><div class="rt">${motm.r.toFixed(1)}</div></div>` : ''}
      <div class="gr"><div>${rowH}</div><div><div class="tb"><button data-m="tm" data-t="0" class="${this.tab === 0 ? 'on' : ''}">${esc2(t0.n)}</button><button data-m="tm" data-t="1" class="${this.tab === 1 ? 'on' : ''}">${esc2(t1.n)}</button></div><div class="pls">${list}</div></div></div>
      ${o.rep && o.rep.length ? `<div class="rep">${o.rep.map(x => `<div>⚠ ${esc2(x)}</div>`).join('')}</div>` : ''}${o.cmp ? `<div class="cmp">${esc2(o.cmp)}</div>` : ''}
      <div class="ft"><button data-m="hl" ${this.hl.length ? '' : 'disabled'}>하이라이트 보기 (${this.hl.length})</button><button data-m="ok" class="acc">계속</button></div></div>`;
  },
};
MS.reset();
let hlMenu = false;
{ const b = document.createElement('button'); b.id = 'hlSkip'; b.textContent = '하이라이트 닫기'; b.addEventListener('click', () => { if (hlPlaying) hlStop(); }); document.body.appendChild(b); }
function hlHideUI(on) {
  if (on) { hlMenu = menuEl.style.display !== 'none'; menuEl.style.display = 'none'; document.body.classList.remove('menu-on'); document.body.classList.add('hl-on'); try { document.exitPointerLock(); } catch {} }
  else { document.body.classList.remove('hl-on'); if (hlMenu) { menuEl.style.display = 'grid'; document.body.classList.add('menu-on'); } hlMenu = false; }
}
function hlStop() { hlQ = []; hlPlaying = false; replay.on = false; replay.paused = false; replay.cam = null; camInit = false; gfx.replayOn(false); gfx.box(false); if (camera.fov !== 70) { camera.fov = 70; camera.updateProjectionMatrix(); } hlHideUI(false); MS.reopen(); }
function hlStart() { hlQ = MS.hl.slice(); hlPlaying = true; hlHideUI(true); hlNext(); }
function hlNext() {
  const c = hlQ.shift(); if (!c || !c.frames || c.frames.length < 5) { if (hlQ.length) return hlNext(); hlStop(); return; }
  replay.frames = c.frames; replay.scorer = c.scorer >= 0 ? c.scorer : -1; replay.tcol = c.team === 0 ? '#c8102e' : '#2a4bb0';
  replay.on = true; replay.paused = true; replay.cam = 'wide'; replay.total = 0; replay.px = undefined; replay.t2 = 0; replay.camInit = false;
  planReplay(); gfx.replayOn(true, { score: c.score }); gfx.box(true); gfx.doWipe('HIGHLIGHT', replay.tcol);
}
const mgr = { on: false, out: -1, tab: 'sub' };
function mgrOK() { return mode === 'solo' && !hosting && soloKind === '11' && myIdx >= 0 && sim.m.phase !== 'fulltime'; }
function mgrClose() { mgr.on = false; const d = $('mgr'); if (d) d.classList.remove('on'); }
function mgrToggle() {
  if (mgr.on) { mgrClose(); requestLock(); return; }
  if (!mgrOK()) { showPrompt(mode === 'online' || hosting ? '온라인 경기에서는 교체·전술을 바꿀 수 없어요' : 'AI 경기 중에만 쓸 수 있어요', 1.4); return; }
  if (!$('mgr')) { const st = document.createElement('style'); st.textContent = `#mgr{position:fixed;inset:0;z-index:58;display:none;align-items:center;justify-content:center;background:rgba(4,7,12,.7);backdrop-filter:blur(6px);color:#fff;font-family:"Noto Sans KR",sans-serif}#mgr.on{display:flex}
#mgr .mc{width:min(920px,94vw);max-height:90vh;overflow:auto;background:linear-gradient(160deg,#141b28,#0b0f17);border:1px solid rgba(255,255,255,.08);border-radius:16px;padding:20px 24px}#mgr h2{margin:0 0 12px;font:italic 700 15px Oswald,sans-serif;letter-spacing:.4em;color:#d4ff00}
#mgr .tb{display:flex;gap:8px;margin-bottom:14px}#mgr button{font:600 13px "Noto Sans KR",sans-serif;padding:8px 14px;border-radius:9px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:#fff;cursor:pointer}#mgr button.on{background:rgba(212,255,0,.16);border-color:#d4ff00}#mgr button:disabled{opacity:.35;cursor:default}
#mgr .cols{display:grid;grid-template-columns:1fr 1fr;gap:18px}#mgr .it{display:grid;grid-template-columns:44px 1fr 90px;gap:8px;align-items:center;width:100%;text-align:left;margin:3px 0}#mgr .it em{font-style:normal;font-size:11px;color:rgba(255,255,255,.55)}#mgr .st{height:5px;border-radius:3px;background:rgba(255,255,255,.12);overflow:hidden}#mgr .st i{display:block;height:100%;background:linear-gradient(90deg,#ff5a5a,#f2d24b,#2fd36b)}
#mgr h4{margin:4px 0 8px;font-size:13px;color:rgba(255,255,255,.7)}#mgr .fm{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}#mgr .ft{display:flex;justify-content:space-between;align-items:center;margin-top:16px;font-size:12px;color:rgba(255,255,255,.55)}`;
    document.head.appendChild(st); const d = document.createElement('div'); d.id = 'mgr'; document.body.appendChild(d);
    d.addEventListener('click', (e) => { const b = e.target.closest('button[data-g]'); if (!b || b.disabled) return; const g = b.dataset.g, v = b.dataset.v, my = sim.players[myIdx].team;
      if (g === 'tab') mgr.tab = v;
      else if (g === 'out') mgr.out = +v;
      else if (g === 'in' && mgr.out >= 0) { const c = career.card(v), q = sim.players[mgr.out]; if (c && q && sim.substitute(mgr.out, c)) { career.subIn(q.k, c.id); for (const e2 of sim.events) handleEvent(e2); sim.events.length = 0; } mgr.out = -1; }
      else if (g === 'form') { career.setForm(v); sim.setForm(my, v); }
      else if (g === 'att' || g === 'press') { career.setTac({ [g]: +v }); sim.setTac(my, { [g]: +v }); }
      else if (g === 'x') { mgrClose(); requestLock(); return; }
      mgrDraw(); }); }
  mgr.on = true; mgr.out = -1; mgrDraw(); $('mgr').classList.add('on'); try { document.exitPointerLock(); } catch {}
}
function mgrDraw() {
  const my = sim.players[myIdx].team, F = career.data.form, tc = sim.tac[my], left = 5 - sim.subs[my];
  let body = '';
  if (mgr.tab === 'sub') {
    const field = sim.players.filter(p => p.team === my && sim.active(p)).map(p => `<button class="it${mgr.out === p.i ? ' on' : ''}" data-g="out" data-v="${p.i}" ${p.human ? 'disabled' : ''}><em>${esc2((FORM_POS[F] || SLOT_POS)[p.k] || p.role)}</em><span>${esc2(p.num)} ${esc2(p.name)}${p.human ? ' <em>(나)</em>' : ''}</span><span class="st"><i style="width:${Math.round(Math.max(0, 1 - p.fat * 4.5) * 100)}%"></i></span></button>`).join('');
    const bench = career.subBench().slice(0, 14).map(c => `<button class="it" data-g="in" data-v="${c.id}" ${mgr.out >= 0 && left > 0 ? '' : 'disabled'}><em>${esc2(c.pos)}</em><span>${esc2(c.name)}</span><span><b>${c.ovr}</b></span></button>`).join('') || '<p style="font-size:13px;opacity:.6">교체할 선수가 없어요 · 클럽 선수를 영입하세요</p>';
    body = `<div class="cols"><div><h4>경기장 선수 · 체력 (바꿀 선수 선택)</h4>${field}</div><div><h4>교체 명단 · 남은 교체 ${left}회</h4>${bench}</div></div>`;
  } else {
    const seg = (g, list, cur) => `<div class="fm">${list.map(([v, l]) => `<button data-g="${g}" data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    body = `<h4>포메이션</h4>${seg('form', Object.keys(FORMS).map(f => [f, f]), F)}<h4>공격 성향</h4>${seg('att', [[-1, '수비적'], [0, '균형'], [1, '공격적']], tc.att)}<h4>압박 강도</h4>${seg('press', [[-1, '물러서기'], [0, '보통'], [1, '강한 압박']], tc.press)}`;
  }
  $('mgr').innerHTML = `<div class="mc"><h2>경기 관리</h2><div class="tb"><button data-g="tab" data-v="sub" class="${mgr.tab === 'sub' ? 'on' : ''}">선수 교체</button><button data-g="tab" data-v="tac" class="${mgr.tab === 'tac' ? 'on' : ''}">포메이션 · 전술</button></div>${body}<div class="ft"><span>경기는 멈춰 있어요 · M 키로 닫기</span><button data-g="x">경기로 돌아가기</button></div></div>`;
}
const wx = { kind: 0, pts: null, vel: null };
function applyWeather(v) {
  let k = typeof v === 'number' ? v : v === 'rain' ? 1 : v === 'snow' ? 2 : v === 'random' ? [0, 0, 1, 2][Math.floor(Math.random() * 4)] : 0;
  if (wx.pts) { scene.remove(wx.pts); wx.pts.geometry.dispose(); wx.pts.material.dispose(); wx.pts = null; }
  wx.kind = k; hemi.intensity = k === 1 ? 0.5 : 0.7; renderer.toneMappingExposure = k === 1 ? 0.82 : k === 2 ? 0.95 : 1.0; if (!scene.fog.near0) { scene.fog.near0 = scene.fog.near; scene.fog.far0 = scene.fog.far; }
  scene.fog.near = scene.fog.near0 * (k === 1 ? 0.55 : k === 2 ? 0.7 : 1); scene.fog.far = scene.fog.far0 * (k === 1 ? 0.6 : k === 2 ? 0.75 : 1);
  if (!k) return;
  const N = k === 1 ? 7000 : 5000, V = k === 1 ? 2 : 1, pos = new Float32Array(N * 3 * V); wx.vel = new Float32Array(N);
  for (let i = 0; i < N; i++) { const x = (Math.random() - 0.5) * 90, y = Math.random() * 40, z = (Math.random() - 0.5) * 90; for (let v = 0; v < V; v++) { const j = (i * V + v) * 3; pos[j] = x; pos[j + 1] = y + v * 0.55; pos[j + 2] = z; } wx.vel[i] = k === 1 ? 18 + Math.random() * 8 : 1.2 + Math.random() * 1.2; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  wx.V = V;
  if (k === 1) wx.pts = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xc8d6e6, transparent: true, opacity: 0.35, depthWrite: false }));
  else wx.pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.14, transparent: true, opacity: 0.9, depthWrite: false }));
  wx.pts.frustumCulled = false; scene.add(wx.pts);
}
function weatherTick(dt) {
  if (!wx.pts) return; if (mode === 'menu') { applyWeather(0); return; }
  const a = wx.pts.geometry.attributes.position, P = a.array, cx = camera.position.x, cz = camera.position.z, T = performance.now() / 1000;
  const V = wx.V || 1;
  for (let i = 0, n = wx.vel.length; i < n; i++) {
    const j = i * V * 3; let x = P[j], y = P[j + 1] - wx.vel[i] * dt, z = P[j + 2]; if (wx.kind === 2) x += Math.sin(T + i) * 0.4 * dt;
    if (y < 0) { y = 38 + Math.random() * 4; x = cx + (Math.random() - 0.5) * 90; z = cz + (Math.random() - 0.5) * 90; }
    else if (Math.abs(x - cx) > 46 || Math.abs(z - cz) > 46) { x = cx + (Math.random() - 0.5) * 90; z = cz + (Math.random() - 0.5) * 90; }
    for (let v = 0; v < V; v++) { const q = j + v * 3; P[q] = x; P[q + 1] = y + v * 0.55; P[q + 2] = z; }
  }
  a.needsUpdate = true;
}
let compCur = null;
const tName = (t) => t === 'me' ? clubName() : (OPP_CLUBS[t] || {}).name || '?';
const tOvr = (t) => t === 'me' ? career.teamOvr(SMS(settings.name)) : (OPP_CLUBS[t] || {}).ovr || 60;
const tLogo = (t) => t === 'me' ? myLogo() : oppLogo(t);
function pois(l) { let k = 0, p = 1; const L = Math.exp(-l); do { k++; p *= Math.random(); } while (p > L && k < 9); return k - 1; }
function simScore(a, b) { const d = (tOvr(a) - tOvr(b)) * 0.045; return [pois(Math.max(0.25, 1.35 + d)), pois(Math.max(0.25, 1.35 - d))]; }
function shuffled(n) { const a = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function seasonNew() {
  const teams = ['me', ...shuffled(OPP_CLUBS.length).slice(0, 7)], n = teams.length, arr = teams.slice(), fx = [];
  for (let r = 0; r < n - 1; r++) { const rd = []; for (let i = 0; i < n / 2; i++) rd.push([arr[i], arr[n - 1 - i]]); fx.push(rd); arr.splice(1, 0, arr.pop()); }
  const tbl = {}; for (const t of teams) tbl[t] = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 };
  career.data.season = { no: ((career.data.season || {}).no || 0) + 1, teams, fx, r: 0, tbl, done: false, last: [] }; career.touch();
}
function cupNew() { career.data.cup = { no: ((career.data.cup || {}).no || 0) + 1, alive: ['me', ...shuffled(OPP_CLUBS.length).slice(0, 7)].sort(() => Math.random() - 0.5), round: 0, done: false, champ: null, out: false, last: [] }; career.touch(); }
const pts = (r) => r.w * 3 + r.d;
function seasonRank() { const S = career.data.season; return Object.entries(S.tbl).sort((a, b) => pts(b[1]) - pts(a[1]) || (b[1].gf - b[1].ga) - (a[1].gf - a[1].ga) || b[1].gf - a[1].gf).map(([t]) => t === 'me' ? 'me' : +t); }
function rec(S, a, b, ga, gb) { const A = S.tbl[a], B = S.tbl[b]; A.p++; B.p++; A.gf += ga; A.ga += gb; B.gf += gb; B.ga += ga; if (ga > gb) { A.w++; B.l++; } else if (gb > ga) { B.w++; A.l++; } else { A.d++; B.d++; } }
function compOpp(m) {
  if (m === 'season') { const S = career.data.season; if (!S || S.done) return null; const f = S.fx[S.r].find(x => x.includes('me')); return f ? (f[0] === 'me' ? f[1] : f[0]) : null; }
  const C = career.data.cup; if (!C || C.done) return null; const i = C.alive.indexOf('me'); return C.alive[i ^ 1];
}
function compAfter(win, gf, ga, pkWin) {
  const c = compCur; compCur = null; if (!c) return '';
  if (c.k === 'season') {
    const S = career.data.season; if (!S || S.done) return ''; S.last = [];
    for (const [a, b] of S.fx[S.r]) { let g; if (a === 'me') g = [gf, ga]; else if (b === 'me') g = [ga, gf]; else g = simScore(a, b); rec(S, a, b, g[0], g[1]); S.last.push([a, b, g[0], g[1]]); }
    S.r++; let txt = `시즌 ${S.no} · ${S.r}/${S.fx.length}라운드 · 현재 ${seasonRank().indexOf('me') + 1}위`;
    if (S.r >= S.fx.length) { S.done = true; const pos = seasonRank().indexOf('me') + 1, prize = [20000, 10000, 6000][pos - 1] || 2000; career.data.coins += prize; txt = `시즌 ${S.no} 종료 · 최종 ${pos}위${pos === 1 ? ' 우승!' : ''} · 보상 ${prize.toLocaleString()} 코인`; }
    career.touch(); return txt;
  }
  const C = career.data.cup; if (!C || C.done) return ''; const nx = [], RN = ['8강', '4강', '결승']; C.last = [];
  for (let i = 0; i < C.alive.length; i += 2) { const a = C.alive[i], b = C.alive[i + 1]; let w;
    if (a === 'me' || b === 'me') { const o = a === 'me' ? b : a; w = pkWin ? 'me' : o; C.last.push([a, b, a === 'me' ? gf : ga, a === 'me' ? ga : gf]); }
    else { const g = simScore(a, b); w = g[0] > g[1] ? a : g[1] > g[0] ? b : (Math.random() < 0.5 ? a : b); C.last.push([a, b, g[0], g[1]]); }
    nx.push(w); }
  const rn = RN[C.round]; C.alive = nx; C.round++; let txt;
  if (!nx.includes('me')) { C.done = true; C.out = true; const prize = [1200, 3000, 7000][C.round - 1] || 1200; career.data.coins += prize; txt = `컵 ${rn} 탈락 · 보상 ${prize.toLocaleString()} 코인`; }
  else if (nx.length === 1) { C.done = true; C.champ = 'me'; career.data.coins += 15000; txt = '컵 우승! 보상 15,000 코인'; }
  else txt = `컵 ${rn} 통과 · 다음은 ${RN[C.round]}`;
  career.touch(); return txt;
}
function startDuel(lv) {
  const oi = [0, 1, 3][lv] ?? 1; compCur = null; riv.ai = false; riv.rp0 = null;
  riv.oppInfo = { name: OPP_CLUBS[oi].name, code: OPP_CLUBS[oi].code, logo: oppLogo(oi) };
  startLocalTest('1v1', oppSquad(oi)); setHudTeams([clubName(), OPP_CLUBS[oi].name], [career.data.club.code, OPP_CLUBS[oi].code]); MS.reset(); myGoals = 0; rewarded = false; audio.start(); hideMenu();
  showMsg(`AI 1대1<small>${OPP_CLUBS[oi].name} 공격수와 골키퍼 · 한 골씩 주고받기</small>`, '', 3.5, { tag: 'MATCH' });
}
function compStart(m) {
  const oi = compOpp(m); if (oi === null || oi === undefined) return;
  compCur = { k: m, opp: oi, ko: m === 'cup' }; riv.ai = false; riv.rp0 = null; ov('comp', false);
  riv.oppInfo = { name: OPP_CLUBS[oi].name, logo: oppLogo(oi) };
  startLocalTest('11', oppSquad(oi)); MS.reset(); myGoals = 0; rewarded = false; audio.start(); hideMenu();
}
function openComp(m) {
  if (!$('comp')) {
    const st = document.createElement('style'); st.textContent = `#comp{position:fixed;inset:0;z-index:55;display:none;align-items:center;justify-content:center;background:rgba(4,7,12,.78);backdrop-filter:blur(8px);color:#fff;font-family:"Noto Sans KR",sans-serif}#comp.on{display:flex}
#comp .mc{width:min(900px,94vw);max-height:92vh;overflow:auto;background:linear-gradient(160deg,#141b28,#0b0f17);border:1px solid rgba(255,255,255,.08);border-radius:16px;padding:22px 26px}#comp h2{margin:0;font:italic 700 26px Oswald,sans-serif;letter-spacing:.06em}#comp .k{font:700 12px Oswald,sans-serif;letter-spacing:.4em;color:#d4ff00}
#comp table{width:100%;border-collapse:collapse;margin-top:12px;font-size:13px}#comp td,#comp th{padding:5px 6px;text-align:center}#comp th{color:rgba(255,255,255,.5);font-weight:600;font-size:11px}#comp td.n{text-align:left;display:flex;align-items:center;gap:8px}#comp td.n img{width:22px;height:26px}#comp tr.me{background:rgba(212,255,0,.1)}#comp tr:nth-child(even):not(.me){background:rgba(255,255,255,.03)}
#comp .nx{display:flex;align-items:center;justify-content:center;gap:22px;margin:16px 0;padding:14px;border-radius:12px;background:rgba(255,255,255,.04)}#comp .nx img{width:48px;height:58px}#comp .nx b{font:700 18px "Noto Sans KR",sans-serif}#comp .nx i{font:italic 700 22px Oswald,sans-serif;color:#d4ff00}
#comp .br{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:12px}#comp .br div{background:rgba(255,255,255,.04);border-radius:10px;padding:10px}#comp .br p{margin:4px 0;font-size:13px}#comp .br p.me{color:#d4ff00}#comp .res{font-size:12px;color:rgba(255,255,255,.6);margin-top:8px}
#comp .ft{display:flex;justify-content:space-between;gap:10px;margin-top:16px}#comp button{font:700 14px "Noto Sans KR",sans-serif;padding:11px 20px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:#fff;cursor:pointer}#comp button.acc{background:#d4ff00;color:#0b1220;border-color:#d4ff00}`;
    document.head.appendChild(st); const d = document.createElement('div'); d.id = 'comp'; document.body.appendChild(d);
    d.addEventListener('click', (e) => { const b = e.target.closest('button[data-c]'); if (!b) return; const a = b.dataset.c, md = d.dataset.m;
      if (a === 'x') ov('comp', false); else if (a === 'new') { if (md === 'season') seasonNew(); else cupNew(); drawComp(md); } else if (a === 'play') compStart(md); });
  }
  if (m === 'season' && !career.data.season) seasonNew(); if (m === 'cup' && !career.data.cup) cupNew();
  $('comp').dataset.m = m; drawComp(m); ov('comp', true);
}
function drawComp(m) {
  const opp = compOpp(m), lg = (t) => `<img src="${tLogo(t)}" alt="">`;
  let body = '';
  if (m === 'season') {
    const S = career.data.season, rk = seasonRank();
    body = `<div class="k">LEAGUE · SEASON ${S.no}</div><h2>시즌 리그</h2><p style="opacity:.6;font-size:13px;margin:6px 0 0">8팀 리그 · 7라운드 · 승 3점 · 무 1점 · 최종 순위 보상 (1위 20,000 / 2위 10,000 / 3위 6,000 코인)</p>
      <table><tr><th>#</th><th style="text-align:left">클럽</th><th>경기</th><th>승</th><th>무</th><th>패</th><th>득실</th><th>승점</th></tr>${rk.map((t, i) => { const r = S.tbl[t]; return `<tr class="${t === 'me' ? 'me' : ''}"><td>${i + 1}</td><td class="n">${lg(t)}${esc2(tName(t))}</td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.gf - r.ga >= 0 ? '+' : ''}${r.gf - r.ga}</td><td><b>${pts(r)}</b></td></tr>`; }).join('')}</table>
      ${S.last && S.last.length ? `<div class="res">지난 라운드 · ${S.last.map(([a, b, x, y]) => `${esc2(tName(a))} ${x}-${y} ${esc2(tName(b))}`).join(' · ')}</div>` : ''}
      ${opp !== null ? `<div class="nx">${lg('me')}<b>${esc2(clubName())}</b><i>VS</i><b>${esc2(tName(opp))}</b>${lg(opp)}</div><p style="text-align:center;font-size:12px;opacity:.6">${S.r + 1}라운드 · 상대 OVR ${tOvr(opp)}</p>` : `<div class="nx"><b>시즌이 끝났어요 · 최종 ${rk.indexOf('me') + 1}위</b></div>`}`;
  } else {
    const C = career.data.cup, RN = ['8강', '4강', '결승'];
    const pairs = []; for (let i = 0; i < C.alive.length; i += 2) pairs.push(C.alive.slice(i, i + 2));
    body = `<div class="k">KNOCKOUT CUP ${C.no}</div><h2>컵 대회</h2><p style="opacity:.6;font-size:13px;margin:6px 0 0">8팀 토너먼트 · 비기면 연장전 · 승부차기 · 우승 15,000 코인</p>
      <div class="br">${RN.map((n, r) => `<div><b>${n}</b>${r === C.round && !C.done ? pairs.map(p => `<p class="${p.includes('me') ? 'me' : ''}">${p.map(t => esc2(tName(t))).join(' vs ')}</p>`).join('') : r < C.round ? '<p style="opacity:.5">완료</p>' : '<p style="opacity:.4">대기</p>'}</div>`).join('')}</div>
      ${C.last && C.last.length ? `<div class="res">지난 라운드 · ${C.last.map(([a, b, x, y]) => `${esc2(tName(a))} ${x}-${y} ${esc2(tName(b))}`).join(' · ')}</div>` : ''}
      ${opp !== null && opp !== undefined ? `<div class="nx">${lg('me')}<b>${esc2(clubName())}</b><i>${RN[C.round]}</i><b>${esc2(tName(opp))}</b>${lg(opp)}</div>` : `<div class="nx"><b>${C.champ === 'me' ? '🏆 우승했어요!' : '탈락했어요'}</b></div>`}`;
  }
  const can = opp !== null && opp !== undefined;
  $('comp').innerHTML = `<div class="mc">${body}<div class="ft"><button data-c="x">닫기</button><div style="display:flex;gap:10px"><button data-c="new">${m === 'season' ? '새 시즌' : '새 대회'}</button><button data-c="play" class="acc" ${can ? '' : 'disabled'}>경기 시작</button></div></div></div>`;
}
window.__openComp = (m) => openComp(m);
const spect = { on: false, stop: null };
async function spectStart(roomId) {
  const N = await getNet(); const r = await N.peekRoom(roomId).catch(() => null);
  if (!r || r.state !== 'play') { hub && hub.toast('지금 볼 수 있는 경기가 없어요', 'bad'); return; }
  $('frPanel').classList.remove('on'); spect.on = true; hideMenu();
  const tp = { readyState: 1, onmessage: null, send() {}, close() {} };
  if (r.net === 'server') {
    let sock = null, dead = false;
    const conn = () => { sock = new WebSocket(GAME_SERVER.replace(/^http/, 'ws') + '/ws'); sock.onopen = () => sock.send(JSON.stringify({ t: 'join', watch: true, room: roomId, start: r.startAt, uid: N.uid })); sock.onmessage = (e) => tp.onmessage && tp.onmessage(e); sock.onclose = () => { if (!dead && spect.on) setTimeout(conn, 800); }; };
    conn(); spect.stop = () => { dead = true; try { sock.close(); } catch {} };
  } else spect.stop = N.spectate(roomId, (s, ev, list, p) => tp.onmessage && tp.onmessage({ data: JSON.stringify({ t: 's', s, ev, list, pz: p }) }));
  startOnline(tp); myId = 'spectator'; serverMode = false;
  showMsg('관전 중<small>Esc → 경기 나가기로 관전을 끝내요</small>', '', 4, { tag: 'MATCH' });
}
function spectStop() { spect.on = false; if (spect.stop) try { spect.stop(); } catch {} spect.stop = null; ws = null; mode = 'menu'; view = sim; myIdx = -1; me = null; pzReset(); applyWeather(0); showMenu(); }

function hostPauseTick() {
  if (!startTeams || sim.m.phase === 'fulltime' || !NET || bcast.on) { if (pz.on) setPause(false); pz.away = {}; pz.selfAt = 0; return; }
  const now = performance.now(); let w = null;
  if (navigator.onLine === false || (!NET.fb.on && !NET.fastLink())) {
    if (!pz.selfAt) pz.selfAt = now;
    const left = PZ_MS + PZ_STALE - (now - pz.selfAt);
    if (left <= -1500 && myIdx >= 0) { sim.forfeit(sim.players[myIdx].team); setPause(false); return; }
    setPause(true, left, '', true); return;
  }
  if (pz.selfAt) { pz.selfAt = 0; for (const u in pz.away) pz.away[u] = now; for (const u in pz.guest) pz.guest[u] = now; }
  for (const pl of sim.players) {
    const u = pl.human; if (!u || u === myId) continue;
    if (!pz.guest[u] && now - pz.t0 < 30000) continue;
    const seen = pz.guest[u] || pz.t0 + 30000;
    if (now - seen <= PZ_STALE) { delete pz.away[u]; continue; }
    if (!pz.away[u]) pz.away[u] = now;
    const left = PZ_MS - (now - pz.away[u]);
    if (left <= 0) {
      delete pz.away[u]; delete pz.guest[u]; pz.kicked[u] = 1; const team = pl.team;
      sim.removeHuman(u); rebuildNames();
      if (!sim.players.some(q => q.human && q.team === team)) sim.forfeit(team);
      continue;
    }
    if (!w || left < w.left) w = { left, name: pl.name || '상대' };
  }
  if (w) setPause(true, w.left, w.name, false); else if (pz.on) setPause(false);
}
function guestStallTick() {
  if (view.m.phase === 'fulltime' || pz.done) { if (pz.on) setPause(false); return; }
  if (!lastSnapAt && performance.now() - pz.t0 < 30000) return;
  const now = performance.now(), gap = now - (lastSnapAt || pz.t0 + 30000);
  if (gap < PZ_STALE) return;
  if (!pz.on || !pz.self) { pz.kick = 0; setPause(true, PZ_MS - (gap - PZ_STALE), '', true); }
  else setPause(true, pz.end - now, '', true);
  if (now - pz.kick > 2500) { pz.kick = now; if (serverMode) { if (ws && ws.kick) ws.kick(); } else if (NET) NET.relink(); }
  if (gap > PZ_STALE + PZ_MS + 1500) {
    const mineOk = navigator.onLine !== false && NET && NET.fb.on;
    pzEnd(!serverMode && mineOk);
  }
}
setInterval(() => {
  if (!document.hidden || mode !== 'online' || !me || !ws || ws.readyState !== 1) return;
  ws.send(JSON.stringify({ t: 'in', x: +me.x.toFixed(3), z: +me.z.toFixed(3), vx: 0, vz: 0, yaw: +input.yaw.toFixed(3), pitch: +input.pitch.toFixed(3), sprint: false, tp: me.tp }));
  ws.send(JSON.stringify({ t: 'ping', c: performance.now() }));
}, 900);
function hostPublishTick(dt) {
  pubAcc += dt; if (pubAcc < (NET.fastLink() ? 1 / 30 : 1 / 15)) return; pubAcc = 0;
  const list = Object.values((NET.room.data || {}).players || {}).map(p => ({ name: p.name, team: p.team ? 1 : 0 }));
  NET.hostPublish(sim.snapshot(), hostEvents.splice(0), list, pz.on ? { left: Math.max(0, Math.round(pz.end - performance.now())), name: pz.name } : null);
}
function startClientMatch(r) {
  const tp = { readyState: 1, send(str) { const d = JSON.parse(str); if (d.t === 'in') NET.sendInput(d); else if (d.t === 'act') NET.sendAction(d.a); else if (d.t === 'ping') NET.ping(d.c); }, close() {} };
  startOnline(tp); myId = NET.uid;
  NET.matchHold();
  NET.clientListen((s, ev, list, p) => tp.onmessage && tp.onmessage({ data: JSON.stringify({ t: 's', s, ev, list, pz: p }) }), (c) => tp.onmessage && tp.onmessage({ data: JSON.stringify({ t: 'pong', c }) }));
  startBroadcast(lineupForView(r.lineup));
}

function startOnline(tp) {
  ws = tp; netConnected = true;
  mode = 'online'; view = new Sim({ halfSeconds: settings.half }); myIdx = -1; me = null; myGoals = 0; rewarded = false; pzReset(); MS.reset();
  if (NET && NET.room.data) { applyWeather(roomOpts(NET.room.data).wx); if (!spect.on) setState('match'); try { const L = JSON.parse(NET.room.data.lineup || '{}'); if (L.teams) setHudTeams([L.teams[0].name, L.teams[1].name], [L.teams[0].code, L.teams[1].code]); } catch {} }
  ws.onmessage = (e) => {
    const d = JSON.parse(e.data);
    if (d.t === 'welcome') { myId = d.id; myIdx = d.idx; }
    else if (d.t === 'pong') { const r = performance.now() - d.c; rtt += (Math.min(400, r) - rtt) * 0.25; }
    else if (d.t === 's') {
      const prevTp = view.players.map(p => p.tp);
      const myKickT = myIdx >= 0 ? view.players[myIdx].kickT : 9;
      applySnapshot(view, d.s); lastSnapAt = performance.now();
      if (d.pz) { setPause(true, d.pz.left, d.pz.name, false); for (const a of d.s.p) { a[2] = 0; a[3] = 0; } d.s.r[2] = d.s.r[3] = 0; Object.assign(view.ball, { vx: 0, vy: 0, vz: 0 }); } else if (pz.on) setPause(false);
      net.at = lastSnapAt;
      net.p = d.s.p.map((a, i) => ({ x: a[0], z: a[1], vx: a[2], vz: a[3], yaw: a[4], jump: prevTp[i] !== a[19] }));
      net.r = { x: d.s.r[0], z: d.s.r[1], vx: d.s.r[2], vz: d.s.r[3], yaw: d.s.r[4] };
      net.l = d.s.l.map(a => ({ x: a[0], z: a[1], vx: a[2] }));
      { const sb = view.ball; const before = { x: predBall.x, y: predBall.y, z: predBall.z };
        Object.assign(predBall, { x: sb.x, y: sb.y, z: sb.z, vx: sb.vx, vy: sb.vy, vz: sb.vz, wx: sb.wx, wy: sb.wy, wz: sb.wz, held: -1, ctrl: -1, inGoal: view.m.phase === 'goal' });
        if (sb.held < 0 && sb.ctrl < 0 && view.m.phase === 'play' && !pz.on) stepPredBall(Math.min(0.15, rtt / 2000));
        net.ballErr = Math.hypot(predBall.x - before.x, predBall.y - before.y, predBall.z - before.z); }
      if (myIdx >= 0) { const lk = (performance.now() - localKickAt) / 1000; if (lk < 0.8) view.players[myIdx].kickT = Math.min(view.players[myIdx].kickT, lk); }
      void myKickT;

      onlineList = d.list || onlineList;
      myIdx = view.humanIndex(myId);
      if (myIdx >= 0) {
        const sp = view.players[myIdx];
        if (!me || me.tp !== sp.tp || me.idx !== myIdx || Math.hypot(me.x - sp.x, me.z - sp.z) > 12) {
          if (!me || me.idx !== myIdx) input.yaw = sp.yaw;
          me = { idx: myIdx, x: sp.x, z: sp.z, vx: 0, vz: 0, yaw: input.yaw, pitch: input.pitch, stamina: sp.stamina, tp: sp.tp };
          myHist.length = 0; myCorr.x = myCorr.z = 0;
        } else {
          const tAt = performance.now() - Math.min(400, rtt) - 8;
          let h = null; for (let k = myHist.length - 1; k >= 0; k--) { if (myHist[k].t <= tAt) { h = myHist[k]; break; } }
          const auth = sp.downT > 0 || (sp.slideT > 0 && !(localSlide.t > 0));
          if (h && auth) { const ex = sp.x - h.x, ez = sp.z - h.z, e = Math.hypot(ex, ez);
            if (e > 0.5) { const f = (e - 0.25) / e; myCorr.x = ex * f; myCorr.z = ez * f; } }
          else if (!auth) { myCorr.x = myCorr.z = 0; }
        }
      }
      if (d.ev) for (const ev of d.ev) handleEvent(ev);
    }
  };
  $('menu').style.display = 'none';
}

function rebuildNames() {
  sim.players.forEach((p, i) => { const tag = tagEls[i]; if (tag) tag.textContent = `${p.num} ${p.name}`; });
}

const fifa = { sh: false, d: false, w: false, mmb: false, ctrlAt: 0, shAt: 0, dAt: 0, dUsed: false, shUsed: false, rel: {}, start: {}, vk: false, fake: false, rushI: 0 };
const SK_NAME = ['', '스텝오버', '드래그백', '룰렛', '치고 달리기', '볼 멈추기', '페이크', '레인보우 플릭', '엘라스티코', '볼 롤', '크루이프 턴', '맥기디 스핀', '띄워 올리기', '라 크로케타', '힐 촙 플릭', '스쿱 턴', '알까기', '시저스', '사이드 힐 플릭', '힐 치고 달리기', '라보나 페이크'];
function doSkill(k, side) { if (myIdx < 0 || view.ball.ctrl !== myIdx) return; act({ a: 'skill', k, side: side ?? (input.l && !input.r ? -1 : 1) }); showPrompt(`<b style="color:#d4ff00;letter-spacing:.08em">${SK_NAME[k]}</b>`, 0.7); }
function myPoss() { const b = view.ball, h = b.held >= 0 ? b.held : b.ctrl; if (h < 0 || myIdx < 0 || !view.players[h] || !view.players[myIdx]) return 0; return view.players[h].team === view.players[myIdx].team ? 1 : -1; }
function haveBall() { return myIdx >= 0 && (view.ball.ctrl === myIdx || view.ball.held === myIdx); }
function vkey(code, down) { fifa.vk = true; try { dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code })); } finally { fifa.vk = false; } }
const FIFA_ARROW = { ArrowUp: 'KeyW', ArrowDown: 'KeyS', ArrowLeft: 'KeyA', ArrowRight: 'KeyD' };
const anyDir = () => input.f || input.b || input.l || input.r;
const DT = 260;
function fStart(group, type) { fifa.start[group] = performance.now(); startCharge(type); fifa.cur = { group, type }; }
function fRelease(group) { if (!fifa.cur || fifa.cur.group !== group) return; releaseCharge(fifa.cur.type); fifa.rel[group] = performance.now(); fifa.cur = null; }
function fTapped(group) { return performance.now() - (fifa.rel[group] || 0) < DT; }
function faceGoal() { if (myIdx < 0) return; const me = view.players[myIdx], d = (me.team === 0 ? 1 : -1) * (view.m.half % 2 === 1 ? 1 : -1); input.yaw = Math.atan2(d * PITCH.HL - me.x, -me.z); }
function fifaKey(e, down) {
  const c = e.code, poss = myPoss(), sp = spAim();
  if (sp && (c === 'ArrowLeft' || c === 'ArrowRight')) { e.preventDefault(); if (down) spCurve = Math.max(-1.6, Math.min(1.6, Math.round((spCurve + (c === 'ArrowLeft' ? 0.4 : -0.4)) * 10) / 10)); return true; }
  if (sp && (c === 'ArrowUp' || c === 'ArrowDown')) { e.preventDefault(); return true; }
  if (fifa.mmb && down && FIFA_ARROW[c] && !e.repeat) { e.preventDefault(); doSkill(c === 'ArrowUp' ? 7 : c === 'ArrowDown' ? 2 : fifa.sh ? 8 : fifa.d ? 9 : fifa.w ? 11 : 3, c === 'ArrowLeft' ? -1 : 1); fifa.mmbUsed = true; return true; }
  if (FIFA_ARROW[c]) { e.preventDefault(); vkey(FIFA_ARROW[c], down); if (down && !e.repeat && fifa.sh && haveBall()) { doSkill(4); fifa.shUsed = true; } return true; }
  if (c === 'ControlLeft' || c === 'ControlRight') { e.preventDefault(); if (down && !e.repeat) fifa.ctrlAt = performance.now(); if (!down && performance.now() - fifa.ctrlAt < 200 && !anyDir()) doSkill(5); vkey('ShiftLeft', down); return true; }
  if (c === 'ShiftLeft' || c === 'ShiftRight') {
    if (e.repeat) return true; fifa.sh = down;
    if (down) { fifa.shAt = performance.now(); fifa.shUsed = false; if (poss < 0 || (poss === 0 && !haveBall() && view.ball.ctrl >= 0)) { vkey('KeyR', true); fifa.shUsed = true; } else if (haveBall() && anyDir()) { doSkill(4); fifa.shUsed = true; } }
    else if (!fifa.shUsed && performance.now() - fifa.shAt < 250) { if (haveBall()) { faceGoal(); doSkill(5); } else if (poss > 0) act({ a: 'run' }); }
    return true;
  }
  if (c === 'KeyD') { e.preventDefault(); if (e.repeat) return true; fifa.d = down;
    if (down) { fifa.dAt = performance.now(); fifa.dUsed = false; if (poss < 0) input.press = true; else if (!haveBall()) { const b = view.ball, me = view.players[myIdx]; if (me && b.ctrl < 0 && Math.hypot(b.x - me.x, b.z - me.z) < 7) { act({ a: 'letrun' }); fifa.dUsed = true; } } }
    else { input.press = false; if (!fifa.dUsed && performance.now() - fifa.dAt < 220 && poss > 0 && !haveBall() && !anyDir()) act({ a: 'support' }); }
    return true; }
  if (c === 'KeyW') { e.preventDefault(); if (!e.repeat) fifa.w = down; vkey('KeyX', down); return true; }
  if (c === 'KeyT') { e.preventDefault(); if (down && !e.repeat && haveBall()) doSkill(12); return true; }
  if (c === 'KeyR') { if (fifa.vk) return false; e.preventDefault(); if (down && !e.repeat && poss > 0 && !haveBall()) act({ a: 'run' }); else if (down && !e.repeat && !haveBall()) vkey('KeyR', true); return true; }
  if (c === 'KeyA') { e.preventDefault(); if (e.repeat) return true; fifa.dUsed = true; fifa.shUsed = true;
    if (poss < 0) { if (down) { act({ a: 'rush' }); fifa.rushI = setInterval(() => act({ a: 'rush' }), 300); } else clearInterval(fifa.rushI); return true; }
    if (down) { if (fTapped('a')) { act({ a: 'retype', type: 'lobthrough' }); act({ a: 'retype', type: 'dlobthrough' }); return true; } fStart('a', fifa.sh && fifa.d ? 'dlobthrough' : fifa.sh ? 'lobthrough' : fifa.d ? 'dthrough' : 'through'); }
    else fRelease('a');
    return true; }
  if (c === 'KeyS') { e.preventDefault(); if (e.repeat) return true; fifa.dUsed = true; fifa.shUsed = true;
    if (poss < 0) { if (down) vkey('KeyC', true); return true; }
    if (down) { if (fTapped('s')) { act({ a: 'retype', type: 'driven' }); return true; } if (sp && view.m.sp && view.m.sp.type === 'throw') { fStart('s', 'lob'); return true; } fStart('s', fifa.sh && fifa.d ? 'dlob' : fifa.sh ? 'hlob' : fifa.d ? 'dlob' : 'lob'); }
    else fRelease('s');
    return true; }
  return false;
}
function fifaMouse(btn, down) {
  const poss = myPoss();
  if (btn === 1) { fifa.mmb = down; if (down) fifa.mmbUsed = false; else if (!fifa.mmbUsed) doSkill(1); return; }
  fifa.dUsed = true; fifa.shUsed = true;
  if (btn === 0) {
    if (poss < 0 && !haveBall()) { if (down) vkey('KeyE', true); return; }
    if (down) { if (fTapped('l')) { act({ a: 'retype', type: 'timed' }); showPrompt('<b style="color:#d4ff00">타이밍 슛!</b>', 0.6); return; }
      fStart('l', view.ball.held === myIdx ? 'lob' : fifa.sh && fifa.d ? 'lowshot' : fifa.sh ? (spAim() && view.m.sp && view.m.sp.type !== 'penalty' ? 'lowshot' : 'chip') : fifa.d ? 'finesse' : 'shot'); }
    else fRelease('l');
    return;
  }
  if (btn === 2) {
    if (poss < 0 && !haveBall()) { if (!fifa.vk) input.walk = down; input.press = down && fifa.d; return; }
    if (down && fifa.cur && (fifa.cur.group === 'l' || fifa.cur.group === 's') && performance.now() - fifa.start[fifa.cur.group] < 380) { charge = null; fifa.cur = null; doSkill(6); fifa.fake = true; return; }
    if (!down && fifa.fake) { fifa.fake = false; return; }
    if (down) { if (fTapped('r')) { act({ a: 'retype', type: 'loft' }); return; } fStart('r', fifa.d ? 'driven' : 'pass'); }
    else fRelease('r');
  }
}
addEventListener('wheel', (e) => { if (mode === 'menu' || document.pointerLockElement !== canvas) return; if (myIdx >= 0 && view.ball.ctrl === myIdx) doSkill(e.deltaY < 0 ? 4 : 10); }, { passive: true });
const keymap = { KeyW: 'f', KeyS: 'b', KeyA: 'l', KeyD: 'r', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyX: 'walk', KeyT: 'press' };
addEventListener('keydown', (e) => {
  if (bcast.on && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) { e.preventDefault(); endBroadcast(); return; }
  if (mode === 'menu') return;
  if (settings.keys === 'fifa' && !fifa.vk && fifaKey(e, true)) return;
  if (e.code === 'KeyB' && mode === 'solo' && sim.mode === 'train') { e.preventDefault(); exitTraining(); return; }
  if (spAim() && (e.code === 'KeyA' || e.code === 'KeyD' || e.code === 'KeyW' || e.code === 'KeyS')) {
    e.preventDefault(); if (!e.repeat && (e.code === 'KeyA' || e.code === 'KeyD')) spCurve = Math.max(-1.6, Math.min(1.6, Math.round((spCurve + (e.code === 'KeyA' ? 0.4 : -0.4)) * 10) / 10)); return;
  }
  if (keymap[e.code]) { input[keymap[e.code]] = true; e.preventDefault(); }
  if (e.repeat) return;
  if (e.code === 'KeyF') startCharge('lob');
  if (e.code === 'KeyZ' && !e.repeat) startCharge('finesse');
  if (e.code === 'KeyG') startCharge('through');
  if (e.code === 'KeyH') startCharge('chip');
  if (e.code === 'KeyJ') startCharge('driven');
  if (e.code === 'KeyK') startCharge('lobthrough');
  if (e.code === 'KeyB' && !(mode === 'solo' && sim.mode === 'train')) doSkill(5);
  if (e.altKey && /^Digit[1-8]$/.test(e.code)) { e.preventDefault(); doSkill(12 + +e.code.slice(5)); return; }
  if (/^Digit[5-9]$|^Digit0$/.test(e.code)) { const n = +e.code.slice(5); doSkill(n === 0 ? 11 : n + 1); }
  if (e.code === 'KeyM') { e.preventDefault(); mgrToggle(); return; }
  if (/^Digit[1-4]$/.test(e.code)) doSkill(+e.code.slice(5));
  if (e.code === 'Space') { e.preventDefault(); queueKick({ a: 'kick', type: 'header', power: 0.7 }); }
  if (e.code === 'KeyC') { act({ a: 'slide' });
    const vp = myIdx >= 0 && view.players[myIdx];
    if (mode === 'online' && me && vp && view.m.phase === 'play' && vp.role !== 'GK' && vp.slideT <= 0 && vp.downT <= 0 && !(localSlide.t > 0)) {
      const sp = Math.max(Math.hypot(me.vx, me.vz), 4) + 2.0; localSlide = { t: 0.5, age: 0, vx: Math.sin(input.yaw) * sp, vz: Math.cos(input.yaw) * sp }; } }
  const iAmGK = myIdx >= 0 && view.players[myIdx] && view.players[myIdx].role === 'GK';
  if (iAmGK && (e.code === 'KeyQ' || e.code === 'KeyE')) {
    if (!e.repeat && !(localDive.t > 0)) { const side = e.code === 'KeyE' ? 1 : -1; act({ a: 'dive', side }); localDive = { t: 0.75, vx: -Math.cos(input.yaw) * side * 6.5, vz: Math.sin(input.yaw) * side * 6.5 }; }
  } else {
  if (e.code === 'KeyE') act({ a: 'tackle' });
  if (e.code === 'KeyQ') { act({ a: 'call' }); showPrompt('“패스!”', 1); }
  if (e.code === 'KeyR' && !e.repeat && soloSwitchOK() && view.ball.ctrl !== myIdx) { switchTo(nearestMate(), true); }
  }
  if (e.code === 'Tab') { e.preventDefault(); showTags = true; }
  if (e.code === 'KeyV') { thirdPerson = !thirdPerson; if (myIdx >= 0) setFirstPerson(chars[myIdx], !thirdPerson); }
  if (e.code === 'KeyR' && view.m.phase === 'fulltime' && (hosting || (serverMode && NET && NET.room.host)) && NET && !(NET.room.data && NET.room.data.rk)) { NET.backToWait(); leaveToWait(); }
});
addEventListener('keyup', (e) => {
  if (settings.keys === 'fifa' && !fifa.vk && mode !== 'menu' && fifaKey(e, false)) return;
  if (keymap[e.code]) input[keymap[e.code]] = false;
  if (e.code === 'KeyF') releaseCharge('lob');
  if (e.code === 'KeyZ') releaseCharge('finesse');
  if (e.code === 'KeyG') releaseCharge('through');
  if (e.code === 'KeyH') releaseCharge('chip');
  if (e.code === 'KeyJ') releaseCharge('driven');
  if (e.code === 'KeyK') releaseCharge('lobthrough');
  if (e.code === 'Tab') showTags = false;
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousedown', (e) => {
  if (mode === 'menu') return;
  if (document.pointerLockElement !== canvas) { requestLock(); return; }
  if (settings.keys === 'fifa') { e.preventDefault(); fifaMouse(e.button, true); return; }
  if (e.button === 0) startCharge('shot'); if (e.button === 2) startCharge('pass');
});
addEventListener('mouseup', (e) => { if (mode !== 'menu' && settings.keys === 'fifa') { fifaMouse(e.button, false); return; } if (e.button === 0) releaseCharge('shot'); if (e.button === 2) releaseCharge('pass'); });
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas) return;
  input.yaw -= e.movementX * 0.0022; input.pitch = Math.max(-1.35, Math.min(1.2, input.pitch - e.movementY * 0.0022));
});
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== canvas && mode !== 'menu') { input.f = input.b = input.l = input.r = input.sprint = input.walk = false; charge = null; showMenu(); }
});

function pushOut(p, idx) {
  const R = 0.7;
  const push = (ox, oz, r = R) => { const dx = p.x - ox, dz = p.z - oz, d = Math.hypot(dx, dz); if (d < r && d > 1e-4) { const k = (r - d) / d * 0.85; p.x += dx * k; p.z += dz * k; const vn = (p.vx * dx + p.vz * dz) / d; if (vn < 0) { p.vx -= vn * dx / d; p.vz -= vn * dz / d; } } };
  view.players.forEach((q, i) => { if (i !== idx && !q.gone && !q.off) push(smooth.players[i].x, smooth.players[i].z, q.downT > 0 ? 1.15 : R); });
  push(smooth.ref.x, smooth.ref.z);
  smooth.lines.forEach(l => push(l.x, l.z));
}
let localDive = { t: 0 };
const myHist = [], myCorr = { x: 0, z: 0 };
let localSlide = { t: 0 };
function slideMove(p, dt) { localSlide.t -= dt; localSlide.age += dt; const k = 1 - 2.2 * dt; localSlide.vx *= k; localSlide.vz *= k; p.vx = localSlide.vx; p.vz = localSlide.vz; p.x += p.vx * dt; p.z += p.vz * dt; }
function diveMove(p, dt) { localDive.t -= dt; const k = Math.exp(-dt * 2.6); localDive.vx *= k; localDive.vz *= k; p.x += localDive.vx * dt; p.z += localDive.vz * dt; }
let spCurve = 0;
const SP_AIM = { freekick: 1, penalty: 1, corner: 1, goalkick: 1 };
function spAim() { const m = view.m, sp = m && m.sp; return myIdx >= 0 && !replay.on && m.phase === 'setpiece' && sp && sp.taker === myIdx && !!SP_AIM[sp.type] && view.players[myIdx] && !view.players[myIdx].off; }
function spLock() { const m = view.m, sp = m && m.sp; if (myIdx < 0 || replay.on || !sp || sp.taker !== myIdx || !view.players[myIdx] || view.players[myIdx].off) return ''; if (m.phase === 'kickoff') return 'ko'; if (m.phase === 'setpiece' && sp.type === 'throw') return 'throw'; return ''; }
function holdAtThrow(p, dt) {
  const sp = view.m.sp; if (!sp || !Number.isFinite(sp.x) || !Number.isFinite(sp.z)) return;
  const sz = Math.sign(sp.z) || 1, k = 1 - Math.exp(-dt * 14);
  p.x += (sp.x - p.x) * k; p.z += (sz * (PITCH.HW + 0.55) - p.z) * k; p.vx = p.vz = 0; p.yaw = input.yaw;
}
function holdAtBall(p, dt) {
  const b = view.ball, fx = Math.sin(input.yaw), fz = Math.cos(input.yaw), tx = b.x - fx * 1.05, tz = b.z - fz * 1.05, k = 1 - Math.exp(-dt * 14);
  p.x += (tx - p.x) * k; p.z += (tz - p.z) * k; p.vx = p.vz = 0; p.yaw = input.yaw;
}
function startCharge(type) { charge = { type, t: 0 }; }
function releaseCharge(type) {
  if (!charge || charge.type !== type) return;
  const power = Math.min(1, 0.25 + charge.t / 0.9);
  const curve = input.l && !input.r ? 1 : input.r && !input.l ? -1 : 0;
  if (type === 'finesse') { if (myIdx >= 0 && chars[myIdx]) chars[myIdx].curlAt = performance.now(); const fp = finessePower(power); queueKick({ a: 'kick', type: 'shot', power: fp, curve: finesseCurve(fp) }); charge = null; return; }
  const pl = type === 'pass' || type === 'through' || type === 'driven' || type === 'dthrough';
  if (spAim()) { queueKick({ a: 'kick', type, power, curve: pl ? spCurve * 0.4 : spCurve }); charge = null; return; }
  queueKick({ a: 'kick', type, power, curve: pl ? curve * 0.4 : curve });
  charge = null;
}
const finessePower = (p) => 0.35 + 0.5 * p;
function finesseCurve(power) {
  const K = 1.6;
  if (input.l && !input.r) return K; if (input.r && !input.l) return -K;
  const me = myIdx >= 0 ? view.players[myIdx] : null; if (!me) return K;
  const d = (me.team === 0 ? 1 : -1) * (view.m.half % 2 === 1 ? 1 : -1), gx = d * PITCH.HL;
  const fx = Math.sin(input.yaw), fz = Math.cos(input.yaw), gX = gx - me.x, gZ = -me.z, dot = gX * fx + gZ * fz;
  let px = gX - fx * dot, pz = gZ - fz * dot;
  if (Math.hypot(px, pz) < 0.8) { px = -fz * Math.sign(me.z || 1); pz = fx * Math.sign(me.z || 1); }
  const p = { x: me.x, z: me.z, team: me.team, yaw: input.yaw, pitch: input.pitch, i: myIdx };
  const a = predictKick(view.players, view.ball, p, 'shot', power, K, 1.2).pts, b = predictKick(view.players, view.ball, p, 'shot', power, 0, 1.2).pts;
  const j = Math.min(a.length, b.length) - 1; if (j < 1) return K;
  return ((a[j][0] - b[j][0]) * px + (a[j][2] - b[j][2]) * pz) >= 0 ? K : -K;
}
function queueKick(a) { pendingKick = { a, until: performance.now() + 600 }; tryKick(); }
const aimLine = (() => {
  const N = 160;
  const pos = new Float32Array(N * 2 * 3), col = new Float32Array(N * 2 * 3), idx = [];
  for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(idx); geo.setDrawRange(0, 0);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const line = new THREE.Mesh(geo, mat); line.frustumCulled = false; line.renderOrder = 5;
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute([-0.26, 0, -0.1, 0.26, 0, -0.1, 0, 0, 0.42], 3));
  const head = new THREE.Mesh(hg, new THREE.MeshBasicMaterial({ color: 0xd4ff00, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  head.frustumCulled = false; head.renderOrder = 6; head.visible = false;
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xd4ff00, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 40), ringMat); ring.rotation.x = -Math.PI / 2; ring.renderOrder = 5; ring.visible = false;
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.0, 0.14, 24), ringMat); ring2.rotation.x = -Math.PI / 2; ring2.renderOrder = 5; ring2.visible = false;
  scene.add(line, head, ring, ring2);
  return { N, pos, col, geo, line, head, ring, ring2, v: new THREE.Vector3(), last: '' };
})();
function updateAimLine(now) {
  const A = aimLine, m = view.m, sp = m && m.sp;
  const show = mode !== 'menu' && myIdx >= 0 && !replay.on && (m.phase === 'setpiece' || m.phase === 'kickoff') && sp && sp.taker === myIdx && view.players[myIdx] && !view.players[myIdx].off && !(m.phase === 'kickoff' && mode === 'solo' && soloKind === '1v1');
  if (!show) { A.geo.setDrawRange(0, 0); A.head.visible = A.ring.visible = A.ring2.visible = false; return; }
  const def = sp.type === 'throw' ? 'throw' : sp.type === 'corner' || sp.type === 'goalkick' ? 'lob' : m.phase === 'kickoff' ? 'pass' : 'shot';
  let type = sp.type === 'throw' ? 'throw' : charge ? charge.type : def;
  let power = charge ? Math.min(1, 0.25 + charge.t / 0.9) : 0.6;
  let curve = spAim() ? spCurve : input.l && !input.r ? 1 : input.r && !input.l ? -1 : 0; if (type === 'pass') curve *= 0.4;
  if (type === 'finesse') { type = 'shot'; power = finessePower(power); curve = finesseCurve(power); }
  const me = view.players[myIdx], p = { x: me.x, z: me.z, team: me.team, yaw: input.yaw, pitch: input.pitch, i: myIdx };
  const { pts, land } = predictKick(view.players, view.ball, p, type, power, curve);
  const sel = [pts[0]]; let acc = 0;
  for (let i = 1; i < pts.length && sel.length < A.N; i++) { const a = pts[i - 1], b = pts[i]; acc += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (acc >= 0.25 || i === pts.length - 1) { sel.push(b); acc = 0; } }
  const n = sel.length;
  if (n < 2) { A.geo.setDrawRange(0, 0); A.head.visible = false; return; }
  const endCut = 0.4;
  for (let i = 0; i < n; i++) {
    const a = sel[Math.max(0, i - 1)], b = sel[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dz = b[2] - a[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const f = 1 - i / (n - 1), w = 0.045 + 0.025 * f, c = sel[i];
    let x = c[0], y = c[1] + 0.02, z = c[2];
    if (i === n - 1) { const q = sel[n - 2], d = Math.hypot(c[0] - q[0], c[1] - q[1], c[2] - q[2]) || 1, t = Math.min(1, endCut / d); x -= (c[0] - q[0]) * t; y -= (c[1] - q[1]) * t; z -= (c[2] - q[2]) * t; }
    const o = i * 6;
    A.pos[o] = x - dz * w; A.pos[o + 1] = y; A.pos[o + 2] = z + dx * w;
    A.pos[o + 3] = x + dz * w; A.pos[o + 4] = y; A.pos[o + 5] = z - dx * w;
    const br = 0.55 + 0.45 * f;
    for (const j of [o, o + 3]) { A.col[j] = 0.83 * br; A.col[j + 1] = 1.0 * br; A.col[j + 2] = 0; }
  }
  A.geo.attributes.position.needsUpdate = true; A.geo.attributes.color.needsUpdate = true;
  A.geo.setDrawRange(0, (n - 1) * 6);
  const e = sel[n - 1], q = sel[n - 2];
  A.head.position.set(e[0], e[1] + 0.02, e[2]) .sub(A.v.set(e[0] - q[0], e[1] - q[1], e[2] - q[2]).normalize().multiplyScalar(endCut));
  A.head.lookAt(A.head.position.x + (e[0] - q[0]), A.head.position.y + (e[1] - q[1]), A.head.position.z + (e[2] - q[2]));
  A.head.visible = true;
  if (land) { const pulse = 1 + 0.12 * Math.sin(now / 160); A.ring.position.set(land[0], 0.03, land[1]); A.ring.scale.setScalar(pulse); A.ring2.position.set(land[0], 0.03, land[1]); A.ring.visible = A.ring2.visible = true; }
  else A.ring.visible = A.ring2.visible = false;
}
const ballTrail = (() => {
  const N = 40, pos = new Float32Array(N * 2 * 3), col = new Float32Array(N * 2 * 3), idx = [];
  for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(idx); geo.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  mesh.frustumCulled = false; mesh.renderOrder = 4; scene.add(mesh);
  return { N, pos, col, geo, hist: [], fin: false, glow: 0, d: new THREE.Vector3(), c: new THREE.Vector3(), sd: new THREE.Vector3() };
})();
function updateBallTrail(s, b, step, dt) {
  const T = ballTrail, sp = dt > 0 ? step / dt : 0, fast = b.held < 0 && sp > 15 && step < 3;
  if (fast) { if (!T.hist.length) T.fin = Math.abs(b.wy) > 15; T.hist.push([s.x, s.y, s.z]); if (T.hist.length > T.N) T.hist.shift(); T.glow = Math.min(1, T.glow + dt * 6); }
  else { T.hist.splice(0, Math.min(T.hist.length, 2)); T.glow = Math.max(0, T.glow - dt * 3); if (!T.hist.length) T.fin = false; }
  const H = T.hist, n = H.length;
  if (n < 3 || mode === 'menu') { T.geo.setDrawRange(0, 0); return; }
  const cr = T.fin ? 0.75 : 0.62, cg = T.fin ? 1.0 : 0.85, cb = T.fin ? 0.05 : 1.0;
  for (let i = 0; i < n; i++) {
    const a = H[Math.max(0, i - 1)], c = H[Math.min(n - 1, i + 1)], p = H[i];
    T.d.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    T.c.set(camera.position.x - p[0], camera.position.y - p[1], camera.position.z - p[2]);
    T.sd.crossVectors(T.d, T.c).normalize();
    const f = i / (n - 1), w = BALL_R * (0.15 + 0.95 * f) * (T.fin ? 1.15 : 1), k = Math.pow(f, 1.6) * T.glow * (T.fin ? 1 : 0.7), o = i * 6;
    T.pos[o] = p[0] + T.sd.x * w; T.pos[o + 1] = p[1] + T.sd.y * w; T.pos[o + 2] = p[2] + T.sd.z * w;
    T.pos[o + 3] = p[0] - T.sd.x * w; T.pos[o + 4] = p[1] - T.sd.y * w; T.pos[o + 5] = p[2] - T.sd.z * w;
    for (const j of [o, o + 3]) { T.col[j] = cr * k; T.col[j + 1] = cg * k; T.col[j + 2] = cb * k; }
  }
  T.geo.attributes.position.needsUpdate = true; T.geo.attributes.color.needsUpdate = true; T.geo.setDrawRange(0, (n - 1) * 6);
}
function myPlayer() { return myIdx >= 0 ? view.players[myIdx] : null; }
function tryKick() {
  if (!pendingKick) return;
  if (performance.now() > pendingKick.until) { pendingKick = null; return; }
  const a = Object.assign({}, pendingKick.a, { yaw: input.yaw, pitch: input.pitch });
  if (mode === 'solo') { if (sim.humanAction(myId, a)) pendingKick = null; }
  else if (mode === 'online' && me) {
    const b = view.ball, d = Math.hypot(b.x - me.x, b.z - me.z);
    const ok = b.held === myIdx || (b.ctrl === myIdx && a.type !== 'header' && d < 1.1 && b.y < 0.6) || assistReach(Object.assign({}, me, { yaw: input.yaw }), b, a.type === 'header' || b.y > 1.25) || ((view.m.phase === 'setpiece' || view.m.phase === 'kickoff') && view.m.sp && view.m.sp.taker === myIdx && d < 2.3);
    if (ok) { ws.send(JSON.stringify({ t: 'act', a })); pendingKick = null; localKickAt = performance.now(); const mp = view.players[myIdx]; mp.kickT = 0; mp.kickType = { pass: 1, through: 1, driven: 1, dthrough: 1, loft: 3, chip: 2, lowshot: 2, lobthrough: 3, dlobthrough: 3, dlob: 3, hlob: 3, shot: 2, lob: 3, header: 4, throw: 5 }[a.type] || 1; }
  }
}
function act(a) { if (mode === 'solo') sim.humanAction(myId, Object.assign(a, { yaw: input.yaw })); else ws?.send(JSON.stringify({ t: 'act', a })); }

const tagsEl = $('tags'); const tagEls = sim.players.map(p => { const d = document.createElement('div'); d.textContent = `${p.num} ${p.name}`; d.style.color = p.team === 0 ? '#ff6b7d' : '#ffffff'; tagsEl.appendChild(d); return d; });
let msgT = 0, promptT = 0;
const MSG_IC = {"flag": "<path d=\"M5 14h14l-4.5 -4.5l4.5 -4.5h-14v16\" />", "goal": "<path d=\"M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0\" /> <path d=\"M3 9h3v6h-3l0 -6\" /> <path d=\"M18 9h3v6h-3l0 -6\" /> <path d=\"M3 7a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-10\" /> <path d=\"M12 5l0 14\" />", "ball": "<path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0\" /> <path d=\"M12 7l4.76 3.45l-1.76 5.55h-6l-1.76 -5.55l4.76 -3.45\" /> <path d=\"M12 7v-4m3 13l2.5 3m-.74 -8.55l3.74 -1.45m-11.44 7.05l-2.56 2.95m.74 -8.55l-3.74 -1.45\" />", "throw": "<path d=\"M8 11v-3.5a1.5 1.5 0 0 1 3 0v2.5\" /> <path d=\"M11 9.5v-3a1.5 1.5 0 0 1 3 0v3.5\" /> <path d=\"M14 7.5a1.5 1.5 0 0 1 3 0v2.5\" /> <path d=\"M17 9.5a1.5 1.5 0 0 1 3 0v4.5a6 6 0 0 1 -6 6h-2h.208a6 6 0 0 1 -5.012 -2.7l-.196 -.3c-.312 -.479 -1.407 -2.388 -3.286 -5.728a1.5 1.5 0 0 1 .536 -2.022a1.867 1.867 0 0 1 2.28 .28l1.47 1.47\" />", "spot": "<path d=\"M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\" /> <path d=\"M12 7a5 5 0 1 0 5 5\" /> <path d=\"M13 3.055a9 9 0 1 0 7.941 7.945\" /> <path d=\"M15 6v3h3l3 -3h-3v-3l-3 3\" /> <path d=\"M15 9l-3 3\" />", "whistle": "<path d=\"M3 17l5 1l.75 -1.5\" /> <path d=\"M14 21v-4l-4 -3l1 -6\" /> <path d=\"M6 12v-3l5 -1l3 3l3 1\" /> <path d=\"M18.007 19.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0\" /> <path d=\"M10.007 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" />", "foul": "<path d=\"M12 9v4\" /> <path d=\"M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.536a1.914 1.914 0 0 0 -3.274 0\" /> <path d=\"M12 16h.01\" />", "clock": "<path d=\"M5 13a7 7 0 1 0 14 0a7 7 0 0 0 -14 0\" /> <path d=\"M14.5 10.5l-2.5 2.5\" /> <path d=\"M17 8l1 -1\" /> <path d=\"M14 3h-4\" />", "glove": "<path d=\"M8 13v-7.5a1.5 1.5 0 0 1 3 0v6.5\" /> <path d=\"M11 5.5v-2a1.5 1.5 0 1 1 3 0v8.5\" /> <path d=\"M14 5.5a1.5 1.5 0 0 1 3 0v6.5\" /> <path d=\"M17 7.5a1.5 1.5 0 0 1 3 0v8.5a6 6 0 0 1 -6 6h-2h.208a6 6 0 0 1 -5.012 -2.7a69.74 69.74 0 0 1 -.196 -.3c-.312 -.479 -1.407 -2.388 -3.286 -5.728a1.5 1.5 0 0 1 .536 -2.022a1.867 1.867 0 0 1 2.28 .28l1.47 1.47\" />", "miss": "<path d=\"M20.041 16.046a9 9 0 0 0 -12.084 -12.09m-2.323 1.683a9 9 0 0 0 12.726 12.73\" /> <path d=\"M12 7l4.755 3.455l-.566 1.743l-.98 3.014l-.209 .788h-6l-1.755 -5.545l1.86 -1.351l2.313 -1.681l.582 -.423\" /> <path d=\"M12 7v-4\" /> <path d=\"M15 16l2.5 3\" /> <path d=\"M16.755 10.455l3.745 -1.455\" /> <path d=\"M9.061 16.045l-2.561 2.955\" /> <path d=\"M7.245 10.455l-3.745 -1.455\" /> <path d=\"M3 3l18 18\" />", "card": "<path fill=\"currentColor\" stroke=\"none\" d=\"M17 2h-10a3 3 0 0 0 -3 3v14a3 3 0 0 0 3 3h10a3 3 0 0 0 3 -3v-14a3 3 0 0 0 -3 -3z\" />", "info": "<path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0\" /> <path d=\"M12 7l4.76 3.45l-1.76 5.55h-6l-1.76 -5.55l4.76 -3.45\" /> <path d=\"M12 7v-4m3 13l2.5 3m-.74 -8.55l3.74 -1.45m-11.44 7.05l-2.56 2.95m.74 -8.55l-3.74 -1.45\" />"};
const TAG_IC = { 'KICK OFF': 'whistle', REFEREE: 'foul', 'HALF TIME': 'clock', 'FULL TIME': 'clock', SAVE: 'glove', MISS: 'ball', GOAL: 'ball', PENALTY: 'spot', 'SET PIECE': 'ball', MATCH: 'info' };
const hudN = ['HOME', 'AWAY'];
function setHudTeams(names, codes) { for (let i = 0; i < 2; i++) { hudN[i] = String(names[i] || hudN[i]); const e = $('tn' + i); if (e) e.textContent = String(codes[i] || names[i] || '').slice(0, 4).toUpperCase(); } }
function teamInfo(i) { const n = hudN[i] || (document.getElementById('tn' + i) || {}).textContent; const e = document.querySelector('#score .tm.' + (i ? 'away' : 'home')); const c = (e && getComputedStyle(e).getPropertyValue('--c').trim()) || (i ? '#f4f4f4' : '#c8102e'); return { n, c }; }
function showMsg(html, cls = '', t = 2.5, o = {}) {
  const m = $('msg'), k = html.indexOf('<small>');
  const title = k < 0 ? html : html.slice(0, k), sub = k < 0 ? '' : html.slice(k + 7).replace('</small>', '');
  const tag = o.tag || (cls === 'goal' ? 'GOAL' : 'MATCH'), ic = MSG_IC[o.icon || TAG_IC[tag] || 'info'];
  const tm = o.team >= 0 ? teamInfo(o.team) : null;
  m.innerHTML = `<div class="mi"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ic}</svg></div><div class="bd"><em>${tag}</em><b>${title}</b>${tm ? `<small><i></i>${tm.n}${sub ? ' · ' + sub : ''}</small>` : sub ? `<small>${sub}</small>` : ''}</div><div class="ln"></div>`;
  m.style.setProperty('--mc', o.col || '#2fd36b');
  m.style.setProperty('--tc2', tm ? tm.c : '#fff'); m.style.setProperty('--md', Math.min(t, 30) + 's');
  m.className = cls === 'goal' ? 'big' : ''; void m.offsetWidth; m.classList.add('show'); msgT = t;
}
let _pH = null;
const TCH_TXT = [['우클릭', '패스'], ['좌클릭', '슛'], ['휠 클릭', '개인기'], ['Shift', '질주']];
function showPrompt(html, t = 0.2) { const p = $('prompt'); if (_pH !== html) { _pH = html; if (document.body.classList.contains('touch')) for (const [x, y] of TCH_TXT) html = html.split(x).join(y); p.innerHTML = html; } if (p.style.opacity !== '1') p.style.opacity = 1; promptT = t; }
const teamShort = ['FCS', 'ATR'];
const fmtClock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
let lastPhase = '', lastMsg = '', lastShot = null;
const fx = { shake: 0, fov: 0, stop: 0, hit: 0 };

function handleEvent(e) {
  MS.ev(e);
  const cam = camera.position;
  const dAt = (x, z) => Math.hypot(x - cam.x, z - cam.z);
  const b = view.ball;
  switch (e.type) {
    case 'whistle': audio.whistle(e.n, e.strong); break;
    case 'kick': {
      const pw = Math.min(1, e.power || 0.5);
      if (e.k === 'shot' && Math.abs(e.c || 0) > 0.45 && chars[e.p]) chars[e.p].curlAt = performance.now();
      if (e.k === 'shot' || e.k === 'header') { audio.strike(pw, dAt(e.x, e.z)); audio.excite(0.55); lastShot = { p: e.p, t: performance.now() };
        if (e.p === myIdx && myIdx >= 0) { fx.shake = Math.max(fx.shake, 0.35 + pw * 0.7); fx.fov = Math.max(fx.fov, 2 + pw * 5); if (mode === 'solo' && pw > 0.55) fx.stop = 0.03 + pw * 0.05; } }
      else { audio.kick(e.power, dAt(e.x, e.z)); if (e.p === myIdx && myIdx >= 0) fx.shake = Math.max(fx.shake, 0.15); }
      break;
    }
    case 'tackle': {
      const tk = view.players[e.p]; if (!tk) break;
      audio.tackle(dAt(tk.x, tk.z), tk.slideT > 0);
      let vic = -1, vd = 2.4; view.players.forEach((q, i) => { if (q.team === tk.team || q.gone || q.off) return; const d = Math.hypot(q.x - tk.x, q.z - tk.z); if (d < vd) { vd = d; vic = i; } });
      if (vic >= 0 && chars[vic]) chars[vic].staggerT = 0.7;
      if (e.p === myIdx && myIdx >= 0) { fx.shake = Math.max(fx.shake, 0.6); showPrompt('<b style="color:#d4ff00;letter-spacing:.1em">볼 탈취!</b>', 0.9); }
      if (vic === myIdx && myIdx >= 0) { fx.shake = Math.max(fx.shake, 0.8); fx.hit = 1; }
      break;
    }
    case 'out': if (lastShot && performance.now() - lastShot.t < 3500 && Math.abs(b.x) > PITCH.HL - 1 && chars[lastShot.p]) { chars[lastShot.p].missT = 2.2; audio.ooh(); lastShot = null; } break;
    case 'bounce': if (e.v > 3) audio.thud(e.v, dAt(b.x, b.z)); break;
    case 'block': audio.thud(e.v, dAt(b.x, b.z)); if (e.p >= 0 && chars[e.p] && view.players[e.p] && view.players[e.p].role === 'GK') chars[e.p].cue = 'gkBlock'; break;
    case 'post': audio.post(dAt(b.x, b.z)); audio.excite(0.9); break;
    case 'board': audio.thud(e.v || 8, dAt(e.x ?? b.x, e.z ?? b.z)); break;
    case 'net': { audio.net(dAt(b.x, b.z)); const gi = b.x > 0 ? 1 : 0; const g = stadium.goals[gi]; g.uni.uHit.value.set(e.x ?? b.x, e.y ?? b.y, e.z ?? b.z); if (e.nx || e.ny || e.nz) g.uni.uHitN.value.set(e.nx, e.ny, e.nz); else g.uni.uHitN.value.set(Math.sign(b.x), 0, 0); g.uni.uHitA.value = Math.min(1, (e.v || 6) / 22); g.uni.uHitT.value = 0; break; }
    case 'save': audio.ooh(); audio.excite(0.7); if (e.parry && e.p >= 0 && chars[e.p] && !(view.players[e.p].dive > 0)) chars[e.p].cue = 'gkBlock'; break;
    case 'goal': {
      audio.roar(); const gi = view.m.goalInfo;
      const mine = myIdx >= 0 && view.players[myIdx].team === e.team;
      if (!mine && myIdx >= 0) audio.boo();
      startGoalShow(e);
      if (e.p >= 0 && !e.own && chars[e.p] && view.players[e.p]) Object.assign(celebCam, { p: e.p, t: 4.6, T: 4.6, on: false, a0: (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.35) });
      if (e.p === myIdx && myIdx >= 0 && !e.own) myGoals++;
      view.players.forEach((p, i) => { if (p.role === 'GK' && p.team !== e.team && chars[i]) chars[i].cue = 'gkMiss'; });
      view.players.forEach((p, i) => { if (!chars[i] || i === e.p || p.role === 'GK' || p.gone || p.off || i === myIdx) return; const r = Math.random(); if (p.team !== e.team && r < 0.4) chars[i].cue = 'disappointed'; });
      break;
    }
    case 'card': {
      const p = view.players[e.p];
      const col = e.color === 'red' ? '#e00000' : '#ffd400';
      showMsg(`<span class="card" style="background:${col}"></span>${e.second ? '경고 누적 퇴장' : e.color === 'red' ? '레드카드' : '옐로카드'}<small>${p.num} ${p.name}</small>`, '', 3.5, { tag: 'REFEREE', icon: 'card', col });
      audio.boo(); audio.stinger(e.color === 'red'); break;
    }
    case 'foul': { audio.boo(); const o = view.players[e.off]; showMsg(`파울${o ? `<small>${o.num} ${o.name}</small>` : ''}`, '', 1.8, { tag: 'REFEREE', col: '#ff9f0a' }); break; }
    case 'trainRes': {
      const T = view.train || {};
      if (e.r === 'goal') { audio.roar(); showMsg(`GOAL!<small>${T.goals}골 / ${T.shots}슈팅</small>`, 'goal', 1.3); if (e.p >= 0 && chars[e.p]) view.players[e.p].celebrate = 1.2; }
      else if (e.r === 'save') { audio.ooh(); showMsg('선방당함<small>다시 한 번!</small>', '', 1.2, { tag: 'SAVE', col: '#5ac8fa' }); }
      else showMsg('빗나감<small>다시 한 번!</small>', '', 1.1, { tag: 'MISS', col: '#ff9f0a' });
      break;
    }
    case 'trainReset': cutFade(); break;
    case 'halftime': showMsg(view.m.half === 3 ? '연장 전반 종료' : '하프타임', '', 5, { tag: 'HALF TIME' }); break;
    case 'extratime': showMsg('연장전<small>무승부 · 연장 전후반 진행</small>', '', 5, { tag: 'HALF TIME' }); break;
    case 'shootout': showMsg('승부차기<small>5명씩 · 동점이면 서든데스</small>', '', 3.5, { tag: 'PENALTY' }); break;
    case 'pen': { if (e.goal) audio.roar(); else audio.ooh(); showMsg(`${e.goal ? '성공!' : '실축'}<small>승부차기 ${e.g[0]} - ${e.g[1]}</small>`, e.goal ? 'goal' : '', 1.9, { tag: 'PENALTY', team: e.team, col: e.goal ? '#d4ff00' : '#ff9f0a' }); break; }
    case 'offside': { const p = view.players[e.p]; audio.boo(); showMsg(`오프사이드${p ? `<small>${p.num} ${p.name}</small>` : ''}`, '', 2.2, { tag: 'REFEREE', icon: 'flag', col: '#ffd400', team: e.team }); break; }
    case 'sub': { const p = view.players[e.p]; showMsg(`선수 교체<small>OUT ${esc2(e.out)} · IN ${p ? esc2(p.name) : ''}</small>`, '', 2.8, { tag: 'MATCH', team: e.team }); if (mode === 'solo') rebuildNames(); break; }
    case 'forfeit': { const myT = myIdx >= 0 && view.players[myIdx] ? view.players[myIdx].team : -1; showMsg(myT >= 0 && myT !== e.team ? '기권승!<small>상대가 경기를 나갔어요</small>' : '기권<small>팀원이 모두 나갔어요</small>', 'goal', 4); break; }
    case 'fulltime': showMsg(`경기 종료<small>${view.m.score[0]} : ${view.m.score[1]}${e.pens ? ` (PK ${e.pens[0]}-${e.pens[1]})` : ''}</small>`, 'goal', 6, { tag: 'FULL TIME' }); break;
  }
}

const mini = $('mini').getContext('2d');
const MINI = { W: 460, H: 300, bg: null };
MINI.sx = (MINI.W - 28) / (PITCH.HL * 2); MINI.sz = (MINI.H - 28) / (PITCH.HW * 2);
const mX = (x) => MINI.W / 2 + x * MINI.sx, mZ = (z) => MINI.H / 2 + z * MINI.sz;
function miniBg() {
  const c = document.createElement('canvas'); c.width = MINI.W; c.height = MINI.H; const g = c.getContext('2d'), P = PITCH;
  const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  rr(0, 0, MINI.W, MINI.H, 14); g.fillStyle = 'rgba(6,14,10,.78)'; g.fill();
  const x0 = mX(-P.HL), x1 = mX(P.HL), z0 = mZ(-P.HW), z1 = mZ(P.HW), N = 12, sw = (x1 - x0) / N;
  for (let k = 0; k < N; k++) { g.fillStyle = k % 2 ? 'rgba(46,120,62,.62)' : 'rgba(38,104,54,.62)'; g.fillRect(x0 + k * sw, z0, sw + 0.5, z1 - z0); }
  const vg = g.createRadialGradient(MINI.W / 2, MINI.H / 2, 40, MINI.W / 2, MINI.H / 2, MINI.W * 0.62); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.35)'); g.fillStyle = vg; g.fillRect(x0, z0, x1 - x0, z1 - z0);
  g.strokeStyle = 'rgba(255,255,255,.78)'; g.lineWidth = 2;
  g.strokeRect(x0, z0, x1 - x0, z1 - z0);
  g.beginPath(); g.moveTo(mX(0), z0); g.lineTo(mX(0), z1); g.stroke();
  g.beginPath(); g.arc(mX(0), mZ(0), P.CIRCLE * MINI.sx, 0, 7); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(mX(0), mZ(0), 2.2, 0, 7); g.fill();
  for (const s of [-1, 1]) {
    const bx = s > 0 ? mX(P.HL - P.BOX_D) : x0; g.strokeRect(bx, mZ(-P.BOX_HW), P.BOX_D * MINI.sx, P.BOX_HW * 2 * MINI.sz);
    const six = 5.5, shw = 9.16; g.strokeRect(s > 0 ? mX(P.HL - six) : x0, mZ(-shw), six * MINI.sx, shw * 2 * MINI.sz);
    g.beginPath(); g.arc(mX(s * (P.HL - 11)), mZ(0), 1.8, 0, 7); g.fill();
    g.save(); g.beginPath(); g.rect(s > 0 ? x0 : mX(-P.HL + P.BOX_D), z0, (P.HL * 2 - P.BOX_D) * MINI.sx, z1 - z0); g.clip(); g.beginPath(); g.arc(mX(s * (P.HL - 11)), mZ(0), 9.15 * MINI.sx, 0, 7); g.stroke(); g.restore();
    g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(s > 0 ? x1 : x0 - 7, mZ(-P.GOAL_HW), 7, P.GOAL_HW * 2 * MINI.sz); g.fillStyle = 'rgba(255,255,255,.85)';
  }
  rr(1, 1, MINI.W - 2, MINI.H - 2, 13); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 2; g.stroke();
  return c;
}
function drawMini() {
  if (!MINI.bg) MINI.bg = miniBg();
  const g = mini; g.clearRect(0, 0, MINI.W, MINI.H); g.drawImage(MINI.bg, 0, 0);
  const b = view.ball, holder = b.held >= 0 ? b.held : b.ctrl;
  if (myIdx >= 0 && smooth.players[myIdx] && !view.players[myIdx].gone) {
    const s = smooth.players[myIdx]; if (!Number.isFinite(s.x) || !Number.isFinite(s.z)) { s.x = view.players[myIdx].x || 0; s.z = view.players[myIdx].z || 0; }
    const x = mX(s.x), z = mZ(s.z), a = Math.atan2(Math.cos(input.yaw) * MINI.sz, Math.sin(input.yaw) * MINI.sx);
    const gr = g.createRadialGradient(x, z, 4, x, z, 70); gr.addColorStop(0, 'rgba(212,255,0,.38)'); gr.addColorStop(1, 'rgba(212,255,0,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(x, z); g.arc(x, z, 70, a - 0.55, a + 0.55); g.closePath(); g.fill();
  }
  const dot = (i) => {
    const p = view.players[i], s = smooth.players[i]; if (p.gone || p.off) return;
    const x = mX(s.x), z = mZ(s.z), me = i === myIdx, home = p.team === 0, r = me ? 9 : 6.5;
    if (i === holder) { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2; g.beginPath(); g.arc(x, z, r + 4.5, 0, 7); g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(x + 1, z + 1.5, r, 0, 7); g.fill();
    g.fillStyle = p.role === 'GK' ? (home ? '#ffb020' : '#22c7a9') : home ? '#ff2a45' : '#f4f6fa';
    g.beginPath(); g.arc(x, z, r, 0, 7); g.fill();
    g.lineWidth = me ? 3.5 : 1.6; g.strokeStyle = me ? '#d4ff00' : home ? '#5a0714' : '#1c2433'; g.stroke();
  };
  for (let i = 0; i < view.players.length; i++) if (i !== myIdx) dot(i);
  const bx = mX(smooth.ball.x), bz = mZ(smooth.ball.z), lift = Math.min(6, (smooth.ball.y || 0) * 1.2);
  g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.arc(bx + 1, bz + 1.5, 4.5, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.strokeStyle = '#111'; g.lineWidth = 1.6; g.beginPath(); g.arc(bx, bz - lift, 5, 0, 7); g.fill(); g.stroke();
  if (myIdx >= 0) dot(myIdx);
}

let screenAcc = 0;
function drawWide(s, m) {
  const g = s.ctx, W = s.canvas.width, H = s.canvas.height, now = performance.now() / 1000;
  g.clearRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const homeC = ['#c8102e', '#5a0714'], awayC = ['#1d3a8a', '#0a1636'];
  if (m.phase === 'goal') {
    const last = view.m.goalInfo, team = last ? last.team : 0, C = team === 0 ? homeC : awayC;
    const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, C[1]); gr.addColorStop(0.5, C[0]); gr.addColorStop(1, C[1]);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const sx = ((now * 900) % (W + 600)) - 300; const sh = g.createLinearGradient(sx - 200, 0, sx + 200, 0); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,255,255,0.35)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sh; g.fillRect(0, 0, W, H);
    const pulse = 1 + Math.sin(now * 8) * 0.04;
    g.save(); g.translate(W / 2, H / 2 - 18); g.scale(pulse, pulse); g.fillStyle = '#fff'; g.font = '900 190px Oswald, "Arial Black", Arial'; g.fillText('GOAL', 0, 0); g.restore();
    if (last) { g.font = '700 46px Oswald, Arial'; g.fillStyle = '#ffd400'; g.fillText(`${last.minute}'  ${last.name}  #${last.num}`, W / 2, H - 34); }
    s.tex.needsUpdate = true; return;
  }
  const panel = (x, w, name, score, C, right) => {
    const gr = g.createLinearGradient(x, 0, x, H); gr.addColorStop(0, C[0]); gr.addColorStop(1, C[1]);
    g.fillStyle = gr; g.fillRect(x, 0, w, H);
    g.save(); g.beginPath(); g.rect(x, 0, w, H); g.clip(); g.strokeStyle = 'rgba(255,255,255,0.05)'; g.lineWidth = 18;
    for (let i = -H; i < w + H; i += 46) { g.beginPath(); g.moveTo(x + i, H); g.lineTo(x + i + H, 0); g.stroke(); } g.restore();
    const cx = right ? x + w - 92 : x + 92, cy = 102;
    g.save(); g.translate(cx, cy); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-52, -62); g.lineTo(52, -62); g.lineTo(52, 6); g.quadraticCurveTo(52, 50, 0, 70); g.quadraticCurveTo(-52, 50, -52, 6); g.closePath(); g.fill();
    g.fillStyle = C[0]; g.beginPath(); g.moveTo(-42, -52); g.lineTo(42, -52); g.lineTo(42, 4); g.quadraticCurveTo(42, 40, 0, 58); g.quadraticCurveTo(-42, 40, -42, 4); g.closePath(); g.fill();
    g.fillStyle = '#fff'; g.font = '900 48px Oswald, Arial'; g.fillText(name[0], 0, 2); g.restore();
    g.fillStyle = 'rgba(255,255,255,0.92)'; let fs = 46; do { g.font = `700 ${fs}px Oswald, "Arial Narrow", Arial`; fs -= 2; } while (g.measureText(name).width > 170 && fs > 22);
    g.fillText(name, cx, 214);
    const scx = right ? x + 150 : x + w - 150;
    g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(scx - 110, 22, 220, 240);
    g.fillStyle = '#fff'; g.font = '900 210px Oswald, "Arial Black", Arial'; g.fillText(String(score), scx, 148);
  };
  panel(0, 505, hudN[0], m.score[0], homeC, false);
  panel(1031, 505, hudN[1], m.score[1], awayC, true);
  g.fillStyle = '#05080d'; g.fillRect(505, 0, 10, H); g.fillRect(1021, 0, 10, H);
  g.fillStyle = 'rgba(6,10,18,0.82)'; g.fillRect(530, 16, 196, 52);
  g.fillStyle = '#d4ff00'; g.fillRect(530, 16, 8, 52);
  g.fillStyle = '#fff'; g.font = '700 36px Oswald, Arial'; g.textAlign = 'left'; g.fillText(fmtClock(m.clock), 550, 43);
  g.font = '600 22px Oswald, Arial'; g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillText(m.half === 2 ? '2H' : '1H', 672, 44);
  g.textAlign = 'right'; g.fillStyle = 'rgba(6,10,18,0.82)'; g.fillRect(912, 16, 94, 40);
  g.fillStyle = Math.floor(now * 1.5) % 2 ? '#ff2a2a' : '#7a1010'; g.beginPath(); g.arc(930, 36, 8, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.font = '700 24px Oswald, Arial'; g.fillText('LIVE', 996, 37);
  g.textAlign = 'center';
  if (view.ref.card && view.ref.cardT > 0) { g.fillStyle = view.ref.card === 2 ? '#e00000' : '#ffd400'; g.fillRect(960, 196, 40, 58); }
  s.tex.needsUpdate = true;
}
function drawScreens(dt) {
  screenAcc += dt; if (screenAcc < (view.m.phase === 'goal' ? 0.05 : 0.25)) return; screenAcc = 0;
  const m = view.m;
  for (const s of stadium.screens) {
    const g = s.ctx;
    if (s.wide) { drawWide(s, m); continue; }
    const W = 512, H = 256;
    g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H);
    if (m.phase === 'goal' && Math.floor(performance.now() / 300) % 2 === 0) {
      g.fillStyle = '#d4ff00'; g.font = 'bold 120px Oswald, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('GOAL!', W / 2, H / 2);
    } else {
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#c8102e'; g.fillRect(20, 40, 200, 70); g.fillStyle = '#eeeeee'; g.fillRect(292, 40, 200, 70);
      g.font = 'bold 44px Oswald, Arial'; g.fillStyle = '#fff'; g.fillText(hudN[0].slice(0, 10), 120, 76); g.fillStyle = '#14213d'; g.fillText(hudN[1].slice(0, 10), 392, 76);
      g.fillStyle = '#fff'; g.font = 'bold 90px Oswald, Arial'; g.fillText(`${m.score[0]}  -  ${m.score[1]}`, W / 2, 170);
      g.font = 'bold 34px Oswald, Arial'; g.fillStyle = '#d4ff00'; g.fillText(fmtClock(m.clock), W / 2, 230);
      if (view.ref.card && view.ref.cardT > 0) { g.fillStyle = view.ref.card === 2 ? '#e00000' : '#ffd400'; g.fillRect(W / 2 - 30, 20, 60, 86); }
    }
    s.tex.needsUpdate = true;
  }
}

let last = performance.now(), acc = 0, fpsAcc = 0, fpsN = 0, adAcc = 0, sendAcc = 0, menuT = 0;
const tmpV = new THREE.Vector3(), headPos = new THREE.Vector3(), camTarget = new THREE.Vector3(), headRel = new THREE.Vector3(0, 1.62, 0);
let camInit = false, bobPhase = 0;

const bench = { on: false, i: -1, t: 0, acc: 0, n: 0, res: {} };
const benchSteps = [
  { k: 'base', on() {}, off() {} },
  { k: 'noPost', on() { bench.c = composer; composer = null; }, off() { composer = bench.c; } },
  { k: 'noShadow', on() { renderer.shadowMap.enabled = false; }, off() { renderer.shadowMap.enabled = q.shadows; } },
  { k: 'noStadium', on() { stadium.group.visible = false; }, off() { stadium.group.visible = true; } },
  { k: 'noPlayers', on() { chars.forEach(c => c.root.visible = false); bench.hideChars = true; }, off() { bench.hideChars = false; } },
  { k: 'res75', on() { bench.pr = dynPR; dynPR = 0.75; applyRes(); }, off() { dynPR = bench.pr; applyRes(); } },
];
function benchTick(realDt) {
  if (!bench.on) return;
  bench.t += realDt;
  if (bench.i < 0 || bench.t > 2.2) {
    if (bench.i >= 0) { bench.res[benchSteps[bench.i].k] = +(bench.acc / Math.max(1, bench.n) * 1000).toFixed(1); benchSteps[bench.i].off(); }
    bench.i++; bench.t = 0; bench.acc = 0; bench.n = 0;
    if (bench.i >= benchSteps.length) {
      bench.on = false; try { localStorage.setItem('stadium-bench', JSON.stringify(bench.res)); } catch {}
      if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) fetch('api/perf', { method: 'POST', body: JSON.stringify({ bench: bench.res, q: settings.quality, gpu: gpuName, w: innerWidth, h: innerHeight, dpr: devicePixelRatio, verts: renderer.info.render.triangles }) }).catch(() => {});
      return;
    }
    benchSteps[bench.i].on();
  } else if (bench.t > 0.6) { bench.acc += realDt; bench.n++; }
}
setTimeout(() => { if (location.search.includes('bench')) bench.on = true; }, 2500);
renderer.info.autoReset = false;
let frameNo = 0;
const _px1 = new Uint8Array(4);
const camFrustum = new THREE.Frustum(), _cs = new THREE.Sphere(new THREE.Vector3(), 1.4), _pm = new THREE.Matrix4();
let lobbySkip = 0; const menuEl = document.getElementById('menu'); addEventListener('resize', () => { lobbySkip = 0; });
const lobbyBg = document.getElementById('lobbyBg');
function lobbyIdle() {
  const idle = window.DONE === true && !window.__bt && menuEl.style.display !== 'none' && !inMatch();
  if (!idle) { lobbySkip = 0; if (canvas.style.visibility === 'hidden') { canvas.style.visibility = ''; lobbyBg.style.display = 'none'; } return false; }
  return ++lobbySkip > LOBBY_N;
}
const LOBBY_N = weakGPU ? 3 : 8;
window.__lobbyDbg = () => ({ lobbySkip, menu: menuEl.style.display, inMatch: inMatch(), done: window.DONE });
function lobbySnap() {
  if (lobbySkip !== LOBBY_N || menuEl.style.display === 'none' || inMatch()) return;
  try { canvas.toBlob((b) => { if (!b || menuEl.style.display === 'none' || inMatch()) { hideLoad(); return; } if (lobbyBg._u) URL.revokeObjectURL(lobbyBg._u); lobbyBg._u = URL.createObjectURL(b); lobbyBg.src = lobbyBg._u; lobbyBg.style.display = 'block'; canvas.style.visibility = 'hidden'; requestAnimationFrame(hideLoad); }, 'image/jpeg', 0.85); } catch (e) { hideLoad(); }
}
let capT = 0;
function frame(now) {
  if (lobbyIdle()) { last = now; requestAnimationFrame(frame); return; }
  const cap = bench.on ? 0 : settings.fpsCap;
  if (cap > 0) { const fi = 1000 / cap; if (now - capT < fi - 3) { requestAnimationFrame(frame); return; } capT = Math.max(capT + fi, now - fi); }
  const _ft0 = performance.now();
  renderer.info.reset(); frameNo++;
  camera.updateMatrixWorld(); _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); camFrustum.setFromProjectionMatrix(_pm);
  const realDt = Math.min(0.5, (now - last) / 1000);
  let dt = Math.min(0.05, realDt); last = now;
  if (fx.stop > 0) { fx.stop -= realDt; dt *= 0.12; }
  benchTick(realDt);
  perfAcc += realDt; perfN++;
  if (perfAcc > 0.6) {
    const fps = perfN / perfAcc; perfAcc = 0; perfN = 0;
    let np = dynPR;
    if (q.fixed && !window.__noAuto) {
      np = q.pr;
    } else if (fps < (cap > 0 ? cap * 0.85 : 45) && !window.__noAuto) {
      lowFps++;
      if (q.ao && composer && !q.fixed) { q = Object.assign({}, q, { ao: false }); setupComposer(); }
      else if (blades && blades.mesh.visible && blades.mesh.geometry.instanceCount > 9000) blades.mesh.geometry.instanceCount = Math.floor(blades.mesh.geometry.instanceCount * 0.7);
      else if (dynPR > 0.71) np = Math.max(0.7, dynPR - 0.1);
      else if (q.grain) { q = Object.assign({}, q, { grain: false }); setupComposer(); }
      else if (composer && lowFps > 6) { composer = null; applyRes(); }
      else if (lowFps > 10 && renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; sun.castShadow = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }
    } else { lowFps = 0; goodFps = fps > (cap > 0 ? cap - 1.5 : 58) ? goodFps + 1 : 0; if (goodFps >= 4) { goodFps = 0; np = Math.min(q.pr, dynPR + 0.05); } }
    if (Math.abs(np - dynPR) > 0.005) { dynPR = np; applyRes(); }
  }
  fpsAcc += realDt; fpsN++; if (fpsAcc > 0.5) { $('fps').textContent = Math.round(fpsN / fpsAcc) + ' FPS · ' + Math.round(dynPR * 100) + '%' + (serverMode ? ` · 서버 ${Math.round(rtt)}ms` : NET && (mode === 'online' || hosting) ? (NET.fastLink() ? ` · P2P${mode === 'online' ? ' ' + Math.round(rtt) + 'ms' : ''}` : ' · 릴레이') : ''); fpsAcc = 0; fpsN = 0; }

  if (charge) charge.t += dt;
  input.carry = myIdx >= 0 && view.ball && view.ball.ctrl === myIdx;
  if (hosting && mode === 'solo') hostPauseTick();
  ctlTick(dt); MS.tick(dt); weatherTick(dt);
  if (mode === 'solo' && myIdx >= 0 && !replay.paused && !bcast.on && hosting && pz.on) {
    const p = sim.players[myIdx]; p.vx = p.vz = 0; p.yaw = input.yaw; hostPublishTick(dt);
  } else if (mode === 'solo' && myIdx >= 0 && !replay.paused && !bcast.on && !mgr.on) {
    const p = sim.players[myIdx];
    const lk = spLock();
    if (spAim() || lk === 'ko') holdAtBall(p, dt);
    else if (lk === 'throw') holdAtThrow(p, dt);
    else if (localDive.t > 0) diveMove(p, dt);
    else if (p.downT <= 0 && p.slideT <= 0 && !p.off) { stepHumanMove(p, input, dt); pushOut(p, myIdx); }
    else { p.yaw = p.slideT > 0 || p.downT > 0 ? p.yaw : input.yaw; if (p.downT > 0) { p.x += p.vx * dt; p.z += p.vz * dt; } }
    tryKick();
    acc += dt; let n = 0;
    while (acc >= 1 / 60 && n < 5) { capturePrev(); sim.step(1 / 60); acc -= 1 / 60; n++; for (const e of sim.events) { handleEvent(e); if (hosting) hostEvents.push(e); } sim.events.length = 0; }
    if (n >= 5) acc = 0;
    if (hosting) hostPublishTick(dt);
    swCd -= dt;
    if (sim.players[myIdx].human !== myId) myIdx = sim.humanIndex(myId);
  } else if (mode === 'online' && me) {
    const sp = view.players[me.idx]; me.fat = sp.fat || 0;
    guestStallTick();
    if (pz.on) { me.vx = me.vz = 0; }
    else if (spAim() || spLock() === 'ko') holdAtBall(me, dt);
    else if (spLock() === 'throw') holdAtThrow(me, dt);
    else if (localDive.t > 0) diveMove(me, dt);
    else if (localSlide.t > 0 && !(sp && sp.slideT <= 0 && localSlide.age > 0.35)) slideMove(me, dt);
    else if (sp && sp.downT <= 0 && sp.slideT <= 0 && !sp.off) { localSlide.t = 0; stepHumanMove(me, input, dt, myStats); pushOut(me, me.idx); }
    else if (sp && sp.downT > 0) { const k = Math.exp(-dt * 3.2); me.vx *= k; me.vz *= k; me.x += me.vx * dt; me.z += me.vz * dt; }
    if (myCorr.x || myCorr.z) { const k = 1 - Math.exp(-dt * 6); const cx = myCorr.x * k, cz = myCorr.z * k; me.x += cx; me.z += cz; myCorr.x -= cx; myCorr.z -= cz; for (const h of myHist) { h.x += cx; h.z += cz; } if (Math.hypot(myCorr.x, myCorr.z) < 0.01) myCorr.x = myCorr.z = 0; }
    myHist.push({ t: performance.now(), x: me.x, z: me.z }); if (myHist.length > 90) myHist.shift();
    if (!pz.on) tryKick();
    sendAcc += dt; pingTimer += dt;
    if (pingTimer > 1 && ws && ws.readyState === 1) { pingTimer = 0; ws.send(JSON.stringify({ t: 'ping', c: performance.now() })); }
    if (sendAcc > (serverMode || (NET && NET.fastLink()) ? 1 / 30 : 1 / 15) && ws && ws.readyState === 1) { sendAcc = 0; ws.send(JSON.stringify({ t: 'in', x: +me.x.toFixed(3), z: +me.z.toFixed(3), vx: +me.vx.toFixed(2), vz: +me.vz.toFixed(2), yaw: +input.yaw.toFixed(3), pitch: +input.pitch.toFixed(3), sprint: input.sprint, jk: !!input.jk, tp: me.tp })); }
  } else if (mode === 'menu' && view === sim) {
    acc += dt; let n = 0; while (acc >= 1 / 60 && n < 3) { sim.step(1 / 60); acc -= 1 / 60; n++; sim.events.length = 0; }
  }

  if (mode === 'online') {
    const lead = Math.min(0.2, (now - net.at) / 1000 + rtt / 2000);
    const kPos = 1 - Math.exp(-dt * 7), kYaw = 1 - Math.exp(-dt * 14);
    const follow = (s, n, snap) => {
      const px = n.x + (n.vx || 0) * lead, pz = n.z + (n.vz || 0) * lead;
      if (snap || Math.hypot(px - s.x, pz - s.z) > 6) { s.x = px; s.z = pz; return; }
      s.x += (n.vx || 0) * dt; s.z += (n.vz || 0) * dt;
      s.x += (px - s.x) * kPos; s.z += (pz - s.z) * kPos;
    };
    if (net.p.length) {
      view.players.forEach((p, i) => {
        const s = smooth.players[i], n = net.p[i];
        if (i === myIdx && me) { s.x = me.x; s.z = me.z; s.yaw = input.yaw; return; }
        const still = p.downT > 0 || (view.m.phase !== 'play' && Math.hypot(n.vx, n.vz) < 0.2);
        follow(s, still ? { x: n.x, z: n.z } : n, n.jump); n.jump = false;
        s.yaw = lerpAng(s.yaw, n.yaw, kYaw);
      });
      follow(smooth.ref, net.r); smooth.ref.yaw = lerpAng(smooth.ref.yaw, net.r.yaw, kYaw);
      smooth.lines.forEach((ls, i) => { follow(ls, { x: net.l[i].x, z: net.l[i].z, vx: net.l[i].vx, vz: 0 }); ls.z = view.lines[i].z; });
      const bs = smooth.ball, bb = view.ball;
      if (bb.ctrl >= 0 && bb.held < 0) {
        const owner = bb.ctrl === myIdx && me ? me : smooth.players[bb.ctrl], sp = view.players[bb.ctrl];
        const tx = owner.x + (bb.x - sp.x), tz = owner.z + (bb.z - sp.z);
        bs.x += (tx - bs.x) * Math.min(1, dt * 18); bs.z += (tz - bs.z) * Math.min(1, dt * 18); bs.y += (bb.y - bs.y) * Math.min(1, dt * 18);
        Object.assign(predBall, { x: bs.x, y: bs.y, z: bs.z });
      } else {
        if (view.m.phase === 'play' && bb.held < 0 && !pz.on) stepPredBall(dt);
        else Object.assign(predBall, { x: bb.x, y: bb.y, z: bb.z, vx: 0, vy: 0, vz: 0 });
        const e = Math.hypot(predBall.x - bs.x, predBall.y - bs.y, predBall.z - bs.z);
        if (e > 2.5) { bs.x = predBall.x; bs.y = predBall.y; bs.z = predBall.z; }
        else { const k = 1 - Math.exp(-dt * 22); bs.x += (predBall.x - bs.x) * k; bs.y += (predBall.y - bs.y) * k; bs.z += (predBall.z - bs.z) * k; }
      }
    }
  } else {
    const al = mode === 'solo' ? Math.min(1, acc * 60) : 1;
    view.players.forEach((p, i) => {
      const s = smooth.players[i], q = prevState.p[i];
      if (i === myIdx && mode === 'solo' && p.slideT <= 0 && p.downT <= 0) { s.x = p.x; s.z = p.z; s.yaw = p.yaw; return; }
      if (Math.hypot(p.x - q.x, p.z - q.z) > 3) { s.x = p.x; s.z = p.z; s.yaw = p.yaw; return; }
      s.x = q.x + (p.x - q.x) * al; s.z = q.z + (p.z - q.z) * al; s.yaw = lerpAng(q.yaw, p.yaw, al);
    });
    const bs = smooth.ball, bb = view.ball, pb = prevState.b;
    if (Math.hypot(bb.x - pb.x, bb.z - pb.z) > 3) { bs.x = bb.x; bs.y = bb.y; bs.z = bb.z; } else { bs.x = pb.x + (bb.x - pb.x) * al; bs.y = pb.y + (bb.y - pb.y) * al; bs.z = pb.z + (bb.z - pb.z) * al; }
    smooth.ref.x = prevState.r.x + (view.ref.x - prevState.r.x) * al; smooth.ref.z = prevState.r.z + (view.ref.z - prevState.r.z) * al; smooth.ref.yaw = view.ref.yaw;
    smooth.lines.forEach((ls, i) => { ls.x = prevState.l[i] + (view.lines[i].x - prevState.l[i]) * al; ls.z = view.lines[i].z; });
  }
  smooth.ball.y = Math.max(BALL_R, smooth.ball.y);
  const liveView = view;
  if (myIdx >= 0 && view.players[myIdx] && view.players[myIdx].tp !== lastMyTp) {
    if (lastMyTp !== undefined) { cutFade(); const sp = view.m.sp; const vp = view.players[myIdx]; input.yaw = view.m.phase === 'setpiece' && sp && sp.type === 'throw' && sp.taker === myIdx ? (sp.z > 0 ? Math.PI : 0) : view.m.phase === 'setpiece' && sp && sp.type === 'penalty' && sp.taker === myIdx && Number.isFinite(sp.x) ? Math.atan2(Math.sign(sp.x) * PITCH.HL - vp.x, -vp.z) : vp.yaw; camInit = false; }
    lastMyTp = view.players[myIdx].tp;
  }
  if (!replay.on) recordHistory(now); else applyReplay(dt);

  const camP = camera.position;
  const m = view.m, b = view.ball, cdt = replay.on ? dt * (replay.rate ?? 1) : dt;
  if (mode !== 'menu') gkAnticipate();
  view.players.forEach((p, i) => {
    const ch = chars[i], s = smooth.players[i];
    ch.root.visible = !p.gone && !bench.hideChars;
    if (p.gone) return;
    ch.root.position.set(s.x, 0, s.z); ch.root.rotation.y = s.yaw;
    const isMe = i === myIdx && mode !== 'menu' && !replay.on && !replay.cam;
    let byaw = s.yaw;
    if (isMe && thirdPerson) {
      const mvx = mode === 'online' && me ? me.vx : p.vx, mvz = mode === 'online' && me ? me.vz : p.vz, msp = Math.hypot(mvx, mvz);
      if (ch.bodyYaw === undefined) ch.bodyYaw = s.yaw;
      const kicking = p.kickT < 0.45 || (ch.one && /shot|pass|header|tackle|receive|throw/.test(ch.one.name));
      const backPedal = input.b && !input.f && !input.sprint && msp < 4;
      let tgt = ch.bodyYaw;
      if (kicking || backPedal || p.slideT > 0 || p.downT > 0) tgt = s.yaw;
      else if (msp > 0.7) tgt = Math.atan2(mvx, mvz);
      else if (Math.abs(lerpAng(0, s.yaw - ch.bodyYaw, 1)) > 1.0) tgt = s.yaw;
      const rate = kicking ? 16 : 11 - 5 * Math.min(1, msp / 8.4);
      const d = lerpAng(0, tgt - ch.bodyYaw, 1), st = rate * dt;
      ch.bodyYaw += Math.abs(d) < st ? d : Math.sign(d) * st;
      byaw = ch.bodyYaw; ch.root.rotation.y = byaw;
    } else if (isMe) ch.bodyYaw = s.yaw;
    else {
      if (ch.visYaw === undefined) ch.visYaw = s.yaw;
      const fast = p.kickT < 0.35 || p.slideT > 0 || p.dive > 0 || p.downT > 0 || replay.on;
      ch.visYaw += lerpAng(0, s.yaw - ch.visYaw, 1) * (1 - Math.exp(-dt * (fast ? 24 : 9)));
      byaw = ch.visYaw; ch.root.rotation.y = byaw;
    }
    if (ch.kitU) ch.kitU.uShade.value += (shadeAt(s.x, s.z) - ch.kitU.uShade.value) * Math.min(1, dt * 6);
    const sp = isMe && mode === 'online' && me ? Math.hypot(me.vx, me.vz) : Math.hypot(p.vx, p.vz);
    const dcam = Math.hypot(s.x - camP.x, s.z - camP.z);
    if (thirdPerson && !isMe && dcam < 1.15 && !replay.cam) { ch.root.visible = false; return; }
    _cs.center.set(s.x, 1.0, s.z);
    const inView = isMe || dcam < 8 || camFrustum.intersectsSphere(_cs);
    ch.root.visible = ch.root.visible && inView;
    const far = isMe ? 0 : !inView ? 1 / 10 : dcam > 40 ? 1 / 15 : dcam > 22 ? 1 / 22 : 0;
    setLOD(ch, !isMe && (bench.forceLod || (ch.lod === 1 ? dcam > 18 : dcam > 20)) ? 1 : 0, false);
    const vx = isMe && mode === 'online' && me ? me.vx : p.vx, vz = isMe && mode === 'online' && me ? me.vz : p.vz;
    const syaw = Math.sin(byaw), cyaw = Math.cos(byaw);
    if (dt > 0) { ch.accelS = (ch.accelS || 0) + (((sp - (ch.prevSp ?? sp)) / dt) - (ch.accelS || 0)) * Math.min(1, dt * 8); ch.turnS = (ch.turnS || 0) + ((lerpAng(0, byaw - (ch.prevYaw ?? byaw), 1) / dt) - (ch.turnS || 0)) * Math.min(1, dt * 8); }
    ch.prevSp = sp; ch.prevYaw = byaw;
    if (ch.kitU) ch.kitU.uSpeed.value = sp;
    const lookA = lerpAng(0, Math.atan2(smooth.ball.x - s.x, smooth.ball.z - s.z) - byaw, 1);
    updateCharacter(ch, {
      accel: ch.accelS, turn: ch.turnS, look: isMe && !thirdPerson ? undefined : lookA,
      speed: sp, fwd: vx * syaw + vz * cyaw, side: vx * cyaw - vz * syaw, diveRight: p.diveSide * Math.sin(s.yaw), kickT: p.kickT, kickType: p.kickType, slideT: p.slideT, downT: p.downT, dive: p.dive, diveSide: p.diveSide,
      celebrate: p.celebrate, celebName: isMe ? career.data.celeb : remoteCeleb(p), holding: b.held === i, throwing: (m.phase === 'setpiece' && m.sp && m.sp.type === 'throw' && m.sp.taker === i && Math.hypot(s.x - b.x, s.z - b.z) < 1.3), recvT: p.recvT, tackT: p.tackT, ballSide: Math.sign((smooth.ball.x - s.x) * Math.cos(s.yaw) - (smooth.ball.z - s.z) * Math.sin(s.yaw)) || 1, ballH: smooth.ball.y, penalty: !!(m.sp && m.sp.type === 'penalty' && m.sp.taker === i), placing: m.phase === 'setpiece' && !!m.sp && m.sp.type === 'goalkick' && m.sp.taker === i && p.role === 'GK' && m.phaseT < 2.2,
      call: p.callT < 1.2 && !isMe, pitch: isMe ? input.pitch : 0,
      protest: replay.cam === 'card' && i === replay.cardP ? replay.protK : 0, shame: replay.cam === 'card' && i === replay.cardP && replay.dejected,
      stagger: (ch.staggerT = Math.max(0, (ch.staggerT || 0) - cdt)), miss: (ch.missT = Math.max(0, (ch.missT || 0) - cdt)) * (sp < 2.5 ? 1 : 0),
      shield: (() => { if (b.ctrl !== i) return 0; let best = 1.7, side = 0; view.players.forEach((q, j) => { if (q.team === p.team || q.gone || q.off) return; const os = smooth.players[j], dx = os.x - s.x, dz = os.z - s.z, d = Math.hypot(dx, dz); if (d < best) { best = d; side = Math.sign(Math.sin(s.yaw) * dz - Math.cos(s.yaw) * dx) || 1; } }); return side * Math.max(0, (1.7 - best) / 0.8); })(),
    }, cdt, far);
    if (isMe && !ch.firstPerson && !thirdPerson && !celebCam.on) setFirstPerson(ch, true);
    if (isMe && ch.firstPerson && (thirdPerson || celebCam.on)) setFirstPerson(ch, false);
    if (!isMe && ch.firstPerson) setFirstPerson(ch, false);
  });
  {
    const r = view.ref, rs = smooth.ref; refCh.root.position.set(rs.x, 0, rs.z); refCh.visYaw = refCh.visYaw === undefined ? rs.yaw : refCh.visYaw + lerpAng(0, rs.yaw - refCh.visYaw, 1) * (1 - Math.exp(-dt * 7)); refCh.root.rotation.y = refCh.visYaw;
    { const d = Math.hypot(rs.x - camP.x, rs.z - camP.z); setLOD(refCh, (refCh.lod === 1 ? d > 18 : d > 20) ? 1 : 0, false); }
    view.lines.forEach((l, i) => setLOD(lineChs[i], 1, false));
    updateCharacter(refCh, { speed: Math.hypot(r.vx, r.vz), fwd: r.vx * Math.sin(rs.yaw) + r.vz * Math.cos(rs.yaw), side: r.vx * Math.cos(rs.yaw) - r.vz * Math.sin(rs.yaw), kickT: 9, kickType: 0, slideT: 0, downT: 0, dive: 0, celebrate: 0, card: r.cardT > 0.15 ? r.card : 0, point: r.point }, cdt, false);
    view.lines.forEach((l, i) => { const c = lineChs[i], ls = smooth.lines[i]; c.root.position.set(ls.x, 0, ls.z); c.root.rotation.y = l.z > 0 ? Math.PI : 0; updateCharacter(c, { speed: Math.abs(l.vx), fwd: 0, side: l.vx * Math.cos(c.root.rotation.y), kickT: 9, kickType: 0, slideT: 0, downT: 0, dive: 0, celebrate: 0, flag: l.flag > 0 }, cdt, true); });
  }

  {
    const s = smooth.ball;
    let holder = -1;
    if (b.held >= 0) holder = b.held;
    else if (m.phase === 'setpiece' && m.sp && m.sp.type === 'throw' && m.sp.taker >= 0 && Math.hypot(smooth.players[m.sp.taker].x - b.x, smooth.players[m.sp.taker].z - b.z) < 1.6) holder = m.sp.taker;
    if (holder < 0 && m.phase === 'setpiece' && m.sp && m.sp.type === 'throw') s.y = BALL_R;
    if (holder >= 0 && chars[holder] && !view.players[holder].gone) {
      const hb = chars[holder].bones; chars[holder].root.updateMatrixWorld(true);
      hb.LeftHand.getWorldPosition(tmpV); hb.RightHand.getWorldPosition(headPos); tmpV.add(headPos).multiplyScalar(0.5);
      const fx = Math.sin(smooth.players[holder].yaw), fz = Math.cos(smooth.players[holder].yaw);
      if (b.held < 0) {
        hb.Head.getWorldPosition(_thp); _thp.y += 0.09;
        let ux = tmpV.x - _thp.x, uy = tmpV.y - _thp.y + 0.12, uz = tmpV.z - _thp.z; const ul = Math.hypot(ux, uy, uz) || 1, need = 0.25;
        if (tmpV.distanceTo(_thp) < need) tmpV.set(_thp.x + ux / ul * need, _thp.y + uy / ul * need, _thp.z + uz / ul * need);
        s.x = tmpV.x; s.y = tmpV.y; s.z = tmpV.z;
      } else { s.x = tmpV.x + fx * 0.08; s.y = Math.max(BALL_R, tmpV.y); s.z = tmpV.z + fz * 0.08; }
    }
    if (b.held >= 0 && holder >= 0) {
      if (catchG.p !== holder) { const bp = ballObj.mesh.position; Object.assign(catchG, { p: holder, t: 0, x: bp.x, y: bp.y, z: bp.z, T: Math.min(0.28, 0.12 + Math.hypot(bp.x - s.x, bp.y - s.y, bp.z - s.z) * 0.07) });
        if (view.players[holder] && view.players[holder].role === 'GK' && m.phase === 'play') { audio.glove(catchG.v, Math.hypot(bp.x - camera.position.x, bp.z - camera.position.z)); if (chars[holder]) { chars[holder].absorbT = 0; chars[holder].absorbA = Math.min(1, 0.35 + catchG.v / 28); } } }
      if (catchG.t < (catchG.T || 0.16)) { const u = catchG.t / (catchG.T || 0.16), e = 1 - (1 - u) * (1 - u) * (1 - u); s.x = catchG.x + (s.x - catchG.x) * e; s.y = catchG.y + (s.y - catchG.y) * e; s.z = catchG.z + (s.z - catchG.z) * e; catchG.t += dt; }
    } else { catchG.p = -1; catchG.v = Math.hypot(b.vx, b.vy, b.vz); }
    if (holder < 0) pushBallOut(s);
    const bm = ballObj.mesh; const dx = s.x - bm.position.x, dz = s.z - bm.position.z, dy = s.y - bm.position.y;
    bm.position.set(s.x, s.y, s.z);
    trail.update(s.x, s.y, s.z, holder >= 0 ? 0 : Math.hypot(b.vx, b.vy, b.vz));
    const dist = Math.hypot(dx, dz);
    if (dist > 1e-4 && dist < 3) { tmpV.set(dz, 0, -dx).normalize(); ballRot.setFromAxisAngle(tmpV, dist / BALL_R); bm.quaternion.premultiply(ballRot); }
    if (Math.abs(b.wy) > 0.5) { ballRot.setFromAxisAngle(tmpV.set(0, 1, 0), b.wy * dt); bm.quaternion.premultiply(ballRot); }
    ballObj.shadow.position.set(s.x, 0.012, s.z);
    const h = s.y - BALL_R; ballObj.shadow.scale.setScalar(1 + h * 0.25); ballObj.shadow.material.opacity = Math.max(0.08, 0.5 - h * 0.12);
    void dy;
    updateBallTrail(s, b, dist, dt);
  }

  updateCamera(dt);

  { let n = 0; const put = (x, z, sc) => { _bm.makeScale(sc, 1, sc); _bm.setPosition(x, 0.015, z); blobs.setMatrixAt(n++, _bm); };
    view.players.forEach((p, i) => { if (!p.gone) put(smooth.players[i].x, smooth.players[i].z, p.downT > 0 ? 1.6 : 1.05); });
    put(smooth.ref.x, smooth.ref.z, 1.05); smooth.lines.forEach(l => put(l.x, l.z, 1.0));
    { const bb = smooth.ball, k = bb.y / Math.max(0.2, sunDir.y); put(bb.x - sunDir.x * k, bb.z - sunDir.z * k, Math.max(0.18, 0.34 - bb.y * 0.03)); }
    blobs.count = n; blobs.instanceMatrix.needsUpdate = true;
    dshadows.visible = false;
    if (dshadows.visible && NIGHT) {
      let k = 0;
      for (let d = 0; d < 4; d++) {
        _q.setFromAxisAngle(_up, Math.PI / 4 + d * Math.PI / 2);
        const putD = (x, z) => { _sc.set(0.55, 1, 1.7); _ps.set(x, 0.016, z); _bm.compose(_ps, _q, _sc); dshadows.setMatrixAt(k++, _bm); };
        view.players.forEach((p, i) => { if (!p.gone && p.downT <= 0 && p.slideT <= 0) putD(smooth.players[i].x, smooth.players[i].z); });
        putD(smooth.ref.x, smooth.ref.z);
      }
      dshadows.count = k; dshadows.instanceMatrix.needsUpdate = true;
    } else if (dshadows.visible) {
      const el = Math.max(0.2, sunDir.y), len = Math.min(5, 1.8 * Math.sqrt(1 - el * el) / el), yaw = Math.atan2(-sunDir.x, -sunDir.z) + Math.PI;
      _q.setFromAxisAngle(_up, yaw); let k = 0;
      const putD = (x, z) => { _sc.set(0.6, 1, len); _ps.set(x, 0.016, z); _bm.compose(_ps, _q, _sc); dshadows.setMatrixAt(k++, _bm); };
      view.players.forEach((p, i) => { if (!p.gone && p.downT <= 0 && p.slideT <= 0) putD(smooth.players[i].x, smooth.players[i].z); });
      putD(smooth.ref.x, smooth.ref.z);
      dshadows.count = k; dshadows.instanceMatrix.needsUpdate = true;
    } }
  kitTime.value = now / 1000;
  { const bs = smooth.ball; for (const g of stadium.goals) { const u = g.uni; u.uTime.value = now / 1000; u.uBall.value.set(bs.x, bs.y, bs.z);
      const sx = u.uSide.value, ax = Math.abs(bs.x), back = PITCH.HL + PITCH.GOAL_D - 0.04; let best = 0; u.uPush.value.set(0, 0, 0);
      if (Math.sign(bs.x) === sx && ax > PITCH.HL) {
        const inBox = Math.abs(bs.z) < PITCH.GOAL_HW + 0.02 && bs.y < PITCH.GOAL_H + 0.02;
        const cand = inBox ? [[sx, 0, 0, ax + BALL_R - back], [0, 0, Math.sign(bs.z) || 1, Math.abs(bs.z) + BALL_R - PITCH.GOAL_HW], [0, 1, 0, bs.y + BALL_R - PITCH.GOAL_H]]
          : [[0, 0, -Math.sign(bs.z), Math.abs(bs.z) > PITCH.GOAL_HW && bs.y < PITCH.GOAL_H && ax < back ? PITCH.GOAL_HW - (Math.abs(bs.z) - BALL_R) : 0], [0, -1, 0, bs.y > PITCH.GOAL_H && Math.abs(bs.z) < PITCH.GOAL_HW && ax < back ? PITCH.GOAL_H - (bs.y - BALL_R) : 0]];
        for (const [nx, ny, nz, pen] of cand) if (pen > best) { best = pen; u.uPush.value.set(nx * pen, ny * pen, nz * pen); }
      }
      u.uBallIn.value = 0; } }
  ledBoards.update(dt);
  if (!replay.on) turfDmg.update(dt, view.players, smooth.players);
  for (const g of stadium.goals) g.uni.uHitT.value += dt;
  if (grainPass) grainPass.uniforms.uTime.value = (now / 1000) % 100;
  stadium.crowd.uni.uTime.value = now / 1000; stadium.crowd.uni.uCam.value.copy(camera.position);
  const inBox = Math.abs(b.x) > PITCH.HL - PITCH.BOX_D - 4 && Math.abs(b.z) < PITCH.BOX_HW + 4;
  if (inBox && m.phase === 'play') audio.excite(0.45 + (Math.abs(b.x) > PITCH.HL - 8 ? 0.15 : 0));
  stadium.crowd.uni.uHype.value += ((m.phase === 'goal' ? 1.2 : audio.hype * 0.8 + 0.08) - stadium.crowd.uni.uHype.value) * Math.min(1, dt * 2);
  audio.update(dt);
  if (blades) { blades.uni.uCam.value.copy(camera.position); blades.uni.uTime.value = now / 1000;
    const act = grassActors; act.length = 0;
    for (let i = 0; i < view.players.length && act.length < 23; i++) { const p = view.players[i]; if (p.gone) continue; const s = smooth.players[i]; act.push({ x: s.x, z: s.z, r: 0.5, s: 0.85, foot: true }); }
    const bs = smooth.ball; if (bs.y < 0.35) act.push({ x: bs.x, z: bs.z, r: 0.28, s: Math.min(1, 1.2 - bs.y * 2.5) });
    blades.update(dt, act); }
  renderer.shadowMap.autoUpdate = false;
  if (sun.position.distanceToSquared(_shF.copy(sunDir).multiplyScalar(200)) > 1e-3) { sun.target.position.set(0, 0, 0); sun.position.copy(sunDir).multiplyScalar(200); renderer.shadowMap.needsUpdate = true; }
  drawScreens(dt);
  if (!rewarded && myIdx >= 0 && mode !== 'menu' && view.m.phase === 'fulltime') {
    rewarded = true; const my = view.players[myIdx].team, sc = view.m.score.slice(), so = view.m.so, tie = sc[my] === sc[1 - my];
    const win = sc[my] > sc[1 - my] || (tie && !!so && so.g[my] > so.g[1 - my]), draw = tie && !so, pens = so ? so.g.slice() : null;
    const got = career.reward({ win, draw, goals: myGoals }); renderCareer();
    const local = mode === 'solo' && !hosting && soloKind === '11';
    const rep = local ? career.afterMatch(MS.cardReport(my)) : [];
    const ck = local && compCur ? compCur.k : '';
    const cmp = local ? compAfter(win, sc[my], sc[1 - my], pens ? pens[my] > pens[1 - my] : win) : '';
    const ranked = riv.rp0 !== null && (riv.ai || (NET && NET.room.data && NET.room.data.rk));
    const next = () => { if (ranked) { rivResult(sc, my, pens); riv.rp0 = null; riv.ai = false; } else showMsg(`+${got.toLocaleString()} 코인<small>${cmp || "로비의 '내 선수'에서 훈련·강화할 수 있어요"}</small>`, '', 6); if (ck) setTimeout(() => { if (mode === 'solo' && view.m.phase === 'fulltime') { leaveMatch(); openComp(ck); } }, 2500); };
    setTimeout(() => MS.show({ my, sc, pens, win, draw, rep, cmp, next }), 2200);
  }
  updateAimLine(now);
  updateHud(dt);

  const _ft1 = performance.now();
  if (renderer.shadowMap.enabled) { renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = !(lowFps > 0 || dynPR < q.pr - 0.01) || (frameNo & 1) === 0; }
  if (composer) composer.render(); else renderer.render(scene, camera);
  lobbySnap();
  if (window.__bt) { if (window.__sync) { const gl = renderer.getContext(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, _px1); renderer.resetState(); }
    const bt = window.__bt; bt.cpu.push(_ft1 - _ft0); bt.gpu.push(performance.now() - _ft1); bt.tris = renderer.info.render.triangles; bt.calls = renderer.info.render.calls; }
  view = liveView;
  requestAnimationFrame(frame);
}

const HIST_HZ = 30, HIST_LEN = 7.5;
const history = []; 
const replay = { on: false, paused: false, cam: null, t: 0, scorer: -1, frames: null, dur: 0, view: null };
const PF = ['x', 'z', 'vx', 'vz', 'yaw', 'slideT', 'downT', 'kickT', 'kickType', 'dive', 'diveSide', 'recvT', 'tackT', 'callT', 'gone', 'off', 'team', 'role', 'num', 'name', 'human', 'stamina', 'pitch', 'i'];
let lastMyTp;
const catchG = { p: -1, t: 1, x: 0, y: 0, z: 0, v: 0 };
function gkAnticipate() {
  const m = view.m, b = view.ball; if (m.phase !== 'play' || b.held >= 0 || b.ctrl >= 0) return;
  const sp2 = b.vx * b.vx + b.vz * b.vz; if (sp2 < 64) return;
  view.players.forEach((p, i) => { const ch = chars[i]; if (!ch || p.role !== 'GK' || p.gone || p.off || p.dive > 0 || p.downT > 0) return;
    if ((ch.preCd = (ch.preCd || 0) - 1 / 60) > 0) return;
    const ps = smooth.players[i], rx = ps.x - b.x, rz = ps.z - b.z, tta = (rx * b.vx + rz * b.vz) / sp2;
    if (tta < 0.06 || tta > 0.38) return;
    const mx = rx - b.vx * tta, mz = rz - b.vz * tta, y = b.y + b.vy * tta - 4.9 * tta * tta;
    if (Math.hypot(mx, mz) > 0.95 || y > 2.25) return;
    ch.cue = 'gkCatchPre'; ch.cueLead = tta; ch.cueLow = y < 0.4; ch.cueY = Math.max(0.3, y); ch.preCd = 1.2; });
}
const getEl = (() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:27;opacity:0;will-change:opacity;transform:translateZ(0);background:linear-gradient(to right,rgba(30,120,255,.8),transparent 12%),linear-gradient(to left,rgba(30,120,255,.8),transparent 12%),linear-gradient(to bottom,rgba(30,120,255,.8),transparent 12%),linear-gradient(to top,rgba(30,120,255,.8),transparent 12%)'; document.body.appendChild(d); return d; })();
let hadBall = false, lostT = 9;
const hitEl = (() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:27;opacity:0;will-change:opacity;transform:translateZ(0);background:linear-gradient(to right,rgba(200,0,0,.75),transparent 14%),linear-gradient(to left,rgba(200,0,0,.75),transparent 14%),linear-gradient(to bottom,rgba(200,0,0,.75),transparent 14%),linear-gradient(to top,rgba(200,0,0,.75),transparent 14%)'; document.body.appendChild(d); return d; })();
const cutEl = (() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:28;transition:opacity .35s'; document.body.appendChild(d); return d; })();
function cutFade() { cutEl.style.transition = 'none'; cutEl.style.opacity = '1'; requestAnimationFrame(() => requestAnimationFrame(() => { cutEl.style.transition = 'opacity .45s'; cutEl.style.opacity = '0'; })); }
function recordHistory(now) {
  if (mode === 'menu') return;
  const goalPh = view.m.phase === 'goal';
  const H = goalPh ? (hlRec && now / 1000 - hlRec.t0 < 1.8 ? hlRec.frames : null) : history;
  if (!H) return;
  const t = now / 1000; if (H.length && t - H[H.length - 1].t < 1 / HIST_HZ) return;
  H.push({ t,
    p: view.players.map((p, i) => { const o = {}; for (const k of PF) o[k] = p[k]; o.x = smooth.players[i].x; o.z = smooth.players[i].z; o.yaw = smooth.players[i].yaw; o.celebrate = 0; return o; }),
    b: { x: smooth.ball.x, y: smooth.ball.y, z: smooth.ball.z, ctrl: view.ball.ctrl, held: view.ball.held, vx: view.ball.vx, vy: view.ball.vy, vz: view.ball.vz },
    r: { x: smooth.ref.x, z: smooth.ref.z, yaw: smooth.ref.yaw, vx: view.ref.vx, vz: view.ref.vz, card: 0, cardT: 0, point: 0 },
    l: smooth.lines.map((l, i) => ({ x: l.x, z: l.z, vx: view.lines[i].vx, flag: 0 })) });
  while (H === history && history.length && t - history[0].t > HIST_LEN) history.shift();
}
const gfx = (() => {
  const st = document.createElement('style');
  st.textContent = `
#lt{position:fixed;left:5vw;bottom:10vh;display:flex;align-items:stretch;height:96px;font-family:Oswald,"Arial Narrow",sans-serif;color:#fff;z-index:30;pointer-events:none;filter:drop-shadow(0 14px 30px rgba(0,0,0,.5));opacity:0;transition:opacity .25s}
#lt.on{opacity:1}
#lt .bar{display:none}
#lt .num{position:relative;display:grid;place-items:center;width:104px;font:italic 700 62px/1 Oswald,sans-serif;color:#fff;background:linear-gradient(135deg,color-mix(in srgb,var(--tc,#c8102e) 82%,#fff),var(--tc,#c8102e) 60%,color-mix(in srgb,var(--tc,#c8102e) 70%,#000));clip-path:polygon(0 0,100% 0,82% 100%,0 100%);margin-right:-18px;text-shadow:0 3px 0 rgba(0,0,0,.25);transform:translateX(-30px);opacity:0;transition:transform .45s .08s cubic-bezier(.2,.9,.2,1),opacity .3s .08s;z-index:1}
#lt .txt{position:relative;display:flex;flex-direction:column;justify-content:center;padding:0 46px 0 40px;min-width:380px;background:linear-gradient(100deg,rgba(14,18,28,.92),rgba(8,11,18,.78));backdrop-filter:blur(10px) saturate(1.3);-webkit-backdrop-filter:blur(10px) saturate(1.3);clip-path:polygon(0 0,100% 0,calc(100% - 22px) 100%,0 100%);transform-origin:left;transform:scaleX(0);transition:transform .5s .12s cubic-bezier(.2,.9,.2,1);overflow:hidden}
#lt .txt::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.16) 45%,transparent 60%);transform:translateX(-120%)}
#lt.on .bar{transform:none}#lt.on .num{transform:none;opacity:1}#lt.on .txt{transform:none}#lt.on .txt::after{animation:ltShine 1.3s .55s ease-out}
@keyframes ltShine{to{transform:translateX(120%)}}
#lt .k{align-self:flex-start;font:700 13px Oswald,sans-serif;letter-spacing:.38em;padding:3px 10px 3px 12px;background:#d4ff00;color:#0b1220;margin-bottom:6px;opacity:0;transform:translateY(8px);transition:all .35s .4s}
#lt .n{font:italic 700 40px/1.02 Oswald,sans-serif;letter-spacing:.02em;white-space:nowrap;opacity:0;transform:translateY(10px);transition:all .4s .3s}
#lt .s{font:500 14px "Noto Sans KR",sans-serif;letter-spacing:.08em;opacity:0;margin-top:4px;color:rgba(255,255,255,.72);transition:opacity .4s .5s}
#lt.on .k,#lt.on .n{opacity:1;transform:none}#lt.on .s{opacity:1}
#lt.cardv .k{background:var(--tc);color:#0b1220}#lt.cardv.red .k{color:#fff}#lt.cardv .num{position:relative}
#lt.cardv .num::after{content:"";position:absolute;right:20px;top:14px;width:22px;height:32px;background:var(--tc);border:2px solid #fff;border-radius:3px;transform:rotate(12deg);box-shadow:0 4px 10px rgba(0,0,0,.5)}
#rp{position:fixed;left:4vw;top:calc(7vh + 22px);z-index:30;pointer-events:none;color:#fff;opacity:0;transform:translateX(-30px) skewX(-8deg);transition:opacity .3s,transform .5s cubic-bezier(.2,1,.3,1)}
#rp.on{opacity:1;transform:none}
#rp .t1{display:flex;align-items:baseline;gap:16px;white-space:nowrap}
#rp .rw{font:italic 700 44px/0.9 Oswald,"Arial Narrow",sans-serif;letter-spacing:.04em;color:#fff;text-shadow:0 0 24px rgba(212,255,0,.35),0 4px 0 rgba(0,0,0,.3)}
#rp em{font:600 13px Oswald,sans-serif;font-style:normal;letter-spacing:.42em;color:#d4ff00;text-shadow:0 2px 8px rgba(0,0,0,.6)}
#rp #rpSpd{font:italic 700 15px Oswald,sans-serif;color:rgba(255,255,255,.75);letter-spacing:.1em}
#rp b{display:flex;gap:6px;height:3px;margin-top:10px;width:100%}#rp b s{position:relative;flex:1;background:rgba(255,255,255,.22);overflow:hidden}
#rp b s::after{content:"";position:absolute;inset:0;background:#d4ff00;box-shadow:0 0 10px #d4ff00;transform-origin:left;transform:scaleX(var(--p,0))}
#rpSc{position:fixed;right:4vw;top:calc(7vh + 26px);display:flex;align-items:center;gap:12px;z-index:30;pointer-events:none;font:italic 700 26px/1 Oswald,sans-serif;color:#fff;letter-spacing:.06em;text-shadow:0 3px 10px rgba(0,0,0,.6);opacity:0;transform:translateX(30px);transition:opacity .3s,transform .5s cubic-bezier(.2,1,.3,1)}
#rpSc.on{opacity:1;transform:none}
#rpSc .h,#rpSc .a{font-size:17px;letter-spacing:.22em;padding-bottom:4px;border-bottom:3px solid var(--c,#fff)}#rpSc .mn{font-size:14px;color:#d4ff00;letter-spacing:.2em;margin-left:4px}
#rpFx{position:fixed;inset:0;z-index:28;pointer-events:none;opacity:0;transition:opacity .5s;background:linear-gradient(180deg,rgba(0,0,0,.55),transparent 24%),radial-gradient(ellipse at 50% 50%,transparent 55%,rgba(0,0,0,.42) 100%)}#rpFx.on{opacity:1}
#wipe{position:fixed;inset:0;z-index:31;pointer-events:none;overflow:hidden;visibility:hidden}
#wipe.go{visibility:visible}
#wipe i{position:absolute;top:-20vh;bottom:-20vh;left:0;transform:translateX(-240vw) skewX(-16deg)}
#wipe .w2{width:1.2vw;background:#d4ff00;box-shadow:0 0 30px #d4ff00}#wipe .w3{width:170vw;background:#0b1220;display:flex;align-items:center;justify-content:center}
#wipe .w3 span{transform:skewX(16deg);font:italic 700 120px/1 Oswald,"Arial Narrow",sans-serif;letter-spacing:.04em;color:#fff;text-shadow:0 0 40px var(--wc,#d4ff00)}
#wipe .w3 span:empty{display:none}
#wipe.go .w3 span{animation:wpT .78s both}@keyframes wpT{0%,32%{opacity:0;transform:skewX(16deg) translateX(18vw)}46%,62%{opacity:1;transform:skewX(16deg)}100%{opacity:1;transform:skewX(16deg) translateX(-6vw)}}
#wipe.go .w2{animation:wpB .78s .0s cubic-bezier(.65,0,.35,1) both;margin-left:168vw}#wipe.go .w3{animation:wpB .78s cubic-bezier(.65,0,.35,1) both}
@keyframes wpB{0%{transform:translateX(-200vw) skewX(-16deg)}38%,54%{transform:translateX(-35vw) skewX(-16deg)}100%{transform:translateX(130vw) skewX(-16deg)}}
.lbx #msg,.lbx #mini,.lbx #minimap,.lbx #power,.lbx #hint,.lbx #tip,.lbx .hud,.lbx #prompt{opacity:0!important}
.lbx::before,.lbx::after{content:"";position:fixed;left:0;right:0;height:7vh;background:#000;z-index:29;pointer-events:none;animation:lbIn .45s cubic-bezier(.2,.9,.2,1)}.lbx::before{top:0}.lbx::after{bottom:0}
@keyframes lbIn{from{height:0}}`;
  document.head.appendChild(st);
  const lt = document.createElement('div'); lt.id = 'lt'; lt.innerHTML = '<div class="bar"></div><div class="num"></div><div class="txt"><div class="k">GOAL</div><div class="n"></div><div class="s"></div></div>';
  const rp = document.createElement('div'); rp.id = 'rp';
  rp.innerHTML = '<div class="t1"><span class="rw">REPLAY</span><em id="rpCam"></em><span id="rpSpd"></span></div><b id="rpBar"><s></s><s></s><s></s></b>';
  const sc = document.createElement('div'); sc.id = 'rpSc'; sc.innerHTML = '<span class="h">FCS</span><span class="sc">0 - 0</span><span class="a">ATR</span><span class="mn"></span>';
  const fx = document.createElement('div'); fx.id = 'rpFx';
  const wipe = document.createElement('div'); wipe.id = 'wipe'; wipe.innerHTML = '<i class="w3"><span></span></i><i class="w2"></i>';
  document.body.append(lt, rp, sc, fx, wipe);
  return { lt, rp, sc, fx, wipe,
    doWipe(label = '', col) { wipe.querySelector('span').textContent = label; wipe.style.setProperty('--wc', col || '#c8102e'); wipe.classList.remove('go'); void wipe.offsetWidth; wipe.classList.add('go'); clearTimeout(wipe._t); wipe._t = setTimeout(() => wipe.classList.remove('go'), 900); },
    replayOn(on, m) { rp.classList.toggle('on', on); sc.classList.toggle('on', on); fx.classList.toggle('on', on);
      if (on && m) { const tn = (i) => (document.getElementById('tn' + i) || {}).textContent || (i ? 'AWY' : 'HOM');
        const tc = (i) => { const e = document.querySelector('#score .tm.' + (i ? 'away' : 'home')); return e ? getComputedStyle(e).getPropertyValue('--c').trim() : ''; };
        sc.children[0].textContent = tn(0); sc.children[2].textContent = tn(1); sc.children[0].style.setProperty('--c', tc(0) || '#fff'); sc.children[2].style.setProperty('--c', tc(1) || '#fff'); sc.children[1].textContent = `${m.score[0]} - ${m.score[1]}`; sc.children[3].textContent = (m.goalInfo && m.goalInfo.minute ? m.goalInfo.minute + "'" : ''); } },
    box(on) { document.body.classList.toggle('lbx', on); } };
})();
window.__gfx = gfx;
function startGoalShow(e) {
  if (mode === 'menu') return;
  if (history.length > 3 && MS.hl.length < 8) { hlRec = { frames: history.slice(), t0: performance.now() / 1000, scorer: e.p, team: e.team, score: view.m.score.slice(), gi: Object.assign({}, view.m.goalInfo || {}) }; MS.hl.push(hlRec); }
  const gi = view.m.goalInfo || {}, pl = e.p >= 0 ? view.players[e.p] : null;
  history.length = 0;
  const nm = gi.name || (pl && pl.name) || '', num = gi.num || (pl && pl.num) || '';
  const sub = [gi.minute ? gi.minute + "'" : '', gi.own ? '자책골' : '', `${view.m.score[0]} - ${view.m.score[1]}`].filter(Boolean).join(' · ');
  showMsg(`${nm ? (num ? num + ' ' : '') + nm : 'GOAL'}<small>${sub}</small>`, 'goal', 5, { tag: 'GOAL', icon: 'ball', team: gi.team ?? (pl ? pl.team : -1), col: '#d4ff00' });
}
const cardFx = (() => {
  const st = document.createElement('style');
  st.textContent = `#cslam{position:fixed;left:50%;top:40%;z-index:30;pointer-events:none;display:flex;align-items:center;gap:28px;transform:translate(-50%,-50%);opacity:0}
#cslam .cd{width:118px;height:168px;border-radius:9px;background:linear-gradient(135deg,rgba(255,255,255,.55),transparent 38%),var(--cc);border:3px solid rgba(255,255,255,.9);box-shadow:0 0 60px var(--cc),0 18px 40px rgba(0,0,0,.6)}
#cslam .tx{font:italic 800 96px/0.9 Oswald,"Arial Narrow",sans-serif;color:#fff;letter-spacing:.02em;text-shadow:0 0 30px var(--cc),0 6px 0 rgba(0,0,0,.35);white-space:nowrap}
#cslam .tx small{display:block;font-size:30px;letter-spacing:.5em;color:var(--cc);text-shadow:none;margin-top:8px}
#cslam.go{animation:csIn 3.4s cubic-bezier(.2,.9,.2,1) forwards}#cslam.go .cd{animation:cdIn .5s cubic-bezier(.2,1.4,.3,1) both}#cslam.go .tx{animation:txIn .55s .08s cubic-bezier(.2,1,.3,1) both}
@keyframes csIn{0%{opacity:1}80%{opacity:1;transform:translate(-50%,-50%) scale(1)}100%{opacity:0;transform:translate(-50%,-50%) scale(1.08)}}
@keyframes cdIn{0%{transform:perspective(600px) translateY(-60vh) rotateY(540deg) rotate(-40deg) scale(2.4)}100%{transform:perspective(600px) rotateY(0) rotate(-9deg)}}
@keyframes txIn{0%{opacity:0;transform:translateX(30vw) skewX(-25deg);letter-spacing:.6em}100%{opacity:1;transform:none}}
#cflash{position:fixed;inset:0;z-index:29;pointer-events:none;opacity:0;background:radial-gradient(ellipse at 50% 45%,rgba(255,255,255,.85),var(--cc) 35%,transparent 75%);mix-blend-mode:screen}
#cflash.go{animation:cfl .7s ease-out}@keyframes cfl{0%{opacity:.9}100%{opacity:0}}
#cvig{position:fixed;inset:0;z-index:28;pointer-events:none;opacity:0;transition:opacity .4s;box-shadow:inset 0 0 22vh 2vh var(--cc)}#cvig.on{opacity:.55}`;
  document.head.appendChild(st);
  const slam = document.createElement('div'); slam.id = 'cslam'; slam.innerHTML = '<div class="cd"></div><div class="tx"></div>';
  const flash = document.createElement('div'); flash.id = 'cflash';
  const vig = document.createElement('div'); vig.id = 'cvig';
  document.body.append(slam, flash, vig);
  return { slam, flash, vig,
    hit(col, title, sub) { for (const e of [slam, flash, vig]) e.style.setProperty('--cc', col);
      slam.querySelector('.tx').innerHTML = `${title}<small>${sub}</small>`;
      slam.classList.remove('go'); flash.classList.remove('go'); void slam.offsetWidth; slam.classList.add('go'); flash.classList.add('go'); vig.classList.add('on'); },
    off() { slam.classList.remove('go'); vig.classList.remove('on'); } };
})();
const _rh = new THREE.Vector3(), _fh = new THREE.Vector3();
function endGoalShow() {
  if (hlQ.length) { hlNext(); return; }
  if (hlPlaying) { hlPlaying = false; setTimeout(() => { hlHideUI(false); MS.reopen(); }, 350); }
  replay.on = false; replay.paused = false; replay.cam = null; camInit = false;
  gfx.replayOn(false); cardFx.off(); gfx.lt.classList.remove('on', 'cardv', 'red'); gfx.lt.querySelector('.k').textContent = 'GOAL'; gfx.box(false);
  if (camera.fov !== 70) { camera.fov = 70; camera.updateProjectionMatrix(); }
}
window.addEventListener('keydown', (e) => { if (hlPlaying && e.code === 'Escape') { e.preventDefault(); hlStop(); return; } if ((replay.on || replay.cam) && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) { gfx.doWipe(); setTimeout(endGoalShow, 300); } });
const _rv = { players: [], ball: {}, ref: {}, lines: [{}, {}], m: null };
function applyReplay(dt) {
  const F = replay.frames; if (!F || F.length < 2) return;
  replay.t += dt * (replay.rate ?? 1);
  const t0 = F[0].t, T = t0 + replay.t;
  let k = 1; while (k < F.length - 1 && F[k].t < T) k++;
  const A = F[k - 1], B = F[k], u = Math.max(0, Math.min(1, (T - A.t) / Math.max(1e-3, B.t - A.t)));
  const L = (a, b) => a + (b - a) * u;
  _rv.players = B.p.map((q, i) => { const a = A.p[i]; const o = Object.assign({}, q); o.x = L(a.x, q.x); o.z = L(a.z, q.z); smooth.players[i].x = o.x; smooth.players[i].z = o.z; smooth.players[i].yaw = lerpAng(a.yaw, q.yaw, u); return o; });
  Object.assign(_rv.ball, B.b); smooth.ball.x = L(A.b.x, B.b.x); smooth.ball.y = L(A.b.y, B.b.y); smooth.ball.z = L(A.b.z, B.b.z);
  Object.assign(_rv.ref, B.r); smooth.ref.x = L(A.r.x, B.r.x); smooth.ref.z = L(A.r.z, B.r.z); smooth.ref.yaw = lerpAng(A.r.yaw, B.r.yaw, u);
  B.l.forEach((l, i) => { Object.assign(_rv.lines[i], l); smooth.lines[i].x = L(A.l[i].x, l.x); smooth.lines[i].z = l.z; });
  _rv.m = Object.assign({}, view.m, { phase: 'play' });
  view = _rv;
  replay.left = Math.min(F[F.length - 1].t, t0 + (replay.endAt ?? 1e9)) - T;
  replay.toGoal = (replay.tg ?? 0) - replay.t;
}
const _thp = new THREE.Vector3(), _ls = new THREE.Vector3(), _rs = new THREE.Vector3(), _hp = new THREE.Vector3(), _bc = new THREE.Vector3(), _bl = new THREE.Vector3();
function broadcastCam(dt) {
  replay.t2 = (replay.t2 || 0) + dt;
  if (replay.cam === 'face') {
    replay.t2 = replay.t2;
    const ch = replay.scorer >= 0 ? chars[replay.scorer] : null;
    if (!ch || (performance.now() - replay.start) / 1000 > 3.4) {
      { gfx.doWipe(); replay.cam = 'wipe'; setTimeout(endGoalShow, 330); }
      return true;
    }
    ch.root.updateMatrixWorld(true); ch.bones.Head.getWorldPosition(_hp);
    _hp.y += 0.06;
    ch.bones.LeftShoulder.getWorldPosition(_ls); ch.bones.RightShoulder.getWorldPosition(_rs);
    let fx = _rs.z - _ls.z, fz = -(_rs.x - _ls.x); const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    if (ch.model.scale.x < 0) { fx = -fx; fz = -fz; }
    const yaw = Math.atan2(fx, fz) + Math.sin(replay.t2 * 0.5) * 0.3;
    _bc.set(_hp.x + Math.sin(yaw) * 2.4, _hp.y - 0.04, _hp.z + Math.cos(yaw) * 2.4);
    if (!replay.camInit) { camera.position.copy(_bc); _bl.copy(_hp); replay.camInit = true; }
    camera.position.lerp(_bc, 1 - Math.exp(-dt * 5)); _bl.lerp(_hp, 1 - Math.exp(-dt * 10));
    if (camera.fov !== 22) { camera.fov = 22; camera.updateProjectionMatrix(); }
    camera.lookAt(_bl.x, _bl.y - 0.22, _bl.z);
    return true;
  }
  if (replay.cam === 'wipe') return true;
  if (!replay.on) return false;
  const b = smooth.ball;
  const seg = replay.segs && replay.segs[replay.seg];
  if (!seg) { if (!replay.ending) { replay.ending = true; gfx.doWipe(); setTimeout(endGoalShow, 330); } return true; }
  if (replay.cutAt) {
    if (performance.now() < replay.cutAt) { replay.rate = 0.15; return true; }
    replay.cutAt = 0; replay.seg++; const nx = replay.segs[replay.seg]; if (nx) { replay.t = nx.from; replay.camInit = false; replay.segT = 0; replay.px = undefined; } return true;
  }
  if (replay.t >= seg.to || replay.left < 0.02) { if (replay.seg + 1 < replay.segs.length) { gfx.doWipe('REPLAY', replay.tcol); replay.cutAt = performance.now() + 300; } else replay.seg++; return true; }
  replay.segT = (replay.segT || 0) + dt;
  const cam = seg.cam, ts = replay.ts, tg = replay.tg;
  if (cam === 'shooter') { const u = Math.abs(replay.t - ts); replay.rate = 0.2 + 0.55 * Math.min(1, Math.max(0, (u - 0.12) / 0.6)) ** 2; }
  else replay.rate = seg.rate;
  { const rc = $('rpCam'), lab = { wide: 'MAIN CAM', shooter: 'SUPER SLOW', net: 'NET CAM' }[cam] || ''; if (rc && rc.textContent !== lab) rc.textContent = lab;
    const bar = $('rpBar'); if (bar) { if (bar.children.length !== replay.segs.length) bar.innerHTML = replay.segs.map(() => '<s></s>').join('');
      [...bar.children].forEach((e, k) => e.style.setProperty('--p', k < replay.seg ? 1 : k > replay.seg ? 0 : Math.max(0, Math.min(1, (replay.t - seg.from) / Math.max(0.1, seg.to - seg.from))).toFixed(3))); }
    const sp = $('rpSpd'), r = replay.rate ?? 1, txt = r > 0.97 ? '' : r.toFixed(2) + 'x'; if (sp && sp.textContent !== txt) sp.textContent = txt; }
  let kp = 3, kl = 6, fov = 40, shake = 0;
  const side = replay.side, sh = replay.shotPos;
  if (cam === 'wide') {
    const vx = replay.px !== undefined && dt > 0 ? (b.x - replay.px) / Math.max(1e-3, dt * (replay.rate || 1)) : 0;
    replay.lead = (replay.lead || 0) + (Math.max(-7, Math.min(7, vx * 0.45)) - (replay.lead || 0)) * (1 - Math.exp(-dt * 2));
    const fx = Math.max(-PITCH.HL + 8, Math.min(PITCH.HL - 8, b.x + replay.lead));
    _bc.set(fx * 0.92, 17, -PITCH.HW - 16); _bl.set(b.x + replay.lead * 0.6, 0.4, b.z * 0.85);
    fov = 21; kp = 2.6; kl = 4;
  } else if (cam === 'shooter') {
    const gx = side * PITCH.HL, dx = gx - sh.x, dz = (sh.z * 0.15) - sh.z, dl = Math.hypot(dx, dz) || 1, ux = dx / dl, uz = dz / dl;
    const push = Math.min(1.6, replay.segT * 0.45), back = 6.4 - push;
    _bc.set(sh.x - ux * back - uz * 1.7, 1.35, sh.z - uz * back + ux * 1.7);
    const k = Math.min(1, Math.max(0, (replay.t - ts) / Math.max(0.3, tg - ts)));
    _bl.set(sh.x + ux * 1.5 + (b.x - sh.x - ux * 1.5) * k, 0.9 + (Math.max(0.5, b.y) - 0.9) * k, sh.z + uz * 1.5 + (b.z - sh.z - uz * 1.5) * k);
    fov = 38 - push * 3; kp = 6; kl = 5; shake = 1;
  } else {
    const gz = replay.goalZ, sz = gz >= 0 ? 1 : -1, push = Math.min(1.2, replay.segT * 0.35);
    _bc.set(side * (PITCH.HL + PITCH.GOAL_D + 2.4 - push), 1.05, -sz * (PITCH.GOAL_HW * 0.55) + gz * 0.3);
    _bl.set(side * (PITCH.HL - 1.5), Math.max(0.7, b.y * 0.7 + 0.35), gz * 0.6);
    fov = 34 - push * 4; kp = 4; kl = 3; shake = 0.6;
  }
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = replay.camInit ? camera.fov + (fov - camera.fov) * (1 - Math.exp(-dt * 6)) : fov; camera.updateProjectionMatrix(); }
  if (!replay.camInit) { camera.position.copy(_bc); replay.look = _bl.clone(); replay.camInit = true; }
  camera.position.lerp(_bc, 1 - Math.exp(-dt * kp)); replay.look.lerp(_bl, 1 - Math.exp(-dt * kl));
  camera.lookAt(replay.look); replay.px = b.x; replay.pz = b.z;
  if (shake) { const T = performance.now() / 1000; camera.rotateX((Math.sin(T * 1.7) * 0.6 + Math.sin(T * 3.1 + 1) * 0.4) * 0.0035 * shake); camera.rotateY((Math.sin(T * 1.3 + 2) * 0.6 + Math.sin(T * 2.7) * 0.4) * 0.0035 * shake); }
  return true;
}
function planReplay() {
  const F = replay.frames, t0 = F[0].t, endT = F[F.length - 1].t - t0;
  const gk = F.findIndex(f => Math.abs(f.b.x) > PITCH.HL + 0.2 && Math.abs(f.b.z) < PITCH.GOAL_HW + 0.3);
  const tg = gk > 0 ? F[gk].t - t0 : endT - 1.5, gi = gk > 0 ? gk : F.length - 1;
  let si = -1; const sc = replay.scorer;
  for (let k = gi; k > 0 && F[gi].t - F[k].t < 4; k--) {
    const a = F[k - 1].p[sc], c = F[k].p[sc]; if (sc >= 0 && a && c && c.kickT < 0.15 && c.kickT < a.kickT - 0.05) { si = k; break; }
  }
  if (si < 0) for (let k = gi; k > 0 && F[gi].t - F[k].t < 4; k--) { const v1 = Math.hypot(F[k].b.vx, F[k].b.vz), v0 = Math.hypot(F[k - 1].b.vx, F[k - 1].b.vz); if (v1 - v0 > 6) { si = k; break; } }
  if (si < 0) si = Math.max(0, gi - 20);
  const ts = F[si].t - t0;
  replay.tg = tg; replay.ts = ts; replay.endAt = Math.min(endT, tg + 1.9);
  replay.side = Math.sign(F[gi].b.x) || 1; replay.goalZ = Math.max(-PITCH.GOAL_HW, Math.min(PITCH.GOAL_HW, F[gi].b.z));
  replay.shotPos = { x: F[si].b.x, z: F[si].b.z };
  replay.segs = [
    { cam: 'wide', from: Math.max(0, ts - 3.4), to: Math.min(replay.endAt, tg + 0.7), rate: 1 },
    { cam: 'shooter', from: Math.max(0, ts - 0.8), to: Math.min(replay.endAt, tg + 0.15, ts + 2.6), rate: 0.4 },
    { cam: 'net', from: Math.max(0, tg - 0.5), to: Math.min(replay.endAt, tg + 1.3), rate: 0.42 },
  ].filter(g => g.to - g.from > 0.25);
  replay.seg = 0; replay.segT = 0; replay.ending = false; replay.cutAt = 0; replay.lead = 0; replay.rate = 1;
  replay.t = replay.segs.length ? replay.segs[0].from : 0;
}

let camClampT = 1;
const celebCam = { p: -1, t: 0, T: 0, on: false, a0: 0, fov0: 0 };
const _ccP = new THREE.Vector3(), _ccL = new THREE.Vector3();
function celebCamUpdate(dt) {
  if (celebCam.t <= 0) return false;
  const live = view.m.phase === 'goal' && mode !== 'menu' && !replay.cam;
  celebCam.t -= dt;
  const el = celebCam.T - celebCam.t, s = smooth.players[celebCam.p];
  if (!live || !s || celebCam.t <= 0) { if (celebCam.on) { celebCam.on = false; gfx.box(false); camera.fov = celebCam.fov0 || 70; camera.updateProjectionMatrix(); cutFade(); } celebCam.t = 0; return false; }
  if (el < 1.1) return false;
  const first = !celebCam.on;
  if (first) { celebCam.on = true; celebCam.fov0 = camera.fov; gfx.box(true); cutFade(); }
  const u = Math.min(1, (el - 1.1) / (celebCam.T - 1.1)), ang = s.yaw + celebCam.a0 + (u - 0.5) * 0.9, dist = 3.6 - u * 0.7;
  _ccP.set(s.x + Math.sin(ang) * dist, 1.35 + u * 0.25, s.z + Math.cos(ang) * dist);
  { const LX = PITCH.HL + 3, LZ = PITCH.HW + 3; _ccP.x = Math.max(-LX, Math.min(LX, _ccP.x)); _ccP.z = Math.max(-LZ, Math.min(LZ, _ccP.z)); }
  _ccL.set(s.x, 1.05, s.z);
  if (first) { camera.position.copy(_ccP); } else camera.position.lerp(_ccP, 1 - Math.exp(-dt * 4));
  camera.fov += (48 - camera.fov) * (first ? 1 : 1 - Math.exp(-dt * 3)); camera.updateProjectionMatrix();
  camera.lookAt(_ccL);
  return true;
}
function updateCamera(dt) {
  fx.shake *= Math.exp(-dt * 7); fx.fov *= Math.exp(-dt * 6); if (fx.fov < 0.02) fx.fov = 0;
  if (fx.hit > 0) { fx.hit = Math.max(0, fx.hit - dt * 2.5); const ho = (fx.hit * 0.55).toFixed(2); if (hitEl.style.opacity !== ho) hitEl.style.opacity = ho; }
  { const hb = mode !== 'menu' && myIdx >= 0 && !replay.cam && (view.ball.ctrl === myIdx || view.ball.held === myIdx);
    if (hb && !hadBall && lostT > 0.7) fx.get = 1; if (hb) lostT = 0; else lostT += dt; hadBall = hb;
    fx.hold = (fx.hold || 0) + ((hb ? 0.42 : 0) - (fx.hold || 0)) * (1 - Math.exp(-dt * (hb ? 6 : 4)));
    if (fx.get > 0) fx.get = Math.max(0, fx.get - dt * 2.2);
    const go = Math.max(fx.hold, Math.sin(Math.min(1, (1 - fx.get) * 5) * Math.PI / 2) * fx.get * 0.8);
    { const gs = go > 0.01 ? go.toFixed(2) : '0'; if (getEl.style.opacity !== gs) getEl.style.opacity = gs; } }
  if (replay.cam && broadcastCam(dt)) return;
  if (celebCamUpdate(dt)) return;
  if (window.__camOverride) { const o = window.__camOverride; camera.position.set(o[0], o[1], o[2]); camera.lookAt(o[3], o[4], o[5]); return; }
  if (spect.on) { const b = smooth.ball; _bc.set(Math.max(-PITCH.HL + 6, Math.min(PITCH.HL - 6, b.x)) * 0.9, 21, -PITCH.HW - 26); camera.position.lerp(_bc, 1 - Math.exp(-dt * 2.2)); _bl.lerp(_tv.set(b.x, 0.5, b.z * 0.8), 1 - Math.exp(-dt * 4)); if (camera.fov !== 34) { camera.fov = 34; camera.updateProjectionMatrix(); } camera.lookAt(_bl); return; }
  const me2 = myIdx >= 0 && mode !== 'menu' ? chars[myIdx] : null;
  if (me2 && !view.players[myIdx].gone) {
    const s = smooth.players[myIdx];
    if (thirdPerson) {
      const pl3 = view.players[myIdx], msp3 = mode === 'online' && me ? Math.hypot(me.vx, me.vz) : Math.hypot(pl3.vx, pl3.vz);
      camSpd += (Math.min(1, Math.max(0, (msp3 - 5) / 3.5)) - camSpd) * (1 - Math.exp(-dt * 1.2));
      const fovT = 70 + camSpd * 3.5; if (Math.abs(camera.fov - fovT) > 0.05) { camera.fov += (fovT - camera.fov) * (1 - Math.exp(-dt * 2)); camera.updateProjectionMatrix(); }
      const msp = view.m.sp, myThrow = view.m.phase === 'setpiece' && msp && msp.type === 'throw' && msp.taker === myIdx;
      const back = myThrow ? 2.9 : 3.9, side = myThrow ? 1.0 : 0.55, cp = Math.cos(input.pitch), sy = Math.sin(input.yaw), cy = Math.cos(input.yaw);
      let tx = s.x - sy * back * cp - cy * side, tz = s.z - cy * back * cp + sy * side;
      let ty = Math.max(myThrow ? 2.8 : 0.45, 1.75 - Math.sin(input.pitch) * back);
      { const LX = PITCH.HL + 2.5, LZ = PITCH.HW + (myThrow ? 3.0 : 2.5);
        let cx = tx, cz = tz, cyy = ty; const ox = s.x, oz = s.z;
        let t = 1; if (Math.abs(cx) > LX) t = Math.min(t, (Math.sign(cx) * LX - ox) / (cx - ox || 1e-6)); if (Math.abs(cz) > LZ) t = Math.min(t, (Math.sign(cz) * LZ - oz) / (cz - oz || 1e-6));
        t = Math.max(0.15, Math.min(1, t)); camClampT += (t - camClampT) * (t < camClampT ? 1 - Math.exp(-dt * 10) : 1 - Math.exp(-dt * 3)); if (!camInit) camClampT = t; t = Math.min(t + 0.08, camClampT); cx = ox + (cx - ox) * t; cz = oz + (cz - oz) * t; if (!myThrow) cyy = 1.75 + (cyy - 1.75) * t;
        if (Math.abs(cx) > PITCH.HL - 0.3 && Math.abs(cz) < 4.0 && cyy < 2.7) cx = Math.sign(cx) * (PITCH.HL - 0.3);
        tx = cx; tz = cz; ty = cyy; }
      if (!camInit) camera.position.set(tx, ty, tz);
      else { const k = 1 - Math.exp(-dt * 25); camera.position.x += (tx - camera.position.x) * k; camera.position.y += (ty - camera.position.y) * k; camera.position.z += (tz - camera.position.z) * k; }
    } else {
      if (camera.fov !== 70) { camera.fov = 70; camera.updateProjectionMatrix(); }
      const pl = view.players[myIdx], lying = pl.downT > 0 || pl.dive > 0;
      const spd = mode === 'online' && me ? Math.hypot(me.vx, me.vz) : Math.hypot(pl.vx, pl.vz);
      bobPhase += spd * dt * 1.5;
      const bob = Math.min(1, spd / 8) * 0.018;
      const down = Math.max(0, Math.min(1, (-input.pitch - 0.15) / 0.9)), fwd = 0.12 + down * 0.26, fallen = pl.downT > 0 || pl.dive > 0 || pl.slideT > 0 || (me2.one && /^(trip|hitLegs|fallen|standUp|stumble|hitReact|tackle2|slideTackle|runSlide|slide|gkDive\d?)$/.test(me2.one.name) && me2.one.a.getEffectiveWeight() > 0.05);
      fpRad.value = fallen ? 2.6 : 0.24 + down * 0.2;
      me2.root.updateMatrixWorld(true); me2.bones.Head.getWorldPosition(headPos);
      headPos.x -= me2.root.position.x; headPos.z -= me2.root.position.z;
      const anim = lying || (me2.one && !me2.one.upper && me2.one.a.getEffectiveWeight() > 0.3);
      if (!anim) { const hx = headPos.x, hz = headPos.z, hd = Math.hypot(hx, hz); if (hd > 0.25) { headPos.x = hx / hd * 0.25; headPos.z = hz / hd * 0.25; } headPos.y = Math.max(1.35, Math.min(1.8, headPos.y)) + Math.abs(Math.sin(bobPhase)) * bob * 0.5; }
      const k = camInit ? 1 - Math.exp(-dt * (anim ? 14 : 24)) : 1;
      headRel.lerp(headPos, k);
      camTarget.set(s.x + headRel.x + Math.sin(input.yaw) * fwd, Math.max(0.25, headRel.y + 0.07), s.z + headRel.z + Math.cos(input.yaw) * fwd);
      camera.position.copy(camTarget);
      fpCam.value.copy(camera.position);
    }
    camInit = true;
    camera.rotation.set(input.pitch, input.yaw + Math.PI, 0);
    const kick = view.players[myIdx].kickT < 0.15 ? (0.15 - view.players[myIdx].kickT) * 0.08 : 0;
    camera.rotation.x += kick;
    if (fx.shake > 0.01) { const T = performance.now() / 1000, a = fx.shake * fx.shake * 0.012; camera.rotation.x += Math.sin(T * 61) * a; camera.rotation.y += Math.sin(T * 47 + 1.3) * a; camera.rotation.z += Math.sin(T * 37 + 2.1) * a * 0.6; }
    { const base = camera.fov; if (fx.fov > 0 || fx.fovOn) { camera.fov = base + fx.fov; camera.updateProjectionMatrix(); camera.fov = base; fx.fovOn = fx.fov > 0; } }
  } else {
    menuT += dt;
    const b = smooth.ball;
    if (mode === 'menu') {
      const a = menuT * 0.05;
      camTarget.set(Math.cos(a) * 62, 22 + Math.sin(menuT * 0.1) * 4, Math.sin(a) * 48);
      camera.position.lerp(camTarget, 1 - Math.exp(-dt * 2));
      camera.lookAt(b.x * 0.5, 0, b.z * 0.5);
    } else {
      camTarget.set(b.x * 0.9, 16, -PITCH.HW - 22); camera.position.lerp(camTarget, 1 - Math.exp(-dt * 3)); camera.lookAt(b.x, 0, b.z);
    }
  }
}

const trHud = document.createElement('div'); trHud.id = 'trHud';
trHud.innerHTML = '<div class="tk">TRAINING<b>훈련장</b></div><div class="tv"><span><b id="trG">0</b>골</span><span><b id="trS">0</b>슈팅</span><span><b id="trP">0%</b>성공률</span><span><b id="trV">0</b>선방당함</span></div><div class="th">결과가 나오면 공이 다음 자리에 다시 놓여요 · <kbd>B</kbd> 훈련장 나가기</div><button class="tx" id="trExit">나가기</button>';
const trSt = document.createElement('style');
trSt.textContent = `#trHud{position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:6;display:none;align-items:center;gap:18px;padding:8px 18px 8px 8px;background:linear-gradient(90deg,rgba(10,12,18,.92),rgba(22,25,33,.88));border-radius:8px;color:#fff;font-family:'Noto Sans KR',sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35)}
#trHud .tk{display:flex;flex-direction:column;justify-content:center;padding:6px 12px;border-radius:6px;background:linear-gradient(135deg,#3fd9cf,#2a8fd8);color:#04141a;font:800 10px Oswald,sans-serif;letter-spacing:.18em}#trHud .tk b{font:900 17px 'Noto Sans KR';letter-spacing:0}
#trHud .tv{display:flex;gap:16px}#trHud .tv span{display:flex;flex-direction:column;align-items:center;font-size:11px;color:#9aa3b2;min-width:46px}#trHud .tv b{font:700 22px/1.1 Oswald,sans-serif;color:#fff}
#trHud .th{font-size:11px;color:#8b93a1;max-width:170px;line-height:1.4}#trHud .tx{white-space:nowrap;margin-left:4px;padding:8px 14px;border:0;border-radius:5px;background:#2b303b;color:#fff;font:700 13px 'Noto Sans KR';cursor:pointer;pointer-events:auto}#trHud .tx:hover{background:#c8102e}#trHud kbd{background:#2b303b;border-radius:3px;padding:0 4px;color:#fff;font-size:10px}
body.train #score{display:none}body.train #trHud{display:flex}`;
document.head.appendChild(trSt); document.body.appendChild(trHud);
function exitTraining() { if (!(mode === 'solo' && sim.mode === 'train')) return; try { document.exitPointerLock(); } catch {} mode = 'menu'; view = sim; myIdx = -1; me = null; document.body.classList.remove('train'); showMenu(); }
trHud.querySelector('#trExit').addEventListener('click', exitTraining);
let trKey = '';
function updateTrain() {
  const on = mode === 'solo' && sim.mode === 'train'; document.body.classList.toggle('train', on); if (!on) return;
  const T = sim.train, k = `${T.goals}|${T.shots}|${T.saves}`; if (k === trKey) return; trKey = k;
  $('trG').textContent = T.goals; $('trS').textContent = T.shots; $('trV').textContent = T.saves; $('trP').textContent = T.shots ? Math.round(Math.min(1, T.goals / T.shots) * 100) + '%' : '0%';
}
function updateHud(dt) {
  updateTrain();
  if (spAim()) { const c = spCurve, dir = c > 0.05 ? '◀ 왼쪽으로 감김' : c < -0.05 ? '오른쪽으로 감김 ▶' : '회전 없음'; const bar = Array.from({ length: 9 }, (_, i) => Math.abs((4 - i) * 0.4 - c) < 0.2 ? '●' : '○').join('');
    showPrompt(`<b>${{ freekick: '프리킥', penalty: '페널티킥', corner: '코너킥', goalkick: '골킥' }[view.m.sp.type]} 조준</b> · 마우스로 방향·높이 · <kbd>A</kbd>/<kbd>D</kbd> 회전 ${bar} ${dir}<br>클릭 길게 슛 · 우클릭 패스 · <kbd>F</kbd> 띄우기 · <kbd>Z</kbd> 감아차기`, 0.3); }
  else spCurve = 0;
  const m = view.m;
  for (let k = 0; k < 2; k++) { const el = $('s' + k), v = String(m.score[k]); if (el.textContent !== v) { el.textContent = v; el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); } }
  $('clk').textContent = fmtClock(m.clock);
  $('half').textContent = m.phase === 'fulltime' ? '종료' : m.so ? 'PK' : m.phase === 'halftime' ? 'HT' : ['', '전반', '후반', '연장 전', '연장 후'][m.half] || '';
  { const pk = $('pkSc'), t = m.so ? `${m.so.g[0]}-${m.so.g[1]}` : ''; if (pk.textContent !== t) pk.textContent = t; }
  if (m.phase !== lastPhase || m.msg !== lastMsg) {
    const spT = m.sp ? m.sp.team : -1;
    if (m.phase === 'setpiece' && m.msg) showMsg(m.msg.replace('!', ''), '', 2.2, { tag: m.sp && m.sp.type === 'penalty' ? 'PENALTY' : 'SET PIECE', icon: m.sp && { corner: 'flag', goalkick: 'goal', throw: 'throw', freekick: 'ball', penalty: 'spot' }[m.sp.type], team: spT, col: m.sp && m.sp.type === 'penalty' ? '#ff3b30' : undefined });
    else if (m.phase === 'kickoff' && m.msg) showMsg(m.msg, '', 2, { tag: 'KICK OFF', team: spT });
    if (m.phase === 'kickoff' && lastPhase !== 'kickoff' && mode !== 'menu') showMsg(m.half === 2 && m.clock >= 2700 && m.clock < 2710 ? '후반전' : '킥오프', '', 2, { tag: 'KICK OFF', team: spT });
    lastPhase = m.phase; lastMsg = m.msg;
  }
  msgT -= dt; if (msgT <= 0) $('msg').classList.remove('show');
  promptT -= dt; if (promptT <= 0 && $('prompt').style.opacity !== '0') $('prompt').style.opacity = 0;
  const hudOn = mode !== 'menu';
  $('hud').style.display = hudOn ? 'block' : 'none';
  if (!hudOn) return;
  const pw = $('power'); pw.style.opacity = charge ? 1 : 0; pw.classList.toggle('fin', !!charge && charge.type === 'finesse'); if (charge) pw.firstChild.style.width = (Math.min(1, 0.25 + charge.t / 0.9) * 100) + '%';
  const myP = myPlayer();
  const stam = mode === 'online' && me ? me.stamina : myP ? myP.stamina : 1;
  $('stam').firstChild.style.width = (stam * 100) + '%';
  if (spAim()) {  }
  else if (myP && (m.phase === 'setpiece' || m.phase === 'kickoff') && m.sp && m.sp.taker === myIdx) {
    const t = { throw: '스로인: 마우스로 방향 잡고 <kbd>좌클릭</kbd>/<kbd>우클릭</kbd>으로 던지기', corner: '코너킥: <kbd>F</kbd> 크로스 또는 <kbd>우클릭</kbd> 패스', goalkick: '골킥', freekick: '프리킥: <kbd>좌클릭</kbd> 슛 · <kbd>Z</kbd> 감아차기 / <kbd>우클릭</kbd> 패스', penalty: '페널티킥: 구석을 보고 <kbd>좌클릭</kbd>', kickoff: soloKind === '1v1' && mode === 'solo' ? '킥오프: 휘슬이 울리면 바로 몰고 나가세요' : '킥오프: 뒤로 <kbd>우클릭</kbd> 패스' }[m.sp.type];
    if (t) showPrompt(t, 0.3);
  } else if (myP && view.ball.ctrl === myIdx && m.phase === 'play') {
    showPrompt('공 잡음 · <kbd>좌클릭</kbd> 슛 · <kbd>우클릭</kbd> 패스 · <kbd>F</kbd> 로빙', 0.15);
  } else if (myP && myP.off) showPrompt('퇴장당했어요. 다른 선수로 교체됩니다', 0.3);
  const w = innerWidth, h = innerHeight;
  view.players.forEach((p, i) => {
    const el = tagEls[i]; const s = smooth.players[i];
    if (p.gone || i === myIdx || !showTags) { el.style.display = 'none'; return; }
    tmpV.set(s.x, 2.15, s.z); const d = tmpV.distanceTo(camera.position);
    tmpV.project(camera);
    if (tmpV.z > 1 || d > 45 || Math.abs(tmpV.x) > 1.05 || Math.abs(tmpV.y) > 1.05) { el.style.display = 'none'; return; }
    el.style.display = 'block'; el.style.left = ((tmpV.x + 1) / 2 * w) + 'px'; el.style.top = ((1 - tmpV.y) / 2 * h) + 'px';
    el.style.opacity = Math.max(0.25, 1 - d / 45);
    const name = `${p.num} ${p.name}${p.yellow ? ' ▮' : ''}`; if (el.textContent !== name) el.textContent = name;
  });
  {
    const s = smooth.ball; tmpV.set(s.x, s.y, s.z); const v = tmpV.project(camera); const ar = $('arrow');
    const on = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1;
    if (on || mode === 'menu') ar.style.opacity = 0;
    else {
      let x = v.x, y = v.y; if (v.z > 1) { x = -x; y = -y; }
      const a = Math.atan2(x, y); const r = 0.42;
      ar.style.opacity = 0.9; ar.style.left = (w / 2 + Math.sin(a) * w * r - 12) + 'px'; ar.style.top = (h / 2 - Math.cos(a) * h * r - 11) + 'px'; ar.style.transform = `rotate(${a}rad)`;
    }
  }
  if ((frameNo & 1) === 0) drawMini();
  if (mode === 'online') $('online').innerHTML = (netConnected ? '온라인 · ' : '연결 중… · ') + onlineList.map(o => `<span style="color:${o.team === 0 ? '#ff6b7d' : '#fff'}">${o.name}</span>`).join(', ');
  else $('online').textContent = '';
}

setInterval(() => {
  if (mode === 'menu') return;
  const info = renderer.info.render;
  const body = { fps: $('fps').textContent, mode, q: settings.quality, gpu: gpuName, calls: info.calls, tris: info.triangles, shadows: renderer.shadowMap.enabled, bloom: !!composer, w: innerWidth, h: innerHeight, dpr: devicePixelRatio, mem: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1 };
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) fetch('api/perf', { method: 'POST', body: JSON.stringify(body) }).catch(() => {});
}, 4000);
try { const vis = []; scene.traverse(o => { if (o.isMesh && !o.visible) { vis.push(o); o.visible = true; } }); await renderer.compileAsync(scene, camera); for (const o of vis) o.visible = false; } catch (e) { console.warn('precompile', e); }
requestAnimationFrame(frame);
(async () => {
  let cfg = null; try { cfg = await fetch('bench.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null); } catch {}
  if (!cfg || !cfg.id) return;
  try { if (localStorage.getItem('bench4k') === cfg.id) return; } catch {}
  await new Promise(r => setTimeout(r, 2500));
  window.__noAuto = true; settings.quality = 'ultra'; q = QUALITY.ultra; applyQuality(); startLocalTest(); input.yaw = Math.PI / 2;
  const gl = renderer.getContext(), tq = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const out = { id: cfg.id, gpu: gpuName, css: [innerWidth, innerHeight], dpr: devicePixelRatio, outPR, timer: !!tq, steps: {} };
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  async function measure(name, ms = 3000) {
    await wait(1500);
    const bt = window.__bt = { cpu: [], gpu: [], tris: 0, calls: 0 }; window.__sync = true;
    let n0 = frameNo; const t0 = performance.now(); await wait(ms); window.__sync = false; const frames = frameNo - n0, wall = performance.now() - t0;
    const med = (a) => { a = a.slice().sort((x, y) => x - y); return a.length ? +a[a.length >> 1].toFixed(1) : null; };
    out.steps[name] = { fps: +(frames / wall * 1000).toFixed(1), cpu: med(bt.cpu), gpu: med(bt.gpu), tris: bt.tris, calls: bt.calls, px: Math.round(innerWidth * innerHeight * dynPR * dynPR / 1e4) / 100 };
    window.__bt = null;
  }
  const pitchMesh = (() => { let m = null; scene.traverse(o => { if (!m && o.isMesh && o.material && o.material.map === gCol) m = o; }); return m; })();
  const setPR = (k) => { dynPR = k; applyRes(); };
  const nat = outPR;
  setPR(q.pr); await measure('ultra_all');
  const setMS = (n) => { for (const t of [composer.renderTarget1, composer.renderTarget2]) { t.samples = n; t.dispose(); } };
  setMS(2); await measure('msaa2'); setMS(0); await measure('msaa0'); setMS(q.samples);
  { const ps = composer.passes, bl = ps.find(x => x instanceof UnrealBloomPass); if (bl) { bl.enabled = false; await measure('noBloom'); bl.enabled = true; } }
  { grainPass.enabled = false; await measure('noGrade'); grainPass.enabled = true; }
  if (blades) { blades.mesh.visible = false; await measure('noGrass'); blades.mesh.visible = true; }
  { renderer.shadowMap.enabled = false; await measure('noShadow'); renderer.shadowMap.enabled = q.shadows; }
  { chars.forEach(c => c.root.visible = false); bench.hideChars = true; await measure('noPlayers'); bench.hideChars = false; }
  { stadium.group.visible = false; await measure('noStadium'); stadium.group.visible = true; }
  { const sw = []; stadium.group.traverse(o => { if (o.isMesh && o.material && !Array.isArray(o.material)) { sw.push([o, o.material]); o.material = new THREE.MeshBasicMaterial({ color: o.material.color, map: o.material.map, vertexColors: !!o.material.vertexColors, side: o.material.side }); } });
    await measure('stadiumBasic'); for (const [o, m] of sw) { o.material.dispose(); o.material = m; } }
  if (pitchMesh) { pitchMesh.visible = false; await measure('noPitch'); pitchMesh.visible = true; }
  { for (const g of stadium.goals) g.group.visible = false; await measure('noGoals'); for (const g of stadium.goals) g.group.visible = true; }
  { const c = composer; composer = null; renderer.setPixelRatio(dynPR); renderer.shadowMap.enabled = false; if (blades) blades.mesh.visible = false; chars.forEach(c => c.root.visible = false); bench.hideChars = true; stadium.group.visible = false; if (pitchMesh) pitchMesh.visible = false;
    await measure('empty'); composer = c; applyRes(); renderer.shadowMap.enabled = q.shadows; if (blades) blades.mesh.visible = true; bench.hideChars = false; stadium.group.visible = true; if (pitchMesh) pitchMesh.visible = true; }
  out.calls = renderer.info.render.calls; out.tris = renderer.info.render.triangles;
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) fetch('api/perf', { method: 'POST', body: JSON.stringify({ bench4k: out }) }).catch(() => {});
  try { localStorage.setItem('bench4k', cfg.id); } catch {}
  window.__noAuto = false;
})();
window.__game = { renderer, scene, sunDir, shadeAt, stadium, get sim() { return sim; }, get view() { return view; }, input, startSolo: startLocalTest, chars, camera, get myIdx() { return myIdx; }, setThird: (v) => { thirdPerson = v; if (myIdx >= 0) setFirstPerson(chars[myIdx], !v); } };
window.__turf = turfDmg;
function prewarmShaders() {
  try {
    const hid = []; scene.traverse(o => { if ((o.isMesh || o.isPoints || o.isLine) && !o.visible) { hid.push(o); o.visible = true; } });
    renderer.compile(scene, camera);
    if (chars[0]) { setFirstPerson(chars[0], true); renderer.compile(scene, camera); setFirstPerson(chars[0], false); }
    hid.forEach(o => { o.visible = false; });
  } catch (e) { console.warn('prewarm', e); }
}
prewarmShaders();
window.DONE = true;
{
  const rid = new URLSearchParams(location.search).get('room');
  if (rid) setTimeout(async () => { try { history.replaceState(null, '', location.pathname); const N = await getNet(); await N.joinRoom(rid, myEntry()); enterWait(); } catch (e) { hub && hub.toast('초대받은 방에 들어가지 못했어요 (방이 닫혔을 수 있어요)', 'bad'); } }, 1500);
}
setTimeout(() => { if (menuEl.style.display === 'none' || inMatch()) hideLoad(); }, 2500);
setTimeout(async () => {
  let N; try { N = await getNet(); } catch { return; }
  const ov2 = document.createElement('div'); ov2.id = 'banOv'; document.body.appendChild(ov2);
  const nb = document.createElement('div'); nb.id = 'noticeBar'; document.body.appendChild(nb);
  nameSync(N).catch(() => {});
  N.guardWatch(SMS(settings.name), (st) => {
    const b = st.block, until = b && b.until ? new Date(b.until).toLocaleString('ko-KR') : '영구';
    const show = !!b || st.maint;
    if (show) {
      ov2.innerHTML = b ? `<div><span class="bo-k">ACCOUNT SUSPENDED</span><h2>이용이 제한된 계정이에요</h2><dl><dt>사유</dt><dd>${esc2(b.reason || '운영 정책 위반')}</dd><dt>기한</dt><dd>${until}</dd></dl><code>${esc2(N.uid)}</code></div>` : `<div><span class="bo-k">MAINTENANCE</span><h2>서버 점검 중이에요</h2><p>점검이 끝나면 자동으로 다시 열려요</p></div>`;
      if (mode !== 'menu') { try { leaveMatch(); } catch {} }
      try { document.exitPointerLock(); } catch {}
    }
    ov2.classList.toggle('on', show);
    nb.textContent = st.notice;
  });
  setInterval(() => nb.classList.toggle('on', !!nb.textContent && !ov2.classList.contains('on') && menuEl.style.display !== 'none'), 500);
}, 1500);
setTimeout(hideLoad, 8000);
{
  const setTouch = (on) => { if (document.body.classList.contains('touch') !== on) document.body.classList.toggle('touch', on); };
  setTouch(MOBILE || matchMedia('(pointer:coarse)').matches);
  addEventListener('pointerdown', (e) => setTouch(e.pointerType === 'touch' || e.pointerType === 'pen'), { capture: true, passive: true });
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) setTouch(false); }, { passive: true });
  addEventListener('keydown', (e) => { if (!e.isTrusted || MOBILE) return; setTouch(false); }, { capture: true });
  const tc = document.createElement('div'); tc.id = 'tc';
  tc.innerHTML = `<div class="tc-joy"><i></i></div><div class="tc-top"><button data-t="pause">Ⅱ</button><button data-t="view">시점</button></div><div class="tc-pad"><button class="b1" data-s="1"></button><button class="b2" data-s="2"></button><button class="b3" data-s="3"></button><button class="b4" data-s="4"></button><button class="b5" data-s="5">질주</button><button class="b6" data-s="6"></button><button class="b7" data-s="7">헤딩</button></div><div class="tc-sk"></div><div class="tc-rot"><b>⟳</b>가로로 돌려주세요</div>`;
  document.body.appendChild(tc);
  const joy = tc.querySelector('.tc-joy'), knob = joy.firstChild, sk = tc.querySelector('.tc-sk');
  sk.innerHTML = SK_NAME.map((n, k) => k ? `<button data-k="${k}">${n}</button>` : '').join('');
  const vk2 = (code, down) => { const s = settings.keys; settings.keys = 'std'; try { vkey(code, down); } finally { settings.keys = s; } };
  const iAmGK = () => myIdx >= 0 && view.players[myIdx] && view.players[myIdx].role === 'GK';
  const SET = {
    atk: { 1: ['슛', { c: 'shot' }], 2: ['패스', { c: 'pass' }], 3: ['스루', { c: 'through' }], 4: ['로빙', { c: 'lob' }], 6: ['개인기', { f: 'sk' }] },
    def: { 1: ['슬라이딩', { k: 'KeyC' }], 2: ['태클', { k: 'KeyE' }], 3: ['압박', { h: 'press' }], 4: ['전환', { k: 'KeyR' }], 6: ['패스!', { k: 'KeyQ' }] },
    gk: { 1: ['슬라이딩', { k: 'KeyC' }], 2: ['다이브 →', { k: 'KeyE' }], 3: ['압박', { h: 'press' }], 4: ['다이브 ←', { k: 'KeyQ' }], 6: ['패스!', { f: 'none' }] }
  };
  let cur = '', held = {};
  const pads = [...tc.querySelectorAll('.tc-pad button')];
  const relabel = () => {
    const s = myIdx >= 0 && view.ball.ctrl === myIdx ? 'atk' : iAmGK() ? 'gk' : 'def';
    if (s === cur) return; cur = s;
    for (const b of pads) { const d = SET[s][b.dataset.s]; if (d) { b.textContent = d[0]; b.style.visibility = d[1].f === 'none' ? 'hidden' : ''; } }
    tc.classList.toggle('atk', s === 'atk'); if (s !== 'atk') sk.classList.remove('on');
  };
  const press = (b, down, id) => {
    const n = b.dataset.s;
    if (n === '5') { input.sprint = down; return; }
    if (n === '7') { if (down) vk2('Space', true), vk2('Space', false); return; }
    const d = down ? SET[cur][n] && SET[cur][n][1] : held[id]; if (!d) return;
    if (down) held[id] = d; else delete held[id];
    if (d.c) down ? startCharge(d.c) : releaseCharge(d.c);
    else if (d.k) vk2(d.k, down);
    else if (d.h) input[d.h] = down;
    else if (d.f === 'sk' && down) sk.classList.toggle('on');
  };
  const J = { id: null, x: 0, y: 0 }, L = { id: null, x: 0, y: 0 }, B = {};
  const setJoy = (dx, dy) => {
    const R = joy.offsetWidth * 0.44, m = Math.hypot(dx, dy), k = m > R ? R / m : 1;
    knob.style.transform = `translate(${dx * k}px,${dy * k}px)`;
    const nx = dx / R, ny = dy / R, a = Math.min(1, m / R);
    input.l = nx < -0.38; input.r = nx > 0.38; input.f = ny < -0.38; input.b = ny > 0.38; input.walk = a > 0.2 && a < 0.55;
  };
  const clearJoy = () => { J.id = null; input.f = input.b = input.l = input.r = input.walk = false; knob.style.transform = ''; joy.classList.remove('on'); };
  tc.addEventListener('pointerdown', (e) => {
    if (mode === 'menu') return;
    const t = e.target.closest('button');
    if (t && t.dataset.t) { e.preventDefault(); if (t.dataset.t === 'pause') { clearJoy(); input.sprint = false; charge = null; showMenu(); } else vk2('KeyV', true); return; }
    if (t && t.dataset.k) { e.preventDefault(); doSkill(+t.dataset.k, input.l && !input.r ? -1 : 1); sk.classList.remove('on'); return; }
    if (t && t.dataset.s) { e.preventDefault(); t.classList.add('dn'); B[e.pointerId] = t; press(t, true, e.pointerId); return; }
    if (e.clientX < innerWidth * 0.42 && J.id === null) { J.id = e.pointerId; J.x = e.clientX; J.y = e.clientY; joy.style.left = J.x + 'px'; joy.style.top = J.y + 'px'; joy.classList.add('on'); setJoy(0, 0); }
    else if (L.id === null) { L.id = e.pointerId; L.x = e.clientX; L.y = e.clientY; }
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerId === J.id) setJoy(e.clientX - J.x, e.clientY - J.y);
    else if (e.pointerId === L.id) { input.yaw -= (e.clientX - L.x) * 0.0062; input.pitch = Math.max(-1.35, Math.min(1.2, input.pitch - (e.clientY - L.y) * 0.0048)); L.x = e.clientX; L.y = e.clientY; }
  }, { passive: true });
  const up = (e) => {
    if (e.pointerId === J.id) clearJoy();
    if (e.pointerId === L.id) L.id = null;
    const b = B[e.pointerId]; if (b) { b.classList.remove('dn'); delete B[e.pointerId]; press(b, false, e.pointerId); }
  };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  tc.addEventListener('contextmenu', (e) => e.preventDefault());
  const tick = () => { const on = document.body.classList.contains('touch') && mode !== 'menu' && menuEl.style.display === 'none'; tc.classList.toggle('on', on); if (on) relabel(); else if (J.id !== null) clearJoy(); requestAnimationFrame(tick); };
  tick();
  const goFull = () => {
    const d = document.documentElement;
    if (document.fullscreenElement || document.webkitFullscreenElement) return;
    const r = d.requestFullscreen ? d.requestFullscreen({ navigationUI: 'hide' }) : d.webkitRequestFullscreen ? d.webkitRequestFullscreen() : null;
    Promise.resolve(r).then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {});
  };
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  tc.addEventListener('touchstart', (e) => { if (mode !== 'menu') e.preventDefault(); }, { passive: false });
  tc.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  addEventListener('pointerdown', (e) => { if (e.target.closest('#tc') && mode !== 'menu') goFull(); }, { passive: true });
}
}

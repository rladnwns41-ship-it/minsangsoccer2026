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
import { Sim, PITCH, BALL_R, applySnapshot, stepHumanMove, contactReach, assistReach, predictKick, SMALL, FIELD_ORDER } from './sim.js';
import { buildPitch, buildGrassBlades, setupStadium, buildGoal, buildBall, buildLedBoards, ledMaterial, buildTurfDamage, bakeStadiumShadow, buildFloodlights } from './world.js';
import { loadCharacterAssets, createCharacter, updateCharacter, setFirstPerson, setLOD, fpCam, kitTime } from './characters.js';
import { Audio } from './audio.js';
import { career, crestSVG, cardHTML, loadLogo, SHEET_TIERS, ovrOf, STAT_KEYS, STAT_LABEL, STAT_KO, MAX_LV, LV_BONUS, SLOT_POS, ME_SLOT, OPP_CLUBS, DIFF_NAMES, oppSquad, oppLogo, myLogo, tierOf } from './career.js';
import { initHub } from './hub.js';

{
const $ = (id) => document.getElementById(id);
const QUALITY = {
  low: { pr: 1, shadows: false, crowd: 0.45, blades: 14000, bloom: true, aa: true, samples: 2, halfBloom: true },
  medium: { pr: 1, shadows: true, crowd: 0.6, blades: 40000, bloom: true, aa: true, samples: 2, shadowMap: 2048, grain: true, halfBloom: true, ao: true, aoSamples: 8, softShadow: true }, // 그래픽 업: 접촉 그늘(AO, 반 해상도)·부드러운 그림자·잔디 밀도 ↑ — 줄인 경기장 삼각형 몫으로 감당
  // 울트라 = 모니터의 실제 픽셀 수 그대로 (4K 모니터면 진짜 3840×2160). 화면보다 큰 해상도로 그려 줄이는 건 눈에 안 보이고 비용만 4배라 안 함
  // 화면 공간 AO(GTAO)는 뺌: 경기장 그늘은 블렌더에서 구운 AO 로 이미 있고, 선수 발밑은 접촉 그림자 → 같은 그림에 GPU 시간 약 40% 절약
  ultra: { pr: window.devicePixelRatio || 1, shadows: true, crowd: 1, blades: 110000, bloom: true, aa: true, samples: 4, shadowMap: 4096, grain: true, fixed: true, ao: false, softShadow: true, halfBloom: true },
  high: { pr: Math.min(1.25, window.devicePixelRatio || 1), shadows: true, crowd: 1, blades: 60000, bloom: true, aa: true, shadowMap: 2048, grain: true, ao: true, softShadow: true, halfBloom: true },
};
// 내장 그래픽(인텔 등)이면 기본 '낮음'으로 시작 — 컴퓨터가 멈추지 않게
const gpuName = (() => { try { const g = document.createElement('canvas').getContext('webgl2'); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; } catch { return ''; } })();
const weakGPU = /Intel|UHD|Iris|Basic Render|SwiftShader|llvmpipe|Mali|Adreno/i.test(gpuName);
const settings = { team: 0, quality: weakGPU ? 'low' : 'medium', fpsCap: 30, half: 240, name: '손흥민', time: 'day' };
try { const saved = JSON.parse(localStorage.getItem('stadium-fps') || '{}'); if (saved.v === 7 || saved.v === 8) { const dq = settings.quality; Object.assign(settings, saved); if (saved.v === 7) settings.quality = dq; } } catch {} // v8: 렉 줄이려고 기본 그래픽을 한 단계 낮춤 (설정에서 다시 올릴 수 있음)
// v9: 내장 그래픽(인텔 UHD 등)은 공유 메모리가 적어 '보통' 이상에서 그래픽 메모리 부족으로 크롬 GPU가 죽음 → 사용자가 직접 고르기 전까진 '낮음'
if (weakGPU && !settings.picked) settings.quality = 'low';
// 외장 그래픽카드면 기본 '높음' (AO·고해상도 잔디·슈퍼샘플링). 프레임이 떨어지면 자동 조절이 AO → 잔디 → 해상도 순으로 낮춤
else if (!weakGPU && !settings.picked && settings.quality === 'medium' && !settings.hiDefault) { settings.quality = 'high'; settings.hiDefault = 1; }
// 예전 기본 이름(장난 이름 '앙까라')이 남아 있으면 실제 선수 이름으로 바꿈 → '손흥민 심민성'
if (!settings.name || settings.name === '앙까라') settings.name = '손흥민';
settings.v = 8;
const saveSettings = () => { try { localStorage.setItem('stadium-fps', JSON.stringify(settings)); } catch {} };

// ───────── 렌더러 / 씬 ─────────
const canvas = $('c');
// 내장 그래픽 전용 다이어트: 어떤 화질을 골라도 그래픽 메모리를 크게 먹는 것만 빼고 적용
// (MSAA→SMAA, 화면 AO 끔, 그림자 1024, 내부 해상도 최대 100%, 잔디 1.4만) — 인텔은 MSAA가 특히 느리고 메모리도 큼
const fitGPU = (qq) => weakGPU ? Object.assign({}, qq, { pr: Math.min(qq.pr, 1), aa: false, samples: 0, smaa: true, ao: false, shadowMap: Math.min(qq.shadowMap || 1024, 1024), softShadow: false, blades: Math.min(qq.blades, 14000), fixed: false }) : qq;
let q = fitGPU(QUALITY[settings.quality] || QUALITY.medium);
if (settings.safe && settings.quality === 'low') q = Object.assign({}, q, { shadows: false, blades: 6000, samples: 0, aa: false }); // 한 번 멈췄던 PC: 가장 가벼운 안전 모드
const NIGHT = settings.time === 'night'; // 야간 경기 (조명탑 + 밤하늘)
// 화면(캔버스)은 항상 모니터 해상도로 출력하고, 3D 장면은 내부 해상도(dynPR)로 그린 뒤 고급 업스케일(바이큐빅+CAS)로 키움
// → 약한 노트북에서도 울트라의 모든 효과(그림자 4096, AO, 3D 잔디, MSAA)를 그대로 유지한 채 내부 해상도만 자동 조절
const outPR = weakGPU ? 1 : (window.devicePixelRatio || 1); // 화면 실제 픽셀 그대로 출력 (내장 그래픽은 배율 150%여도 1배: 화면 버퍼 메모리 2.25배 절약)
const startPR = (qq) => qq.pr; // 해상도 고정 (자동으로 낮추지 않음)
let dynPR = startPR(q), perfAcc = 0, perfN = 0, lowFps = 0, goodFps = 0;
// 3D를 못 켜면(크롬이 이 사이트의 WebGL을 막았거나 하드웨어 가속이 꺼진 경우) 빈 화면 대신 해결 방법을 보여줌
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
  settings.quality = 'low'; settings.safe = true; saveSettings(); // 다음엔 가장 가벼운 설정으로 시작
  gpuScreen('3D 그래픽을 켤 수 없어요', '그래픽카드가 한 번 멈춘 뒤 크롬이 이 사이트의 3D를 잠시 막아 둔 상태예요.<br><br><b>① 크롬 창을 전부 닫고 다시 열기</b> (주소창에 <code>chrome://restart</code> 입력해도 됨)<br><b>② 그래도 안 되면</b> 설정 → 시스템 → <b>그래픽 가속 사용</b> 켜기<br><br>다시 열면 가벼운 화질로 시작해요.');
  throw err;
}
renderer.setPixelRatio(outPR);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = q.shadows; renderer.shadowMap.type = THREE.PCFShadowMap;
// 그래픽 메모리가 바닥나서 화면이 죽으면: 자동으로 '낮음'으로 낮추고 다시 시작
// 자동 새로고침은 하지 않음: 멈춤→새로고침이 반복되면 크롬이 사이트 3D 자체를 차단함("context loss and was blocked")
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  const order = ['ultra', 'high', 'medium', 'low']; const i = Math.max(0, order.indexOf(settings.quality));
  settings.quality = order[Math.min(3, i + 1)]; if (settings.quality === 'low') settings.safe = true; settings.fpsCap = 30; saveSettings();
  gpuScreen('그래픽카드가 잠깐 멈췄어요', `화질을 <b>${{ high: '높음', medium: '보통', low: '낮음' }[settings.quality]}</b>(으)로 낮췄어요. 아래 버튼을 눌러 다시 시작하세요.`);
}, { once: true });
const scene = new THREE.Scene();
scene.fog = NIGHT ? new THREE.Fog(0x0d2a2c, 60, 420) : new THREE.Fog(0xb4c2d0, 110, 620); // 공기 원근감 (먼 관중석이 살짝 뿌옇게)
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.06, 1200);
camera.rotation.order = 'YXZ';

// 조명: 투광등(그림자) + 반대편 보조 + 하늘
const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x3a4a2a, 0.7); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe6c8, 3.2); const sunDir = new THREE.Vector3(-0.7, 0.5, 0.4).normalize(); scene.add(sun); scene.add(sun.target);
sun.castShadow = q.shadows; sun.shadow.mapSize.set(q.shadowMap || 1024, q.shadowMap || 1024); sun.shadow.radius = 2;
// 그림자는 경기장 전체(160 x 160 m)를 한 번만 굽고 계속 재사용 (움직이는 건 그림자 안 그림 → 매 프레임 비용 0)
Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 1, far: 420 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
const fill = new THREE.DirectionalLight(0xdfe8ff, 0.6); fill.position.set(40, 55, -30); scene.add(fill);
const fill2 = new THREE.DirectionalLight(0xffffff, 0.3); fill2.position.set(10, 40, -60); scene.add(fill2);

// ───────── 로딩 ─────────
const lb = $('lb'), ringFg = $('ringFg'), ringPct = $('ringPct'); let loaded = 0;
const setLoad = (v) => { loaded = Math.max(loaded, v); lb.style.width = (loaded * 100).toFixed(0) + '%'; if (ringFg) ringFg.style.strokeDashoffset = (201.06 * (1 - loaded)).toFixed(2); if (ringPct) ringPct.textContent = Math.round(loaded * 100) + '%'; }; // 원형 진행 표시
const texLoader = new THREE.TextureLoader();
const loadTex = (u) => new Promise((res) => texLoader.load(u, res, undefined, () => res(new THREE.Texture())));
const [gCol, gNrm, gRgh] = await Promise.all([loadTex('assets/grass_col.jpg'), loadTex('assets/grass_nrm.jpg'), loadTex('assets/grass_rgh.jpg')]);
let bakeInfo = null; try { const r = await fetch('assets/stadium_bake.json'); if (r.ok) bakeInfo = await r.json(); } catch {}
let pitchLM = null;
if (NIGHT) { pitchLM = new THREE.DataTexture(new Uint8Array([232, 236, 245, 255]), 1, 1); pitchLM.needsUpdate = true; } // 밤: 해 그림자 없이 고르게 (살짝 차가운 조명색)
else { const t = await loadTex('assets/pitch_light.png'); if (t.image && t.image.width) { pitchLM = t; pitchLM.colorSpace = THREE.LinearSRGBColorSpace; pitchLM.flipY = false; pitchLM.needsUpdate = true; } }
setLoad(0.12);
try {
  const hdr = await new RGBELoader().loadAsync(NIGHT ? 'assets/city_night.hdr' : 'assets/sky_day.hdr');
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  // 해 방향: 블렌더에서 구울 때 쓴 방향 그대로 (그림자가 구운 그림자와 일치)
  if (NIGHT) { sunDir.set(0.18, 1, 0.12).normalize(); sun.intensity = 3.2; sun.color.set(0xe8fff6); } // 밤: 지붕 조명들의 평균 방향 (거의 머리 위)
  else if (bakeInfo && bakeInfo.sun) sunDir.set(...bakeInfo.sun).normalize();
  if (NIGHT) {}
  else if (bakeInfo && bakeInfo.sunI) { sun.intensity = bakeInfo.sunI * 0.9; sun.color.setRGB(...bakeInfo.sunColor); }
  else { const im = hdr.image, d = im.data, W = im.width, H = im.height; let best = -1, bi = 0;
    const f = d instanceof Uint16Array ? THREE.DataUtils.fromHalfFloat : (v) => v;
    for (let i = 0; i < W * H; i += 3) { const l = f(d[i * 4]) + f(d[i * 4 + 1]) + f(d[i * 4 + 2]); if (l > best) { best = l; bi = i; } }
    const u = (bi % W) / W, v = Math.floor(bi / W) / H; const phi = (u - 0.5) * Math.PI * 2, th = (0.5 - v) * Math.PI;
    sunDir.set(-Math.cos(th) * Math.cos(phi), Math.max(0.35, Math.sin(th)), -Math.cos(th) * Math.sin(phi)).normalize(); }
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(hdr).texture; pm.dispose();
  // 배경 사진의 태양이 블룸으로 네모나게 번지지 않게 밝기 상한
  { const d = hdr.image.data, half = d instanceof Uint16Array, tf = THREE.DataUtils.toHalfFloat, ff = THREE.DataUtils.fromHalfFloat;
    for (let i = 0; i < d.length; i += 4) { const r = half ? ff(d[i]) : d[i], g = half ? ff(d[i + 1]) : d[i + 1], b = half ? ff(d[i + 2]) : d[i + 2]; const m = Math.max(r, g, b);
      if (m > 12) { const k = (12 + Math.log(m - 11)) / m; if (half) { d[i] = tf(r * k); d[i + 1] = tf(g * k); d[i + 2] = tf(b * k); } else { d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; } } }
    hdr.needsUpdate = true; }
  scene.background = hdr; scene.backgroundIntensity = 1.0; scene.backgroundRotation.y = Math.PI; scene.environmentRotation.y = Math.PI; // 블렌더 굽기와 해 방향 맞춤
  scene.environmentIntensity = NIGHT ? 0.22 : 0.45;
  if (NIGHT) {
    // 밤하늘: 도시 HDR 은 반사광에만 쓰고, 보이는 하늘은 어두운 남색 그라데이션 + 별 (조명탑 빛에 하늘 아래쪽이 살짝 밝음)
    const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 1024); gr.addColorStop(0, '#000305'); gr.addColorStop(0.36, '#03111a'); gr.addColorStop(0.5, '#0e3a3c'); gr.addColorStop(0.56, '#08191c'); gr.addColorStop(1, '#030708'); // 조명에 물든 청록 밤하늘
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
const goalGltf = null; // 골대는 직접 만든 프로 경기용 골대 사용 (예전 에셋 goal.glb 은 안 불러옴)
let ballGltf = null; try { ballGltf = await loadGLB('assets/ball.glb', 0.45, 0.5); } catch (e) { console.warn('ball', e); }
await loadCharacterAssets((e) => { if (e.total) setLoad(0.5 + 0.4 * e.loaded / e.total); });
setLoad(0.9);

const turfDmg = buildTurfDamage(scene);
buildPitch(scene, { col: gCol, nrm: gNrm, rgh: gRgh, lm: pitchLM, dmg: turfDmg.tex }, renderer, q);
// 구운 경기장 그림자를 선수 밝기에도 반영 (지붕 그늘에 들어가면 선수도 어두워짐)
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
// 관중 없음 (요청)
if (!NIGHT) try { bakeStadiumShadow(renderer, stadium, sunDir, renderer.capabilities.maxTextureSize >= 8192 && !weakGPU ? 8192 : 4096); } catch (e) { console.warn('stadium shadow', e); }
// 경기장 모델에 원래 붙어 있던 골대(auto_36~39) 숨김 → 골대가 겹쳐 2개로 보이던 문제
stadium.group.traverse(o => { if (!o.isMesh) return; o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
  if (bb.max.y < 3.2 && bb.min.y < 0.5 && Math.abs(bb.max.x) > 50 && Math.abs(bb.max.x) < 57 && Math.max(Math.abs(bb.min.z), Math.abs(bb.max.z)) < 4.5) o.visible = false; });
stadium.goals = [buildGoal(scene, -1, goalGltf), buildGoal(scene, 1, goalGltf)];
const ballObj = buildBall(scene);
// 선수 발밑 부드러운 접촉 그림자 (실시간 그림자가 꺼져도 선수가 떠 보이지 않게)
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
  // 발쪽은 진하고 머리쪽 끝은 흐린 길쭉한 그림자
  const lg = g.createLinearGradient(0, 0, 0, 128); lg.addColorStop(0, 'rgba(0,0,0,0.5)'); lg.addColorStop(0.75, 'rgba(0,0,0,0.32)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = lg; g.beginPath(); g.ellipse(32, 64, 26, 62, 0, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateX(-Math.PI / 2); // 원점=발, -z 방향으로 뻗음
  const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, opacity: NIGHT ? 0.42 : 1 }), 26 * 4);
  m.frustumCulled = false; m.renderOrder = 1; scene.add(m); return m;
})();
const _q = new THREE.Quaternion(), _sc = new THREE.Vector3(), _ps = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
if (ballGltf) {
  // 실사 공 모델로 교체 (지름 22cm, 중심 정렬)
  const g = ballGltf.scene; const box = new THREE.Box3().setFromObject(g); const size = box.getSize(new THREE.Vector3()); const c = box.getCenter(new THREE.Vector3());
  const s = (BALL_R * 2) / Math.max(size.x, size.y, size.z);
  g.position.sub(c).multiplyScalar(s); g.scale.setScalar(s);
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; if (o.material.map) o.material.map.anisotropy = 8; if (!/FootBall/i.test(o.name) && !/FootBall/i.test(o.material.name)) o.visible = false; } });
  ballObj.mesh.material.visible = false; ballObj.mesh.castShadow = false; ballObj.mesh.add(g); ballObj.shadow.visible = false;
}
// 전광판 화면을 실제 경기 점수로
const boardCanvas = document.createElement('canvas'); boardCanvas.width = 512; boardCanvas.height = 256;
const boardTex = new THREE.CanvasTexture(boardCanvas); boardTex.colorSpace = THREE.SRGBColorSpace; boardTex.flipY = false;
if (stadium.board) { const m = stadium.board.material; m.map = null; m.emissiveMap = null; m.emissive = new THREE.Color(0); m.color = new THREE.Color(0x060708); m.roughness = 0.35; m.needsUpdate = true; } // 전광판 꺼짐 (검은 화면)
stadium.screens = []; // 점수판 없음 (요청)
stadium.group.traverse(o => { if (o.isMesh && o.material && (o.material.emissiveMap || /^auto_397|^Color_B01/.test(o.material.name || ''))) { const m = o.material = o.material.clone(); m.map = null; m.emissiveMap = null; m.emissive = new THREE.Color(0); m.color = new THREE.Color(0x060708); m.vertexColors = false; m.onBeforeCompile = () => {}; m.customProgramCacheKey = () => 'offscreen'; m.roughness = 0.3; m.needsUpdate = true; } }); // 경기장 모델의 하얀 화면들도 꺼진 검은 화면으로
// ───────── 경기장 쪼개기: 통째로 하나인 큰 메시(수십만 삼각형)는 화면에 조금만 보여도 전부 그려짐
// → 경기장 가운데를 기준으로 8 방향 조각으로 나눠, 카메라에 안 보이는 쪽은 아예 안 그림 (1인칭에선 보통 절반 이상 절약)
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
      for (const [n, at] of Object.entries(g.attributes)) ng.setAttribute(n, at); // 정점 데이터는 공유, 인덱스만 따로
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
// 중계 카메라 (전광판용): 본부석 높은 곳에서 공을 따라감. 640x360 으로 3프레임마다 한 번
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
// (대형 점수판은 요청으로 제거)
const ledBoards = { update() {} }; // 광고판 없음 (요청)

// ───────── 캐릭터 ─────────
let sim = new Sim({ halfSeconds: settings.half });
const chars = sim.players.map(p => {
  const kit = p.role === 'GK' ? (p.team === 0 ? 'gk0' : 'gk1') : (p.team === 0 ? 'home' : 'away');
  const ch = createCharacter({ kit, num: p.num, name: p.name, role: p.role });
  scene.add(ch.root); return ch;
});
const refCh = createCharacter({ kit: 'ref', prop: 'card' }); scene.add(refCh.root);
const lineChs = [createCharacter({ kit: 'ref', prop: 'flag' }), createCharacter({ kit: 'ref', prop: 'flag' })]; lineChs.forEach(c => scene.add(c.root));
camera.position.set(0, 20, -60); camera.lookAt(0, 0, 0);
// 내장 그래픽 (첫 업로드 전에 줄임 → 원본을 올렸다 버리는 낭비·메모리 피크 없음): 1024px 넘는 텍스처(잔디 2048×3장, 선수 2048 등)를 1024로 줄여서 올림 → 그래픽 메모리 약 70% 절약
// (화면에서 1024 넘게 확대되는 경우가 거의 없어 눈으로는 차이 거의 없음; 좋은 그래픽카드에선 원본 그대로)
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
// 로딩 화면은 셰이더 준비·첫 그림·로비 배경 사진까지 다 끝난 뒤에 걷음 → 로비에 들어온 뒤엔 무거운 작업이 하나도 안 남음
const hideLoad = () => { const l = $('load'); if (l.style.display !== 'none') l.style.display = 'none'; };
setTimeout(hideLoad, 20000); // 혹시 몰라 최대 20초

// 렌더 포스트프로세싱
let composer = null;
function setupComposer() {
  composer = null;
  if (!q.bloom) return;
  // 다중샘플(MSAA) 렌더타깃: 후처리 써도 계단 현상 없게
  // 4K 급(픽셀 500만 개 이상)에선 픽셀이 작아 계단이 거의 안 보임 → MSAA·화면공간 AO 를 끄고 그 비용으로 해상도를 지킴
  const big4k = innerWidth * innerHeight * dynPR * dynPR > 5e6;
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: q.aa && !big4k ? (q.samples || 4) : 0 });
  composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(dynPR); composer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(outPR);
  composer.addPass(new RenderPass(scene, camera));
  // GTAO (Jimenez 2016): 화면 공간 앰비언트 오클루전 — 선수 겨드랑이·발밑·좌석 틈의 접촉 그늘
  if (q.ao && !big4k) {
    const ao = new GTAOPass(scene, camera, innerWidth * dynPR, innerHeight * dynPR);
    ao.output = GTAOPass.OUTPUT.Default; ao.blendIntensity = 0.55;
    ao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 2.0, thickness: 0.8, scale: 1.0, samples: q.aoSamples || 12, distanceFallOff: 1.0, screenSpaceRadius: false });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 8 });
    const aoSet = ao.setSize.bind(ao); ao.setSize = (w, h) => aoSet(Math.max(1, Math.round(w * 0.5)), Math.max(1, Math.round(h * 0.5)));
    ao.setSize(innerWidth * dynPR, innerHeight * dynPR);
    const aoRender = ao.render.bind(ao);
    // AO 는 선수·공·골대·잔디 바닥만: 경기장(85만 삼각형)은 그늘이 이미 구워져 있어서 AO 용으로 한 번 더 그리지 않음 → AO 비용 대부분 절약
    ao.render = (...a) => { const bv = blades && blades.mesh.visible, sv = stadium.group.visible; if (bv) blades.mesh.visible = false; stadium.group.visible = false; aoRender(...a); stadium.group.visible = sv; if (bv) blades.mesh.visible = true; };
    composer.addPass(ao);
  }
  composer.addPass(sanitizePass); // NaN/무한대 픽셀이 블룸으로 하얀 네모가 되는 것 방지
  { const bl = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), NIGHT ? 0.85 : 0.42, NIGHT ? 0.75 : 0.65, NIGHT ? 0.95 : 1.05);
    // 블룸(빛 번짐)은 원래 넓게 퍼지는 흐린 빛이라 1/4 해상도에서 계산해도 똑같이 보임 → 블룸 비용 약 절반
    if (q.halfBloom) { const bs = bl.setSize.bind(bl); bl.setSize = (w, h) => bs(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2))); }
    composer.addPass(bl); }
  composer.addPass(new OutputPass());
  grainPass.uniforms.uGrain.value = q.grain ? 1 : 0; composer.addPass(grainPass); applyRes(); // 색보정·샤프닝은 항상, 그레인은 품질에 따라
  // SMAA (Jimenez 2012): MSAA 를 못 쓰는 '낮음'에서 가장자리 계단 제거
  if (q.smaa) composer.addPass(new SMAAPass(innerWidth * dynPR, innerHeight * dynPR));
}
function applyRes() {
  if (composer) { renderer.setPixelRatio(outPR); composer.setPixelRatio(dynPR); composer.setSize(innerWidth, innerHeight); }
  else renderer.setPixelRatio(dynPR);
  const w = Math.max(1, Math.floor(innerWidth * dynPR)), h = Math.max(1, Math.floor(innerHeight * dynPR));
  grainPass.uniforms.uTexel.value.set(1 / w, 1 / h); grainPass.uniforms.uSrc.value.set(w, h);
  grainPass.uniforms.uUp.value = Math.min(1, Math.max(0, outPR / Math.max(0.1, dynPR) - 1));
}
// 사진 느낌: 미세 필름 그레인 + 렌즈 비네팅 + 가장자리 색수차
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
// Catmull-Rom 바이큐빅 업스케일 (9탭, Jimenez 2016) — 저해상도 내부 렌더를 화면 해상도로 선명하게 키움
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
  vec3 c = uUp > 0.01 ? bicubic(vUv) : texture2D(tDiffuse, vUv).rgb; // 내부 해상도 = 화면이면 업스케일 필요 없음 (9탭 → 1탭) c.r = mix(c.r, texture2D(tDiffuse, vUv + ca).r, 0.85); c.b = mix(c.b, texture2D(tDiffuse, vUv - ca).b, 0.85);
  // CAS (AMD FidelityFX Contrast Adaptive Sharpening, Lottes 2019): 해상도를 낮춰도 또렷하게, 이미 선명한 곳은 덜
  { vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y)).rgb, so = texture2D(tDiffuse, vUv - vec2(0.0, uTexel.y)).rgb, e = texture2D(tDiffuse, vUv + vec2(uTexel.x, 0.0)).rgb, w = texture2D(tDiffuse, vUv - vec2(uTexel.x, 0.0)).rgb;
    vec3 mn = min(c, min(min(n, so), min(e, w))), mx = max(c, max(max(n, so), max(e, w)));
    vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, vec3(1e-4)), 0.0, 1.0));
    vec3 wg = -amp * (0.1 + 0.09 * uUp); // 내부 해상도를 많이 낮출수록 더 선명하게 복원
    c = clamp((c + (n + so + e + w) * wg) / (1.0 + 4.0 * wg), 0.0, 1.0); }
  // 방송 카메라 색감: 채도 낮춤, 부드러운 S커브, 그늘은 살짝 차갑게·밝은 곳은 따뜻하게
  float L = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(L), c, 0.8);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
  c += vec3(-0.006, 0.0, 0.012) * (1.0 - L);
  c *= mix(vec3(1.0), vec3(1.03, 1.0, 0.96), smoothstep(0.4, 1.0, L));
  c *= 1.0 - r2 * 0.55;
  if (uNight < 0.5) {
    // 주간 중계 색감 (영화 같은 낮): 대비↑, 그늘은 살짝 청록·밝은 햇빛은 따뜻한 금빛, 잔디 초록을 깊게, 하늘은 진하게
    float Ld = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(Ld), c, 1.14);
    c = mix(c, c * c * (3.0 - 2.0 * c), 0.28);
    c += vec3(-0.012, 0.004, 0.016) * (1.0 - smoothstep(0.0, 0.45, Ld));
    c *= mix(vec3(1.0), vec3(1.06, 1.02, 0.92), smoothstep(0.45, 1.0, Ld));
    c.g *= 1.0 + 0.04 * smoothstep(0.05, 0.35, c.g - max(c.r, c.b));
    c *= 1.0 - r2 * 0.25;
  }
  { // 선명도(클래리티): 4픽셀 반경의 중간 크기 대비를 밝기에만 살짝 키움 → 잔디 결·유니폼 주름·관중석이 또렷 (색은 그대로, 4탭)
    vec2 o4 = uTexel * 4.0;
    float Lc = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float La = dot(texture2D(tDiffuse, vUv + vec2(o4.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(o4.x, 0.0)).rgb + texture2D(tDiffuse, vUv + vec2(0.0, o4.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, o4.y)).rgb, vec3(0.2126, 0.7152, 0.0722)) * 0.25;
    float dL = clamp((Lc - La) * 0.35, -0.05, 0.05) * smoothstep(0.03, 0.2, Lc) * (1.0 - smoothstep(0.75, 1.0, Lc));
    c = max(c + c / max(Lc, 1e-3) * dL, vec3(0.0));
  }
  if (uNight > 0.5) {
    // 야간 중계 색감: 그늘은 청록, 조명 받은 잔디는 진한 초록, 밝은 곳은 살짝 차가운 흰빛 + 강한 비네트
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

// ───────── 상태 ─────────
const audio = new Audio();
let mode = 'menu'; // menu | solo | online
let view = sim; // 렌더가 읽는 상태
let myIdx = -1, myId = 'local';
let me = null; // 온라인: 내 예측 상태
let ws = null, netConnected = false, lastSnapAt = 0, onlineList = [];
// 온라인 예측: 받은 스냅샷(서버 과거) → 속도로 현재 위치를 내다봄(데드레커닝) → 화면 위치를 부드럽게 끌어당겨 보정
let rtt = 60, pingTimer = 0, localKickAt = -1e9;
const net = { p: [], b: null, r: null, l: [], at: 0 };
const predBall = { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, held: -1, ctrl: -1, inGoal: false };
const ballPhys = { ball: predBall, players: [], emit() {}, netPhys: Sim.prototype.netPhys };
function stepPredBall(dt) {
  // 서버와 같은 공 물리 코드(Sim.integrateBall)를 공 하나에만 돌림
  const P = PITCH, b = predBall;
  let left = dt; while (left > 1e-4) { const h = Math.min(1 / 180, left); Sim.prototype.integrateBall.call(ballPhys, h, false); left -= h; }
  if (Math.abs(b.x) > P.HL + BALL_R && Math.abs(b.z) < P.GOAL_HW && b.y < P.GOAL_H) b.inGoal = true;
}

// 솔로: 고정 60Hz 물리 사이 위치를 보간해서 끊김(저더) 제거
const prevState = { p: Array.from({ length: 22 }, () => ({ x: 0, z: 0, yaw: 0 })), b: { x: 0, y: 0, z: 0 }, r: { x: 0, z: 0 }, l: [0, 0] };
function capturePrev() { sim.players.forEach((p, i) => { const q = prevState.p[i]; q.x = p.x; q.z = p.z; q.yaw = p.yaw; }); prevState.b.x = sim.ball.x; prevState.b.y = sim.ball.y; prevState.b.z = sim.ball.z; prevState.r.x = sim.ref.x; prevState.r.z = sim.ref.z; prevState.l[0] = sim.lines[0].x; prevState.l[1] = sim.lines[1].x; }
const lerpAng = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; };
const smooth = { players: sim.players.map(p => ({ x: p.x, z: p.z, yaw: p.yaw })), ball: { x: 0, y: BALL_R, z: 0 }, ref: { x: 0, z: 0, yaw: 0 }, lines: [{ x: 0, z: 0 }, { x: 0, z: 0 }] };
const input = { f: false, b: false, l: false, r: false, sprint: false, walk: false, yaw: Math.PI / 2, pitch: -0.15 };
let charge = null; // {type, t}
let soloKind = '11'; // '11' = 11대11, '1v1' = AI 1대1
let pendingKick = null; // {a, until}
let camSpd = 0;
let thirdPerson = true, showTags = false; // 기본 3인칭 (V 로 1인칭 전환)
const ballRot = new THREE.Quaternion();

// ───────── 메뉴 ─────────
function seg(id, key, cast = (v) => v) {
  const el = $(id); const btns = [...el.querySelectorAll('button')];
  const sync = () => btns.forEach(b => b.classList.toggle('on', String(settings[key]) === b.dataset.v));
  btns.forEach(b => b.addEventListener('click', () => { settings[key] = cast(b.dataset.v); if (key === 'quality') settings.picked = true; sync(); saveSettings(); if (key === 'quality') applyQuality(); if (key === 'time' && mode === 'menu') location.reload(); }));
  sync();
}
settings.team = 0; // 내 클럽은 항상 홈 (빨강)
seg('quality', 'quality'); seg('fpscap', 'fpsCap', Number); seg('timeofday', 'time'); seg('halflen', 'half', Number);
$('name').value = settings.name; $('name').addEventListener('input', () => { settings.name = $('name').value; saveSettings(); renderCareer(); });

// ───────── 얼티밋 팀: 클럽 · 내 선수 카드 · 스쿼드 · 팩 ─────────
let myStats = career.stats();
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const ov = (id, on) => $(id).classList.toggle('on', on);
const fmt = (n) => n.toLocaleString();
const clubName = () => career.data.club.name || '내 클럽';
function renderCareer() {
  const C = career.data, nm = settings.name || '선수';
  myStats = career.stats();
  // 내 선수 화면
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
// EA FC 스타일 로비 (홈 · 플레이 · 스쿼드 · 이적시장 · 상점 · SBC · 목표 · 클럽) — hub.js
let hub = null;
hub = initHub({
  name: () => settings.name || '선수',
  live: () => inMatch(),
  resume: () => { audio.start(); hideMenu(); },
  play: () => { audio.start(); if (inMatch()) { hideMenu(); return; } openRooms(); },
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
// ── 경기 전 중계 화면: 두 클럽 VS → 홈 선발 라인업 → 원정 선발 라인업 → 킥오프 ──
const bcast = { on: false, timers: [] };
function endBroadcast() { if (!bcast.on) return; bcast.on = false; bcast.timers.forEach(clearTimeout); bcast.timers = []; $('bcast').classList.remove('on'); if (mode !== 'menu') requestLock(); }
$('bcast').addEventListener('click', endBroadcast);
// lineup = { kind, teams: [{ name, code, logo, cards: [{name,pos,stats,ovr,sheet,ar,sheetGroup,level,me}] }, ...] }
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

// 서버 확인 (서버로 실행했을 때만 온라인 가능)
$('play').addEventListener('click', () => { if (inMatch()) { audio.start(); hideMenu(); return; } hub.playMode('rivals'); }); // FC 온라인처럼 '공식 경기' 누르면 바로 방 찾기
$('ctrlBtn').addEventListener('click', () => $('ctrls').classList.add('on'));
$('ctrlClose').addEventListener('click', () => $('ctrls').classList.remove('on'));
$('ctrls').addEventListener('click', (e) => { if (e.target === $('ctrls')) $('ctrls').classList.remove('on'); });

function hideMenu() { $('menu').style.display = 'none'; requestLock(); }
function showMenu() {
  $('menu').style.display = 'grid';
  renderCareer();
  // 진행 중인 경기가 있으면 그 모드 타일이 '계속하기'로 바뀜
  const live = inMatch(), m = view.m, sc = live ? `${m.score[0]} : ${m.score[1]} · ${Math.floor(m.clock / 60)}분` : '';
  $('playH').textContent = live ? '경기 계속하기' : '디비전 라이벌스';
  $('playP').textContent = live ? `진행 중 ${sc}` : '친구와 온라인 랭크 매치 · 이기면 디비전이 올라가요';
  $('leaveBtn').style.display = live ? '' : 'none';
}
function requestLock() { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch {} }

// 개발용(화면 확인): 혼자 로컬 경기 — 메뉴에는 없음
function startLocalTest(kind = '11') {
  sim = new Sim({ halfSeconds: settings.half, seed: 7, mode: kind, squads: [career.simSquad(settings.name), oppSquad(1)] });
  turfDmg.reset(); view = sim; mode = 'solo'; myId = 'local'; soloKind = kind;
  myIdx = sim.addHuman(myId, 0, SMS(settings.name), career.stats()); rebuildNames();
  const p = sim.players[myIdx]; input.yaw = p.yaw; input.pitch = -0.12; $('menu').style.display = 'none';
}
function inMatch() { return (mode === 'solo' && hosting) || mode === 'online'; }
const SMS = (n) => { n = String(n || '선수').trim().replace(/\s*신민성$/, '') || '선수'; return /심민성$/.test(n) ? n : n + ' 심민성'; }; // 이름 뒤엔 항상 '심민성'
// ───────── 온라인 (Firebase) ─────────
let NET = null, hosting = false, roomUnsub = null, roomsUnsub = null, pubAcc = 0, hostEvents = [], lastRoomState = '';
async function getNet() { if (!NET) NET = await import('./net.js'); return NET; }
function myEntry() { return { name: SMS(settings.name), stats: career.stats(), club: { name: clubName(), code: career.data.club.code } }; }
async function openRooms() {
  ov('roomsView', true);
  { const C = career.data; $('rmMe').innerHTML = `<img src="${myLogo()}" alt=""><div><b>${String(C.club.name || '내 클럽').replace(/</g, '')}</b><span>감독 ${SMS(settings.name).replace(/</g, '')} · 팀 OVR ${career.teamOvr(SMS(settings.name))}</span></div>`; }
  $('rmName').value = $('rmName').value || `${settings.name || '선수'}의 방`;
  let N; try { N = await getNet(); } catch (e) { $('rmList').innerHTML = '<div class="rm-empty">인터넷 연결을 확인해 주세요</div>'; return; }
  if (roomsUnsub) roomsUnsub();
  roomsUnsub = N.watchRooms((list, err) => {
    if (!list) { $('rmList').innerHTML = `<div class="rm-empty">방 목록을 못 불러왔어요 (${err && err.code || '권한'})</div>`; return; }
    lastRooms = list; drawRooms();
  });
}
// ───────── 경기 방식(인원) ─────────
// 1대1(공격수+골키퍼), 3대3·5대5·7대7(골키퍼 포함), 11대11. 사람 자리 = 팀당 인원 × 2, 빈 자리는 AI
const KIND_LABEL = { '1v1': '1 VS 1', '3v3': '3 VS 3', '5v5': '5 VS 5', '7v7': '7 VS 7', '11': '11 VS 11' };
const kindSlots = (kind) => kind === '1v1' ? [0, 9] : SMALL[kind] ? [0, ...FIELD_ORDER.slice(0, SMALL[kind] - 1)] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const kindMax = (kind) => kind === '1v1' ? 2 : kindSlots(kind).length * 2;
// 사람이 앉는 자리 순서 (sim.addHuman 과 같은 순서): 골키퍼를 고른 사람은 0번, 나머지는 공격수 → 미드 → 수비, 필드가 꽉 차면 골키퍼
function seatHumans(kind, list) {
  const keep = kindSlots(kind), field = [9, 8, 10, 5, 6, 7, 1, 2, 3, 4].filter(k => keep.includes(k)), seat = {};
  const gkFirst = [...list.filter(([, p]) => p.pos === 'GK'), ...list.filter(([, p]) => p.pos !== 'GK')];
  for (const h of gkFirst) { const want = h[1].pos === 'GK' && seat[0] === undefined ? 0 : field.find(k => seat[k] === undefined); const k = want !== undefined ? want : seat[0] === undefined ? 0 : undefined; if (k !== undefined) seat[k] = h; }
  return seat; // { 자리 인덱스: [uid, player] }
}
// 방 목록: FC 온라인 친선경기처럼 방 카드 2줄 + 위쪽 필터(전체/대기 중/11 VS 11/1 VS 1) + 아래 빠른 입장
let lastRooms = [], rmFilter = 'all';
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
// 아래쪽 단축키 안내(A 빠른 참가 · B 뒤로 · X 팀 바꾸기 · G 골키퍼 · I 초대)를 눌러도, 키보드로 눌러도 실제로 동작
document.addEventListener('click', (e) => { const h = e.target.closest('.hk[data-hk]'); if (h) { const b = $(h.dataset.hk); if (b && !b.disabled) b.click(); } });
document.addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('input,textarea,select') || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const view = $('waitView').classList.contains('on') ? 'waitView' : $('roomsView').classList.contains('on') ? 'roomsView' : null; if (!view) return;
  const map = view === 'waitView' ? { KeyX: 'wtSwap', KeyG: 'wtGK', KeyI: 'wtInvite', KeyB: 'wtLeave', Escape: 'wtLeave', Enter: 'wtStart' } : { KeyA: 'rmQuick', KeyB: 'rmClose', Escape: 'rmClose' };
  const id = map[e.code]; if (!id) return; const b = $(id); if (b && !b.disabled && b.offsetParent !== null) { e.preventDefault(); b.click(); }
});
window.__rooms = (l) => { lastRooms = l; drawRooms(); }; // 화면 확인용
$('rmClose').addEventListener('click', () => { ov('roomsView', false); if (roomsUnsub) { roomsUnsub(); roomsUnsub = null; } });
$$('#rmKind button').forEach(b => b.addEventListener('click', () => $$('#rmKind button').forEach(x => x.classList.toggle('on', x === b))));
$('rmCreate').addEventListener('click', async () => {
  const N = await getNet(); const kind = $$('#rmKind button').find(b => b.classList.contains('on')).dataset.v;
  try { await N.createRoom($('rmName').value.trim() || '방', kind, myEntry()); enterWait(); } catch (e) { alert('방을 만들지 못했어요: ' + (e.code || e.message)); }
});
$('rmList').addEventListener('click', async (e) => { const b = e.target.closest('button[data-room]'); if (!b) return; const N = await getNet(); try { await N.joinRoom(b.dataset.room, myEntry()); enterWait(); } catch (err) { alert('들어가지 못했어요: ' + (err.code || err.message)); } });
function drawLineup(r, ps, myUid) {
    // FC 온라인 친선경기 방처럼: 양 팀 헤더(엠블럼·OVR·감독·HOME/AWAY) + 기울어진 경기장 라인업 + 감독/인원/포메이션 줄
    const esc = (v) => String(v == null ? '' : v).replace(/[<&"]/g, '');
    const LXY = [[50, 88], [85, 68], [62, 72], [38, 72], [15, 68], [72, 46], [50, 54], [28, 46], [82, 22], [50, 15], [18, 22]];
    const FILL = [9, 10, 8, 6, 5, 7, 2, 3, 1, 4, 0]; // 사람은 공격수 자리부터
    const side = (list, away) => {
      const mine = list.some(([u]) => u === myUid), one = r.kind !== '11';
      const sq = mine ? career.squadCards(SMS(settings.name)) : null;
      const who = seatHumans(r.kind, list); void FILL;
      const ovrs = list.map(([, p]) => p.stats ? ovrOf(p.stats, 'CM') : 60);
      const ovr = ovrs.length ? Math.round(ovrs.reduce((a, b) => a + b, 0) / ovrs.length) : 0;
      const first = list[0] && list[0][1], cl = (first && first.club) || {};
      const crest = mine ? myLogo() : crestSVG(away ? '#0b4ea2' : '#c8102e', '#fff', (cl.code || 'FC').slice(0, 3));
      const head = `<img src="${crest}" alt=""><b class="o">${list.length ? ovr : '-'}</b><div class="n"><b>${list.length ? esc(cl.name || '클럽') : '빈 자리'}</b><span>${first ? '감독 ' + esc(SMS(first.name)) : '상대를 기다리는 중…'}</span></div><em>${away ? 'AWAY' : 'HOME'}</em>`;
      const dots = kindSlots(r.kind).map(i => {
        const h = who[i], [x, y] = LXY[i];
        const nm = h ? SMS(h[1].name) : sq ? SMS(sq[i].name) : '스쿼드 선수';
        const ov = h ? (h[1].stats ? ovrOf(h[1].stats, SLOT_POS[i]) : '') : sq ? sq[i].ovr : '';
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
window.__drawLineup = drawLineup; // 화면 확인용
function enterWait() {
  ov('roomsView', false); if (roomsUnsub) { roomsUnsub(); roomsUnsub = null; } ov('waitView', true); lastRoomState = 'wait';
  roomUnsub = NET.watchRoom((r) => {
    if (!r) { leaveMatch(lastRoomState === 'play' ? '방장이 나가서 경기가 끝났어요 (기권승)' : '방이 닫혔어요'); return; }
    const ps = Object.entries(r.players || {}).sort((a, b) => (a[1].joinedAt || 0) - (b[1].joinedAt || 0));
    drawLineup(r, ps, NET.uid);
    const cnt = [ps.filter(([, p]) => !p.team).length, ps.filter(([, p]) => p.team).length], cap = kindSlots(r.kind).length;
    const okStart = r.kind === '1v1' ? cnt[0] === 1 && cnt[1] === 1 : ps.length >= 1 && cnt[0] <= cap && cnt[1] <= cap; // 1대1 말고는 혼자서도(AI 상대) 시작 가능
    const meP = (r.players || {})[NET.uid]; $('wtGK').classList.toggle('on', !!(meP && meP.pos === 'GK')); $('wtGK').textContent = meP && meP.pos === 'GK' ? '골키퍼 그만하기' : '골키퍼 하기';
    $('wtStart').style.display = NET.room.host ? '' : 'none'; $('wtStart').disabled = !okStart;
    $('wtMsg').textContent = NET.room.host ? (okStart ? '준비 완료!' : r.kind === '1v1' ? '양쪽 팀에 한 명씩 있어야 시작할 수 있어요' : `한 팀은 ${cap}명까지예요 · 팀 바꾸기로 맞춰 주세요`) : '방장이 시작하면 경기가 열려요';
    if (r.state === 'play' && lastRoomState !== 'play') { lastRoomState = 'play'; ov('waitView', false); if (NET.room.host) startHostMatch(r); else startClientMatch(r); }
    else if (r.state === 'wait' && lastRoomState === 'play') { lastRoomState = 'wait'; leaveToWait(); }
    if (NET.room.host && hosting && r.state === 'play') syncRemoteHumans(r);
  });
}
$('wtGK').addEventListener('click', () => { const r = NET.room.data; if (!r) return; const me = (r.players || {})[NET.uid]; if (me) NET.setPos(me.pos === 'GK' ? null : 'GK'); });
$('wtInvite').addEventListener('click', async () => { // 초대 링크: 받은 사람이 열면 바로 이 방에 들어옴
  const url = `${location.origin}${location.pathname}?room=${encodeURIComponent(NET.room.id)}`;
  try { await navigator.clipboard.writeText(url); hub && hub.toast('초대 링크를 복사했어요. 친구에게 보내 주세요', 'ok'); } catch { prompt('이 링크를 친구에게 보내 주세요', url); }
});
$('wtSwap').addEventListener('click', () => { const r = NET.room.data; if (!r) return; const me = (r.players || {})[NET.uid]; if (me) NET.setTeam(me.team ? 0 : 1); });
$('wtStart').addEventListener('click', async () => {
  const r = NET.room.data; if (!r) return;
  // 라인업(양 팀 카드)을 미리 정해서 방에 올림 → 모두 같은 중계 화면
  await NET.startMatch(buildLineup(r));
});
$('wtLeave').addEventListener('click', () => leaveMatch());
$('leaveBtn').addEventListener('click', () => leaveMatch());
// 경기 끝 → 모두 대기실로 (방은 그대로)
function leaveToWait() { hosting = false; endBroadcast(); ws = null; mode = 'menu'; view = sim; myIdx = -1; me = null; try { document.exitPointerLock(); } catch {} $('menu').style.display = 'grid'; renderCareer(); ov('waitView', true); }
async function leaveMatch(msg) {
  const wasIn = inMatch();
  hosting = false; if (roomUnsub) { roomUnsub(); roomUnsub = null; }
  try { if (NET) await NET.leaveRoom(); } catch {}
  ov('waitView', false); endBroadcast();
  if (ws) { ws = null; }
  mode = 'menu'; view = sim; myIdx = -1; me = null;
  if (msg && wasIn) showMsg(msg, '', 3);
  showMenu();
}
// 라인업: 사람 자리 + 남는 자리는 방장 스쿼드(홈) / 원정 첫 사람의 클럽 이름 + 기본 선수(원정)
function buildLineup(r) {
  const ps = Object.entries(r.players || {}), kind = r.kind;
  const home = ps.filter(([, p]) => !p.team), away = ps.filter(([, p]) => p.team);
  const hostP = (r.players || {})[r.host] || {}, awayCap = (away[0] || [])[1] || {};
  const hostTeam = hostP.team ? 1 : 0;
  const mySq = career.squadCards(settings.name).map(c => ({ name: SMS(c.name), pos: c.pos, stats: c.stats, ovr: c.ovr }));
  const oppSq = oppSquad(1).map(c => ({ name: SMS(c.name), pos: c.pos, stats: c.stats, ovr: c.ovr }));
  const squads = hostTeam === 0 ? [mySq, oppSq] : [oppSq, mySq];
  const humans = [home, away];
  const teams = [0, 1].map(t => {
    const cards = squads[t].map(c => ({ ...c }));
    // 사람 선수 자리 (골키퍼 선택 → 0번, 나머지 공격수 → 미드 → 수비: sim.addHuman 과 같은 순서)
    const seat = seatHumans(kind, humans[t]);
    for (const [k, [u, p]] of Object.entries(seat)) { const slot = +k; cards[slot] = { name: SMS(p.name), pos: SLOT_POS[slot], stats: p.stats, ovr: ovrOf(p.stats || {}, SLOT_POS[slot]), uid: u }; }
    const club = t === hostTeam ? { name: clubName(), code: career.data.club.code } : ((humans[t][0] || [])[1] || {}).club || { name: t ? 'AWAY FC' : 'HOME FC', code: t ? 'AWY' : 'HOM' };
    return { name: club.name, code: club.code, cards: kind === '11' ? cards : kindSlots(kind).map(k => cards[k]) };
  });
  void awayCap;
  return JSON.stringify({ kind, teams });
}
function lineupForView(lu) {
  const L = JSON.parse(lu);
  L.teams.forEach((t, i) => {
    t.logo = t.code === career.data.club.code && t.name === clubName() ? myLogo() : shieldLogo(t.code, i ? '#f2f2f2' : '#c8102e', i ? '#1b2a55' : '#ffffff');
    t.cards = t.cards.map(c => c.uid === (NET && NET.uid) ? { ...career.meCard(SMS(settings.name)), pos: c.pos } : c);
  });
  return L;
}
function shieldLogo(code, c1, c2) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 120"><path d="M50 4 L94 18 V60 C94 88 72 106 50 116 C28 106 6 88 6 60 V18 Z" fill="${c1}" stroke="${c2}" stroke-width="5"/><text x="50" y="70" text-anchor="middle" font-family="Oswald,Arial" font-weight="700" font-size="28" fill="${c2}">${String(code || '').replace(/[<&"]/g, '')}</text></svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}
// ── 방장: 경기를 내 브라우저에서 돌리고 상태를 올림 ──
function startHostMatch(r) {
  const L = JSON.parse(r.lineup || '{}'); const kind = r.kind;
  const sq = (t) => { const c = L.teams[t].cards, ks = kindSlots(kind); return kind === '11' ? c : SLOT_POS.map((_, i) => ks.includes(i) ? c[ks.indexOf(i)] : null); };
  sim = new Sim({ halfSeconds: settings.half, seed: (Math.random() * 1e9) | 0, mode: kind, teamNames: [L.teams[0].name, L.teams[1].name], squads: [sq(0).map(c => c && { name: c.name, stats: c.stats }), sq(1).map(c => c && { name: c.name, stats: c.stats })] });
  turfDmg.reset(); soloKind = kind;
  view = sim; mode = 'solo'; myId = NET.uid; hosting = true; hostEvents = []; pubAcc = 0;
  const ps = r.players || {};
  for (const [u, p] of Object.entries(ps).sort((a, b) => (b[1].pos === 'GK') - (a[1].pos === 'GK'))) sim.addHuman(u, p.team ? 1 : 0, SMS(p.name), p.stats, p.pos);
  startTeams = [0, 1].map(t => Object.values(ps).filter(p => (p.team ? 1 : 0) === t).length);
  myIdx = sim.humanIndex(myId);
  NET.hostListen((u, d) => sim.setHumanState(u, d), (u, a) => sim.humanAction(u, a));
  myGoals = 0; rewarded = false; rebuildNames();
  if (myIdx >= 0) { const p = sim.players[myIdx]; input.yaw = p.yaw; input.pitch = -0.12; }
  $('menu').style.display = 'none'; startBroadcast(lineupForView(r.lineup));
}
// 경기 중에 들어오고 나간 사람 반영
function syncRemoteHumans(r) {
  const ps = r.players || {};
  for (const [u, p] of Object.entries(ps)) if (sim.humanIndex(u) < 0) { sim.addHuman(u, p.team ? 1 : 0, SMS(p.name), p.stats, p.pos); rebuildNames(); }
  for (const pl of sim.players) if (pl.human && !ps[pl.human]) { sim.removeHuman(pl.human); rebuildNames(); }
  // 상대가 나가면 기권승: 시작할 때 사람이 있던 팀에 사람이 하나도 안 남았고, 다른 팀엔 남아 있으면
  if (!sim.m.forfeit && sim.m.phase !== 'fulltime' && startTeams) {
    const now = [0, 1].map(t => Object.values(ps).filter(p => (p.team ? 1 : 0) === t).length);
    for (const t of [0, 1]) if (startTeams[t] > 0 && now[t] === 0 && now[1 - t] > 0) { sim.forfeit(t); break; }
  }
}
let startTeams = null; // 경기 시작 때 팀별 사람 수 (기권 판정용)
function hostPublishTick(dt) {
  pubAcc += dt; if (pubAcc < 1 / 15) return; pubAcc = 0;
  const list = Object.values((NET.room.data || {}).players || {}).map(p => ({ name: p.name, team: p.team ? 1 : 0 }));
  NET.hostPublish(sim.snapshot(), hostEvents.splice(0), list);
}
// ── 참가자: 방장 화면을 받아서 그림 ──
function startClientMatch(r) {
  const tp = { readyState: 1, send(str) { const d = JSON.parse(str); if (d.t === 'in') NET.sendInput(d); else if (d.t === 'act') NET.sendAction(d.a); }, close() {} };
  startOnline(tp); myId = NET.uid;
  NET.clientListen((s, ev, list) => tp.onmessage && tp.onmessage({ data: JSON.stringify({ t: 's', s, ev, list }) }));
  startBroadcast(lineupForView(r.lineup));
}

function startOnline(tp) {
  ws = tp; netConnected = true;
  mode = 'online'; view = new Sim({ halfSeconds: settings.half }); myIdx = -1; me = null; myGoals = 0; rewarded = false;
  ws.onmessage = (e) => {
    const d = JSON.parse(e.data);
    if (d.t === 'welcome') { myId = d.id; myIdx = d.idx; }
    else if (d.t === 'pong') { const r = performance.now() - d.c; rtt += (Math.min(400, r) - rtt) * 0.25; }
    else if (d.t === 's') {
      const prevTp = view.players.map(p => p.tp);
      const myKickT = myIdx >= 0 ? view.players[myIdx].kickT : 9;
      applySnapshot(view, d.s); lastSnapAt = performance.now();
      net.at = lastSnapAt;
      net.p = d.s.p.map((a, i) => ({ x: a[0], z: a[1], vx: a[2], vz: a[3], yaw: a[4], jump: prevTp[i] !== a[19] }));
      net.r = { x: d.s.r[0], z: d.s.r[1], vx: d.s.r[2], vz: d.s.r[3], yaw: d.s.r[4] };
      net.l = d.s.l.map(a => ({ x: a[0], z: a[1], vx: a[2] }));
      // 공: 서버 상태를 받아서 한쪽 지연(rtt/2)만큼 미리 굴려 둠
      { const sb = view.ball; const before = { x: predBall.x, y: predBall.y, z: predBall.z };
        Object.assign(predBall, { x: sb.x, y: sb.y, z: sb.z, vx: sb.vx, vy: sb.vy, vz: sb.vz, wx: sb.wx, wy: sb.wy, wz: sb.wz, held: -1, ctrl: -1, inGoal: view.m.phase === 'goal' });
        if (sb.held < 0 && sb.ctrl < 0 && view.m.phase === 'play') stepPredBall(Math.min(0.15, rtt / 2000));
        net.ballErr = Math.hypot(predBall.x - before.x, predBall.y - before.y, predBall.z - before.z); }
      // 내가 방금 찬 동작은 서버 확인 전에 이미 재생 중 → 서버 값으로 다시 시작하지 않게
      if (myIdx >= 0) { const lk = (performance.now() - localKickAt) / 1000; if (lk < 0.8) view.players[myIdx].kickT = Math.min(view.players[myIdx].kickT, lk); }
      void myKickT;

      onlineList = d.list || onlineList;
      myIdx = view.humanIndex(myId);
      if (myIdx >= 0) {
        const sp = view.players[myIdx];
        if (!me || me.tp !== sp.tp || me.idx !== myIdx || ((sp.downT > 0 || (sp.slideT > 0 && !(localSlide.t > 0))) && Math.hypot(me.x - sp.x, me.z - sp.z) > 1.5) || (localSlide.t > 0 && Math.hypot(me.x - sp.x, me.z - sp.z) > 3)) {
          if (!me || me.idx !== myIdx) input.yaw = sp.yaw;
          me = { idx: myIdx, x: sp.x, z: sp.z, vx: 0, vz: 0, yaw: input.yaw, pitch: input.pitch, stamina: sp.stamina, tp: sp.tp };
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

// ───────── 입력 ─────────
const keymap = { KeyW: 'f', KeyS: 'b', KeyA: 'l', KeyD: 'r', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyX: 'walk' }; // X 누르고 있으면 걷기
addEventListener('keydown', (e) => {
  if (bcast.on && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) { e.preventDefault(); endBroadcast(); return; }
  if (mode === 'menu') return;
  if (e.code === 'KeyB' && mode === 'solo' && sim.mode === 'train') { e.preventDefault(); exitTraining(); return; } // 훈련장 나가기
  if (spAim() && (e.code === 'KeyA' || e.code === 'KeyD' || e.code === 'KeyW' || e.code === 'KeyS')) { // 조준 모드: 이동 대신 회전 조절
    e.preventDefault(); if (!e.repeat && (e.code === 'KeyA' || e.code === 'KeyD')) spCurve = Math.max(-1.6, Math.min(1.6, Math.round((spCurve + (e.code === 'KeyA' ? 0.4 : -0.4)) * 10) / 10)); return;
  }
  if (keymap[e.code]) { input[keymap[e.code]] = true; e.preventDefault(); }
  if (e.repeat) return;
  if (e.code === 'KeyF') startCharge('lob');
  if (e.code === 'KeyZ' && !e.repeat) startCharge('finesse'); // 감아차기
  if (e.code === 'Space') { e.preventDefault(); queueKick({ a: 'kick', type: 'header', power: 0.7 }); }
  if (e.code === 'KeyC') { act({ a: 'slide' });
    // 온라인: 서버 확인 기다리지 않고 내 화면에서 바로 미끄러짐 (서버와 같은 식) → 늦게 출발하거나 제자리로 되돌아가는 느낌 없음
    const vp = myIdx >= 0 && view.players[myIdx];
    if (mode === 'online' && me && vp && view.m.phase === 'play' && vp.role !== 'GK' && vp.slideT <= 0 && vp.downT <= 0 && !(localSlide.t > 0)) {
      const sp = Math.max(Math.hypot(me.vx, me.vz), 4) + 2.0; localSlide = { t: 0.5, age: 0, vx: Math.sin(input.yaw) * sp, vz: Math.cos(input.yaw) * sp }; } }
  const iAmGK = myIdx >= 0 && view.players[myIdx] && view.players[myIdx].role === 'GK';
  if (iAmGK && (e.code === 'KeyQ' || e.code === 'KeyE')) { // 사람 골키퍼: Q 왼쪽 / E 오른쪽 다이빙
    if (!e.repeat && !(localDive.t > 0)) { const side = e.code === 'KeyE' ? 1 : -1; act({ a: 'dive', side }); localDive = { t: 0.75, vx: -Math.cos(input.yaw) * side * 6.5, vz: Math.sin(input.yaw) * side * 6.5 }; }
  } else {
  if (e.code === 'KeyE') act({ a: 'tackle' });
  if (e.code === 'KeyQ') { act({ a: 'call' }); showPrompt('“패스!”', 1); }
  }
  if (e.code === 'Tab') { e.preventDefault(); showTags = true; }
  if (e.code === 'KeyV') { thirdPerson = !thirdPerson; if (myIdx >= 0) setFirstPerson(chars[myIdx], !thirdPerson); }
  if (e.code === 'KeyR' && view.m.phase === 'fulltime' && hosting && NET) { NET.backToWait(); leaveToWait(); }
});
addEventListener('keyup', (e) => {
  if (keymap[e.code]) input[keymap[e.code]] = false;
  if (e.code === 'KeyF') releaseCharge('lob');
  if (e.code === 'KeyZ') releaseCharge('finesse');
  if (e.code === 'Tab') showTags = false;
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousedown', (e) => {
  if (mode === 'menu') return;
  if (document.pointerLockElement !== canvas) { requestLock(); return; }
  if (e.button === 0) startCharge('shot'); if (e.button === 2) startCharge('pass');
});
addEventListener('mouseup', (e) => { if (e.button === 0) releaseCharge('shot'); if (e.button === 2) releaseCharge('pass'); });
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas) return;
  input.yaw -= e.movementX * 0.0022; input.pitch = Math.max(-1.35, Math.min(1.2, input.pitch - e.movementY * 0.0022));
});
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== canvas && mode !== 'menu') { input.f = input.b = input.l = input.r = input.sprint = input.walk = false; charge = null; showMenu(); }
});

// 내 선수가 다른 선수/심판 몸 안으로 못 들어가게 밀어냄
function pushOut(p, idx) {
  const R = 0.7; // 몸끼리 부딪힘 (내 선수): 겹친 만큼 바로 밀어냄
  const push = (ox, oz) => { const dx = p.x - ox, dz = p.z - oz, d = Math.hypot(dx, dz); if (d < R && d > 1e-4) { const k = (R - d) / d * 0.85; p.x += dx * k; p.z += dz * k; const vn = (p.vx * dx + p.vz * dz) / d; if (vn < 0) { p.vx -= vn * dx / d; p.vz -= vn * dz / d; } } };
  view.players.forEach((q, i) => { if (i !== idx && !q.gone) push(smooth.players[i].x, smooth.players[i].z); });
  push(smooth.ref.x, smooth.ref.z);
  smooth.lines.forEach(l => push(l.x, l.z));
}
// ───────── 세트피스 조준 모드: 프리킥·페널티·코너킥·골킥은 내 선수가 공 뒤에 서서 멈춤 ─────────
// 마우스 = 방향·높이, A/D = 회전(감기) 단계 조절, 클릭 길게 = 힘, 우클릭 = 패스, F = 띄우기, Z = 감아차기. 궤적 미리보기로 공이 어디로 갈지 보면서 참
let localDive = { t: 0 }; // 내가 골키퍼일 때 다이빙 중 이동
let localSlide = { t: 0 }; // 온라인: 내 태클(런지) 이동 예측
function slideMove(p, dt) { localSlide.t -= dt; localSlide.age += dt; const k = 1 - 2.2 * dt; localSlide.vx *= k; localSlide.vz *= k; p.vx = localSlide.vx; p.vz = localSlide.vz; p.x += p.vx * dt; p.z += p.vz * dt; }
function diveMove(p, dt) { localDive.t -= dt; const k = Math.exp(-dt * 2.6); localDive.vx *= k; localDive.vz *= k; p.x += localDive.vx * dt; p.z += localDive.vz * dt; }
let spCurve = 0;
const SP_AIM = { freekick: 1, penalty: 1, corner: 1, goalkick: 1 };
function spAim() { const m = view.m, sp = m && m.sp; return myIdx >= 0 && !replay.on && m.phase === 'setpiece' && sp && sp.taker === myIdx && !!SP_AIM[sp.type] && view.players[myIdx] && !view.players[myIdx].off; }
function holdAtBall(p, dt) { // 공 바로 뒤(조준 방향 반대쪽 1.05 m)에 서서 조준 방향을 봄
  const b = view.ball, fx = Math.sin(input.yaw), fz = Math.cos(input.yaw), tx = b.x - fx * 1.05, tz = b.z - fz * 1.05, k = 1 - Math.exp(-dt * 14);
  p.x += (tx - p.x) * k; p.z += (tz - p.z) * k; p.vx = p.vz = 0; p.yaw = input.yaw;
}
function startCharge(type) { charge = { type, t: 0 }; }
function releaseCharge(type) {
  if (!charge || charge.type !== type) return;
  const power = Math.min(1, 0.25 + charge.t / 0.9);
  const curve = input.l && !input.r ? 1 : input.r && !input.l ? -1 : 0;
  if (type === 'finesse') { const fp = finessePower(power); queueKick({ a: 'kick', type: 'shot', power: fp, curve: finesseCurve(fp) }); charge = null; return; }
  if (spAim()) { queueKick({ a: 'kick', type, power, curve: type === 'pass' ? spCurve * 0.4 : spCurve }); charge = null; return; } // 조준 모드: A/D 로 정한 회전 그대로
  queueKick({ a: 'kick', type, power, curve: type === 'pass' ? curve * 0.4 : curve });
  charge = null;
}
// 감아차기 (Z): 힘은 덜 실리지만 크게 휘어 골대 안쪽으로 감겨 들어감. A/D 를 누르고 있으면 그쪽으로, 아니면 골대 가운데 쪽으로 자동으로 휨
const finessePower = (p) => 0.35 + 0.5 * p;
function finesseCurve(power) {
  const K = 1.6;
  if (input.l && !input.r) return K; if (input.r && !input.l) return -K;
  const me = myIdx >= 0 ? view.players[myIdx] : null; if (!me) return K;
  const d = (me.team === 0 ? 1 : -1) * (view.m.half === 1 ? 1 : -1), gx = d * PITCH.HL;
  const fx = Math.sin(input.yaw), fz = Math.cos(input.yaw), gX = gx - me.x, gZ = -me.z, dot = gX * fx + gZ * fz;
  let px = gX - fx * dot, pz = gZ - fz * dot; // 조준선에서 골대 가운데 쪽 옆 방향
  if (Math.hypot(px, pz) < 0.8) { px = -fz * Math.sign(me.z || 1); pz = fx * Math.sign(me.z || 1); } // 가운데를 보고 있으면 먼 쪽 포스트로
  const p = { x: me.x, z: me.z, team: me.team, yaw: input.yaw, pitch: input.pitch, i: myIdx };
  const a = predictKick(view.players, view.ball, p, 'shot', power, K, 1.2).pts, b = predictKick(view.players, view.ball, p, 'shot', power, 0, 1.2).pts;
  const j = Math.min(a.length, b.length) - 1; if (j < 1) return K;
  return ((a[j][0] - b[j][0]) * px + (a[j][2] - b[j][2]) * pz) >= 0 ? K : -K;
}
function queueKick(a) { pendingKick = { a, until: performance.now() + 600 }; tryKick(); } // 0.6초 동안 공이 발 범위에 들어오면 자동으로 참 (헛발 줄임)
// ───────── 세트피스 궤적 미리보기: 프리킥·코너킥·스로인·골킥·페널티 때 내가 차는 공의 예상 궤적 (끊기지 않는 직선 띠 + 끝 화살촉 + 떨어지는 자리) ─────────
const aimLine = (() => {
  const N = 160; // 띠를 이루는 점 개수 (0.25 m 간격)
  const pos = new Float32Array(N * 2 * 3), col = new Float32Array(N * 2 * 3), idx = [];
  for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(idx); geo.setDrawRange(0, 0);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const line = new THREE.Mesh(geo, mat); line.frustumCulled = false; line.renderOrder = 5;
  // 화살촉: +Z 를 향한 납작한 삼각형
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
  // 궤적을 0.25 m 간격으로 골라 끊기지 않는 띠로 (공 쪽은 굵고 밝게, 끝으로 갈수록 조금 가늘게)
  const sel = [pts[0]]; let acc = 0;
  for (let i = 1; i < pts.length && sel.length < A.N; i++) { const a = pts[i - 1], b = pts[i]; acc += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (acc >= 0.25 || i === pts.length - 1) { sel.push(b); acc = 0; } }
  const n = sel.length;
  if (n < 2) { A.geo.setDrawRange(0, 0); A.head.visible = false; return; }
  const endCut = 0.4; // 화살촉 자리만큼 띠를 짧게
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
  // 화살촉: 마지막 구간 방향으로
  const e = sel[n - 1], q = sel[n - 2];
  A.head.position.set(e[0], e[1] + 0.02, e[2]) .sub(A.v.set(e[0] - q[0], e[1] - q[1], e[2] - q[2]).normalize().multiplyScalar(endCut));
  A.head.lookAt(A.head.position.x + (e[0] - q[0]), A.head.position.y + (e[1] - q[1]), A.head.position.z + (e[2] - q[2]));
  A.head.visible = true;
  if (land) { const pulse = 1 + 0.12 * Math.sin(now / 160); A.ring.position.set(land[0], 0.03, land[1]); A.ring.scale.setScalar(pulse); A.ring2.position.set(land[0], 0.03, land[1]); A.ring.visible = A.ring2.visible = true; }
  else A.ring.visible = A.ring2.visible = false;
}
// ───────── 공 꼬리 효과: 세게 찬 공 뒤로 빛나는 꼬리 (감아차기는 형광 초록, 일반 강슛은 하얀 파랑) ─────────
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
    if (ok) { ws.send(JSON.stringify({ t: 'act', a })); pendingKick = null; localKickAt = performance.now(); const mp = view.players[myIdx]; mp.kickT = 0; mp.kickType = { pass: 1, shot: 2, lob: 3, header: 4, throw: 5 }[a.type] || 1; }
  }
}
function act(a) { if (mode === 'solo') sim.humanAction(myId, Object.assign(a, { yaw: input.yaw })); else ws?.send(JSON.stringify({ t: 'act', a })); }

// ───────── HUD ─────────
const tagsEl = $('tags'); const tagEls = sim.players.map(p => { const d = document.createElement('div'); d.textContent = `${p.num} ${p.name}`; d.style.color = p.team === 0 ? '#ff6b7d' : '#ffffff'; tagsEl.appendChild(d); return d; });
let msgT = 0, promptT = 0;
function showMsg(html, cls = '', t = 2.5) { const m = $('msg'); m.innerHTML = html; m.className = cls; m.style.opacity = 1; msgT = t; }
function showPrompt(html, t = 0.2) { const p = $('prompt'); p.innerHTML = html; p.style.opacity = 1; promptT = t; }
const teamShort = ['FCS', 'ATR'];
const fmtClock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
let lastPhase = '', lastMsg = '';

function handleEvent(e) {
  const cam = camera.position;
  const dAt = (x, z) => Math.hypot(x - cam.x, z - cam.z);
  const b = view.ball;
  switch (e.type) {
    case 'whistle': audio.whistle(e.n, e.strong); break;
    case 'kick': audio.kick(e.power, dAt(e.x, e.z)); if (e.k === 'shot') audio.excite(0.55); break;
    case 'bounce': if (e.v > 3) audio.thud(e.v, dAt(b.x, b.z)); break;
    case 'block': audio.thud(e.v, dAt(b.x, b.z)); if (e.p >= 0 && chars[e.p] && view.players[e.p] && view.players[e.p].role === 'GK') chars[e.p].cue = 'gkBlock'; break; // 키퍼가 몸으로 막음
    case 'post': audio.post(dAt(b.x, b.z)); audio.excite(0.9); break;
    case 'net': { audio.net(dAt(b.x, b.z)); const gi = b.x > 0 ? 1 : 0; const g = stadium.goals[gi]; g.uni.uHit.value.set(e.x ?? b.x, e.y ?? b.y, e.z ?? b.z); if (e.nx !== undefined) g.uni.uHitN.value.set(e.nx, e.ny, e.nz); else g.uni.uHitN.value.set(Math.sign(b.x), 0, 0); g.uni.uHitA.value = Math.min(1, (e.v || 6) / 22); g.uni.uHitT.value = 0; break; }
    case 'save': audio.ooh(); audio.excite(0.7); if (e.parry && e.p >= 0 && chars[e.p] && !(view.players[e.p].dive > 0)) chars[e.p].cue = 'gkBlock'; break; // 서서 쳐내기 = 몸 막기 동작
    case 'goal': {
      audio.roar(); const gi = view.m.goalInfo;
      const mine = myIdx >= 0 && view.players[myIdx].team === e.team;
      showMsg(`GOAL!<small>${gi ? `${gi.minute}' ${gi.name} (${gi.num})${gi.own ? ' 자책골' : ''}` : ''}</small>`, 'goal', 5);
      if (!mine && myIdx >= 0) audio.boo();
      startGoalShow(e);
      if (e.p === myIdx && myIdx >= 0 && !e.own) myGoals++;
      // 실점한 키퍼: 주저앉듯 아쉬워하는 동작
      view.players.forEach((p, i) => { if (p.role === 'GK' && p.team !== e.team && chars[i]) chars[i].cue = 'gkMiss'; });
      break;
    }
    case 'card': {
      const p = view.players[e.p];
      const col = e.color === 'red' ? '#e00000' : '#ffd400';
      showMsg(`<span class="card" style="background:${col}"></span>${e.second ? '경고 누적 퇴장' : e.color === 'red' ? '레드카드' : '옐로카드'}<small>${p.num} ${p.name}</small>`, '', 3.5);
      audio.boo(); startCardShow(e); break;
    }
    case 'foul': audio.boo(); break;
    case 'trainRes': { // 훈련장 결과
      const T = view.train || {};
      if (e.r === 'goal') { audio.roar(); showMsg(`GOAL!<small>${T.goals}골 / ${T.shots}슈팅</small>`, 'goal', 1.3); if (e.p >= 0 && chars[e.p]) view.players[e.p].celebrate = 1.2; }
      else if (e.r === 'save') { audio.ooh(); showMsg('선방당함<small>다시 한 번!</small>', '', 1.2); }
      else showMsg('빗나감<small>다시 한 번!</small>', '', 1.1);
      break;
    }
    case 'trainReset': cutFade(); break;
    case 'halftime': showMsg('하프타임', '', 5); break;
    case 'forfeit': { const myT = myIdx >= 0 && view.players[myIdx] ? view.players[myIdx].team : -1; showMsg(myT >= 0 && myT !== e.team ? '기권승!<small>상대가 경기를 나갔어요</small>' : '기권<small>팀원이 모두 나갔어요</small>', 'goal', 4); break; }
    case 'fulltime': showMsg(`경기 종료<small>${view.m.score[0]} : ${view.m.score[1]} · R 키로 다시 시작</small>`, '', 999); break;
  }
}

// 미니맵
const mini = $('mini').getContext('2d');
// 미니맵 (FC 온라인 레이더 느낌): 경기장(줄무늬 잔디·라인·골대)은 한 번만 그려 두고, 매 프레임엔 선수·공·내 시야만
const MINI = { W: 460, H: 300, bg: null };
MINI.sx = (MINI.W - 28) / (PITCH.HL * 2); MINI.sz = (MINI.H - 28) / (PITCH.HW * 2);
const mX = (x) => MINI.W / 2 + x * MINI.sx, mZ = (z) => MINI.H / 2 + z * MINI.sz;
function miniBg() {
  const c = document.createElement('canvas'); c.width = MINI.W; c.height = MINI.H; const g = c.getContext('2d'), P = PITCH;
  const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  rr(0, 0, MINI.W, MINI.H, 14); g.fillStyle = 'rgba(6,14,10,.78)'; g.fill();
  const x0 = mX(-P.HL), x1 = mX(P.HL), z0 = mZ(-P.HW), z1 = mZ(P.HW), N = 12, sw = (x1 - x0) / N;
  for (let k = 0; k < N; k++) { g.fillStyle = k % 2 ? 'rgba(46,120,62,.62)' : 'rgba(38,104,54,.62)'; g.fillRect(x0 + k * sw, z0, sw + 0.5, z1 - z0); } // 잔디 줄무늬
  const vg = g.createRadialGradient(MINI.W / 2, MINI.H / 2, 40, MINI.W / 2, MINI.H / 2, MINI.W * 0.62); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.35)'); g.fillStyle = vg; g.fillRect(x0, z0, x1 - x0, z1 - z0);
  g.strokeStyle = 'rgba(255,255,255,.78)'; g.lineWidth = 2;
  g.strokeRect(x0, z0, x1 - x0, z1 - z0);
  g.beginPath(); g.moveTo(mX(0), z0); g.lineTo(mX(0), z1); g.stroke();
  g.beginPath(); g.arc(mX(0), mZ(0), P.CIRCLE * MINI.sx, 0, 7); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(mX(0), mZ(0), 2.2, 0, 7); g.fill();
  for (const s of [-1, 1]) {
    const bx = s > 0 ? mX(P.HL - P.BOX_D) : x0; g.strokeRect(bx, mZ(-P.BOX_HW), P.BOX_D * MINI.sx, P.BOX_HW * 2 * MINI.sz); // 페널티 박스
    const six = 5.5, shw = 9.16; g.strokeRect(s > 0 ? mX(P.HL - six) : x0, mZ(-shw), six * MINI.sx, shw * 2 * MINI.sz); // 골 에어리어
    g.beginPath(); g.arc(mX(s * (P.HL - 11)), mZ(0), 1.8, 0, 7); g.fill(); // 페널티 스폿
    g.save(); g.beginPath(); g.rect(s > 0 ? x0 : mX(-P.HL + P.BOX_D), z0, (P.HL * 2 - P.BOX_D) * MINI.sx, z1 - z0); g.clip(); g.beginPath(); g.arc(mX(s * (P.HL - 11)), mZ(0), 9.15 * MINI.sx, 0, 7); g.stroke(); g.restore(); // 페널티 아크
    g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(s > 0 ? x1 : x0 - 7, mZ(-P.GOAL_HW), 7, P.GOAL_HW * 2 * MINI.sz); g.fillStyle = 'rgba(255,255,255,.85)'; // 골대
  }
  rr(1, 1, MINI.W - 2, MINI.H - 2, 13); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 2; g.stroke();
  return c;
}
function drawMini() {
  if (!MINI.bg) MINI.bg = miniBg();
  const g = mini; g.clearRect(0, 0, MINI.W, MINI.H); g.drawImage(MINI.bg, 0, 0);
  const b = view.ball, holder = b.held >= 0 ? b.held : b.ctrl;
  // 내 시야(바라보는 방향 부채꼴)
  if (myIdx >= 0 && smooth.players[myIdx] && !view.players[myIdx].gone) {
    const s = smooth.players[myIdx], x = mX(s.x), z = mZ(s.z), a = Math.atan2(Math.cos(input.yaw) * MINI.sz, Math.sin(input.yaw) * MINI.sx);
    const gr = g.createRadialGradient(x, z, 4, x, z, 70); gr.addColorStop(0, 'rgba(212,255,0,.38)'); gr.addColorStop(1, 'rgba(212,255,0,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(x, z); g.arc(x, z, 70, a - 0.55, a + 0.55); g.closePath(); g.fill();
  }
  const dot = (i) => {
    const p = view.players[i], s = smooth.players[i]; if (p.gone || p.off) return;
    const x = mX(s.x), z = mZ(s.z), me = i === myIdx, home = p.team === 0, r = me ? 9 : 6.5;
    if (i === holder) { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2; g.beginPath(); g.arc(x, z, r + 4.5, 0, 7); g.stroke(); } // 공 가진 선수
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(x + 1, z + 1.5, r, 0, 7); g.fill();
    g.fillStyle = p.role === 'GK' ? (home ? '#ffb020' : '#22c7a9') : home ? '#ff2a45' : '#f4f6fa';
    g.beginPath(); g.arc(x, z, r, 0, 7); g.fill();
    g.lineWidth = me ? 3.5 : 1.6; g.strokeStyle = me ? '#d4ff00' : home ? '#5a0714' : '#1c2433'; g.stroke();
  };
  for (let i = 0; i < view.players.length; i++) if (i !== myIdx) dot(i);
  // 공: 흰 공 + 검은 테두리 + 높이 뜨면 그림자와 떨어져 보임
  const bx = mX(smooth.ball.x), bz = mZ(smooth.ball.z), lift = Math.min(6, (smooth.ball.y || 0) * 1.2);
  g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.arc(bx + 1, bz + 1.5, 4.5, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.strokeStyle = '#111'; g.lineWidth = 1.6; g.beginPath(); g.arc(bx, bz - lift, 5, 0, 7); g.fill(); g.stroke();
  if (myIdx >= 0) dot(myIdx); // 나는 맨 위에
}

// 전광판
let screenAcc = 0;
// 와이드 전광판: 왼쪽 팀/점수, 가운데 시간, 오른쪽 팀. 골일 땐 GOAL 깜빡임
function drawWide(s, m) {
  // 대형 전광판 (1536x284): [홈 패널 | 실시간 중계(투명 구멍) | 원정 패널]. 골이면 화면 전체 연출
  const g = s.ctx, W = s.canvas.width, H = s.canvas.height, now = performance.now() / 1000;
  g.clearRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const homeC = ['#c8102e', '#5a0714'], awayC = ['#1d3a8a', '#0a1636'];
  if (m.phase === 'goal') {
    const last = view.m.goalInfo, team = last ? last.team : 0, C = team === 0 ? homeC : awayC;
    const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, C[1]); gr.addColorStop(0.5, C[0]); gr.addColorStop(1, C[1]);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // 빛줄기가 훑고 지나감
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
    // 대각선 무늬
    g.save(); g.beginPath(); g.rect(x, 0, w, H); g.clip(); g.strokeStyle = 'rgba(255,255,255,0.05)'; g.lineWidth = 18;
    for (let i = -H; i < w + H; i += 46) { g.beginPath(); g.moveTo(x + i, H); g.lineTo(x + i + H, 0); g.stroke(); } g.restore();
    // 엠블럼
    const cx = right ? x + w - 92 : x + 92, cy = 102;
    g.save(); g.translate(cx, cy); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-52, -62); g.lineTo(52, -62); g.lineTo(52, 6); g.quadraticCurveTo(52, 50, 0, 70); g.quadraticCurveTo(-52, 50, -52, 6); g.closePath(); g.fill();
    g.fillStyle = C[0]; g.beginPath(); g.moveTo(-42, -52); g.lineTo(42, -52); g.lineTo(42, 4); g.quadraticCurveTo(42, 40, 0, 58); g.quadraticCurveTo(-42, 40, -42, 4); g.closePath(); g.fill();
    g.fillStyle = '#fff'; g.font = '900 48px Oswald, Arial'; g.fillText(name[0], 0, 2); g.restore();
    // 팀 이름
    g.fillStyle = 'rgba(255,255,255,0.92)'; let fs = 46; do { g.font = `700 ${fs}px Oswald, "Arial Narrow", Arial`; fs -= 2; } while (g.measureText(name).width > 170 && fs > 22);
    g.fillText(name, cx, 214);
    // 점수 (큰 숫자)
    const scx = right ? x + 150 : x + w - 150;
    g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(scx - 110, 22, 220, 240);
    g.fillStyle = '#fff'; g.font = '900 210px Oswald, "Arial Black", Arial'; g.fillText(String(score), scx, 148);
  };
  panel(0, 505, 'FC SEOUL', m.score[0], homeC, false);
  panel(1031, 505, 'RIVERSIDE', m.score[1], awayC, true);
  // 중계 화면 틀 + 시간 버그 + LIVE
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
      g.font = 'bold 44px Oswald, Arial'; g.fillStyle = '#fff'; g.fillText('FC SEOUL', 120, 76); g.fillStyle = '#14213d'; g.fillText('RIVERSIDE', 392, 76);
      g.fillStyle = '#fff'; g.font = 'bold 90px Oswald, Arial'; g.fillText(`${m.score[0]}  -  ${m.score[1]}`, W / 2, 170);
      g.font = 'bold 34px Oswald, Arial'; g.fillStyle = '#d4ff00'; g.fillText(fmtClock(m.clock), W / 2, 230);
      if (view.ref.card && view.ref.cardT > 0) { g.fillStyle = view.ref.card === 2 ? '#e00000' : '#ffd400'; g.fillRect(W / 2 - 30, 20, 60, 86); }
    }
    s.tex.needsUpdate = true;
  }
}

// ───────── 루프 ─────────
let last = performance.now(), acc = 0, fpsAcc = 0, fpsN = 0, adAcc = 0, sendAcc = 0, menuT = 0;
const tmpV = new THREE.Vector3(), headPos = new THREE.Vector3(), camTarget = new THREE.Vector3(), headRel = new THREE.Vector3(0, 1.62, 0);
let camInit = false, bobPhase = 0;

// ───────── 자동 성능 측정 (FIFA 의 '하드웨어 자동 감지'처럼): 처음 한 번, 메뉴 뒤 화면으로 원인별 비용을 잼 ─────────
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
// 자동 측정은 주소에 ?bench 를 붙였을 때만 (처음 접속한 사람 경기 중에 경기장·선수가 잠깐씩 사라지고 해상도가 바뀌며 끊기던 문제)
setTimeout(() => { if (location.search.includes('bench')) bench.on = true; }, 2500);
renderer.info.autoReset = false;
let frameNo = 0;
const _px1 = new Uint8Array(4);
const camFrustum = new THREE.Frustum(), _cs = new THREE.Sphere(new THREE.Vector3(), 1.4), _pm = new THREE.Matrix4();
// 로비가 떠 있고 경기 중이 아니면 3D 는 거의 멈춤 (1초에 1장) → 로비가 버벅이지 않게
let lobbySkip = 0; const menuEl = document.getElementById('menu'); addEventListener('resize', () => { lobbySkip = 0; });
// 처음 몇 장만 그리고 그 뒤로는 완전히 멈춤 (1초마다 한 번 그리면 배경이 뚝뚝 끊겨 움직여 보임)
// 멈춘 뒤에는 3D 캔버스를 사진 한 장으로 바꿔서 아예 숨김 → 로비에서는 GPU 를 거의 안 씀
const lobbyBg = document.getElementById('lobbyBg');
function lobbyIdle() {
  const idle = window.DONE === true && !window.__bt && menuEl.style.display !== 'none' && !inMatch();
  if (!idle) { lobbySkip = 0; if (canvas.style.visibility === 'hidden') { canvas.style.visibility = ''; lobbyBg.style.display = 'none'; } return false; }
  return ++lobbySkip > LOBBY_N;
}
const LOBBY_N = weakGPU ? 3 : 8; // 로비 배경용으로 몇 프레임만 그리고 멈춤 (내장 그래픽은 3프레임)
window.__lobbyDbg = () => ({ lobbySkip, menu: menuEl.style.display, inMatch: inMatch(), done: window.DONE });
function lobbySnap() { // 마지막으로 그린 장면을 바로 사진으로 (같은 프레임 안이라 버퍼가 살아 있음)
  if (lobbySkip !== LOBBY_N || menuEl.style.display === 'none' || inMatch()) return;
  // toBlob: 사진 압축을 메인 스레드 밖에서 → 로비 들어올 때 0.5초 멈칫 없음 (예전 toDataURL은 화면을 멈추고 압축)
  try { canvas.toBlob((b) => { if (!b || menuEl.style.display === 'none' || inMatch()) { hideLoad(); return; } if (lobbyBg._u) URL.revokeObjectURL(lobbyBg._u); lobbyBg._u = URL.createObjectURL(b); lobbyBg.src = lobbyBg._u; lobbyBg.style.display = 'block'; canvas.style.visibility = 'hidden'; requestAnimationFrame(hideLoad); }, 'image/jpeg', 0.85); } catch (e) { hideLoad(); }
}
let capT = 0;
function frame(now) {
  if (lobbyIdle()) { last = now; requestAnimationFrame(frame); return; }
  // FPS 고정 (기본 30): 모니터 주사율과 상관없이 일정한 간격으로만 그림 → 프레임 들쭉날쭉 없음, GPU 여유가 그래픽으로
  const cap = bench.on ? 0 : settings.fpsCap;
  if (cap > 0) { const fi = 1000 / cap; if (now - capT < fi - 3) { requestAnimationFrame(frame); return; } capT = Math.max(capT + fi, now - fi); }
  const _ft0 = performance.now();
  renderer.info.reset(); frameNo++;
  camera.updateMatrixWorld(); _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); camFrustum.setFromProjectionMatrix(_pm);
  const realDt = Math.min(0.5, (now - last) / 1000);
  const dt = Math.min(0.05, realDt); last = now;
  benchTick(realDt);
  // 동적 해상도: 프레임이 떨어지면 내부 해상도를 낮춰서 60fps 유지
  perfAcc += realDt; perfN++;
  if (perfAcc > 0.6) { // 0.6초마다 확인 → 프레임이 떨어지면 더 빨리 가볍게
    const fps = perfN / perfAcc; perfAcc = 0; perfN = 0;
    let np = dynPR;
    if (q.fixed && !window.__noAuto) {
      // 울트라: 그림자·AO·잔디·MSAA 전부 유지, 내부 해상도만 55~60fps 맞춤 (화면 출력은 항상 원래 해상도)
      np = q.pr; // 울트라: 해상도 고정 — 화면 픽셀 그대로, 절대 안 낮춤
    } else if (fps < (cap > 0 ? cap * 0.85 : 45) && !window.__noAuto) { // 4K(울트라)는 사용자가 고른 해상도 그대로 유지
      lowFps++;
      // 1단계: 그림자 끄기, 2단계: 관중 줄이기, 그 다음에야 해상도 (최소 80%)
      // 선수 그림자는 '실사 느낌'의 핵심이라 제일 마지막에 끔: 잔디 잎 → 해상도(최소 75%) → 그레인 → 후처리 → 그림자
      if (q.ao && composer && !q.fixed) { q = Object.assign({}, q, { ao: false }); setupComposer(); } // 0단계: 화면 AO 부터 끔 (눈에 덜 띄고 제일 무거움)
      else if (blades && blades.mesh.visible && blades.mesh.geometry.instanceCount > 9000) blades.mesh.geometry.instanceCount = Math.floor(blades.mesh.geometry.instanceCount * 0.7); // 잔디는 없애지 않고 밀도만 줄임
      else if (dynPR > 0.71) np = Math.max(0.7, dynPR - 0.1);
      else if (q.grain) { q = Object.assign({}, q, { grain: false }); setupComposer(); }
      else if (composer && lowFps > 6) { composer = null; applyRes(); }
      else if (lowFps > 10 && renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; sun.castShadow = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }
    } else { lowFps = 0; goodFps = fps > (cap > 0 ? cap - 1.5 : 58) ? goodFps + 1 : 0; if (goodFps >= 4) { goodFps = 0; np = Math.min(q.pr, dynPR + 0.05); } } // 올릴 땐 2.4초 넉넉히 확인 후 → 해상도 바꿨다 되돌리는 끊김 방지
    if (Math.abs(np - dynPR) > 0.005) { dynPR = np; applyRes(); }
  }
  fpsAcc += realDt; fpsN++; if (fpsAcc > 0.5) { $('fps').textContent = Math.round(fpsN / fpsAcc) + ' FPS · ' + Math.round(dynPR * 100) + '%'; fpsAcc = 0; fpsN = 0; }

  // 입력 → 내 선수 이동
  if (charge) charge.t += dt;
  input.carry = myIdx >= 0 && view.ball && view.ball.ctrl === myIdx; // 공 몰고 갈 땐 조금 느리게 (이동 엔진)
  if (mode === 'solo' && myIdx >= 0 && !replay.paused && !bcast.on) {
    const p = sim.players[myIdx];
    if (spAim()) holdAtBall(p, dt);
    else if (localDive.t > 0) diveMove(p, dt);
    else if (p.downT <= 0 && p.slideT <= 0 && !p.off) { stepHumanMove(p, input, dt); pushOut(p, myIdx); }
    else { p.yaw = p.slideT > 0 || p.downT > 0 ? p.yaw : input.yaw; if (p.downT > 0) { p.x += p.vx * dt; p.z += p.vz * dt; } } // 넘어진 동안은 밀려난 방향으로 미끄러짐
    tryKick();
    acc += dt; let n = 0;
    while (acc >= 1 / 60 && n < 5) { capturePrev(); sim.step(1 / 60); acc -= 1 / 60; n++; for (const e of sim.events) { handleEvent(e); if (hosting) hostEvents.push(e); } sim.events.length = 0; }
    if (n >= 5) acc = 0;
    if (hosting) hostPublishTick(dt);
    if (sim.players[myIdx].human !== myId) myIdx = sim.humanIndex(myId);
  } else if (mode === 'online' && me) {
    const sp = view.players[me.idx];
    if (spAim()) holdAtBall(me, dt);
    else if (localDive.t > 0) diveMove(me, dt);
    else if (localSlide.t > 0 && !(sp && sp.slideT <= 0 && localSlide.age > 0.35)) slideMove(me, dt); // 서버에서 태클이 (부딪혀) 먼저 끝나면 같이 멈춤
    else if (sp && sp.downT <= 0 && sp.slideT <= 0 && !sp.off) { localSlide.t = 0; stepHumanMove(me, input, dt, myStats); pushOut(me, me.idx); }
    tryKick();
    sendAcc += dt; pingTimer += dt;
    if (pingTimer > 1 && ws && ws.readyState === 1) { pingTimer = 0; ws.send(JSON.stringify({ t: 'ping', c: performance.now() })); }
    if (sendAcc > 1 / 15 && ws && ws.readyState === 1) { sendAcc = 0; ws.send(JSON.stringify({ t: 'in', x: +me.x.toFixed(3), z: +me.z.toFixed(3), vx: +me.vx.toFixed(2), vz: +me.vz.toFixed(2), yaw: +input.yaw.toFixed(3), pitch: +input.pitch.toFixed(3), sprint: input.sprint, tp: me.tp })); }
  } else if (mode === 'menu' && view === sim) {
    // 메뉴 뒤 배경: AI끼리 경기
    acc += dt; let n = 0; while (acc >= 1 / 60 && n < 3) { sim.step(1 / 60); acc -= 1 / 60; n++; sim.events.length = 0; }
  }

  // 렌더용 위치 보간 (온라인은 부드럽게, 솔로는 그대로)
  if (mode === 'online') {
    // 예측(데드레커닝) + 보정: 마지막 스냅샷 + 속도 × (경과시간 + 편도지연) 위치를 향해 부드럽게 따라감
    const lead = Math.min(0.3, (now - net.at) / 1000 + rtt / 2000);
    const kPos = 1 - Math.exp(-dt * 9), kYaw = 1 - Math.exp(-dt * 14);
    const follow = (s, n, snap) => {
      const px = n.x + (n.vx || 0) * lead, pz = n.z + (n.vz || 0) * lead;
      if (snap || Math.hypot(px - s.x, pz - s.z) > 3) { s.x = px; s.z = pz; return; }
      s.x += (n.vx || 0) * dt; s.z += (n.vz || 0) * dt; // 같은 속도로 계속 움직이고
      s.x += (px - s.x) * kPos; s.z += (pz - s.z) * kPos; // 오차만 조금씩 줄임 (튀지 않음)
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
      // 공
      const bs = smooth.ball, bb = view.ball;
      if (bb.ctrl >= 0 && bb.held < 0) {
        // 드리블 중: 그 선수(예측 위치) 발 앞
        const owner = bb.ctrl === myIdx && me ? me : smooth.players[bb.ctrl], sp = view.players[bb.ctrl];
        const tx = owner.x + (bb.x - sp.x), tz = owner.z + (bb.z - sp.z);
        bs.x += (tx - bs.x) * Math.min(1, dt * 18); bs.z += (tz - bs.z) * Math.min(1, dt * 18); bs.y += (bb.y - bs.y) * Math.min(1, dt * 18);
        Object.assign(predBall, { x: bs.x, y: bs.y, z: bs.z });
      } else {
        if (view.m.phase === 'play' && bb.held < 0) stepPredBall(dt);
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
    if (lastMyTp !== undefined) { cutFade(); const sp = view.m.sp; input.yaw = view.m.phase === 'setpiece' && sp && sp.type === 'throw' && sp.taker === myIdx ? (sp.z > 0 ? Math.PI : 0) : view.players[myIdx].yaw; camInit = false; } // 스로인: 경기장 안쪽을 보게
    lastMyTp = view.players[myIdx].tp;
  }
  if (!replay.on) recordHistory(now); else applyReplay(dt);

  // 캐릭터 업데이트
  const camP = camera.position;
  const m = view.m, b = view.ball, cdt = replay.on ? dt * (replay.rate ?? 1) : dt; // 리플레이 슬로모션이면 동작도 같이 느리게
  view.players.forEach((p, i) => {
    const ch = chars[i], s = smooth.players[i];
    ch.root.visible = !p.gone && !bench.hideChars;
    if (p.gone) return;
    ch.root.position.set(s.x, 0, s.z); ch.root.rotation.y = s.yaw;
    const isMe = i === myIdx && mode !== 'menu' && !replay.on && !replay.cam;
    let byaw = s.yaw;
    if (isMe && thirdPerson) {
      // 3인칭: 몸은 '달리는 방향'을 봄 (옆걸음 대신 몸을 돌려 뜀, FIFA 처럼). 차는 순간엔 조준 방향으로 몸을 틀어 줌
      const mvx = mode === 'online' && me ? me.vx : p.vx, mvz = mode === 'online' && me ? me.vz : p.vz, msp = Math.hypot(mvx, mvz);
      if (ch.bodyYaw === undefined) ch.bodyYaw = s.yaw;
      const kicking = p.kickT < 0.45 || (ch.one && /shot|pass|header|tackle|receive|throw/.test(ch.one.name));
      const backPedal = input.b && !input.f && !input.sprint && msp < 4; // 뒷걸음질(S 만)은 정면 유지
      let tgt = ch.bodyYaw;
      if (kicking || backPedal || p.slideT > 0 || p.downT > 0) tgt = s.yaw;
      else if (msp > 0.7) tgt = Math.atan2(mvx, mvz);
      else if (Math.abs(lerpAng(0, s.yaw - ch.bodyYaw, 1)) > 1.0) tgt = s.yaw; // 제자리에서 크게 돌면 따라 돔
      const rate = kicking ? 16 : 11 - 5 * Math.min(1, msp / 8.4); // 전력질주 중엔 크게 돌고, 천천히 땐 빠르게
      const d = lerpAng(0, tgt - ch.bodyYaw, 1), st = rate * dt;
      ch.bodyYaw += Math.abs(d) < st ? d : Math.sign(d) * st;
      byaw = ch.bodyYaw; ch.root.rotation.y = byaw;
    } else if (isMe) ch.bodyYaw = s.yaw;
    else { // 다른 선수: 몸 방향을 부드럽게 돌림 (AI가 방향을 한 번에 바꿔도 몸이 툭 돌지 않음). 차기·슬라이딩·다이빙 땐 빠르게
      if (ch.visYaw === undefined) ch.visYaw = s.yaw;
      const fast = p.kickT < 0.35 || p.slideT > 0 || p.dive > 0 || p.downT > 0 || replay.on;
      ch.visYaw += lerpAng(0, s.yaw - ch.visYaw, 1) * (1 - Math.exp(-dt * (fast ? 24 : 9)));
      byaw = ch.visYaw; ch.root.rotation.y = byaw;
    }
    if (ch.kitU) ch.kitU.uShade.value += (shadeAt(s.x, s.z) - ch.kitU.uShade.value) * Math.min(1, dt * 6);
    const sp = isMe && mode === 'online' && me ? Math.hypot(me.vx, me.vz) : Math.hypot(p.vx, p.vz);
    const dcam = Math.hypot(s.x - camP.x, s.z - camP.z);
    if (thirdPerson && !isMe && dcam < 1.15 && !replay.cam) { ch.root.visible = false; return; } // 카메라 바로 앞을 지나가는 선수는 숨김 (화면 가득 머리가 끼는 것 방지)
    // 화면 밖 선수는 안 그림 (FIFA 처럼 시야 컬링). 가까운 선수(8m)는 그림자가 화면에 들어올 수 있어 유지
    _cs.center.set(s.x, 1.0, s.z);
    const inView = isMe || dcam < 8 || camFrustum.intersectsSphere(_cs);
    ch.root.visible = ch.root.visible && inView;
    const far = !isMe && (dcam > 35 || !inView);
    setLOD(ch, !isMe && (bench.forceLod || (ch.lod === 1 ? dcam > 18 : dcam > 20)) ? 1 : 0, false); // 선수 그림자 안 그림 (요청) + 고해상도 모델은 20 m 안 (그래픽 업)
    const vx = isMe && mode === 'online' && me ? me.vx : p.vx, vz = isMe && mode === 'online' && me ? me.vz : p.vz;
    const syaw = Math.sin(byaw), cyaw = Math.cos(byaw);
    // 가속도·회전 속도 (몸 기울기용), 공 방향 (고개 돌리기용)
    if (dt > 0) { ch.accelS = (ch.accelS || 0) + (((sp - (ch.prevSp ?? sp)) / dt) - (ch.accelS || 0)) * Math.min(1, dt * 8); ch.turnS = (ch.turnS || 0) + ((lerpAng(0, byaw - (ch.prevYaw ?? byaw), 1) / dt) - (ch.turnS || 0)) * Math.min(1, dt * 8); }
    ch.prevSp = sp; ch.prevYaw = byaw;
    if (ch.kitU) ch.kitU.uSpeed.value = sp;
    const lookA = lerpAng(0, Math.atan2(smooth.ball.x - s.x, smooth.ball.z - s.z) - byaw, 1);
    updateCharacter(ch, {
      accel: ch.accelS, turn: ch.turnS, look: isMe && !thirdPerson ? undefined : lookA,
      speed: sp, fwd: vx * syaw + vz * cyaw, side: vx * cyaw - vz * syaw, diveRight: p.diveSide * Math.sin(s.yaw), kickT: p.kickT, kickType: p.kickType, slideT: p.slideT, downT: p.downT, dive: p.dive, diveSide: p.diveSide,
      celebrate: p.celebrate, celebName: isMe ? career.data.celeb : undefined, holding: b.held === i, throwing: (m.phase === 'setpiece' && m.sp && m.sp.type === 'throw' && m.sp.taker === i && Math.hypot(s.x - b.x, s.z - b.z) < 1.3), recvT: p.recvT, tackT: p.tackT, ballH: smooth.ball.y, penalty: !!(m.sp && m.sp.type === 'penalty' && m.sp.taker === i), placing: m.phase === 'setpiece' && !!m.sp && m.sp.type === 'goalkick' && m.sp.taker === i && p.role === 'GK' && m.phaseT < 2.2,
      call: p.callT < 1.2 && !isMe, pitch: isMe ? input.pitch : 0,
      protest: replay.cam === 'card' && i === replay.cardP ? replay.protK : 0, shame: replay.cam === 'card' && i === replay.cardP && replay.dejected,
    }, cdt, far);
    if (isMe && !ch.firstPerson && !thirdPerson) setFirstPerson(ch, true);
    if (isMe && ch.firstPerson && thirdPerson) setFirstPerson(ch, false);
    if (!isMe && ch.firstPerson) setFirstPerson(ch, false);
  });
  {
    const r = view.ref, rs = smooth.ref; refCh.root.position.set(rs.x, 0, rs.z); refCh.visYaw = refCh.visYaw === undefined ? rs.yaw : refCh.visYaw + lerpAng(0, rs.yaw - refCh.visYaw, 1) * (1 - Math.exp(-dt * 7)); refCh.root.rotation.y = refCh.visYaw; // 심판도 부드럽게 돌기
    { const d = Math.hypot(rs.x - camP.x, rs.z - camP.z); setLOD(refCh, (refCh.lod === 1 ? d > 18 : d > 20) ? 1 : 0, false); }
    view.lines.forEach((l, i) => setLOD(lineChs[i], 1, false));
    updateCharacter(refCh, { speed: Math.hypot(r.vx, r.vz), fwd: r.vx * Math.sin(rs.yaw) + r.vz * Math.cos(rs.yaw), side: r.vx * Math.cos(rs.yaw) - r.vz * Math.sin(rs.yaw), kickT: 9, kickType: 0, slideT: 0, downT: 0, dive: 0, celebrate: 0, card: r.cardT > 0.15 ? r.card : 0, point: r.point }, cdt, false);
    view.lines.forEach((l, i) => { const c = lineChs[i], ls = smooth.lines[i]; c.root.position.set(ls.x, 0, ls.z); c.root.rotation.y = l.z > 0 ? Math.PI : 0; updateCharacter(c, { speed: Math.abs(l.vx), fwd: 0, side: l.vx * Math.cos(c.root.rotation.y), kickT: 9, kickType: 0, slideT: 0, downT: 0, dive: 0, celebrate: 0, flag: l.flag > 0 }, cdt, true); });
  }

  // 공
  {
    const s = smooth.ball;
    let holder = -1;
    if (b.held >= 0) holder = b.held;
    else if (m.phase === 'setpiece' && m.sp && m.sp.type === 'throw' && m.sp.taker >= 0 && Math.hypot(smooth.players[m.sp.taker].x - b.x, smooth.players[m.sp.taker].z - b.z) < 1.6) holder = m.sp.taker;
    if (holder < 0 && m.phase === 'setpiece' && m.sp && m.sp.type === 'throw') s.y = BALL_R; // 주우러 오기 전엔 바닥에 놓여 있음
    if (holder >= 0 && chars[holder] && !view.players[holder].gone) {
      const hb = chars[holder].bones; chars[holder].root.updateMatrixWorld(true);
      hb.LeftHand.getWorldPosition(tmpV); hb.RightHand.getWorldPosition(headPos); tmpV.add(headPos).multiplyScalar(0.5);
      const fx = Math.sin(smooth.players[holder].yaw), fz = Math.cos(smooth.players[holder].yaw);
      if (b.held < 0) { // 스로인: 손이 머리 뒤에 있으면 손 가운데 = 머리 속 → 공을 머리 밖(위·뒤)으로 밀어내서 머리와 안 겹치게
        hb.Head.getWorldPosition(_thp); _thp.y += 0.09; // 머리 뼈(목 위) → 머리 중심
        let ux = tmpV.x - _thp.x, uy = tmpV.y - _thp.y + 0.12, uz = tmpV.z - _thp.z; const ul = Math.hypot(ux, uy, uz) || 1, need = 0.25;
        if (tmpV.distanceTo(_thp) < need) tmpV.set(_thp.x + ux / ul * need, _thp.y + uy / ul * need, _thp.z + uz / ul * need);
        s.x = tmpV.x; s.y = tmpV.y; s.z = tmpV.z;
      } else { s.x = tmpV.x + fx * 0.08; s.y = Math.max(BALL_R, tmpV.y); s.z = tmpV.z + fz * 0.08; }
    }
    const bm = ballObj.mesh; const dx = s.x - bm.position.x, dz = s.z - bm.position.z, dy = s.y - bm.position.y;
    bm.position.set(s.x, s.y, s.z);
    // 굴러가는 회전 (+ 감아차기 스핀)
    const dist = Math.hypot(dx, dz);
    if (dist > 1e-4 && dist < 3) { tmpV.set(dz, 0, -dx).normalize(); ballRot.setFromAxisAngle(tmpV, dist / BALL_R); bm.quaternion.premultiply(ballRot); }
    if (Math.abs(b.wy) > 0.5) { ballRot.setFromAxisAngle(tmpV.set(0, 1, 0), b.wy * dt); bm.quaternion.premultiply(ballRot); }
    ballObj.shadow.position.set(s.x, 0.012, s.z);
    const h = s.y - BALL_R; ballObj.shadow.scale.setScalar(1 + h * 0.25); ballObj.shadow.material.opacity = Math.max(0.08, 0.5 - h * 0.12);
    void dy;
    updateBallTrail(s, b, dist, dt);
  }

  // 카메라
  updateCamera(dt);

  // 연출
  { let n = 0; const put = (x, z, sc) => { _bm.makeScale(sc, 1, sc); _bm.setPosition(x, 0.015, z); blobs.setMatrixAt(n++, _bm); };
    view.players.forEach((p, i) => { if (!p.gone) put(smooth.players[i].x, smooth.players[i].z, p.downT > 0 ? 1.6 : 1.05); });
    put(smooth.ref.x, smooth.ref.z, 1.05); smooth.lines.forEach(l => put(l.x, l.z, 1.0));
    { const bb = smooth.ball, k = bb.y / Math.max(0.2, sunDir.y); put(bb.x - sunDir.x * k, bb.z - sunDir.z * k, Math.max(0.18, 0.34 - bb.y * 0.03)); } // 공 그림자
    blobs.count = n; blobs.instanceMatrix.needsUpdate = true;
    // 그림자 맵이 꺼져 있으면 해 반대쪽으로 그림자 데칼
    dshadows.visible = false; // 선수 그림자 안 그림 (요청)
    if (dshadows.visible && NIGHT) {
      // 네 모서리 조명 → 대각선 4방향으로 옅은 그림자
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
      // 공이 그물면을 밀고 들어간 깊이·방향 (물리 엔진과 같은 판정) → 그물이 공 모양대로 정확히 불룩해짐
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
    // 잔디를 누르는 것들: 선수 발 (반경 0.45 m) + 굴러가는 공
    const act = grassActors; act.length = 0;
    for (let i = 0; i < view.players.length && act.length < 23; i++) { const p = view.players[i]; if (p.gone) continue; const s = smooth.players[i]; act.push({ x: s.x, z: s.z, r: 0.5, s: 0.85, foot: true }); }
    const bs = smooth.ball; if (bs.y < 0.35) act.push({ x: bs.x, z: bs.z, r: 0.28, s: Math.min(1, 1.2 - bs.y * 2.5) });
    blades.update(dt, act); }
  // 정적 그림자: 처음(또는 화질 변경 시) 한 번만 그림
  renderer.shadowMap.autoUpdate = false;
  if (sun.position.distanceToSquared(_shF.copy(sunDir).multiplyScalar(200)) > 1e-3) { sun.target.position.set(0, 0, 0); sun.position.copy(sunDir).multiplyScalar(200); renderer.shadowMap.needsUpdate = true; }
  drawScreens(dt);
  // 경기 끝: 코인 보상 (한 번만)
  if (!rewarded && myIdx >= 0 && mode !== 'menu' && view.m.phase === 'fulltime') {
    rewarded = true; const my = view.players[myIdx].team, sc = view.m.score;
    const got = career.reward({ win: sc[my] > sc[1 - my], draw: sc[my] === sc[1 - my], goals: myGoals }); renderCareer();
    setTimeout(() => showMsg(`+${got.toLocaleString()} 코인<small>로비의 '내 선수'에서 훈련·강화할 수 있어요</small>`, '', 5), 3500);
  }
  updateAimLine(now);
  updateHud(dt);

  const _ft1 = performance.now();
  // 그림자: 프레임이 부족할 때만 2프레임에 한 번 갱신 (여유 있으면 매 프레임)
  if (renderer.shadowMap.enabled) { renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = !(lowFps > 0 || dynPR < q.pr - 0.01) || (frameNo & 1) === 0; }
  if (composer) composer.render(); else renderer.render(scene, camera);
  lobbySnap();
  if (window.__bt) { if (window.__sync) { const gl = renderer.getContext(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, _px1); renderer.resetState(); }
    const bt = window.__bt; bt.cpu.push(_ft1 - _ft0); bt.gpu.push(performance.now() - _ft1); bt.tris = renderer.info.render.triangles; bt.calls = renderer.info.render.calls; }
  view = liveView;
  requestAnimationFrame(frame);
}

// ───────── 골 연출: ① 득점자 얼굴 클로즈업 + 하단 자막 → ② 중계 카메라 리플레이 (두 각도) ─────────
const HIST_HZ = 30, HIST_LEN = 7.5;
const history = []; 
const replay = { on: false, paused: false, cam: null, t: 0, scorer: -1, frames: null, dur: 0, view: null };
const PF = ['x', 'z', 'vx', 'vz', 'yaw', 'slideT', 'downT', 'kickT', 'kickType', 'dive', 'diveSide', 'recvT', 'tackT', 'callT', 'gone', 'off', 'team', 'role', 'num', 'name', 'human', 'stamina', 'pitch', 'i'];
let lastMyTp;
const cutEl = (() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:28;transition:opacity .35s'; document.body.appendChild(d); return d; })();
function cutFade() { cutEl.style.transition = 'none'; cutEl.style.opacity = '1'; requestAnimationFrame(() => requestAnimationFrame(() => { cutEl.style.transition = 'opacity .45s'; cutEl.style.opacity = '0'; })); }
function recordHistory(now) {
  if (mode === 'menu') return;
  const goalPh = view.m.phase === 'goal';
  const H = goalPh ? (replay.frames && replay.cam === 'face' && (replay.t2 || 0) < 1.1 ? replay.frames : null) : history; // 골 직후 1초(그물 출렁임)까지 리플레이에 포함
  if (!H) return;
  const t = now / 1000; if (H.length && t - H[H.length - 1].t < 1 / HIST_HZ) return;
  H.push({ t,
    p: view.players.map((p, i) => { const o = {}; for (const k of PF) o[k] = p[k]; o.x = smooth.players[i].x; o.z = smooth.players[i].z; o.yaw = smooth.players[i].yaw; o.celebrate = 0; return o; }),
    b: { x: smooth.ball.x, y: smooth.ball.y, z: smooth.ball.z, ctrl: view.ball.ctrl, held: view.ball.held, vx: view.ball.vx, vy: view.ball.vy, vz: view.ball.vz },
    r: { x: smooth.ref.x, z: smooth.ref.z, yaw: smooth.ref.yaw, vx: view.ref.vx, vz: view.ref.vz, card: 0, cardT: 0, point: 0 },
    l: smooth.lines.map((l, i) => ({ x: l.x, z: l.z, vx: view.lines[i].vx, flag: 0 })) });
  while (H === history && history.length && t - history[0].t > HIST_LEN) history.shift();
}
// 하단 자막 + 리플레이 표시 (중계 그래픽)
const gfx = (() => {
  // 중계 그래픽 패키지: 하단 자막(골·카드), 리플레이 표시(왼쪽 위), 점수(오른쪽 위), 앵글 전환 스팅어, 레터박스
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
      if (on && m) { const tn = (i) => (document.getElementById('tn' + i) || {}).textContent || (i ? 'AWY' : 'HOM'); // 경기 중 점수판과 같은 팀 약칭·색
        const tc = (i) => { const e = document.querySelector('#score .tm.' + (i ? 'away' : 'home')); return e ? getComputedStyle(e).getPropertyValue('--c').trim() : ''; };
        sc.children[0].textContent = tn(0); sc.children[2].textContent = tn(1); sc.children[0].style.setProperty('--c', tc(0) || '#fff'); sc.children[2].style.setProperty('--c', tc(1) || '#fff'); sc.children[1].textContent = `${m.score[0]} - ${m.score[1]}`; sc.children[3].textContent = (m.goalInfo && m.goalInfo.minute ? m.goalInfo.minute + "'" : ''); } },
    box(on) { document.body.classList.toggle('lbx', on); } };
})();
window.__gfx = gfx;
function startGoalShow(e) {
  if (mode === 'menu' || replay.on || replay.cam) return;
  const gi = view.m.goalInfo || {};
  replay.scorer = e.p >= 0 ? e.p : -1; replay.cam = 'face'; replay.t = 0; replay.t2 = 0; replay.endT = 0; replay.camInit = false; replay.start = performance.now();
  replay.frames = history.slice(); history.length = 0;
  const pl = replay.scorer >= 0 ? view.players[replay.scorer] : null;
  gfx.lt.style.setProperty('--tc', (pl ? pl.team : gi.team) === 0 ? '#c8102e' : '#2a4bb0'); replay.tcol = (pl ? pl.team : gi.team) === 0 ? '#c8102e' : '#2a4bb0';
  gfx.lt.querySelector('.num').textContent = gi.num || (pl && pl.num) || '';
  gfx.lt.querySelector('.n').textContent = (gi.name || (pl && pl.name) || '').toUpperCase();
  gfx.lt.querySelector('.s').textContent = `${gi.minute || ''}'  ·  ${gi.own ? '자책골' : (gi.team === 0 ? 'FC SEOUL' : 'RIVERSIDE')}  ${view.m.score[0]} - ${view.m.score[1]}`;
  setTimeout(() => gfx.lt.classList.add('on'), 350);
  gfx.box(true);
}
// ───────── 카드 연출 (약 4.6초) ─────────
// ① 받는 선수 어깨 너머 → 심판이 카드를 번쩍 드는 순간: 충격음 + 화면 번쩍 + 카메라 흔들림 + 카드 그래픽 꽂힘, 돌리 줌(배경이 빨려 들어감)
// ② 심판 발밑 로우앵글로 돌며 하늘 배경에 카드  ③ 받는 선수 얼굴 클로즈업, 기울어진 앵글 (레드면 주저앉음, 옐로면 항의)
const cardFx = (() => {
  const st = document.createElement('style');
  st.textContent = `#cslam{position:fixed;left:50%;top:40%;z-index:30;pointer-events:none;display:flex;align-items:center;gap:28px;transform:translate(-50%,-50%);opacity:0}
#cslam .cd{width:118px;height:168px;border-radius:9px;background:linear-gradient(135deg,rgba(255,255,255,.55),transparent 38%),var(--cc);border:3px solid rgba(255,255,255,.9);box-shadow:0 0 60px var(--cc),0 18px 40px rgba(0,0,0,.6)}
#cslam .tx{font:italic 800 96px/0.9 Oswald,"Arial Narrow",sans-serif;color:#fff;letter-spacing:.02em;text-shadow:0 0 30px var(--cc),0 6px 0 rgba(0,0,0,.35);white-space:nowrap}
#cslam .tx small{display:block;font-size:30px;letter-spacing:.5em;color:var(--cc);text-shadow:none;margin-top:8px}
#cslam.go{animation:csIn 1.9s cubic-bezier(.2,.9,.2,1) forwards}#cslam.go .cd{animation:cdIn .5s cubic-bezier(.2,1.4,.3,1) both}#cslam.go .tx{animation:txIn .55s .08s cubic-bezier(.2,1,.3,1) both}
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
function startCardShow(e) {
  if (mode === 'menu' || replay.on || replay.cam || !(e.p >= 0)) return;
  const pl = view.players[e.p], red = e.color === 'red';
  replay.cam = 'card'; replay.cardP = e.p; replay.t2 = 0; replay.camInit = false; replay.shot = 0; replay.red = red; replay.hit = false; replay.shake = 0; replay.protK = 0; replay.dejected = false;
  replay.cardTitle = e.second ? 'SENT OFF' : red ? 'RED CARD' : 'YELLOW CARD';
  replay.cardCol = red ? '#ff1a1a' : '#ffd400';
  gfx.lt.style.setProperty('--tc', red ? '#e00000' : '#ffd400');
  gfx.lt.classList.add('cardv'); gfx.lt.classList.toggle('red', red);
  gfx.lt.querySelector('.k').textContent = e.second ? 'SECOND YELLOW · SENT OFF' : red ? 'RED CARD' : 'YELLOW CARD';
  gfx.lt.querySelector('.num').textContent = pl.num || '';
  gfx.lt.querySelector('.n').textContent = (pl.name || '').toUpperCase();
  gfx.lt.querySelector('.s').textContent = `${fmtClock(view.m.clock)}  ·  ${pl.team === 0 ? 'FC SEOUL' : 'RIVERSIDE'}${red ? '  ·  퇴장' : '  ·  경고'}`;
  cutFade(); gfx.box(true);
}
const _rh = new THREE.Vector3(), _fh = new THREE.Vector3();
function cardCam(dt) {
  replay.t2 += dt;
  const T = replay.t2;
  if (T > 4.7) { gfx.doWipe(); replay.cam = 'wipe'; cardFx.off(); setTimeout(endGoalShow, 330); return; }
  const rs = smooth.ref, os = smooth.players[replay.cardP] || rs, och = chars[replay.cardP];
  // 카드가 올라가는 순간 = 임팩트
  if (!replay.hit && T > 0.35) { replay.hit = true; replay.shake = 1; cardFx.hit(replay.cardCol, replay.cardTitle, (view.players[replay.cardP].name || '').toUpperCase()); audio.stinger(replay.red); }
  refCh.root.updateMatrixWorld(true);
  if (refCh.bones && refCh.bones.Head) refCh.bones.Head.getWorldPosition(_rh); else _rh.set(rs.x, 1.68, rs.z);
  let dx = os.x - rs.x, dz = os.z - rs.z; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
  const px = -dz, pz = dx;
  const shot = T < 1.9 ? 0 : T < 3.3 ? 1 : 2;
  if (shot !== replay.shot) { replay.shot = shot; replay.camInit = false; gfx.doWipe(); if (shot === 1) gfx.lt.classList.add('on'); if (shot === 2) replay.dejected = replay.red; }
  let fov, roll = 0;
  if (shot === 0) {
    // 돌리 줌: 카메라는 뒤로 빠지고 줌은 당김 → 심판 크기는 그대로, 뒤 관중석이 확 빨려 들어옴
    const k = Math.min(1, T / 1.9), e = k * k * (3 - 2 * k), back = 2.4 + e * 4.2;
    _bc.set(os.x + dx * back + px * (0.9 + e * 0.5), 1.55, os.z + dz * back + pz * (0.9 + e * 0.5));
    _bl.set(_rh.x, _rh.y + 0.12, _rh.z);
    const dist = Math.hypot(_bc.x - _rh.x, _bc.z - _rh.z); fov = Math.max(8, Math.min(40, 2 * Math.atan(1.15 / Math.max(1, dist)) * 57.3));
  } else if (shot === 1) {
    // 심판 발밑 로우앵글, 주위를 돌며 하늘 배경에 카드
    const u = T - 1.9, ang = Math.atan2(dx, dz) + 0.7 - u * 0.55, R = 4.2 - u * 0.5;
    _bc.set(rs.x + Math.sin(ang) * R, 0.7, rs.z + Math.cos(ang) * R);
    _bl.set(_rh.x, _rh.y - 0.3, _rh.z); fov = 30; roll = -0.05;
  } else {
    // 받는 선수 얼굴 클로즈업, 기울어진 앵글(더치)로 천천히 밀고 들어감
    const u = T - 3.3;
    if (och) { och.root.updateMatrixWorld(true); och.bones.Head.getWorldPosition(_fh); _fh.y += 0.04; } else _fh.set(os.x, 1.65, os.z);
    const fy = (och ? och.root.rotation.y : 0) + 0.45, R = 2.3 - u * 0.35;
    _bc.set(_fh.x + Math.sin(fy) * R, _fh.y + (replay.dejected ? -0.15 : 0.02), _fh.z + Math.cos(fy) * R);
    _bl.set(_fh.x, _fh.y - 0.1, _fh.z); fov = 26; roll = 0.16;
  }
  if (!replay.camInit) { camera.position.copy(_bc); replay.look = _bl.clone(); replay.camInit = true; }
  camera.position.lerp(_bc, 1 - Math.exp(-dt * 7)); replay.look.lerp(_bl, 1 - Math.exp(-dt * (shot === 2 ? 4 : 9)));
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
  camera.lookAt(replay.look);
  if (roll) camera.rotateZ(roll);
  // 임팩트 흔들림 (핸드헬드 느낌, 빠르게 잦아듦)
  if (replay.shake > 0.01) { const a = replay.shake * replay.shake * 0.035, tt = T * 47; camera.rotateX(Math.sin(tt) * a); camera.rotateY(Math.sin(tt * 1.31 + 1) * a); camera.rotateZ(Math.sin(tt * 0.77 + 2) * a * 0.6); replay.shake *= Math.exp(-dt * 4.5); }
  replay.protK += ((replay.dejected ? 0 : 1) - replay.protK) * (1 - Math.exp(-dt * 6));
}
function endGoalShow() {
  replay.on = false; replay.paused = false; replay.cam = null; camInit = false;
  gfx.replayOn(false); cardFx.off(); gfx.lt.classList.remove('on', 'cardv', 'red'); gfx.lt.querySelector('.k').textContent = 'GOAL'; gfx.box(false);
  if (camera.fov !== 70) { camera.fov = 70; camera.updateProjectionMatrix(); }
}
window.addEventListener('keydown', (e) => { if ((replay.on || replay.cam) && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) { gfx.doWipe(); setTimeout(endGoalShow, 300); } });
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
  replay.left = Math.min(F[F.length - 1].t, t0 + (replay.endAt ?? 1e9)) - T; // 골 들어가고 1.9초 뒤까지만 (그물에 공이 가만히 있는 장면 생략)
  replay.toGoal = (replay.tg ?? 0) - replay.t;
}
const _thp = new THREE.Vector3(), _ls = new THREE.Vector3(), _rs = new THREE.Vector3(), _hp = new THREE.Vector3(), _bc = new THREE.Vector3(), _bl = new THREE.Vector3();
function broadcastCam(dt) {
  replay.t2 = (replay.t2 || 0) + dt;
  if (replay.cam === 'face') {
    // ① 득점자 얼굴: 정면 1.7 m, 망원(27°), 천천히 돌며 따라감
    replay.t2 = replay.t2;
    const ch = replay.scorer >= 0 ? chars[replay.scorer] : null;
    if (!ch || (performance.now() - replay.start) / 1000 > 3.4) {
      if (replay.frames && replay.frames.length > 4 && replay.frames[replay.frames.length - 1].t - replay.frames[0].t > 1.2) { gfx.doWipe('REPLAY', replay.tcol); replay.cam = 'wipe'; replay.t2 = 0; setTimeout(() => { replay.on = true; replay.paused = mode === 'solo' && !hosting; replay.cam = 'wide'; replay.total = 0; replay.tdx = undefined; replay.tdz = undefined; replay.px = undefined; replay.pz = undefined; { const F = replay.frames, gk = F.findIndex(f => Math.abs(f.b.x) > PITCH.HL + 0.2 && Math.abs(f.b.z) < PITCH.GOAL_HW + 0.3); replay.tg = gk > 0 ? F[gk].t - F[0].t : F[F.length - 1].t - F[0].t - 1.5; replay.endAt = replay.tg + 1.9; } planReplay(); replay.t2 = 0; replay.slow = false; replay.camInit = false; gfx.lt.classList.remove('on'); gfx.replayOn(true, view.m); }, 330); }
      else endGoalShow();
      return true;
    }
    ch.root.updateMatrixWorld(true); ch.bones.Head.getWorldPosition(_hp);
    _hp.y += 0.06; // 머리 뼈(목 위) → 얼굴 중심
    // 몸이 실제로 보는 방향 = 위 × (오른어깨 - 왼어깨) → 항상 얼굴 정면에서 찍음
    ch.bones.LeftShoulder.getWorldPosition(_ls); ch.bones.RightShoulder.getWorldPosition(_rs);
    let fx = _rs.z - _ls.z, fz = -(_rs.x - _ls.x); const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    if (ch.model.scale.x < 0) { fx = -fx; fz = -fz; }
    const yaw = Math.atan2(fx, fz) + Math.sin(replay.t2 * 0.5) * 0.3;
    _bc.set(_hp.x + Math.sin(yaw) * 2.4, _hp.y - 0.04, _hp.z + Math.cos(yaw) * 2.4);
    if (!replay.camInit) { camera.position.copy(_bc); _bl.copy(_hp); replay.camInit = true; }
    camera.position.lerp(_bc, 1 - Math.exp(-dt * 5)); _bl.lerp(_hp, 1 - Math.exp(-dt * 10));
    if (camera.fov !== 22) { camera.fov = 22; camera.updateProjectionMatrix(); }
    camera.lookAt(_bl.x, _bl.y - 0.22, _bl.z); // 얼굴은 화면 위 1/3, 아래에 자막 자리
    return true;
  }
  if (replay.cam === 'card') { cardCam(dt); return true; }
  if (replay.cam === 'wipe') return true; // 화면 전환(와이프) 중엔 카메라 그대로
  if (!replay.on) return false;
  const b = smooth.ball;
  // 리플레이 = 중계 3앵글 + 되감기 (앵글마다 같은 장면을 다시 보여줌, 바뀔 때 와이프)
  //  ① MAIN CAM: 본부석 높은 곳에서 빌드업부터 골까지 정상 속도
  //  ② 슈터 뒤 낮은 앵글: 슛 0.8초 전으로 되감아, 차는 순간 초슬로(0.2배) → 공이 날아가며 점점 빨라짐 (스피드 램프)
  //  ③ NET CAM: 골망 뒤 낮은 곳, 공이 그물에 꽂히는 순간 슬로 + 천천히 다가감
  const seg = replay.segs && replay.segs[replay.seg];
  if (!seg) { if (!replay.ending) { replay.ending = true; gfx.doWipe(); setTimeout(endGoalShow, 330); } return true; }
  if (replay.cutAt) { // 와이프가 화면을 덮는 순간(0.3초 뒤)에 앵글 전환 → 카메라 점프가 안 보임
    if (performance.now() < replay.cutAt) { replay.rate = 0.15; return true; }
    replay.cutAt = 0; replay.seg++; const nx = replay.segs[replay.seg]; if (nx) { replay.t = nx.from; replay.camInit = false; replay.segT = 0; replay.px = undefined; } return true;
  }
  if (replay.t >= seg.to || replay.left < 0.02) { if (replay.seg + 1 < replay.segs.length) { gfx.doWipe('REPLAY', replay.tcol); replay.cutAt = performance.now() + 300; } else replay.seg++; return true; }
  replay.segT = (replay.segT || 0) + dt;
  const cam = seg.cam, ts = replay.ts, tg = replay.tg;
  if (cam === 'shooter') { const u = Math.abs(replay.t - ts); replay.rate = 0.2 + 0.55 * Math.min(1, Math.max(0, (u - 0.12) / 0.6)) ** 2; } // 차는 순간 가장 느림
  else replay.rate = seg.rate;
  { const rc = $('rpCam'), lab = { wide: 'MAIN CAM', shooter: 'SUPER SLOW', net: 'NET CAM' }[cam] || ''; if (rc && rc.textContent !== lab) rc.textContent = lab;
    const bar = $('rpBar'); if (bar) { if (bar.children.length !== replay.segs.length) bar.innerHTML = replay.segs.map(() => '<s></s>').join('');
      [...bar.children].forEach((e, k) => e.style.setProperty('--p', k < replay.seg ? 1 : k > replay.seg ? 0 : Math.max(0, Math.min(1, (replay.t - seg.from) / Math.max(0.1, seg.to - seg.from))).toFixed(3))); }
    const sp = $('rpSpd'), r = replay.rate ?? 1, txt = r > 0.97 ? '' : r.toFixed(2) + 'x'; if (sp && sp.textContent !== txt) sp.textContent = txt; }
  let kp = 3, kl = 6, fov = 40, shake = 0;
  const side = replay.side, sh = replay.shotPos;
  if (cam === 'wide') {
    // 공보다 살짝 앞을 보는 높은 중계 카메라 (망원 대신 적당한 화각 → 선수들 움직임이 같이 보임)
    const vx = replay.px !== undefined && dt > 0 ? (b.x - replay.px) / Math.max(1e-3, dt * (replay.rate || 1)) : 0;
    replay.lead = (replay.lead || 0) + (Math.max(-7, Math.min(7, vx * 0.45)) - (replay.lead || 0)) * (1 - Math.exp(-dt * 2));
    const fx = Math.max(-PITCH.HL + 8, Math.min(PITCH.HL - 8, b.x + replay.lead));
    _bc.set(fx * 0.92, 17, -PITCH.HW - 16); _bl.set(b.x + replay.lead * 0.6, 0.4, b.z * 0.85);
    fov = 21; kp = 2.6; kl = 4;
  } else if (cam === 'shooter') {
    // 슛한 자리 뒤 4.6 m · 높이 1.25 m, 골문 쪽을 봄. 천천히 앞으로 밀고 들어감(돌리 인) + 손으로 든 듯한 미세 흔들림
    const gx = side * PITCH.HL, dx = gx - sh.x, dz = (sh.z * 0.15) - sh.z, dl = Math.hypot(dx, dz) || 1, ux = dx / dl, uz = dz / dl;
    const push = Math.min(1.6, replay.segT * 0.45), back = 6.4 - push;
    _bc.set(sh.x - ux * back - uz * 1.7, 1.35, sh.z - uz * back + ux * 1.7);
    const k = Math.min(1, Math.max(0, (replay.t - ts) / Math.max(0.3, tg - ts))); // 차기 전엔 슈터, 차고 나면 공 → 골문 쪽으로 시선 이동
    _bl.set(sh.x + ux * 1.5 + (b.x - sh.x - ux * 1.5) * k, 0.9 + (Math.max(0.5, b.y) - 0.9) * k, sh.z + uz * 1.5 + (b.z - sh.z - uz * 1.5) * k);
    fov = 38 - push * 3; kp = 6; kl = 5; shake = 1;
  } else {
    // 골대 뒤, 공이 들어오는 쪽 대각선 낮은 곳. 그물 너머로 공·슈터가 다 보임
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
// 리플레이 구성: 골 들어간 순간(tg)과 슛한 순간(ts)을 기록에서 찾아 앵글별 구간을 정함
function planReplay() {
  const F = replay.frames, t0 = F[0].t, endT = F[F.length - 1].t - t0;
  const gk = F.findIndex(f => Math.abs(f.b.x) > PITCH.HL + 0.2 && Math.abs(f.b.z) < PITCH.GOAL_HW + 0.3);
  const tg = gk > 0 ? F[gk].t - t0 : endT - 1.5, gi = gk > 0 ? gk : F.length - 1;
  let si = -1; const sc = replay.scorer;
  for (let k = gi; k > 0 && F[gi].t - F[k].t < 4; k--) { // 득점자가 마지막으로 찬 프레임 (kickT 가 0 근처로 리셋)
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

function updateCamera(dt) {
  if (replay.cam && broadcastCam(dt)) return;
  if (window.__camOverride) { const o = window.__camOverride; camera.position.set(o[0], o[1], o[2]); camera.lookAt(o[3], o[4], o[5]); return; }
  const me2 = myIdx >= 0 && mode !== 'menu' ? chars[myIdx] : null;
  if (me2 && !view.players[myIdx].gone) {
    const s = smooth.players[myIdx];
    if (thirdPerson) {
      // 어깨 너머 3인칭: 선수 오른쪽 뒤, 시선 방향으로 공전. 선수를 딱 붙어 따라감 (지연 없음)
      const pl3 = view.players[myIdx], msp3 = mode === 'online' && me ? Math.hypot(me.vx, me.vz) : Math.hypot(pl3.vx, pl3.vz);
      camSpd += (Math.min(1, Math.max(0, (msp3 - 4) / 4.4)) - camSpd) * (1 - Math.exp(-dt * 3));
      // 전력질주하면 카메라가 살짝 뒤로 빠지고 시야가 넓어짐 → 속도감
      const fovT = 70 + camSpd * 7; if (Math.abs(camera.fov - fovT) > 0.05) { camera.fov += (fovT - camera.fov) * (1 - Math.exp(-dt * 4)); camera.updateProjectionMatrix(); }
      const msp = view.m.sp, myThrow = view.m.phase === 'setpiece' && msp && msp.type === 'throw' && msp.taker === myIdx; // 내 스로인: 터치라인 밖이라 카메라가 뒤로 못 빠짐 → 높이 올리고 옆으로 비켜서 머리·공이 화면을 안 가리게
      const back = myThrow ? 2.9 : 3.8 + camSpd * 0.6, side = myThrow ? 1.0 : 0.55, cp = Math.cos(input.pitch), sy = Math.sin(input.yaw), cy = Math.cos(input.yaw);
      let tx = s.x - sy * back * cp - cy * side, tz = s.z - cy * back * cp + sy * side;
      let ty = Math.max(myThrow ? 2.8 : 0.45, 1.75 - Math.sin(input.pitch) * back);
      // 카메라 충돌: 광고판(경기장 끝 +3 m) 밖·관중석 안으로 빠지지 않게, 골대 안/뒤로 들어가면 앞으로 당김
      { const LX = PITCH.HL + 2.5, LZ = PITCH.HW + (myThrow ? 3.0 : 2.5);
        let cx = tx, cz = tz, cyy = ty; const ox = s.x, oz = s.z;
        let t = 1; if (Math.abs(cx) > LX) t = Math.min(t, (Math.sign(cx) * LX - ox) / (cx - ox || 1e-6)); if (Math.abs(cz) > LZ) t = Math.min(t, (Math.sign(cz) * LZ - oz) / (cz - oz || 1e-6));
        t = Math.max(0.15, Math.min(1, t)); cx = ox + (cx - ox) * t; cz = oz + (cz - oz) * t; if (!myThrow) cyy = 1.75 + (cyy - 1.75) * t;
        if (Math.abs(cx) > PITCH.HL - 0.3 && Math.abs(cz) < 4.0 && cyy < 2.7) cx = Math.sign(cx) * (PITCH.HL - 0.3); // 골대 그물 안
        tx = cx; tz = cz; ty = cyy; }
      if (!camInit) camera.position.set(tx, ty, tz);
      else { const k = 1 - Math.exp(-dt * 25); camera.position.x += (tx - camera.position.x) * k; camera.position.y += (ty - camera.position.y) * k; camera.position.z += (tz - camera.position.z) * k; }
    } else {
      // 서 있을 때: 선수 위치 + 눈높이 고정 (흔들림 최소, 조작감 우선). 넘어지거나 슬라이딩/다이빙 때만 실제 머리 뼈를 따라감
      if (camera.fov !== 70) { camera.fov = 70; camera.updateProjectionMatrix(); }
      const pl = view.players[myIdx], lying = pl.downT > 0 || pl.dive > 0;
      const spd = mode === 'online' && me ? Math.hypot(me.vx, me.vz) : Math.hypot(pl.vx, pl.vz);
      bobPhase += spd * dt * 1.5;
      const bob = Math.min(1, spd / 8) * 0.018;
      const fwd = 0.12;
      if (lying) {
        me2.root.updateMatrixWorld(true); me2.bones.Head.getWorldPosition(headPos);
        headPos.x -= me2.root.position.x; headPos.z -= me2.root.position.z;
      } else headPos.set(0, 1.64 + Math.abs(Math.sin(bobPhase)) * bob, 0);
      const k = camInit ? 1 - Math.exp(-dt * (lying ? 10 : 30)) : 1;
      headRel.lerp(headPos, k);
      camTarget.set(s.x + headRel.x + Math.sin(input.yaw) * fwd, headRel.y + (lying ? 0.07 : 0), s.z + headRel.z + Math.cos(input.yaw) * fwd);
      camera.position.copy(camTarget);
      fpCam.value.copy(camera.position);
    }
    camInit = true;
    camera.rotation.set(input.pitch, input.yaw + Math.PI, 0);
    const kick = view.players[myIdx].kickT < 0.15 ? (0.15 - view.players[myIdx].kickT) * 0.08 : 0;
    camera.rotation.x += kick;
  } else {
    // 관전 / 메뉴: 스탠드에서 중계 카메라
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

// 훈련장 HUD: 위쪽 가운데 기록판 (골 · 슈팅 · 성공률 · 선방)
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
  for (let k = 0; k < 2; k++) { const el = $('s' + k), v = String(m.score[k]); if (el.textContent !== v) { el.textContent = v; el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); } } // 득점하면 숫자 번쩍
  $('clk').textContent = fmtClock(m.clock);
  $('half').textContent = m.phase === 'fulltime' ? '종료' : m.phase === 'halftime' ? 'HT' : m.half === 1 ? '전반' : '후반';
  if (m.phase !== lastPhase || m.msg !== lastMsg) {
    if ((m.phase === 'setpiece' || m.phase === 'kickoff') && m.msg) showMsg(m.msg, '', 1.6);
    if (m.phase === 'kickoff' && lastPhase !== 'kickoff' && lastPhase) showMsg(m.half === 2 && m.clock >= 2700 && m.clock < 2710 ? '후반전' : '킥오프', '', 1.4);
    lastPhase = m.phase; lastMsg = m.msg;
  }
  msgT -= dt; if (msgT <= 0) $('msg').style.opacity = 0;
  promptT -= dt; if (promptT <= 0) $('prompt').style.opacity = 0;
  const hudOn = mode !== 'menu';
  $('hud').style.display = hudOn ? 'block' : 'none';
  if (!hudOn) return;
  // 파워/스태미나
  const pw = $('power'); pw.style.opacity = charge ? 1 : 0; pw.classList.toggle('fin', !!charge && charge.type === 'finesse'); if (charge) pw.firstChild.style.width = (Math.min(1, 0.25 + charge.t / 0.9) * 100) + '%';
  const myP = myPlayer();
  const stam = mode === 'online' && me ? me.stamina : myP ? myP.stamina : 1;
  $('stam').firstChild.style.width = (stam * 100) + '%';
  // 상황 안내
  if (spAim()) { /* 조준 모드 안내는 위에서 표시 */ }
  else if (myP && (m.phase === 'setpiece' || m.phase === 'kickoff') && m.sp && m.sp.taker === myIdx) {
    const t = { throw: '스로인: 마우스로 방향 잡고 <kbd>좌클릭</kbd>/<kbd>우클릭</kbd>으로 던지기', corner: '코너킥: <kbd>F</kbd> 크로스 또는 <kbd>우클릭</kbd> 패스', goalkick: '골킥', freekick: '프리킥: <kbd>좌클릭</kbd> 슛 · <kbd>Z</kbd> 감아차기 / <kbd>우클릭</kbd> 패스', penalty: '페널티킥: 구석을 보고 <kbd>좌클릭</kbd>', kickoff: soloKind === '1v1' && mode === 'solo' ? '킥오프: 휘슬이 울리면 바로 몰고 나가세요' : '킥오프: 뒤로 <kbd>우클릭</kbd> 패스' }[m.sp.type];
    if (t) showPrompt(t, 0.3);
  } else if (myP && view.ball.ctrl === myIdx && m.phase === 'play') {
    showPrompt('공 잡음 · <kbd>좌클릭</kbd> 슛 · <kbd>우클릭</kbd> 패스 · <kbd>F</kbd> 로빙', 0.15);
  } else if (myP && myP.off) showPrompt('퇴장당했어요. 다른 선수로 교체됩니다', 0.3);
  // 이름표 + 공 방향 화살표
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
  if ((frameNo & 1) === 0) drawMini(); // 미니맵은 30번/초면 충분
  if (mode === 'online') $('online').innerHTML = (netConnected ? '온라인 · ' : '연결 중… · ') + onlineList.map(o => `<span style="color:${o.team === 0 ? '#ff6b7d' : '#fff'}">${o.name}</span>`).join(', ');
  else $('online').textContent = '';
}

// 성능 기록: 실제 FPS를 서버 로그로 보냄 (렉 원인 파악용)
setInterval(() => {
  if (mode === 'menu') return;
  const info = renderer.info.render;
  const body = { fps: $('fps').textContent, mode, q: settings.quality, gpu: gpuName, calls: info.calls, tris: info.triangles, shadows: renderer.shadowMap.enabled, bloom: !!composer, w: innerWidth, h: innerHeight, dpr: devicePixelRatio, mem: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1 };
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) fetch('api/perf', { method: 'POST', body: JSON.stringify(body) }).catch(() => {});
}, 4000);
// 셰이더 미리 컴파일: 경기 중 처음 보는 효과(골 연출, 슬라이딩 흙 등)가 나올 때 멈칫하는 것 방지
try { const vis = []; scene.traverse(o => { if (o.isMesh && !o.visible) { vis.push(o); o.visible = true; } }); await renderer.compileAsync(scene, camera); for (const o of vis) o.visible = false; } catch (e) { console.warn('precompile', e); }
requestAnimationFrame(frame);
// ───────── 정밀 성능 측정 (개발용): public/bench.json 의 id 가 바뀌면 한 번 실행 → 결과를 서버 로그로 ─────────
// 실제 경기 화면(솔로)에서 4K 울트라 설정을 하나씩 바꿔가며 프레임 시간(ms)을 잼. GPU 타이머가 있으면 GPU 시간도.
(async () => {
  let cfg = null; try { cfg = await fetch('bench.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null); } catch {}
  if (!cfg || !cfg.id) return;
  try { if (localStorage.getItem('bench4k') === cfg.id) return; } catch {}
  await new Promise(r => setTimeout(r, 2500));
  window.__noAuto = true; settings.quality = 'ultra'; q = QUALITY.ultra; applyQuality(); startLocalTest(); input.yaw = Math.PI / 2;
  const gl = renderer.getContext(), tq = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const out = { id: cfg.id, gpu: gpuName, css: [innerWidth, innerHeight], dpr: devicePixelRatio, outPR, timer: !!tq, steps: {} };
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  // 정확한 측정: 매 프레임 렌더 직후 1픽셀을 읽어 GPU 가 그 프레임을 '다 그릴 때까지' 기다림 → (렌더 호출~완료) = 실제 GPU 시간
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
// 셰이더 미리 굽기: 처음 보이는 순간(LOD 바뀜·골 연출 등) 셰이더를 만들면서 생기는 순간 멈춤 방지
function prewarmShaders() {
  try {
    const hid = []; scene.traverse(o => { if ((o.isMesh || o.isPoints || o.isLine) && !o.visible) { hid.push(o); o.visible = true; } });
    renderer.compile(scene, camera);
    if (chars[0]) { setFirstPerson(chars[0], true); renderer.compile(scene, camera); setFirstPerson(chars[0], false); } // 1인칭 몸 셰이더도 미리
    hid.forEach(o => { o.visible = false; });
  } catch (e) { console.warn('prewarm', e); }
}
prewarmShaders();
window.DONE = true;
{ // 초대 링크(?room=방ID)로 들어오면 바로 그 방에 참가
  const rid = new URLSearchParams(location.search).get('room');
  if (rid) setTimeout(async () => { try { history.replaceState(null, '', location.pathname); const N = await getNet(); await N.joinRoom(rid, myEntry()); enterWait(); } catch (e) { hub && hub.toast('초대받은 방에 들어가지 못했어요 (방이 닫혔을 수 있어요)', 'bad'); } }, 1500);
}
setTimeout(() => { if (menuEl.style.display === 'none' || inMatch()) hideLoad(); }, 2500); // 로비가 아닌 곳으로 바로 간 경우 대비
setTimeout(hideLoad, 8000); // 그래도 안 걷히면 DONE 후 8초
}

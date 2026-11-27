import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

// Mixamo 'Shannon' 축구선수 모델 + 실제 모션캡처 애니메이션 (Soccer Game Pack)
// 원래 유니폼이 흰색이라 셔츠/바지/양말 메쉬에 팀 색을 곱해서 입힘
const KITS = {
  home: { shirt: 0xd0182c, shorts: 0xffffff, socks: 0xd0182c, shoes: null, num: '#ffffff' },
  away: { shirt: 0xffffff, shorts: 0x1b2a55, socks: 0xffffff, shoes: null, num: '#1b2a55' },
  gk0: { shirt: 0x1fd46a, shorts: 0x161616, socks: 0x1fd46a, shoes: null, num: '#111111' },
  gk1: { shirt: 0xff8a10, shorts: 0x202020, socks: 0xff8a10, shoes: null, num: '#111111' },
  ref: { shirt: 0x161616, shorts: 0x161616, socks: 0x161616, shoes: null, num: '#d4ff00' },
};
export const TEAM_COLORS = ['#d0182c', '#ffffff'];

let base = null, clips = null, info = {}, backRect = null;
const strip = (n) => n.replace(/^mixamorig\d*:?/, '');

export async function loadCharacterAssets(onProgress) {
  const loader = new GLTFLoader();
  const gltf = await new Promise((res, rej) => loader.load('assets/player.glb', res, onProgress, rej));
  try { partMap = await new THREE.TextureLoader().loadAsync('assets/player_parts.png'); partMap.flipY = false; partMap.colorSpace = THREE.NoColorSpace; partMap.anisotropy = 4; } catch (e) { partMap = null; }
  base = gltf.scene;
  base.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
  clips = {};
  for (const c of gltf.animations) clips[c.name] = c;
  // 걷기 동작 만들기: 조깅 동작을 '서 있는 자세' 쪽으로 절반 섞고 박자를 늦춤 → 다리를 덜 들고 팔은 내려 흔드는 걷기
  if (clips.jog && clips.idle) clips.walk = derivedClip('walk', clips.jog, clips.idle, 0.6, 1.45);
  if (clips.jogBack && clips.idle) clips.walkBack = derivedClip('walkBack', clips.jogBack, clips.idle, 0.62, 1.4);
  if (clips.strafeL && clips.idle) clips.walkL = derivedClip('walkL', clips.strafeL, clips.idle, 0.65, 1.35);
  if (clips.strafeR && clips.idle) clips.walkR = derivedClip('walkR', clips.strafeR, clips.idle, 0.65, 1.35);
  // 골키퍼 옆걸음은 클립이 한쪽(왼쪽)뿐 → 시간을 거꾸로 돌린 클립으로 오른쪽 옆걸음을 만듦
  // (예전엔 오른쪽으로 움직일 때도 왼쪽 옆걸음을 재생 → 발이 반대로 움직여 미끄러지는 것처럼 보였음)
  if (clips.gkSide) clips.gkSideR = reversedClip('gkSideR', clips.gkSide);
  // 진짜 걷기 동작 (Mixamo 걷기를 이 선수 뼈대에 맞게 옮겨 온 것: assets/anim_extra.json) → 심판·골키퍼·천천히 걷는 선수가 조깅 흉내 대신 실제로 걸음
  // 뒤로 걷기는 걷기를 거꾸로 재생. 고개 젓기(headShake)는 카드 받고 항의할 때
  try {
    const ex = await (await fetch('assets/anim_extra.json')).json();
    for (const j of ex) { const c = THREE.AnimationClip.parse(j); if (c.name === 'walk') { clips.walk = c; clips.walkBack = reversedClip('walkBack', c); } else clips[c.name] = c; }
  } catch (e) { console.warn('추가 동작을 못 불러옴 (기존 걷기 사용)', e); }
  base.traverse(o => {
    if (o.isMesh && o.geometry.getAttribute('color')) { o.geometry.setAttribute('aPart', o.geometry.getAttribute('color')); o.geometry.deleteAttribute('color'); }
    if (o.isMesh && o.name === 'Ch38_Body') { o.geometry.computeBoundingBox(); backRect = o.geometry.boundingBox.clone(); }
  });
  analyseClips(gltf);
  // 가져온 걷기는 제자리 걷기(루트모션 없음) → 보폭으로 잰 실제 속도를 넣어 줌 (발이 땅에서 미끄러지지 않게 걸음 박자를 맞추는 데 씀)
  if (info.walk && info.walk.speed < 0.2) info.walk = Object.assign({}, info.walk, { speed: 0.95, fwd: 1, side: 0 });
  if (info.walkBack && info.walkBack.speed < 0.2) info.walkBack = Object.assign({}, info.walkBack, { speed: 0.85, fwd: -1, side: 0 });
}

function reversedClip(name, src) {
  const tracks = src.tracks.map(t => {
    const n = t.times.length, sz = t.getValueSize(), times = new Float32Array(n), values = new Float32Array(t.values.length);
    for (let i = 0; i < n; i++) { const j = n - 1 - i; times[i] = src.duration - t.times[j]; for (let k = 0; k < sz; k++) values[i * sz + k] = t.values[j * sz + k]; }
    return new t.constructor(t.name, times, values);
  });
  return new THREE.AnimationClip(name, src.duration, tracks);
}

// 원본 클립(src)의 각 뼈 회전을 기준 자세(pose 클립의 첫 프레임) 쪽으로 (1-k) 만큼 당겨 새 동작 생성
// k = 원래 동작을 얼마나 남길지 (0.42 → 다리 흔들림 42%), slow = 박자 늘림 배수
function derivedClip(name, src, pose, k, slow) {
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  const tracks = src.tracks.map(t => {
    const pt = pose.tracks.find(x => x.name === t.name);
    const times = Float32Array.from(t.times, v => v * slow), vals = Float32Array.from(t.values);
    if (t.name.endsWith('.quaternion')) {
      if (pt) qb.fromArray(pt.values, 0); else qb.identity();
      for (let i = 0; i < vals.length; i += 4) { qa.fromArray(vals, i); qa.slerp(qb, 1 - k); qa.toArray(vals, i); } // 원래 → 기준자세 쪽으로
      return new THREE.QuaternionKeyframeTrack(t.name, times, vals);
    }
    if (t.name.endsWith('.position') && pt) {
      const p0 = pt.values;
      // 높이(골반 위아래 출렁임)는 기준 자세 쪽으로, 수평 이동(루트모션)은 걸음 길이에 맞게 비율대로
      for (let i = 0; i < vals.length; i += 3) { vals[i] = vals[i] * k; vals[i + 1] = vals[i + 1] * k; vals[i + 2] = p0[2] + (vals[i + 2] - p0[2]) * k * 0.35; } // 걷기는 골반이 거의 안 튐 (조깅처럼 통통 튀지 않게) // 로컬 z 가 높이(부모가 90° 돌아 있음)
      return new THREE.VectorKeyframeTrack(t.name, times, vals);
    }
    return t.clone();
  });
  return new THREE.AnimationClip(name, src.duration * slow, tracks);
}

// 클립 분석: 루트모션 속도, 킥 임팩트 시점, 슬라이딩 시작 시점 → 그 뒤 루트모션 제거
function analyseClips(gltf) {
  const tmp = SkeletonUtils.clone(base);
  const bones = {}; tmp.traverse(o => { if (o.isBone) bones[strip(o.name)] = o; });
  const hips = bones.Hips;
  const hipTrackName = hips.name + '.position';
  // 골반 이동값은 부모(Armature) 좌표계 기준 — 이 모델은 부모가 90° 돌아 있어서 '위'가 로컬 z 축.
  // 그래서 반드시 월드 좌표로 바꿔서 수평(x,z)/높이(y) 를 나눠야 함 (예전엔 높이를 지우고 앞으로 가는 이동을 남겨서 → 공중부양 + 뒤로 롤백)
  tmp.updateMatrixWorld(true);
  const PW = hips.parent.matrixWorld.clone(), PWi = PW.clone().invert();
  const rest = hips.position.clone(); // 기본 자세의 골반 위치 (로컬)
  const restW = rest.clone().applyMatrix4(PW);
  const _v = new THREE.Vector3();
  const mixer = new THREE.AnimationMixer(tmp);
  const wp = new THREE.Vector3(), prev = {};
  for (const [name, clip] of Object.entries(clips)) {
    const tr = clip.tracks.find(t => t.name === hipTrackName);
    const i = { dur: clip.duration, speed: 0, contact: 0, low: 0, side: 0 };
    if (tr) {
      const v = tr.values, n = v.length / 3;
      const a0 = _v.fromArray(v, 0).applyMatrix4(PW).clone(), a1 = _v.fromArray(v, (n - 1) * 3).applyMatrix4(PW).clone();
      const dx = a1.x - a0.x, dz = a1.z - a0.z;
      i.speed = Math.hypot(dx, dz) / clip.duration; i.side = dx; i.fwd = dz;
    }
    // 프레임별로 발/머리/손 속도 측정
    const act = mixer.clipAction(clip); act.play();
    let best = 0, bestT = 0, lowT = -1; const parts = /header/i.test(name) ? ['Head'] : /throw/i.test(name) ? ['RightHand', 'LeftHand'] : ['RightFoot', 'LeftFoot'];
    let standY = null, lfMin = 1e9, lfT = 0;
    for (let t = 0; t <= clip.duration; t += 1 / 30) {
      mixer.setTime(t); tmp.updateMatrixWorld(true);
      hips.getWorldPosition(wp); if (standY === null) standY = wp.y; if (lowT < 0 && wp.y < standY * 0.62) lowT = t;
      bones.LeftFoot.getWorldPosition(wp); if (wp.y < lfMin) { lfMin = wp.y; lfT = t; }
      for (const p of parts) {
        bones[p].getWorldPosition(wp);
        if (prev[p]) { const s = wp.distanceTo(prev[p]) * 30; if (s > best && t > 0.1) { best = s; bestT = t; } }
        prev[p] = (prev[p] || new THREE.Vector3()).copy(wp);
      }
    }
    for (const p in prev) delete prev[p];
    act.stop(); mixer.uncacheAction(clip);
    i.contact = bestT; i.low = Math.max(0, lowT); i.footPhase = lfT / clip.duration;
    info[name] = i;
    // 루트모션 제거 (수평 이동만 없앰, 높이는 유지) — 이동은 게임 물리가 담당
    // 모든 동작의 골반을 기본 자세 위치(=게임 속 선수 위치) 바로 위에 고정 → 몸이 실제 위치에서 밀려나 있는 '유체이탈' 없음
    if (tr) { const v = tr.values; for (let k = 0; k < v.length; k += 3) { _v.fromArray(v, k).applyMatrix4(PW); _v.x = restW.x; _v.z = restW.z; _v.applyMatrix4(PWi); _v.toArray(v, k); } }
  }
}

function numberTexture(num, color, name) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 140; const g = c.getContext('2d');
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 74px Arial, sans-serif'; g.fillText(String(num), 64, 86);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

const frontCache = {};
function frontTexture(kitName) {
  if (frontCache[kitName]) return frontCache[kitName];
  const kit = KITS[kitName]; const c = document.createElement('canvas'); c.width = 256; c.height = 160; const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 160);
  // 왼쪽 가슴 엠블럼 (방패)
  g.save(); g.translate(196, 34); g.fillStyle = kitName === 'ref' ? '#d4ff00' : '#f5c400'; g.beginPath(); g.moveTo(-16, -18); g.lineTo(16, -18); g.lineTo(16, 4); g.quadraticCurveTo(16, 18, 0, 24); g.quadraticCurveTo(-16, 18, -16, 4); g.closePath(); g.fill();
  g.fillStyle = kit.num === '#ffffff' ? '#8a0010' : '#14213d'; g.beginPath(); g.moveTo(-11, -13); g.lineTo(11, -13); g.lineTo(11, 3); g.quadraticCurveTo(11, 13, 0, 18); g.quadraticCurveTo(-11, 13, -11, 3); g.closePath(); g.fill(); g.restore();
  // 오른쪽 가슴 브랜드 마크
  g.fillStyle = kit.num; g.beginPath(); g.moveTo(48, 40); g.quadraticCurveTo(64, 30, 82, 22); g.quadraticCurveTo(68, 36, 52, 46); g.closePath(); g.fill();
  // 가운데 스폰서
  if (kitName !== 'ref') { g.fillStyle = kit.num; g.font = 'bold 40px "Arial Black", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(kitName.startsWith('gk') ? 'AOAO' : kitName === 'home' ? 'AOAO' : 'NEXUS', 128, 108); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; frontCache[kitName] = t; return t;
}
let partMap = null;
// 새 선수 모델(한 장 텍스처, 원래 형광 연두 유니폼): 연두색 부분만 골라 팀 유니폼 색으로 바꿔 칠함 (주름 명암은 그대로)
function tripoMaterial(src, kitName) {
  const kit = KITS[kitName];
  const m = src.clone(); m.roughness = 0.7; m.metalness = 0; m.envMapIntensity = 0.55;
  const u = { uShirt: { value: new THREE.Color(kit.shirt) }, uShorts: { value: new THREE.Color(kit.shorts) }, uShade: { value: 1 }, uSpeed: { value: 0 }, uRect: { value: new THREE.Vector4(0, 1.0, 0.1, 0.33) } };
  m.userData.kitU = u;
  m.customProgramCacheKey = () => 'tripokit';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind; uniform vec3 uShirt; uniform vec3 uShorts; uniform float uShade; uniform vec4 uRect;')
      .replace('#include <map_fragment>', `#include <map_fragment>
  { vec3 c = diffuseColor.rgb;
    float lime = smoothstep(0.10, 0.22, c.g - c.b) * smoothstep(0.0, 0.06, c.g - c.r * 0.92) * smoothstep(0.08, 0.2, c.g);
    float lum = clamp(dot(c, vec3(0.2, 0.75, 0.05)) / 0.62, 0.0, 1.25);
    diffuseColor.rgb = mix(c, uShirt * (0.35 + 0.65 * lum) * 0.82, lime);
    diffuseColor.rgb *= uShade; }`);
  };
  return m;
}
function kitBodyMaterial(src, kitName, numTex, tone) {
  const kit = KITS[kitName];
  const m = src.clone(); m.roughness = 0.72; m.metalness = 0; m.vertexColors = false; m.envMapIntensity = 0.5; // 하늘 반사광은 약하게 → 햇빛 쪽/그늘 쪽 차이가 또렷
  // 유니폼 천 질감: 비스듬한 빛에서 은은하게 번지는 광택 (sheen)
  if (m.isMeshPhysicalMaterial) { m.sheen = 0.35; m.sheenRoughness = 0.6; m.sheenColor = new THREE.Color(0.3, 0.3, 0.3); }
  const bb = backRect, H = bb.max.y - bb.min.y, cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
  const u = {
    uShirt: { value: new THREE.Color(kit.shirt) }, uShorts: { value: new THREE.Color(kit.shorts) }, uSocks: { value: new THREE.Color(kit.socks) },
    uSkin: { value: new THREE.Color().setHSL([0.075, 0.07, 0.065, 0.06, 0.055][tone], [0.28, 0.33, 0.38, 0.42, 0.4][tone], [0.96, 0.86, 0.72, 0.55, 0.4][tone]) },
    uPartMap: { value: partMap }, uHasPart: { value: partMap ? 1 : 0 }, uShade: { value: 1 }, uNum: { value: numTex }, uRect: { value: new THREE.Vector4(cx, bb.min.y + H * 0.585, H * 0.095, H * 0.205) }, uCz: { value: cz }, uFront: { value: frontTexture(kitName) }, uH: { value: H }, uTime: kitTime, uSpeed: { value: 0 }, uPh: { value: Math.random() * 6.28 },
  };
  m.userData.kitU = u;
  m.customProgramCacheKey = () => 'kitbody' + (numTex ? 'n' : '');
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    // 부위 판정은 텍스처 픽셀 단위 마스크로 (정점 단위면 밑단·소매·무릎 경계가 지글지글 깨짐)
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'void main() {\n  vPart = vPartV;\n  #ifdef USE_MAP\n  if (uHasPart > 0.5) vPart = texture2D(uPartMap, vMapUv);\n  #endif');
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPart; varying vec4 vPartV; varying vec3 vBind; uniform float uTime; uniform float uSpeed; uniform float uH; uniform float uPh;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vPartV = aPart; vBind = position;
// 뛸 때 셔츠·반바지 천이 바람에 펄럭임 (속도에 비례, 아래쪽 자락일수록 많이)
float cloth = aPart.r + aPart.g * 0.9;
float sp01 = clamp(uSpeed / 8.0, 0.0, 1.0);
float fl = sin(uTime * (9.0 + 7.0 * sp01) + position.y / uH * 30.0 + position.x / uH * 11.0 + uPh) * 0.6 + sin(uTime * 23.0 + position.y / uH * 70.0 + uPh) * 0.4;
transformed += normalize(objectNormal) * uH * 0.0004 * cloth * (0.08 + sp01) * fl;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vPartV; vec4 vPart; uniform sampler2D uPartMap; uniform float uHasPart; varying vec3 vBind; uniform vec3 uShirt; uniform vec3 uShorts; uniform vec3 uSocks; uniform vec3 uSkin; uniform sampler2D uNum; uniform vec4 uRect; uniform float uCz; uniform float uShade; uniform sampler2D uFront; uniform float uH;')
      .replace('#include <map_fragment>', `#include <map_fragment>
  vec3 tint = mix(vec3(1.0), uShirt, vPart.r) * mix(vec3(1.0), uShorts, vPart.g) * mix(vec3(1.0), uSocks, vPart.b) * mix(vec3(1.0), uSkin, vPart.a);
  // 반바지: 원래 모델은 주머니 달린 회색 바지 텍스처 → 무늬를 지우고 유니폼 단색 원단으로 (주름 명암만 살짝 남김)
  // 유니폼 부위는 원본 텍스처의 색을 빼고 명암(주름·봉제선)만 남겨서 팀 색으로 칠함 (빨간 양말·흰 셔츠 원본 → 어느 팀 색이든)
  { float kw = clamp(vPart.r + vPart.g + vPart.b, 0.0, 1.0);
    // 명암(주름·그늘)은 살리고 색만 뺌. 실제 원단 반사율(흰 셔츠 ≈ 0.6)에 맞춰 밝기를 낮춤 → 형광처럼 떠 보이지 않게
    float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), sh = max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b);
    float g0 = mix(lum / 0.77, sh / 0.68, vPart.b); // 흰 원단 기준 / 양말은 원래 빨간 원단 기준으로 정규화
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(clamp(pow(g0, 1.5), 0.0, 1.05) * 0.72), kw); }
  diffuseColor.rgb *= tint * uShade;
  // 원단 짜임 (아주 미세하게) — 유니폼 부분만
  float kitW = clamp(vPart.r + vPart.g + vPart.b, 0.0, 1.0);
  float wv = sin(vBind.x / uH * 900.0) * sin(vBind.y / uH * 900.0);
  diffuseColor.rgb *= 1.0 - kitW * (0.035 + 0.035 * wv);
  ${numTex ? `if (vPart.r > 0.5 && vBind.z < uCz) {
    vec2 nuv = vec2(0.5 - (vBind.x - uRect.x) / (2.0 * uRect.z), (vBind.y - uRect.y) / uRect.w);
    if (nuv.x > 0.0 && nuv.x < 1.0 && nuv.y > 0.0 && nuv.y < 1.0) {
      float lum = clamp(dot(diffuseColor.rgb / max(tint, vec3(0.05)), vec3(0.333)), 0.7, 1.0);
      diffuseColor.rgb = uShirt * lum;
      vec4 t = texture2D(uNum, nuv); diffuseColor.rgb = mix(diffuseColor.rgb, t.rgb, t.a);
    }
  }` : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  // 부위별 실사 재질 거칠기: 셔츠(폴리에스터 니트) 0.62 / 반바지(새틴 광택) 0.42 / 양말(골지 면) 0.85 / 피부 0.5 / 축구화(합성가죽) 0.28
  float wSkin = vPart.a * (1.0 - clamp(vPart.r + vPart.g + vPart.b, 0.0, 1.0));
  float wNone = 1.0 - clamp(vPart.r + vPart.g + vPart.b + vPart.a, 0.0, 1.0);
  float wBoot = wNone * step(vBind.y, uH * 0.2), wHairM = wNone - wBoot; // 아래쪽 = 축구화, 위쪽 = 머리카락
  roughnessFactor = 0.62 * vPart.r + 0.42 * vPart.g + 0.85 * vPart.b + 0.5 * wSkin + 0.28 * wBoot + 0.5 * wHairM;
  roughnessFactor /= max(vPart.r + vPart.g + vPart.b + wSkin + wBoot + wHairM, 0.01);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { // 원단 결을 실제 굴곡으로 (빛 방향 따라 결이 보임). 멀어지면 자연스럽게 사라짐 (깜빡임 방지)
    vec3 q = vBind;
    float hShirt = (0.5 + 0.5 * sin(q.x * 2600.0) * sin(q.y * 2600.0)) ;            // 셔츠: 피케 니트 (작은 구멍 격자)
    float hShort = 0.5 + 0.5 * sin((q.x + q.y) * 3200.0);                            // 반바지: 사선 능직
    float hSock = 0.5 + 0.5 * sin(atan(q.z, q.x) * 90.0 + q.x * 2400.0);               // 양말: 세로 골지
    float hSkin = fract(sin(dot(floor(q * 1400.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453); // 피부 모공
    float Hh = (hShirt * vPart.r * 0.0006 + hShort * vPart.g * 0.00035 + hSock * vPart.b * 0.0012 + hSkin * wSkin * 0.00012);
    float fw = length(fwidth(q)) * 2600.0; Hh *= 1.0 - smoothstep(0.4, 1.2, fw);
    vec3 sp = -vViewPosition, sx = dFdx(sp), sy = dFdy(sp);
    vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
    normal = normalize(abs(det) * normal - sign(det) * (dFdx(Hh) * r1 + dFdy(Hh) * r2) * 1.0);
  }`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
  #ifdef USE_SHEEN
  material.sheenColor *= clamp(vPart.r + vPart.g * 0.6 + vPart.b, 0.0, 1.0); // 천 광택(sheen)은 유니폼에만, 피부·축구화엔 없음
  #endif
  material.specularColor *= mix(1.0, 1.6, wBoot) * mix(1.0, 0.6, vPart.b); // 축구화는 반짝, 양말은 무광`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  {
    vec3 V = normalize(vViewPosition);
    float skinW = vPart.a * (1.0 - clamp(vPart.r + vPart.g + vPart.b, 0.0, 1.0));
    #if NUM_DIR_LIGHTS > 0
    vec3 Ls = directionalLights[0].direction; float ndl = dot(normal, Ls);
    // 피부 산란: 빛과 그늘 경계가 붉게 부드러워짐 (Penner 의 pre-integrated skin 근사)
    float wrap = max(0.0, (ndl + 0.45) / 1.45) - max(0.0, ndl);
    reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * wrap * vec3(0.9, 0.32, 0.2) * 0.55 * skinW * uShade;
    // 천: 얇은 원단으로 빛이 스며 그늘 경계가 부드럽고 그늘 속도 원단 색이 살짝 비침 (재질마다 그림자 느낌이 다름)
    float wrapC = max(0.0, (ndl + 0.3) / 1.3) - max(0.0, ndl);
    reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * wrapC * 0.15 * clamp(vPart.r * 1.0 + vPart.g * 0.6 + vPart.b * 0.5, 0.0, 1.0) * uShade;
    // 역광 테두리빛: 해를 마주 볼 때 선수 윤곽이 빛남
    float back = clamp(dot(-V, Ls) * 0.5 + 0.5, 0.0, 1.0);
    float fr = pow(1.0 - clamp(dot(normal, V), 0.0, 1.0), 4.0);
    reflectedLight.directSpecular += directionalLights[0].color * fr * back * back * 0.06 * uShade;
    #endif
    // 하늘빛 가장자리 (그늘에서도 입체감)
    float fr2 = pow(1.0 - clamp(dot(normal, V), 0.0, 1.0), 3.0);
    // (하늘빛 테두리 제거: 형광처럼 보임)
  }`);
  };
  return m;
}
const hairCache = {};
const HAIR = [0x1a1410, 0x2b1d14, 0x3d2a1c, 0x5a3e28, 0x8a6a3e, 0x111111, 0x2a2a2a];
function hairMaterial(src, k) { k = k % HAIR.length; if (!hairCache[k]) { const m = src.clone(); m.vertexColors = false; m.color = new THREE.Color(HAIR[k]).multiplyScalar(2.2); m.roughness = 0.55; if (m.isMeshPhysicalMaterial) { m.sheen = 0.5; m.sheenRoughness = 0.4; m.sheenColor = new THREE.Color(0.4, 0.35, 0.3); } hairCache[k] = m; } return hairCache[k]; }

export function createCharacter(opts) {
  const kitName = opts.kit; const kit = KITS[kitName];
  const root = new THREE.Group();
  const model = SkeletonUtils.clone(base);
  root.add(model);
  const bones = {}, meshes = {}, lods = {};
  const tone = Math.floor(Math.random() * 5), hairK = Math.floor(Math.random() * 7);
  const numTex = opts.num ? numberTexture(opts.num, kit.num, opts.name) : null;
  let bodyMat = null;
  model.traverse(o => {
    if (o.isBone) bones[strip(o.name)] = o;
    if (o.isMesh) {
      const isLod = o.name.startsWith('LOD_');
      const n = o.name.replace('LOD_', '').replace('Ch38_', '');
      if (isLod) { lods[n] = o; o.visible = false; } else meshes[n] = o;
      if (n === 'Body') { bodyMat = bodyMat || (o.geometry.getAttribute('aPart') ? kitBodyMaterial(o.material, kitName, numTex, tone) : tripoMaterial(o.material, kitName)); o.material = bodyMat; }
      else if (n === 'Hair') o.material = hairMaterial(o.material, tone >= 3 ? (Math.random() < 0.7 ? 5 : 0) : hairK);
    }
  });
  const ws = new THREE.Vector3(); bones.Spine2.getWorldScale(ws); const inv = 1 / ws.x;
  // 소품: 심판 카드 / 부심 깃발
  let prop = null;
  if (opts.prop === 'card' && bones.RightHand) {
    prop = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.105, 0.004), new THREE.MeshStandardMaterial({ color: 0xffdd00, roughness: 0.3, emissive: 0x332800 }));
    prop.scale.setScalar(inv); prop.position.set(0, 0.13 * inv, 0.02 * inv); bones.RightHand.add(prop); prop.visible = false;
  }
  if (opts.prop === 'flag' && bones.RightHand) {
    prop = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.6, 6), new THREE.MeshStandardMaterial({ color: 0x222222 })); stick.position.y = 0.25; prop.add(stick);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.25), new THREE.MeshStandardMaterial({ color: 0xff5a00, side: THREE.DoubleSide, emissive: 0x401000 })); cloth.position.set(0, 0.42, 0.15); cloth.rotation.y = Math.PI / 2; prop.add(cloth);
    prop.scale.setScalar(inv); prop.position.set(0, 0.08 * inv, 0.03 * inv); bones.RightHand.add(prop);
  }
  const hgt = opts.kit === 'ref' ? 1 : 0.95 + Math.random() * 0.1, wid = 0.96 + Math.random() * 0.09;
  root.scale.set(hgt * wid, hgt, hgt * wid);
  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const k of Object.keys(clips)) actions[k] = mixer.clipAction(clips[k]);
  const loco = (opts.role === 'GK' ? [actions.gkIdle2 && Math.random() < 0.5 ? 'gkIdle2' : 'gkIdle', 'jog', 'run', 'jogBack', 'gkSide', actions.gkSideR ? 'gkSideR' : 'gkSide'] : [actions.idle2 && Math.random() < 0.5 ? 'idle2' : 'idle', 'jog', 'run', 'jogBack', 'strafeL', 'strafeR']).concat(['walk', 'walkBack', 'walkL', 'walkR'].map(n => actions[n] ? n : n === 'walk' ? 'jog' : n === 'walkBack' ? 'jogBack' : n === 'walkL' ? 'strafeL' : 'strafeR'));
  if (opts.role === 'GK') { loco[8] = 'gkSide'; loco[9] = actions.gkSideR ? 'gkSideR' : 'gkSide'; }
  for (const k of new Set(loco)) { const a = actions[k]; a.play(); a.setEffectiveWeight(0); a.time = Math.random() * a.getClip().duration; }
  actions[loco[0]].setEffectiveWeight(1);
  return { root, model, mixer, actions, bones, meshes, lods, lod: 0, prop, kitU: bodyMat ? bodyMat.userData.kitU : null, loco, one: null, last: {}, skipAcc: 0, firstPerson: false, isGK: opts.role === 'GK', w: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
}

// 1인칭: 머리/목만 안 그리기 → 내려다보면 가슴·팔·손·다리가 보임 (FIFA 온라인 1인칭처럼)
// 1인칭 카메라 위치 (카메라 바로 앞 25cm 안의 내 몸은 안 그림 → 어깨·팔 속이 화면에 비치지 않음)
export const fpCam = { value: new THREE.Vector3(0, -100, 0) };
export const kitTime = { value: 0 };
function fpMaterial(m) {
  const c = m.clone();
  const prevKey = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
  const prev = m.onBeforeCompile;
  c.customProgramCacheKey = () => 'fpcut' + prevKey;
  c.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r);
    sh.uniforms.uFpCam = fpCam;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFpW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvFpW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFpW; uniform vec3 uFpCam;').replace('void main() {', 'void main() {\n  if (vBind.y > uRect.y + uRect.w * 1.2 || distance(vFpW, uFpCam) < 0.24) discard;');
  };
  return c;
}
// 거리 LOD: 멀리 있는 선수는 가벼운 메쉬 (면 수 약 40%)
export function setLOD(ch, level, shadow) {
  if (ch.firstPerson) level = 0;
  if (ch.lod !== level) {
    ch.lod = level;
    for (const [n, m] of Object.entries(ch.meshes)) m.visible = level === 0 && n !== 'Eyelashes' && !(ch.firstPerson && n === 'Hair');
    for (const m of Object.values(ch.lods)) m.visible = level === 1;
  }
  if (ch.shadow !== shadow) { ch.shadow = shadow; for (const m of Object.values(ch.meshes)) m.castShadow = shadow; for (const m of Object.values(ch.lods)) m.castShadow = shadow; }
}

export function setFirstPerson(ch, on) {
  ch.firstPerson = on;
  for (const m of Object.values(ch.meshes)) {
    if (on) { if (!m.userData.orig) { m.userData.orig = m.material; m.material = fpMaterial(m.material); } }
    else if (m.userData.orig) { m.material = m.userData.orig; m.userData.orig = null; }
  }
  if (ch.meshes.Hair) ch.meshes.Hair.visible = !on;
  if (ch.root.userData.plate) ch.root.userData.plate.visible = !on;
}

// 한 번 재생하는 동작 (킥, 태클, 다이빙 ...)
// 걸으면서도 할 수 있는 동작(공 받기·손짓·서서 하는 동작)은 '상체만' 재생 → 다리는 계속 걷고 뛰기 (발 멈춤·미끄러짐 방지)
const CELEB_CLIPS = { celebrate: ['celebrate'], celebrate2: ['celebrate2'], juggle: ['juggle1', 'juggle2', 'juggle3', 'juggle4'], kickUp: ['kickUp'], slide: ['slide'], dive: ['gkDive'], bicycle: ['bicycle'], idle2: ['idle2'] };
// 다리를 쓰는 동작(달리며 차기·슬라이딩·다이빙·넘어짐·세리머니)은 전신
const FULL_BODY = /^(shotRun|passKick|headerIP|slide|gkDive|gkDive2|trip|fallen|standUp|celebrate|celebrate2|volley|penalty|gkScoop|gkCatch|shot|shot2|shot3|pass|header|tackle2|tackle3|gkKick|gkThrow|throwIn|kickUp|bicycle|juggle\d|gkCatch\d|gkBlock\d?|gkMiss|gkRoll|gkPlace|gkIdle2|header2|pass2)$/; // 공 차기·태클은 다리를 쓰므로 전신
const LEG = /(Hips|UpLeg|Leg|Foot|Toe)/;
const upClips = {};
function upperClip(name) {
  if (upClips[name]) return upClips[name];
  const c = clips[name]; if (!c) return null;
  return (upClips[name] = new THREE.AnimationClip(name + '_up', c.duration, c.tracks.filter(t => !LEG.test(t.name.split('.')[0]))));
}
function playOnce(ch, name, opt = {}) {
  let a = ch.actions[name]; if (!a) return;
  const upper = !FULL_BODY.test(name) && !opt.full && (ch.sS || 0) > 1.0;
  if (upper) { const uc = upperClip(name); if (uc) { a = ch.actions[name + '_up'] || (ch.actions[name + '_up'] = ch.mixer.clipAction(uc)); } }
  if (ch.one && ch.one.a !== a) ch.one.a.fadeOut(0.16); // 동작 → 동작 전환을 조금 더 길게 섞음 (툭 끊김 줄임)
  const clip = a.getClip();
  const start = Math.max(0, Math.min(clip.duration - 0.05, opt.start || 0));
  a.reset(); a.setLoop(opt.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = true;
  a.timeScale = opt.speed || 1; a.time = start; a.paused = false; a.play(); a.setEffectiveWeight(upper ? 4 : 1); a.fadeIn(opt.fade ?? 0.2);
  ch.one = { a, name, left: (clip.duration - start) / (opt.speed || 1), loop: !!opt.loop, hold: !!opt.hold, mirror: !!opt.mirror && !upper, until: opt.until, upper };
  ch.model.scale.x = ch.one.mirror ? -1 : 1;
}
function stopOnce(ch, fade = 0.26) { if (!ch.one) return; ch.one.a.fadeOut(fade); ch.fadeA = ch.one.a; ch.one = null; ch.model.scale.x = 1; }

const _q = new THREE.Quaternion(), _ax = new THREE.Vector3();
// 뼈의 위쪽(Y축)을 월드 위쪽으로 k 만큼 되돌림 (부모 공간에서 회전을 앞에 곱함)
const _uq = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _uy = new THREE.Vector3(), _uax = new THREE.Vector3(), _UP = new THREE.Vector3(0, 1, 0);
function uprightBone(b, k) {
  if (!b || !b.parent || k <= 0) return;
  b.parent.getWorldQuaternion(_pq);
  _uq.copy(_pq).multiply(b.quaternion); _uy.set(0, 1, 0).applyQuaternion(_uq);
  const c = Math.min(1, Math.max(-1, _uy.dot(_UP))), ang = Math.acos(c);
  if (ang < 0.02) return;
  _uax.crossVectors(_uy, _UP); if (_uax.lengthSq() < 1e-8) return; _uax.normalize();
  _uax.applyQuaternion(_pq.invert()); // 월드 축 → 부모 공간
  b.quaternion.premultiply(_uq.setFromAxisAngle(_uax, ang * k));
}
function rot(b, x, y, z) { if (!b) return; if (x) b.quaternion.multiply(_q.setFromAxisAngle(_ax.set(1, 0, 0), x)); if (y) b.quaternion.multiply(_q.setFromAxisAngle(_ax.set(0, 1, 0), y)); if (z) b.quaternion.multiply(_q.setFromAxisAngle(_ax.set(0, 0, 1), z)); }
const _qI = new THREE.Quaternion();

// st: { speed, fwd, side, kickT, kickType, slideT, downT, dive, diveSide, diveRight, celebrate, holding, throwing, card, point, flag, call }
const pick = (...ns) => { const ok = ns.filter(n => clips[n]); return ok[Math.floor(Math.random() * ok.length)] || ns[0]; };
export function updateCharacter(ch, st, dt, far) {
  ch.skipAcc += dt;
  if (far && ch.skipAcc < 1 / 30) return;
  const adt = ch.skipAcc; ch.skipAcc = 0;
  const L = ch.last;
  // ── 이벤트 감지 → 동작 재생 ──
  if (st.kickT !== undefined && st.kickT < 0.2 && (L.kickT === undefined || st.kickT < L.kickT)) {
    const kt = st.kickType, moving = st.speed > 2.5;
    let name = 'pass';
    // 같은 슛이라도 동작을 섞어서 (서서 차기 3종), 공이 떠 있으면 발리(시저킥), 페널티는 전용 동작
    if (ch.isGK && (kt === 5 || kt === 3) && !st.wasThrowIn) name = kt === 5 ? pick('gkThrow', 'gkRoll') : 'gkKick';
    else if (kt === 2 && st.penalty && clips.penalty) name = 'penalty';
    else if (kt === 2 && (st.ballH || 0) > 1.15 && clips.bicycle && Math.random() < 0.6) name = 'bicycle'; // 높은 공 슛: 시저킥(오버헤드)
    else if (kt === 2 && (st.ballH || 0) > 0.75 && clips.volley) name = 'volley';
    else if (kt === 2) name = moving ? 'shotRun' : pick('shot', 'shot2', 'shot3');
    else if (kt === 3) name = moving ? 'shotRun' : 'pass';
    else if (kt === 4) name = moving ? 'headerIP' : pick('header', 'header2');
    else if (kt === 5) name = 'throwIn';
    else if (kt === 1) name = moving ? 'passKick' : pick('pass', 'pass2');
    const i = info[name] || { contact: 0 };
    playOnce(ch, name, { start: i.contact - 0.1 - st.kickT, speed: name === 'shotRun' ? 1.1 : 1 });
  }
  // 패스 받을 때 퍼스트 터치 (서 있거나 천천히 움직일 때)
  if (st.recvT !== undefined && st.recvT < 0.12 && !(L.recvT < 0.12) && !ch.one && st.speed < 3.2 && !ch.isGK) {
    // 공 높이에 따라 트래핑 동작: 가슴 / 무릎 / 발
    const h = st.ballH || 0, n = h > 1.05 ? pick('recvChest', 'recvChest2') : h > 0.4 && clips.recvKnee ? pick('recvKnee', 'recvKnee2') : 'receive';
    const i = info[n] || { contact: 0.4 }; playOnce(ch, n, { start: Math.max(0, i.contact - 0.22 - st.recvT), speed: n === 'receive' ? 1.15 : 1.25 });
  }
  // 서서 하는 태클 (다리 뻗기)
  if (st.tackT !== undefined && st.tackT < 0.12 && !(L.tackT < 0.12)) { const n = Math.random() < 0.5 ? 'tackle2' : 'tackle3'; const i = info[n] || { contact: 0.4 }; playOnce(ch, n, { start: Math.max(0, i.contact - 0.3), speed: 1.2 }); }
  if (st.downT > 0 && !(L.downT > 0)) playOnce(ch, 'trip', { start: 0.15 });
  if (st.downT > 0 && ch.one && ch.one.name === 'trip' && ch.one.left < 0.3 && st.downT > 1.2) playOnce(ch, 'fallen', { loop: true, fade: 0.25 });
  if (st.downT > 0 && st.downT < 1.15 && ch.one && ch.one.name === 'fallen') playOnce(ch, 'standUp', { speed: Math.max(1, (info.standUp?.dur || 1.7) / 1.15), fade: 0.2 });
  if (st.dive > 0 && !(L.dive > 0)) {
    const dn = info.gkDive2 && Math.random() < 0.45 ? 'gkDive2' : 'gkDive';
    const i = info[dn] || { side: 1, contact: 0.5 };
    // 클립이 어느 쪽으로 뛰는지 보고, 반대쪽이면 좌우 반전
    const clipRight = i.side < 0; const mirror = (st.diveRight > 0) !== clipRight;
    playOnce(ch, dn, { start: Math.max(0, (i.low || 0.6) - 0.35), mirror, speed: 1.25 });
  }
  // 이벤트로 들어온 동작 (키퍼 몸 막기, 실점 후 아쉬움, 골킥 공 놓기)
  if (ch.cue) { const c = ch.cue; ch.cue = null;
    if (!(ch.one && /gkDive|gkCatch|gkScoop/.test(ch.one.name))) {
      const n = c === 'gkBlock' ? pick('gkBlock', 'gkBlock2', 'gkBlock3') : c;
      if (clips[n]) { const i = info[n] || { contact: 0.5 }; playOnce(ch, n, { start: c === 'gkBlock' ? Math.max(0, i.contact - 0.25) : 0, fade: 0.2 }); }
    } }
  if (st.placing && !L.placing && clips.gkPlace && !ch.one) playOnce(ch, 'gkPlace', { fade: 0.3 });
  if (ch.one && ch.one.name === 'gkPlace' && st.speed > 1) stopOnce(ch, 0.25);
  if (st.holding && !L.holding && !(ch.one && /gkCatch|gkScoop/.test(ch.one.name))) {
    if ((st.ballH || 1) < 0.45 && clips.gkScoop && !(ch.one && /gkDive/.test(ch.one.name))) { const i = info.gkScoop || { contact: 0.8 }; playOnce(ch, 'gkScoop', { start: Math.max(0, i.contact - 0.5), hold: true }); } // 땅볼은 쓸어 담기
    else playOnce(ch, pick('gkCatch', 'gkCatch2', 'gkCatch3', 'gkCatch4'), { start: 0.2, hold: true });
  }
  // 세리머니: 달려가는 동안은 정상 달리기 동작, 멈추면 세리머니 (제자리 동작을 한 채 미끄러지지 않게)
  // 내가 고른 세리머니 (세리머니 탭) — 없으면 두 가지 중 랜덤
  if (st.celebrate > 0 && st.speed < 1.2 && !ch.celebOn) {
    const set = CELEB_CLIPS[st.celebName] || ['celebrate', 'celebrate2'], nm = pick(...set.filter(n => clips[n]).concat(set.some(n => clips[n]) ? [] : ['celebrate']));
    const once = /^(slide|gkDive|bicycle)$/.test(nm);
    playOnce(ch, nm, { loop: !once, hold: once, full: true, start: once ? 0 : Math.random() * 2, fade: 0.35 }); ch.celebOn = true;
  }
  if (ch.celebOn && (!(st.celebrate > 0) || st.speed > 1.8)) { ch.celebOn = false; if (ch.one) stopOnce(ch, 0.35); }
  // 키퍼: 공이 멀고 가만히 있을 때 가끔 수비 지시 손짓
  if (ch.isGK && !ch.one && st.speed < 0.3 && !st.holding && clips.gkDirect) { ch.gkIdleT = (ch.gkIdleT || 4 + Math.random() * 6) - adt; if (ch.gkIdleT <= 0) { ch.gkIdleT = 7 + Math.random() * 8; playOnce(ch, 'gkDirect', { start: Math.random() * 2, fade: 0.35 }); ch.one.left = Math.min(ch.one.left, 2.6); } }
  if (ch.isGK && ch.one && ch.one.name === 'gkDirect' && st.speed > 0.6) stopOnce(ch, 0.25);
  if (st.throwing && !L.throwing) { const i = info.throwIn || { contact: 1.5 }; playOnce(ch, 'throwIn', { start: Math.max(0, i.contact - 0.9), hold: true, fade: 0.35 }); ch.one.a.paused = false; ch.one.pauseAt = Math.max(0, i.contact - 0.35); }
  if (ch.one && ch.one.pauseAt !== undefined && st.throwing && ch.one.a.time >= ch.one.pauseAt) ch.one.a.paused = true;
  if (ch.one && ch.one.name === 'throwIn' && !st.throwing && ch.one.a.paused) { ch.one.a.paused = false; ch.one.pauseAt = undefined; }
  if (ch.one && /^gkCatch\d?$/.test(ch.one.name) && !st.holding && !(st.kickT < 0.5)) stopOnce(ch);
  if (ch.one && ch.one.name === 'slide' && !(st.slideT > 0) && st.speed > 3 && ch.one.left > 0.4) stopOnce(ch, 0.25);
  if (ch.one && (ch.one.name === 'fallen' || ch.one.name === 'trip' || ch.one.name === 'standUp') && !(st.downT > 0) && st.speed > 2) stopOnce(ch, 0.25);
  Object.assign(L, { placing: st.placing, recvT: st.recvT, tackT: st.tackT, kickT: st.kickT, slideT: st.slideT, downT: st.downT, dive: st.dive, holding: st.holding, celebrate: st.celebrate, throwing: st.throwing });

  // ── 한 번 재생 동작 진행 ──
  let oneW = 0;
  if (ch.one) {
    if (!ch.one.a.paused) ch.one.left -= adt * 1;
    if (!ch.one.loop && !ch.one.hold && ch.one.left <= 0.25) { stopOnce(ch, 0.3); }
  }
  // ── 이동 애니메이션 (새로 작성) ──
  // 1) 속도·방향을 부드럽게 따라감 (임계감쇠) → 덜덜 떨림·순간 전환 없음
  // 2) 걸음 종류: 서기 → 걷기 → 조깅 → 달리기 를 '실제 클립 속도' 기준으로 구간 선형 블렌드
  // 3) 방향: 앞/뒤/왼/오른 을 이동 각도의 코사인 로브로 섞음 (대각선도 자연스럽게)
  // 4) 모든 걸음 클립을 같은 발 박자(위상)로 맞추고, 실제 이동거리만큼만 위상을 진행 → 발 미끄러짐 없음
  // 5) 슛·태클 같은 한 번 동작과는 '실제 섞인 무게'로 교차 → 중간에 기본 T자세가 비치는 문제 제거
  const LO = ch.loco, I = (n) => info[n] || { speed: 3, dur: 0.7, footPhase: 0 };
  const spd = (n, d) => { const v = I(n).speed; return v > 0.5 ? v : d; };
  const kS = 1 - Math.exp(-adt * 10);
  ch.sS = (ch.sS ?? st.speed) + (st.speed - (ch.sS ?? st.speed)) * kS;
  const fw0 = st.fwd ?? st.speed, sd0 = st.side ?? 0, dl = Math.hypot(fw0, sd0);
  if (dl > 0.15) { const kd = 1 - Math.exp(-adt * 8); ch.dF = (ch.dF ?? 1) + (fw0 / dl - (ch.dF ?? 1)) * kd; ch.dS = (ch.dS ?? 0) + (sd0 / dl - (ch.dS ?? 0)) * kd; }
  const sp = ch.sS, dn = Math.hypot(ch.dF ?? 1, ch.dS ?? 0) || 1, cf = (ch.dF ?? 1) / dn, cs = (ch.dS ?? 0) / dn;
  // 방향 무게 (합 1)
  let wF = Math.max(0, cf) ** 2, wB = Math.max(0, -cf) ** 2, wL = Math.max(0, cs) ** 2, wR = Math.max(0, -cs) ** 2;
  const wt = wF + wB + wL + wR || 1; wF /= wt; wB /= wt; wL /= wt; wR /= wt;
  // 방향별 걸음 속도: [걷기, 조깅, 달리기]
  const sw = spd(LO[6], 1.2), sj = Math.max(sw + 0.8, spd(LO[1], 3.0)), sr = Math.max(sj + 1.5, spd(LO[2], 6.0));
  const swb = spd(LO[7], 1.0), sjb = Math.max(swb + 0.6, spd(LO[3], 2.4)), sws = spd(LO[8], 1.0), sjs = Math.max(sws + 0.6, spd(LO[4], 2.4));
  // 구간 선형: 속도 → (서기, 걷기, 조깅, 달리기) 무게
  const gait = (v, a, b, c) => { // a 걷기속도, b 조깅속도, c 달리기속도 (c 없으면 조깅이 최고)
    if (v <= 0.05) return [1, 0, 0, 0];
    if (v < a) { const t = v / a; return [1 - t, t, 0, 0]; }
    if (v < b) { const t = (v - a) / (b - a); return [0, 1 - t, t, 0]; }
    if (!c) return [0, 0, 1, 0];
    if (v < c) { const t = (v - b) / (c - b); return [0, 0, 1 - t, t]; }
    return [0, 0, 0, 1];
  };
  const gF = gait(sp, sw, sj, sr), gB = gait(sp, swb, sjb), gS = gait(sp, sws, sjs);
  // 0 idle, 1 jog, 2 run, 3 jogBack, 4 strafeL, 5 strafeR, 6 walk, 7 walkBack, 8 walkL, 9 walkR
  const idleW = gF[0] * wF + gB[0] * wB + gS[0] * (wL + wR);
  const tgt = [idleW, gF[2] * wF, gF[3] * wF, gB[2] * wB, gS[2] * wL, gS[2] * wR, gF[1] * wF, gB[1] * wB, gS[1] * wL, gS[1] * wR];
  const kW = 1 - Math.exp(-adt * 14);
  for (let i = 0; i < 10; i++) ch.w[i] += (tgt[i] - ch.w[i]) * kW;
  // 위상: 섞인 클립들의 평균 보폭(한 주기 이동거리)으로 실제 이동거리를 나눔
  const SPD = [0, sj, sr, sjb, sjs, sjs, sw, swb, sws, sws];
  let wsum = 0, stride = 0; for (let i = 1; i < 10; i++) { wsum += ch.w[i]; stride += ch.w[i] * I(LO[i]).dur * SPD[i]; }
  stride = (wsum > 1e-3 ? stride / wsum : I(LO[6]).dur * sw) * ch.root.scale.y;
  if (sp > sr) stride *= Math.pow(sp / sr, 0.6); // 클립보다 빠르면 보폭도 늘림 (종종걸음 방지)
  ch.phase = ((ch.phase || 0) + sp * adt / Math.max(0.3, stride)) % 1;
  // 한 번 동작이 실제로 섞여 있는 만큼만 이동 동작을 줄임 (합이 항상 1 → T자세 비침 없음)
  let oneEff = ch.one ? ch.one.a.getEffectiveWeight() : 0;
  if (ch.fadeA) { const fw = ch.fadeA.isRunning() ? ch.fadeA.getEffectiveWeight() : 0; if (fw <= 0.001) ch.fadeA = null; else if (!ch.one) oneEff = 0; } // 끝나는 동작이 빠지는 동안엔 이동 동작이 바로 받아줌
  oneEff = Math.min(1, oneEff);
  if (ch.one && ch.one.upper) oneEff = 0; // 상체만 덮으므로 다리(이동)는 그대로
  // 제자리 전신 동작 중인데 선수가 다시 뛰기 시작하면 → 동작을 빠르게 끊고 이동으로 (발이 멈춘 채 미끄러지지 않게)
  if (ch.one && !ch.one.upper && /^(receive|recvChest|recvChest2|recvKnee|gkDirect|idle2)$/.test(ch.one.name) && (ch.sS || 0) > 2.2) { stopOnce(ch, 0.2); oneEff = 0; }
  const locoK = Math.max(0.0, 1 - oneEff);
  const wsumBy = {};
  for (let i = 0; i < 10; i++) wsumBy[LO[i]] = (wsumBy[LO[i]] || 0) + ch.w[i];
  let tw = 0; for (const v of Object.values(wsumBy)) tw += v; tw = tw || 1;
  for (const [n, wv] of Object.entries(wsumBy)) {
    const a = ch.actions[n]; a.setEffectiveWeight(wv / tw * locoK);
    if (n !== LO[0]) { const inf = I(n); a.timeScale = 0; a.time = (((ch.phase + (inf.footPhase || 0)) % 1) + 1) % 1 * a.getClip().duration; }
    else a.timeScale = 1;
  }
  ch.mixer.update(adt);

  const B = ch.bones;
  // ── 자세 보정: 리타깃된 애니메이션이 목·머리를 약 18° 앞으로 떨궈서 목이 어깨에 파묻히고 '눌린' 체형으로 보임
  //    → 애니메이션 뒤에 목·머리를 세워줌 (헤딩·다이빙 같은 동작 중엔 약하게)
  { const wk = ch.one && !ch.one.upper ? 0.35 : 1;
    uprightBone(B.Spine2, 0.25 * wk); uprightBone(B.Neck, 0.55 * wk); uprightBone(B.Head, 0.6 * wk); }
  // ── 세부 동작: 가속하면 앞으로 숙이고, 돌면 안쪽으로 기울고, 머리는 공 쪽으로 ──
  if (!ch.one || ch.one.name === 'receive') {
    const lk = 1 - Math.exp(-adt * 6);
    ch.leanF = (ch.leanF || 0) + ((Math.max(-0.12, Math.min(0.18, (st.accel || 0) * 0.025)) + Math.min(0.08, (ch.sS || 0) * 0.008)) - (ch.leanF || 0)) * lk;
    ch.leanS = (ch.leanS || 0) + (Math.max(-0.22, Math.min(0.22, -(st.turn || 0) * (ch.sS || 0) * 0.018)) - (ch.leanS || 0)) * lk;
    rot(B.Spine, ch.leanF * 0.6, 0, ch.leanS * 0.5); rot(B.Spine1, ch.leanF * 0.4, 0, ch.leanS * 0.5);
    if (st.look !== undefined && !ch.firstPerson) { ch.lookY = (ch.lookY || 0) + (Math.max(-1.0, Math.min(1.0, st.look)) - (ch.lookY || 0)) * (1 - Math.exp(-adt * 5)); rot(B.Neck, 0, ch.lookY * 0.4, 0); rot(B.Head, 0, ch.lookY * 0.5, 0); }
  }
  // ── 손으로 하는 신호 (심판 카드, 부심 깃발, 패스 요청) ──
  if (st.card) {
    // 카드를 아래에서 위로 번쩍 (끝에서 살짝 튕김), 팔 쭉 펴고 몸은 살짝 젖힘
    ch.cardK = Math.min(1, (ch.cardK || 0) + adt * 4.5); const ck = ch.cardK, k = 1 + 2.7 * Math.pow(ck - 1, 3) + 1.7 * Math.pow(ck - 1, 2);
    rot(B.RightArm, 0, 0, -2.45 * k); if (B.RightForeArm) B.RightForeArm.quaternion.slerp(_qI, k * 0.9); rot(B.Spine1, -0.07 * k, 0, 0.06 * k);
    if (ch.prop) { ch.prop.visible = true; ch.prop.material.color.setHex(st.card === 2 ? 0xe00000 : 0xffdd00); ch.prop.material.emissive.setHex(st.card === 2 ? 0x400000 : 0x332800); }
  } else { ch.cardK = 0; if (ch.prop && ch.prop.isMesh) ch.prop.visible = false; }
  // 항의할 땐 고개를 저음 (실제 동작) — 팔 벌리기는 아래에서 덧입힘
  if (st.protest > 0.5 && clips.headShake && (!ch.one || ch.one.name !== 'headShake')) playOnce(ch, 'headShake', { loop: true, full: true, fade: 0.3 });
  else if (!(st.protest > 0.5) && ch.one && ch.one.name === 'headShake') stopOnce(ch, 0.3);
  // 항의 (카드 받은 선수): 두 팔을 벌리고 '왜요?'
  if (st.protest > 0.01) { const k = st.protest; rot(B.RightArm, 0, 0, -1.05 * k); rot(B.LeftArm, 0, 0, 1.05 * k); rot(B.RightForeArm, 0, 0, -0.55 * k); rot(B.LeftForeArm, 0, 0, 0.55 * k); rot(B.Head, 0.12 * k, 0, 0); }
  if (st.shame) { ch.shameK = Math.min(1, (ch.shameK || 0) + adt * 2); const k = ch.shameK; rot(B.Neck, 0.3 * k, 0, 0); rot(B.Head, 0.4 * k, 0, 0); rot(B.Spine2, 0.12 * k, 0, 0); } else ch.shameK = 0;
  if (st.point) rot(B.LeftArm, 0, 0, 1.3);
  if (st.flag) rot(B.RightArm, 0, 0, -2.1);
  if (st.call && !ch.one) rot(B.RightArm, 0, 0, -2.0);
}

export function animInfo() { return info; }

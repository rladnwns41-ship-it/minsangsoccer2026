import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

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
  const hasWalk = !!clips.walk;
  if (!hasWalk && clips.jog && clips.idle) clips.walk = derivedClip('walk', clips.jog, clips.idle, 0.6, 1.45);
  if (!clips.walkBack && clips.jogBack && clips.idle) clips.walkBack = derivedClip('walkBack', clips.jogBack, clips.idle, 0.62, 1.4);
  if (!clips.walkL && clips.strafeL && clips.idle) clips.walkL = derivedClip('walkL', clips.strafeL, clips.idle, 0.65, 1.35);
  if (!clips.walkR && clips.strafeR && clips.idle) clips.walkR = derivedClip('walkR', clips.strafeR, clips.idle, 0.65, 1.35);
  if (clips.gkSide) clips.gkSideR = reversedClip('gkSideR', clips.gkSide);
  try {
    const ex = await (await fetch('assets/anim_extra.json')).json();
    for (const j of ex) { const c = THREE.AnimationClip.parse(j); if (c.name === 'walk') { if (hasWalk) continue; clips.walk = c; clips.walkBack = reversedClip('walkBack', c); } else clips[c.name] = c; }
  } catch (e) { console.warn('추가 동작을 못 불러옴 (기존 걷기 사용)', e); }
  base.traverse(o => {
    if (o.isMesh && o.geometry.getAttribute('color')) { o.geometry.setAttribute('aPart', o.geometry.getAttribute('color')); o.geometry.deleteAttribute('color'); }
    if (o.isMesh && o.name === 'Ch38_Body') { o.geometry.computeBoundingBox(); backRect = o.geometry.boundingBox.clone(); }
  });
  analyseClips(gltf);
  if (info.walk && info.walk.speed < 0.2) info.walk = Object.assign({}, info.walk, { speed: 1.35, fwd: 1, side: 0 });
  for (const [n, sd] of [['walkL', 1], ['walkR', -1]]) if (info[n] && info[n].speed < 0.2) info[n] = Object.assign({}, info[n], { speed: 1.05, fwd: 0, side: sd });
  if (info.sprint && info.sprint.speed < 0.5) info.sprint = Object.assign({}, info.sprint, { speed: Math.max(7, ((info.run && info.run.speed) || 6) * 1.2), fwd: 1, side: 0 });
  if (info.walkBack && info.walkBack.speed < 0.2) info.walkBack = Object.assign({}, info.walkBack, { speed: 1.1, fwd: -1, side: 0 });
}

function reversedClip(name, src) {
  const tracks = src.tracks.map(t => {
    const n = t.times.length, sz = t.getValueSize(), times = new Float32Array(n), values = new Float32Array(t.values.length);
    for (let i = 0; i < n; i++) { const j = n - 1 - i; times[i] = src.duration - t.times[j]; for (let k = 0; k < sz; k++) values[i * sz + k] = t.values[j * sz + k]; }
    return new t.constructor(t.name, times, values);
  });
  return new THREE.AnimationClip(name, src.duration, tracks);
}

function derivedClip(name, src, pose, k, slow) {
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  const tracks = src.tracks.map(t => {
    const pt = pose.tracks.find(x => x.name === t.name);
    const times = Float32Array.from(t.times, v => v * slow), vals = Float32Array.from(t.values);
    if (t.name.endsWith('.quaternion')) {
      if (pt) qb.fromArray(pt.values, 0); else qb.identity();
      for (let i = 0; i < vals.length; i += 4) { qa.fromArray(vals, i); qa.slerp(qb, 1 - k); qa.toArray(vals, i); }
      return new THREE.QuaternionKeyframeTrack(t.name, times, vals);
    }
    if (t.name.endsWith('.position') && pt) {
      const p0 = pt.values;
      for (let i = 0; i < vals.length; i += 3) { vals[i] = vals[i] * k; vals[i + 1] = vals[i + 1] * k; vals[i + 2] = p0[2] + (vals[i + 2] - p0[2]) * k * 0.35; }
      return new THREE.VectorKeyframeTrack(t.name, times, vals);
    }
    return t.clone();
  });
  return new THREE.AnimationClip(name, src.duration * slow, tracks);
}

function analyseClips(gltf) {
  const tmp = SkeletonUtils.clone(base);
  const bones = {}; tmp.traverse(o => { if (o.isBone) bones[strip(o.name)] = o; });
  const hips = bones.Hips;
  const hipTrackName = hips.name + '.position';
  tmp.updateMatrixWorld(true);
  const PW = hips.parent.matrixWorld.clone(), PWi = PW.clone().invert();
  const rest = hips.position.clone();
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
    const act = mixer.clipAction(clip); act.play();
    let best = 0, bestT = 0, lowT = -1; const parts = /header/i.test(name) ? ['Head'] : /throw/i.test(name) ? ['RightHand', 'LeftHand'] : ['RightFoot', 'LeftFoot'];
    let standY = null, lfMin = 1e9, lfT = 0;
    const samp = name === 'throwIn' ? [] : null, gkc = /^(gkCatch\d?|gkScoop)$/.test(name); let hdMin = 1e9, hdT = 0, hdY = 0; const _hl = new THREE.Vector3();
    for (let t = 0; t <= clip.duration; t += 1 / 30) {
      mixer.setTime(t); tmp.updateMatrixWorld(true);
      hips.getWorldPosition(wp); if (standY === null) standY = wp.y; if (lowT < 0 && wp.y < standY * 0.62) lowT = t;
      bones.LeftFoot.getWorldPosition(wp); if (wp.y < lfMin) { lfMin = wp.y; lfT = t; }
      if (gkc && t > 0.15) { bones.LeftHand.getWorldPosition(_hl); bones.RightHand.getWorldPosition(wp); const d = _hl.distanceTo(wp); if (d < hdMin - 0.01) { hdMin = d; hdT = t; hdY = (_hl.y + wp.y) / 2; } }
      if (samp) { const y = (b) => (bones[b].getWorldPosition(wp), wp.y); samp.push([t, y('LeftFoot'), y('RightFoot'), Math.min(y('LeftHand'), y('RightHand')), y('Head')]); }
      for (const p of parts) {
        bones[p].getWorldPosition(wp);
        if (prev[p]) { const s = wp.distanceTo(prev[p]) * 30; if (s > best && t > 0.1) { best = s; bestT = t; } }
        prev[p] = (prev[p] || new THREE.Vector3()).copy(wp);
      }
    }
    for (const p in prev) delete prev[p];
    act.stop(); mixer.uncacheAction(clip);
    i.contact = gkc && hdT ? hdT : bestT; i.low = Math.max(0, lowT); i.footPhase = lfT / clip.duration; if (gkc) i.handY = hdY;
    if (samp && samp.length) {
      const fMin = Math.min(...samp.map(q => Math.min(q[1], q[2])));
      let bs = 1e9, bt = Math.max(0, bestT - 0.35);
      for (const [t, lf, rf, hy, hd] of samp) { if (t > bestT - 0.08) continue; const sc = (Math.max(lf, rf) - fMin) * 6 - Math.min(hy - hd, 0.25); if (sc < bs) { bs = sc; bt = t; } }
      i.hold = bt;
    }
    info[name] = i;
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
  g.save(); g.translate(196, 34); g.fillStyle = kitName === 'ref' ? '#d4ff00' : '#f5c400'; g.beginPath(); g.moveTo(-16, -18); g.lineTo(16, -18); g.lineTo(16, 4); g.quadraticCurveTo(16, 18, 0, 24); g.quadraticCurveTo(-16, 18, -16, 4); g.closePath(); g.fill();
  g.fillStyle = kit.num === '#ffffff' ? '#8a0010' : '#14213d'; g.beginPath(); g.moveTo(-11, -13); g.lineTo(11, -13); g.lineTo(11, 3); g.quadraticCurveTo(11, 13, 0, 18); g.quadraticCurveTo(-11, 13, -11, 3); g.closePath(); g.fill(); g.restore();
  g.fillStyle = kit.num; g.beginPath(); g.moveTo(48, 40); g.quadraticCurveTo(64, 30, 82, 22); g.quadraticCurveTo(68, 36, 52, 46); g.closePath(); g.fill();
  if (kitName !== 'ref') { g.fillStyle = kit.num; g.font = 'bold 40px "Arial Black", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(kitName.startsWith('gk') ? 'AOAO' : kitName === 'home' ? 'AOAO' : 'NEXUS', 128, 108); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; frontCache[kitName] = t; return t;
}
let partMap = null;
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
  const m = src.clone(); m.roughness = 0.72; m.metalness = 0; m.vertexColors = false; m.envMapIntensity = 0.5;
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
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'void main() {\n  vPart = vPartV;\n  #ifdef USE_MAP\n  if (uHasPart > 0.5) vPart = texture2D(uPartMap, vMapUv);\n  #endif');
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPart; varying vec4 vPartV; varying vec3 vBind; uniform float uTime; uniform float uSpeed; uniform float uH; uniform float uPh;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vPartV = aPart; vBind = position;
float cloth = aPart.r + aPart.g * 0.9;
float sp01 = clamp(uSpeed / 8.0, 0.0, 1.0);
float fl = sin(uTime * (9.0 + 7.0 * sp01) + position.y / uH * 30.0 + position.x / uH * 11.0 + uPh) * 0.6 + sin(uTime * 23.0 + position.y / uH * 70.0 + uPh) * 0.4;
transformed += normalize(objectNormal) * uH * 0.0004 * cloth * (0.08 + sp01) * fl;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vPartV; vec4 vPart; uniform sampler2D uPartMap; uniform float uHasPart; varying vec3 vBind; uniform vec3 uShirt; uniform vec3 uShorts; uniform vec3 uSocks; uniform vec3 uSkin; uniform sampler2D uNum; uniform vec4 uRect; uniform float uCz; uniform float uShade; uniform sampler2D uFront; uniform float uH;')
      .replace('#include <map_fragment>', `#include <map_fragment>
  vec3 tint = mix(vec3(1.0), uShirt, vPart.r) * mix(vec3(1.0), uShorts, vPart.g) * mix(vec3(1.0), uSocks, vPart.b) * mix(vec3(1.0), uSkin, vPart.a);
  { float kw = clamp(vPart.r + vPart.g + vPart.b, 0.0, 1.0);
    float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), sh = max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b);
    float g0 = mix(lum / 0.77, sh / 0.68, vPart.b);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(clamp(pow(g0, 1.5), 0.0, 1.05) * 0.72), kw); }
  diffuseColor.rgb *= tint * uShade;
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
  float wSkin = vPart.a * (1.0 - clamp(vPart.r + vPart.g + vPart.b, 0.0, 1.0));
  float wNone = 1.0 - clamp(vPart.r + vPart.g + vPart.b + vPart.a, 0.0, 1.0);
  float wBoot = wNone * step(vBind.y, uH * 0.2), wHairM = wNone - wBoot;
  roughnessFactor = 0.62 * vPart.r + 0.42 * vPart.g + 0.85 * vPart.b + 0.5 * wSkin + 0.28 * wBoot + 0.5 * wHairM;
  roughnessFactor /= max(vPart.r + vPart.g + vPart.b + wSkin + wBoot + wHairM, 0.01);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    vec3 q = vBind;
    float hShirt = (0.5 + 0.5 * sin(q.x * 2600.0) * sin(q.y * 2600.0)) ;
    float hShort = 0.5 + 0.5 * sin((q.x + q.y) * 3200.0);
    float hSock = 0.5 + 0.5 * sin(atan(q.z, q.x) * 90.0 + q.x * 2400.0);
    float hSkin = fract(sin(dot(floor(q * 1400.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    float Hh = (hShirt * vPart.r * 0.0006 + hShort * vPart.g * 0.00035 + hSock * vPart.b * 0.0012 + hSkin * wSkin * 0.00012);
    float fw = length(fwidth(q)) * 2600.0; Hh *= 1.0 - smoothstep(0.4, 1.2, fw);
    vec3 sp = -vViewPosition, sx = dFdx(sp), sy = dFdy(sp);
    vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
    normal = normalize(abs(det) * normal - sign(det) * (dFdx(Hh) * r1 + dFdy(Hh) * r2) * 1.0);
  }`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
  #ifdef USE_SHEEN
  material.sheenColor *= clamp(vPart.r + vPart.g * 0.6 + vPart.b, 0.0, 1.0);
  #endif
  material.specularColor *= mix(1.0, 1.6, wBoot) * mix(1.0, 0.6, vPart.b);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  {
    vec3 V = normalize(vViewPosition);
    float skinW = vPart.a * (1.0 - clamp(vPart.r + vPart.g + vPart.b, 0.0, 1.0));
    #if NUM_DIR_LIGHTS > 0
    vec3 Ls = directionalLights[0].direction; float ndl = dot(normal, Ls);
    float wrap = max(0.0, (ndl + 0.45) / 1.45) - max(0.0, ndl);
    reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * wrap * vec3(0.9, 0.32, 0.2) * 0.55 * skinW * uShade;
    float wrapC = max(0.0, (ndl + 0.3) / 1.3) - max(0.0, ndl);
    reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * wrapC * 0.15 * clamp(vPart.r * 1.0 + vPart.g * 0.6 + vPart.b * 0.5, 0.0, 1.0) * uShade;
    float back = clamp(dot(-V, Ls) * 0.5 + 0.5, 0.0, 1.0);
    float fr = pow(1.0 - clamp(dot(normal, V), 0.0, 1.0), 4.0);
    reflectedLight.directSpecular += directionalLights[0].color * fr * back * back * 0.06 * uShade;
    #endif
    float fr2 = pow(1.0 - clamp(dot(normal, V), 0.0, 1.0), 3.0);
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
  const loco = (opts.role === 'GK' ? [actions.gkIdle2 && Math.random() < 0.5 ? 'gkIdle2' : 'gkIdle', 'jog', 'run', 'jogBack', 'gkSide', actions.gkSideR ? 'gkSideR' : 'gkSide'] : [actions.idle2 && Math.random() < 0.5 ? 'idle2' : 'idle', 'jog', actions.sprint ? 'sprint' : 'run', 'jogBack', 'strafeL', 'strafeR']).concat(['walk', 'walkBack', 'walkL', 'walkR'].map(n => actions[n] ? n : n === 'walk' ? 'jog' : n === 'walkBack' ? 'jogBack' : n === 'walkL' ? 'strafeL' : 'strafeR'));
  if (opts.role === 'GK') { loco[8] = 'gkSide'; loco[9] = actions.gkSideR ? 'gkSideR' : 'gkSide'; }
  for (const k of new Set(loco)) { const a = actions[k]; a.play(); a.setEffectiveWeight(0); a.time = Math.random() * a.getClip().duration; }
  actions[loco[0]].setEffectiveWeight(1);
  return { root, model, mixer, actions, bones, meshes, lods, lod: 0, prop, kitU: bodyMat ? bodyMat.userData.kitU : null, loco, one: null, last: {}, skipAcc: 0, firstPerson: false, isGK: opts.role === 'GK', w: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
}

export const fpCam = { value: new THREE.Vector3(0, -100, 0) };
export const fpRad = { value: 0.24 };
export const kitTime = { value: 0 };
function fpMaterial(m) {
  const c = m.clone();
  const prevKey = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
  const prev = m.onBeforeCompile;
  c.customProgramCacheKey = () => 'fpcut' + prevKey;
  c.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r);
    sh.uniforms.uFpCam = fpCam; sh.uniforms.uFpR = fpRad;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFpW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvFpW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFpW; uniform vec3 uFpCam; uniform float uFpR;').replace('void main() {', 'void main() {\n  if (vBind.y > uRect.y + uRect.w * 1.2 || distance(vFpW, uFpCam) < uFpR) discard;');
  };
  return c;
}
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

const CELEB_CLIPS = { celebrate: ['celebrate'], celebrate2: ['celebrate2'], juggle: ['juggle1', 'juggle2', 'juggle3', 'juggle4'], kickUp: ['kickUp'], slide: ['slide'], dive: ['gkDive'], bicycle: ['bicycle'], idle2: ['idle2'], clap: ['clap'], fistPump: ['fistPump'], cheer: ['cheer'], headShake: ['headShake'], excited: ['excited'], victory: ['victory'], conductor: ['gkDirect'], stumble: ['stumble'], runSlide: ['runSlide'] };
const FULL_BODY = /^(slideTackle|runSlide|hitLegs|victory|excited|shotRun|passKick|headerIP|slide|gkDive|gkDive2|trip|fallen|standUp|celebrate|celebrate2|volley|penalty|gkScoop|gkCatch|shot|shot2|shot3|pass|header|tackle2|tackle3|gkKick|gkThrow|throwIn|kickUp|bicycle|juggle\d|gkCatch\d|gkBlock\d?|gkMiss|gkRoll|gkPlace|gkIdle2|header2|pass2)$/;
const LEG = /(Hips|UpLeg|Leg|Foot|Toe)/;
const upClips = {};
function upperClip(name) {
  if (upClips[name]) return upClips[name];
  const c = clips[name]; if (!c) return null;
  return (upClips[name] = new THREE.AnimationClip(name + '_up', c.duration, c.tracks.filter(t => !LEG.test(t.name.split('.')[0]))));
}
function playOnce(ch, name, opt = {}) {
  let a = ch.actions[name]; if (!a) return;
  const upper = (!FULL_BODY.test(name) || opt.upOK) && !opt.full && (ch.sS || 0) > (opt.upOK ? 0.5 : 1.0);
  if (upper) { const uc = upperClip(name); if (uc) { a = ch.actions[name + '_up'] || (ch.actions[name + '_up'] = ch.mixer.clipAction(uc)); } }
  if (ch.one && ch.one.a !== a) ch.one.a.fadeOut(0.16);
  const clip = a.getClip();
  const start = Math.max(0, Math.min(clip.duration - 0.05, opt.start || 0));
  a.reset(); a.setLoop(opt.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = true;
  a.timeScale = opt.speed || 1; a.time = start; a.paused = false; a.play(); a.setEffectiveWeight(upper ? 4 : 1); a.fadeIn(opt.fade ?? 0.2);
  ch.one = { a, name, left: (clip.duration - start) / (opt.speed || 1), loop: !!opt.loop, hold: !!opt.hold, mirror: !!opt.mirror && !upper, until: opt.until, upper };
  ch.model.scale.x = ch.one.mirror ? -1 : 1;
}
function stopOnce(ch, fade = 0.26) { if (!ch.one) return; ch.one.a.fadeOut(fade); ch.fadeA = ch.one.a; ch.one = null; ch.model.scale.x = 1; }

const _q = new THREE.Quaternion(), _ax = new THREE.Vector3();
const _uq = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _uy = new THREE.Vector3(), _uax = new THREE.Vector3(), _UP = new THREE.Vector3(0, 1, 0);
function uprightBone(b, k) {
  if (!b || !b.parent || k <= 0) return;
  b.parent.getWorldQuaternion(_pq);
  _uq.copy(_pq).multiply(b.quaternion); _uy.set(0, 1, 0).applyQuaternion(_uq);
  const c = Math.min(1, Math.max(-1, _uy.dot(_UP))), ang = Math.acos(c);
  if (ang < 0.02) return;
  _uax.crossVectors(_uy, _UP); if (_uax.lengthSq() < 1e-8) return; _uax.normalize();
  _uax.applyQuaternion(_pq.invert());
  b.quaternion.premultiply(_uq.setFromAxisAngle(_uax, ang * k));
}
function rot(b, x, y, z) { if (!b) return; if (x) b.quaternion.multiply(_q.setFromAxisAngle(_ax.set(1, 0, 0), x)); if (y) b.quaternion.multiply(_q.setFromAxisAngle(_ax.set(0, 1, 0), y)); if (z) b.quaternion.multiply(_q.setFromAxisAngle(_ax.set(0, 0, 1), z)); }
const _qI = new THREE.Quaternion();

const pick = (...ns) => { const ok = ns.filter(n => clips[n]); return ok[Math.floor(Math.random() * ok.length)] || ns[0]; };
export function updateCharacter(ch, st, dt, far) {
  ch.skipAcc += dt;
  if (far && ch.skipAcc < (far === true ? 1 / 30 : far)) { if (ch.lift > 0.002) ch.root.position.y += ch.lift; return; }
  const adt = ch.skipAcc; ch.skipAcc = 0;
  const L = ch.last;
  if (st.kickT !== undefined && st.kickT < 0.2 && (L.kickT === undefined || st.kickT < L.kickT)) {
    const kt = st.kickType, moving = st.speed > 2.5;
    let name = 'pass';
    if (ch.isGK && (kt === 5 || kt === 3) && !st.wasThrowIn) name = kt === 5 ? pick('gkThrow', 'gkRoll') : 'gkKick';
    else if (kt === 2 && st.penalty && clips.penalty) name = 'penalty';
    else if (kt === 2 && (st.ballH || 0) > 1.45 && clips.bicycle && Math.random() < 0.35) name = 'bicycle';
    else if (kt === 2 && (st.ballH || 0) < 0.6 && clips.penalty && performance.now() - (ch.curlAt || -9e9) < 700) name = 'curl';
    else if (kt === 2 && (st.ballH || 0) > 0.6) name = 'shot';
    else if (kt === 2) name = moving ? 'shotRun' : pick('shot', 'shot2', 'shot3');
    else if (kt === 3) name = moving ? 'shotRun' : 'pass';
    else if (kt === 4) name = moving ? 'headerIP' : pick('header', 'header2');
    else if (kt === 5) name = 'throwIn';
    else if (kt === 1) name = moving ? 'passKick' : pick('pass', 'pass2');
    if (name === 'curl') { const i = info.penalty || { contact: 0.8 }; playOnce(ch, 'penalty', { start: Math.max(0, i.contact - 0.32 - st.kickT), speed: 1.2, full: true }); ch.one.left = Math.min(ch.one.left, 1.0); }
    else { const i = info[name] || { contact: 0 };
    playOnce(ch, name, { start: i.contact - 0.1 - st.kickT, speed: name === 'shotRun' ? 1.1 : 1 }); }
  }
  if (st.recvT !== undefined && st.recvT < 0.12 && !(L.recvT < 0.12) && !ch.one && st.speed < 3.2 && !ch.isGK) {
    const h = st.ballH || 0, n = h > 1.05 ? pick('recvChest', 'recvChest2') : h > 0.4 && clips.recvKnee ? pick('recvKnee', 'recvKnee2') : 'receive';
    const i = info[n] || { contact: 0.4 }; playOnce(ch, n, { start: Math.max(0, i.contact - 0.22 - st.recvT), speed: n === 'receive' ? 1.15 : 1.25 });
  }
  if (st.tackT !== undefined && st.tackT < 0.12 && !(L.tackT < 0.12)) {
    const lunge = st.slideT > 0, sl = lunge ? (clips.runSlide && (ch.isMe || Math.random() < 0.6) ? 'runSlide' : clips.slideTackle ? 'slideTackle' : clips.tackle2 ? 'tackle2' : null) : null, n = sl || (clips.pass ? 'pass' : 'shot3'), i = info[n] || { contact: 0.3 };
    if (sl) { playOnce(ch, sl, { start: sl === 'runSlide' ? 0.02 : 0.08, speed: sl === 'runSlide' ? 1.25 : 1.35, full: true, mirror: (st.ballSide || 1) < 0, fade: 0.1 }); ch.lungeK = 0; } else {
    playOnce(ch, n, { start: Math.max(0, Math.min(i.contact - (lunge ? 0.26 : 0.2), (i.dur || 0.6) - 0.6)), speed: lunge ? 1.15 : 1.45, mirror: (st.ballSide || 1) < 0, full: true }); ch.one.left = Math.min(ch.one.left, lunge ? 0.85 : 0.6); ch.lungeK = lunge ? 1 : 0.45; }
  }
  if (st.downT > 0 && !(L.downT > 0)) { if ((ch.sS || 0) > 3 && clips.hitLegs && Math.random() < 0.55) playOnce(ch, 'hitLegs', { start: 0.3, speed: 1.15, full: true, mirror: Math.random() < 0.5 }); else playOnce(ch, 'trip', { start: 0.15 }); }
  if (st.downT > 0 && ch.one && (ch.one.name === 'trip' || ch.one.name === 'hitLegs') && ch.one.left < 0.3 && st.downT > 1.2) playOnce(ch, 'fallen', { loop: true, fade: 0.25 });
  if (st.downT > 0 && st.downT < 1.15 && ch.one && ch.one.name === 'fallen') playOnce(ch, 'standUp', { speed: Math.max(1, (info.standUp?.dur || 1.7) / 1.15), fade: 0.2 });
  if (st.dive > 0 && !(L.dive > 0)) {
    const dn = info.gkDive2 && Math.random() < 0.45 ? 'gkDive2' : 'gkDive';
    const i = info[dn] || { side: 1, contact: 0.5 };
    const clipRight = i.side < 0; const mirror = (st.diveRight > 0) !== clipRight;
    playOnce(ch, dn, { start: Math.max(0, (i.low || 0.6) - 0.35), mirror, speed: 1.25 });
  }
  if (ch.cue === 'gkCatchPre') { ch.cue = null;
    if (!(ch.one && /gkDive|gkCatch|gkScoop/.test(ch.one.name))) {
      const cand = ['gkCatch', 'gkCatch2', 'gkCatch3', 'gkCatch4'].filter(c => clips[c]), ty = ch.cueY ?? 1.2;
      cand.sort((p, q) => Math.abs(((info[p] || {}).handY ?? 1.2) - ty) - Math.abs(((info[q] || {}).handY ?? 1.2) - ty));
      const n = ch.cueLow && clips.gkScoop ? 'gkScoop' : (cand.length > 1 && Math.random() < 0.35 ? cand[1] : cand[0]), i = info[n] || { contact: 0.5 };
      if (clips[n]) { playOnce(ch, n, { start: Math.max(0, i.contact - (ch.cueLead || 0.3) * 1.15), hold: true, fade: 0.1, speed: 1.15, upOK: true }); ch.one.pre = 0.9; } } }
  if (ch.cue) { const c = ch.cue; ch.cue = null;
    if (!(ch.one && /gkDive|gkCatch|gkScoop/.test(ch.one.name))) {
      const n = c === 'gkBlock' ? pick('gkBlock', 'gkBlock2', 'gkBlock3') : c;
      if (clips[n]) { const i = info[n] || { contact: 0.5 }; playOnce(ch, n, { start: c === 'gkBlock' ? Math.max(0, i.contact - 0.25) : 0, fade: 0.2 }); }
    } }
  if (st.placing && !L.placing && clips.gkPlace && !ch.one) playOnce(ch, 'gkPlace', { fade: 0.3 });
  if (ch.one && ch.one.name === 'gkPlace' && st.speed > 1) stopOnce(ch, 0.25);
  if (st.holding && !L.holding && !(ch.one && /gkCatch|gkScoop/.test(ch.one.name))) {
    if ((st.ballH || 1) < 0.45 && clips.gkScoop && !(ch.one && /gkDive/.test(ch.one.name))) { const i = info.gkScoop || { contact: 0.8 }; playOnce(ch, 'gkScoop', { start: Math.max(0, i.contact - 0.5), hold: true }); }
    else playOnce(ch, pick('gkCatch', 'gkCatch2', 'gkCatch3', 'gkCatch4'), { start: 0.2, hold: true });
  }
  if (st.celebrate > 0 && !(L.celebrate > 0)) { ch.celebNm = null; ch.celebDone = false; }
  if (ch.celebOn && !(ch.one && ch.one.celeb)) ch.celebOn = false;
  if (st.celebrate > 0 && st.speed < 1.2 && !ch.celebOn && !ch.celebDone && !(ch.one && !ch.one.loop && ch.one.left > 0.3 && !/^(clap|cheer|fistPump|excited|victory|receive)$/.test(ch.one.name))) {
    if (!ch.celebNm) { const set = CELEB_CLIPS[st.celebName] || ['celebrate', 'celebrate2', 'cheer', 'fistPump', 'victory', 'excited']; ch.celebNm = pick(...set.filter(n => clips[n]).concat(set.some(n => clips[n]) ? [] : ['celebrate'])); ch.celebStart = Math.random() * 2; }
    const nm = ch.celebNm, once = /^(slide|gkDive|bicycle|stumble|runSlide)$/.test(nm);
    if (clips[nm]) { playOnce(ch, nm, { loop: !once, hold: once, full: true, start: once ? 0 : ch.celebStart, fade: 0.35 }); ch.one.celeb = true; ch.celebOn = true; if (once) ch.celebDone = true; }
  }
  if (ch.celebOn && (!(st.celebrate > 0) || st.speed > 3.2)) { ch.celebOn = false; if (ch.one && ch.one.celeb) stopOnce(ch, 0.35); }
  if (!(st.celebrate > 0) && ch.one && ch.one.celeb) stopOnce(ch, 0.35);
  if (ch.isGK && !ch.one && st.speed < 0.3 && !st.holding && clips.gkDirect) { ch.gkIdleT = (ch.gkIdleT || 4 + Math.random() * 6) - adt; if (ch.gkIdleT <= 0) { ch.gkIdleT = 7 + Math.random() * 8; playOnce(ch, 'gkDirect', { start: Math.random() * 2, fade: 0.35 }); ch.one.left = Math.min(ch.one.left, 2.6); } }
  if (ch.isGK && ch.one && ch.one.name === 'gkDirect' && st.speed > 0.6) stopOnce(ch, 0.25);
  if (st.throwing && !L.throwing) { const i = info.throwIn || { contact: 1.5 }; const hold = i.hold ?? Math.max(0, i.contact - 0.35); playOnce(ch, 'throwIn', { start: Math.max(0, Math.min(i.contact - 0.9, hold - 0.45)), hold: true, fade: 0.35 }); ch.one.a.paused = false; ch.one.pauseAt = hold; }
  if (ch.one && ch.one.pauseAt !== undefined && st.throwing && ch.one.a.time >= ch.one.pauseAt) ch.one.a.paused = true;
  if (ch.one && ch.one.name === 'throwIn' && !st.throwing && ch.one.a.paused) { ch.one.a.paused = false; ch.one.pauseAt = undefined; }
  if (ch.isGK && ch.one && !ch.one.upper && st.speed > 0.7 && (ch.one.pre > 0 || (st.holding && /^gk(Catch\d?|Scoop)$/.test(ch.one.name)))) {
    const o = ch.one, pre = o.pre; ch.sS = Math.max(ch.sS || 0, 0.8);
    playOnce(ch, o.name, { start: Math.min(o.a.time, o.a.getClip().duration - 0.001), hold: true, fade: 0.15, speed: o.a.timeScale, upOK: true });
    if (ch.one && ch.one.upper) { ch.one.pre = pre; if (!(pre > 0)) ch.one.a.paused = o.a.time >= o.a.getClip().duration - 0.01; } else ch.one = o;
  }
  if (ch.one && ch.one.pre > 0) { ch.one.pre -= adt; if (st.holding) ch.one.pre = 0; else if (ch.one.pre <= 0 || st.dive > 0) stopOnce(ch, 0.3); }
  if (ch.one && /^gkCatch\d?$/.test(ch.one.name) && !st.holding && !(st.kickT < 0.5) && !(ch.one.pre > 0)) stopOnce(ch);
  if (ch.one && ch.one.name === 'slide' && !(st.slideT > 0) && st.speed > 3 && ch.one.left > 0.4) stopOnce(ch, 0.25);
  if (ch.one && /^(tackle2|slideTackle|runSlide)$/.test(ch.one.name) && !(st.slideT > 0) && st.speed > 3.2 && ch.one.a.time > (ch.one.name === 'runSlide' ? 0.7 : 1.0)) stopOnce(ch, 0.3);
  if (ch.one && (ch.one.name === 'fallen' || ch.one.name === 'trip' || ch.one.name === 'hitLegs' || ch.one.name === 'standUp') && !(st.downT > 0) && st.speed > 2) stopOnce(ch, 0.25);
  Object.assign(L, { placing: st.placing, recvT: st.recvT, tackT: st.tackT, kickT: st.kickT, slideT: st.slideT, downT: st.downT, dive: st.dive, holding: st.holding, celebrate: st.celebrate, throwing: st.throwing });

  let oneW = 0;
  if (ch.one) {
    if (!ch.one.a.paused) ch.one.left -= adt * 1;
    if (!ch.one.loop && !ch.one.hold && ch.one.left <= 0.25) { stopOnce(ch, 0.3); }
  }
  const LO = ch.loco, I = (n) => info[n] || { speed: 3, dur: 0.7, footPhase: 0 };
  const spd = (n, d) => { const v = I(n).speed; return v > 0.5 ? v : d; };
  const kS = 1 - Math.exp(-adt * 10);
  ch.sS = (ch.sS ?? st.speed) + (st.speed - (ch.sS ?? st.speed)) * kS;
  const fw0 = st.fwd ?? st.speed, sd0 = st.side ?? 0, dl = Math.hypot(fw0, sd0);
  if (dl > 0.15) { const kd = 1 - Math.exp(-adt * 8); ch.dF = (ch.dF ?? 1) + (fw0 / dl - (ch.dF ?? 1)) * kd; ch.dS = (ch.dS ?? 0) + (sd0 / dl - (ch.dS ?? 0)) * kd; }
  const sp = ch.sS, dn = Math.hypot(ch.dF ?? 1, ch.dS ?? 0) || 1, cf = (ch.dF ?? 1) / dn, cs = (ch.dS ?? 0) / dn;
  let wF = Math.max(0, cf) ** 2, wB = Math.max(0, -cf) ** 2, wL = Math.max(0, cs) ** 2, wR = Math.max(0, -cs) ** 2;
  const wt = wF + wB + wL + wR || 1; wF /= wt; wB /= wt; wL /= wt; wR /= wt;
  const nw = (k) => LO[k] === LO[k - 5] || (k === 6 && LO[6] === LO[1]);
  const sw = nw(6) ? 0.55 : spd(LO[6], 1.2), sj = Math.max(sw + 0.8, spd(LO[1], 3.0)), sr = Math.max(sj + 1.5, spd(LO[2], 6.0));
  const swb = LO[7] === LO[3] ? 0.5 : spd(LO[7], 1.0), sjb = Math.max(swb + 0.6, spd(LO[3], 2.4)), sws = LO[8] === LO[4] ? 0.5 : spd(LO[8], 1.0), sjs = Math.max(sws + 0.6, spd(LO[4], 2.4));
  const gait = (v, a, b, c) => {
    if (v <= 0.05) return [1, 0, 0, 0];
    if (v < a) { const t = v / a; return [1 - t, t, 0, 0]; }
    if (v < b) { const t = (v - a) / (b - a); return [0, 1 - t, t, 0]; }
    if (!c) return [0, 0, 1, 0];
    if (v < c) { const t = (v - b) / (c - b); return [0, 0, 1 - t, t]; }
    return [0, 0, 0, 1];
  };
  const gF = gait(sp, sw, sj, sr), gB = gait(sp, swb, sjb), gS = gait(sp, sws, sjs);
  const idleW = gF[0] * wF + gB[0] * wB + gS[0] * (wL + wR);
  const tgt = [idleW, gF[2] * wF, gF[3] * wF, gB[2] * wB, gS[2] * wL, gS[2] * wR, gF[1] * wF, gB[1] * wB, gS[1] * wL, gS[1] * wR];
  const kW = 1 - Math.exp(-adt * 14);
  for (let i = 0; i < 10; i++) ch.w[i] += (tgt[i] - ch.w[i]) * kW;
  const SPD = [0, sj, sr, sjb, sjs, sjs, nw(6) ? sj * 0.8 : sw, LO[7] === LO[3] ? sjb * 0.8 : swb, LO[8] === LO[4] ? sjs * 0.8 : sws, LO[9] === LO[5] ? sjs * 0.8 : sws];
  let wsum = 0, stride = 0; for (let i = 1; i < 10; i++) { wsum += ch.w[i]; stride += ch.w[i] * I(LO[i]).dur * SPD[i]; }
  stride = (wsum > 1e-3 ? stride / wsum : I(LO[6]).dur * sw) * ch.root.scale.y;
  if (sp > sr) stride *= Math.pow(sp / sr, 0.6);
  ch.phase = ((ch.phase || 0) + sp * adt / Math.max(0.3, stride)) % 1;
  let oneEff = ch.one ? ch.one.a.getEffectiveWeight() : 0;
  if (ch.fadeA) { const fw = ch.fadeA.isRunning() ? ch.fadeA.getEffectiveWeight() : 0; if (fw <= 0.001) ch.fadeA = null; else if (!ch.one) oneEff = 0; }
  oneEff = Math.min(1, oneEff);
  if (ch.one && ch.one.upper) oneEff = 0;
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
  { const wk = ch.one && !ch.one.upper ? 0.35 : 1;
    uprightBone(B.Spine2, 0.25 * wk); uprightBone(B.Neck, 0.55 * wk); uprightBone(B.Head, 0.6 * wk); }
  if (!ch.one || ch.one.name === 'receive') {
    const lk = 1 - Math.exp(-adt * 6);
    ch.leanF = (ch.leanF || 0) + ((Math.max(-0.12, Math.min(0.18, (st.accel || 0) * 0.025)) + Math.min(0.08, (ch.sS || 0) * 0.008)) - (ch.leanF || 0)) * lk;
    ch.leanS = (ch.leanS || 0) + (Math.max(-0.22, Math.min(0.22, -(st.turn || 0) * (ch.sS || 0) * 0.018)) - (ch.leanS || 0)) * lk;
    rot(B.Spine, ch.leanF * 0.6, 0, ch.leanS * 0.5); rot(B.Spine1, ch.leanF * 0.4, 0, ch.leanS * 0.5);
    if (st.look !== undefined && !ch.firstPerson) { ch.lookY = (ch.lookY || 0) + (Math.max(-1.0, Math.min(1.0, st.look)) - (ch.lookY || 0)) * (1 - Math.exp(-adt * 5)); rot(B.Neck, 0, ch.lookY * 0.4, 0); rot(B.Head, 0, ch.lookY * 0.5, 0); }
  }
  if (st.card) {
    ch.cardK = Math.min(1, (ch.cardK || 0) + adt * 4.5); const ck = ch.cardK, k = 1 + 2.7 * Math.pow(ck - 1, 3) + 1.7 * Math.pow(ck - 1, 2);
    rot(B.RightArm, 0, 0, -2.45 * k); if (B.RightForeArm) B.RightForeArm.quaternion.slerp(_qI, k * 0.9); rot(B.Spine1, -0.07 * k, 0, 0.06 * k);
    if (ch.prop) { ch.prop.visible = true; ch.prop.material.color.setHex(st.card === 2 ? 0xe00000 : 0xffdd00); ch.prop.material.emissive.setHex(st.card === 2 ? 0x400000 : 0x332800); }
  } else { ch.cardK = 0; if (ch.prop && ch.prop.isMesh) ch.prop.visible = false; }
  if (st.protest > 0.5 && clips.headShake && (!ch.one || ch.one.name !== 'headShake')) playOnce(ch, 'headShake', { loop: true, full: true, fade: 0.3 });
  else if (!(st.protest > 0.5) && ch.one && ch.one.name === 'headShake') stopOnce(ch, 0.3);
  if (st.protest > 0.01) { const k = st.protest; rot(B.RightArm, 0, 0, -1.05 * k); rot(B.LeftArm, 0, 0, 1.05 * k); rot(B.RightForeArm, 0, 0, -0.55 * k); rot(B.LeftForeArm, 0, 0, 0.55 * k); rot(B.Head, 0.12 * k, 0, 0); }
  if (st.shame) { ch.shameK = Math.min(1, (ch.shameK || 0) + adt * 2); const k = ch.shameK; rot(B.Neck, 0.3 * k, 0, 0); rot(B.Head, 0.4 * k, 0, 0); rot(B.Spine2, 0.12 * k, 0, 0); } else ch.shameK = 0;
  { const lt = st.slideT > 0 ? 1 : 0; ch.lungeA = (ch.lungeA || 0) + (lt * (ch.lungeK || 1) - (ch.lungeA || 0)) * (1 - Math.exp(-adt * (lt ? 14 : 6)));
    if (ch.lungeA > 0.01 && !(ch.one && /^(slideTackle|runSlide|tackle2)$/.test(ch.one.name))) { const k = ch.lungeA; rot(B.Spine, 0.22 * k, 0, 0); rot(B.Spine1, 0.16 * k, 0, 0); rot(B.LeftArm, 0, 0, 0.5 * k); rot(B.RightArm, 0, 0, -0.5 * k); } }
  if (st.stagger > 0 && !(ch.pStag > 0) && !st.downT) { const nm = (ch.sS || 0) > 2.5 ? 'stumble' : 'hitReact'; if (clips[nm]) { playOnce(ch, nm, { full: true, speed: nm === 'stumble' ? 1.1 : 1.25, mirror: Math.random() < 0.5 }); ch.stagClip = true; } else ch.stagClip = false; }
  if (st.miss > 0 && !(ch.pMiss > 0) && (ch.sS || 0) < 1.5 && clips.disappointed) { playOnce(ch, 'disappointed', { full: true, speed: 1.2, start: 0.2 }); ch.missClip = true; } else if (!(st.miss > 0)) ch.missClip = false;
  ch.pStag = st.stagger; ch.pMiss = st.miss;
  if (st.stagger > 0 && !ch.stagClip) { const t = 0.7 - st.stagger, k = Math.sin(Math.min(1, t / 0.7) * Math.PI) * (ch.stagSide || (ch.stagSide = Math.random() < 0.5 ? -1 : 1));
    rot(B.Spine, -0.12 * Math.abs(k), 0.25 * k, 0.12 * k); rot(B.Spine1, -0.08 * Math.abs(k), 0.18 * k, 0.08 * k); rot(B.Head, 0.1 * Math.abs(k), -0.2 * k, 0);
    rot(B.LeftArm, 0, 0, 0.9 * Math.abs(k)); rot(B.RightArm, 0, 0, -0.9 * Math.abs(k)); } else ch.stagSide = 0;
  if (st.miss > 0 && !ch.missClip) { const k = Math.min(1, (2.2 - st.miss) * 4, st.miss * 2.5);
    rot(B.RightArm, 0, 0.9 * k, -2.1 * k); rot(B.LeftArm, 0, -0.9 * k, 2.1 * k); rot(B.RightForeArm, 1.35 * k, 0, -2.0 * k); rot(B.LeftForeArm, 1.35 * k, 0, 2.0 * k); rot(B.Head, -0.25 * k, 0, 0); rot(B.Spine1, -0.08 * k, 0, 0); }
  if (st.shield) { ch.shK = (ch.shK || 0) + (st.shield - (ch.shK || 0)) * (1 - Math.exp(-adt * 8)); const k = ch.shK;
    if (Math.abs(k) > 0.02) { if (k > 0) rot(B.LeftArm, 0, -0.3 * k, 0.75 * k); else rot(B.RightArm, 0, 0.3 * k, 0.75 * k); rot(B.Spine1, 0, 0, -0.1 * k); } } else ch.shK = 0;
  if (ch.absorbT !== undefined && ch.absorbT < 0.5) { ch.absorbT += adt; const k = Math.sin(Math.min(1, ch.absorbT / 0.5) * Math.PI) * (ch.absorbA || 0.5) * (1 - ch.absorbT / 0.5 * 0.4);
    rot(B.Spine, -0.14 * k, 0, 0); rot(B.Spine1, -0.12 * k, 0, 0); rot(B.Neck, -0.08 * k, 0, 0); rot(B.LeftForeArm, 0, 0, 0.25 * k); rot(B.RightForeArm, 0, 0, -0.25 * k); }
  if (st.point) rot(B.LeftArm, 0, 0, 1.3);
  if (st.flag) rot(B.RightArm, 0, 0, -2.1);
  if (st.call && !ch.one) rot(B.RightArm, 0, 0, -2.0);
  { const gr = ch.one && /^(slideTackle|runSlide|tackle2|slide|hitLegs|trip|fallen|standUp|gkDive2?|gkScoop|bicycle)$/.test(ch.one.name) && B.LeftHand && B.RightHand;
    let need = 0;
    if (gr) { ch.root.updateMatrixWorld(true); const y1 = B.LeftHand.getWorldPosition(_gv).y, y2 = B.RightHand.getWorldPosition(_gv).y; need = Math.min(0.22, Math.max(0, 0.045 - Math.min(y1, y2))); }
    ch.lift = (ch.lift || 0) + (need - (ch.lift || 0)) * (1 - Math.exp(-adt * (need > (ch.lift || 0) ? 30 : 6)));
    if (ch.lift > 0.002) ch.root.position.y += ch.lift; }
}
const _gv = new THREE.Vector3();

export function animInfo() { return info; }

// 나무와 꽃: sculta 줄기 위 canopy_* 덩어리마다 Draw Things 잎 카드를 심는다. 계절에 따라 잎·색·꽃이 바뀐다
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Assets } from '../assets.js';
import { G } from '../gfx/uniforms.js';
import { patch } from '../gfx/materials.js';
import { hypot, makeRng } from '../util.js';

const L = 'leaf_broad', W1 = [1, 1, 1];
// tex: 봄·여름·가을·겨울에 쓸 잎 그림 두 장과 고르는 표, col: 계절별 잎 색, cover: 계절별 잎 크기(0=앙상)
const LEAF = {
  pine: { tex: ['leaf_pine', 'leaf_pine'], use: [0, 0, 0, 0], col: [[.060, .125, .040], [.050, .115, .036], [.070, .110, .036], [.050, .092, .042]], cover: [1, 1, 1, 1], n: 1.25, size: .74, flat: .5 },
  cherry: { tex: ['leaf_blossom', L], use: [0, 1, 1, 1], col: [[.80, .40, .45], [.085, .165, .035], [.46, .145, .045], [.2, .1, .05]], cover: [1, .96, .9, 0], n: 1, size: .62 },
  maple: { tex: ['leaf_maple', L], use: [1, 1, 0, 0], col: [[.20, .235, .045], [.075, .160, .030], [.62, .060, .030], [.2, .1, .05]], cover: [.86, 1, 1, 0], n: 1, size: .60 },
  ginkgo: { tex: ['leaf_ginkgo', 'leaf_ginkgo'], use: [0, 0, 0, 0], col: [[.21, .30, .055], [.105, .205, .035], [.84, .52, .035], [.2, .1, .05]], cover: [.84, 1, 1, 0], n: 1, size: .58 },
  zelkova: { tex: [L, L], use: [0, 0, 0, 0], col: [[.155, .245, .045], [.068, .150, .028], [.42, .185, .040], [.2, .1, .05]], cover: [.9, 1, 1, 0], n: .82, size: .74 },
  persimmon: { tex: [L, L], use: [0, 0, 0, 0], col: [[.17, .245, .045], [.075, .160, .030], [.48, .170, .035], [.2, .1, .05]], cover: [.86, 1, .72, 0], n: .8, size: .58 },
  plum: { tex: ['leaf_blossom', L], use: [0, 1, 1, 0], col: [[.92, .80, .74], [.095, .175, .035], [.40, .24, .045], [.90, .68, .68]], cover: [.86, .92, .8, .42], n: .85, size: .52 },
  camellia: { tex: [L, L], use: [0, 0, 0, 0], col: [[.040, .112, .026], [.036, .105, .024], [.036, .098, .024], [.036, .092, .028]], cover: [1, 1, 1, .94], n: 1.05, size: .50 },
  willow: { tex: ['leaf_willow', 'leaf_willow'], use: [0, 0, 0, 0], col: [[.250, .330, .060], [.110, .210, .038], [.46, .37, .065], [.2, .16, .06]], cover: [.94, 1, .92, .25], n: 1.15, size: .74, hang: 1 },
  bamboo: { tex: ['leaf_bamboo', 'leaf_bamboo'], use: [0, 0, 0, 0], col: [[.125, .240, .050], [.095, .215, .042], [.135, .215, .050], [.100, .165, .055]], cover: [1, 1, 1, .92], n: 1.0, size: .62 },
  bush: { tex: [L, L], use: [0, 0, 0, 0], col: [[.095, .185, .036], [.070, .150, .030], [.20, .155, .036], [.10, .09, .04]], cover: [.92, 1, .92, .34], n: .9, size: .34 },
  box: { tex: [L, L], use: [0, 0, 0, 0], col: [[.075, .160, .032], [.058, .135, .028], [.075, .130, .030], [.058, .098, .032]], cover: [1, 1, 1, .95], n: 1.3, size: .30 }
};
const T4 = [[1, 1, 1], [1.25, 1.12, .9], [.78, .92, .95], [1.12, .88, .82]], TREE = (name, leaf, r, extra = {}) => ({ name, kind: 'tree', model: 'tree_' + leaf, leaf, r, vars: T4, ...extra }), BUSH = (name, model, leaf, show, extra = {}) => ({ name, kind: 'bush', model, leaf, r: 0, show, vars: T4, ...extra }), PATCH = (name, model, extra) => ({ name, kind: 'patch', model, r: 0, ...extra });
export const PLANTS = {
  pine: TREE('소나무', 'pine', .3), cherry: TREE('벚나무', 'cherry', .24, { vars: [W1, [1.12, 1.35, 1.3], [1.05, .72, .82], [.95, .86, 1.12]] }), maple: TREE('단풍나무', 'maple', .24, { vars: [W1, [1.3, 2.4, 1], [.8, .8, .9], [1.2, 1.5, .8]] }), ginkgo: TREE('은행나무', 'ginkgo', .26), zelkova: TREE('느티나무 당산목', 'zelkova', .55), persimmon: TREE('감나무', 'persimmon', .22), plum: TREE('매화나무', 'plum', .2, { vars: [W1, [1, .55, .62], [1.05, .95, .8], [.95, .75, .85]] }), camellia: TREE('동백나무', 'camellia', .2, { show: [.6, 0, 0, 1] }), willow: TREE('버드나무', 'willow', .28), bamboo: TREE('대나무', 'bamboo', .5),
  azalea: BUSH('진달래', 'bush_azalea', 'bush', [1, 0, 0, 0], { vars: [W1, [1, .72, .92], [1.05, 1.6, 1.25], [.9, .75, 1.2]] }), mugunghwa: BUSH('무궁화', 'bush_mugunghwa', 'bush', [0, 1, .6, 0]), hydrangea: BUSH('수국', 'bush_hydrangea', 'bush', [.3, 1, .2, 0], { vars: [W1, [1.7, .8, .9], [1.2, .85, 1.1], [1.5, 1.3, 1]] }), boxwood: BUSH('회양목', 'bush_boxwood', 'box', null),
  wild: PATCH('들꽃', 'flower', { n: 15, rad: 1.0, h: [.75, 1.15], show: [1, 1, .55, 0], vars: [[[.95, .92, .84], [.93, .62, .20], [.72, .42, .72]], [[.90, .35, .38], [.94, .72, .72]], [[.36, .42, .86], [.62, .58, .90]], [[.95, .93, .88]]] }),
  yuchae: PATCH('유채꽃', 'flower', { n: 30, rad: 1.05, h: [1.5, 2.3], show: [1, .35, 0, 0], vars: [[[.96, .74, .06], [.95, .82, .12]], [[.98, .86, .30]], [[.92, .62, .05]], [[.95, .90, .55]]] }),
  cosmos: PATCH('코스모스', 'flower', { n: 20, rad: 1.0, h: [2.0, 3.0], show: [0, .3, 1, 0], vars: [[[.92, .48, .66], [.96, .88, .90], [.76, .22, .46]], [[.96, .92, .92]], [[.80, .20, .42]], [[.96, .66, .30]]] }),
  eoksae: PATCH('억새', 'reed', { n: 15, rad: .85, h: [.8, 1.25], show: null, vars: [[W1], [[1.1, .8, .7]], [[.85, .95, .8]], [[1.1, 1.05, .9]]] })
};

const vec = v => new THREE.Vector4(...v), SHOWN = show => `{float sh_=dot(seasonAt(vWp.xz),vec4(${show.map(v => v.toFixed(2))}));if(sh_<.5)discard;}`;

function leafMaterial(key, S) {
  const [a, b] = S.tex, un = { tA: { value: Assets.tex(a) }, tB: { value: Assets.tex(b) }, uUse: { value: vec(S.use) }, uCover: { value: vec(S.cover) }, uLeaf: { value: S.col.map(c => new THREE.Vector3(...c)) }, uMA: { value: new THREE.Vector3(...Assets.mean(a)) }, uMB: { value: new THREE.Vector3(...Assets.mean(b)) } };
  const VH = `attribute vec3 cen;attribute vec2 card;attribute float ao;varying vec2 vCard;varying float vAo;varying vec4 vSe;uniform sampler2D uNoise;uniform vec4 uSeasonA,uSeasonB,uCover;uniform vec3 uWave;
    vec4 seasonV(vec2 p){float n=texture2D(uNoise,p*.045).r*5.;return mix(uSeasonA,uSeasonB,smoothstep(1.5,-1.5,length(p-uWave.xy)+n-uWave.z));}`;
  const VB = `vCard=card;vAo=ao;{vec3 org=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz;vSe=seasonV(org.xz);float cv=dot(vSe,uCover);cv=mix(cv,smoothstep(ao*.5,ao*.5+.5,cv),step(cv,.8));transformed=cen+(position-cen)*cv;
    float gust=texture2D(uNoise,org.xz*.02+uTime*.05*vec2(1.,.4)).r-.40;float hk=clamp(cen.y*.22,0.,1.);transformed.xz+=vec2(1.,.45)*gust*uWind*hk*.30;transformed+=vec3(sin(uTime*2.1+cen.x*4.+org.x),sin(uTime*1.7+cen.z*5.),cos(uTime*1.9+cen.y*4.))*.018*uWind*(${S.hang ? '1.+3.*(1.-card.y)' : '1.'});}`;
  const PICK = 'vec4 ta=texture2D(tA,vCard),tb=texture2D(tB,vCard);float us=dot(vSe,uUse);vec4 lf=mix(ta,tb,step(.5,us));if(lf.a<.42)discard;';
  // 산책 중 카메라 앞을 가리는 잎은 성기게 비운다
  const NEAR = 'if(distance(vWp,cameraPosition)<.5+2.4*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583)))))discard;';
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .82 }); m.name = key;
  patch(m, {
    key: 'leaf' + key, uniforms: un, vHead: VH, vBegin: VB, snowK: .82, fHead: 'uniform sampler2D tA,tB;uniform vec4 uUse;uniform vec3 uLeaf[4],uMA,uMB;varying vec2 vCard;varying float vAo;varying vec4 vSe;',
    map: `${NEAR}${PICK}vec3 dt=mix(vec3(1.),lf.rgb/mix(uMA,uMB,step(.5,us)),.8);dt=mix(vec3(dot(dt,vec3(.33))),dt,.45);diffuseColor.rgb*=(uLeaf[0]*vSe.x+uLeaf[1]*vSe.y+uLeaf[2]*vSe.z+uLeaf[3]*vSe.w)*dt*mix(.45,1.18,vAo);`,
    fMid: 'normal=normalize((viewMatrix*vec4(normalize(vWn+vec3(0.,.12,0.)),0.)).xyz);',
    fEnd: 'totalEmissiveRadiance+=diffuseColor.rgb*uSunCol*.075*pow(max(dot(normalize(vWp-cameraPosition),uSunDir),0.),2.)*vAo;'
  });
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  d.onBeforeCompile = sh => { Object.assign(sh.uniforms, G, un); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime,uWind;${VH}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${VB}`); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tA,tB;uniform vec4 uUse;varying vec2 vCard;varying float vAo;varying vec4 vSe;').replace('#include <map_fragment>', PICK); }; d.customProgramCacheKey = () => 'leafd' + key;
  return { mat: m, depth: d };
}

/** 덩어리들의 겉면에 잎 카드를 붙인 지오메트리 */
function cards(parts, S, seed) {
  const R = makeRng(seed), P = [], N = [], U = [], C = [], A = [], I = [], lumps = parts.map(({ geo }) => { geo.computeBoundingBox(); const b = geo.boundingBox; return { c: b.getCenter(new THREE.Vector3()), s: b.getSize(new THREE.Vector3()).multiplyScalar(.5) }; }), all = new THREE.Box3(); lumps.forEach(l => all.expandByPoint(l.c)); const mid = all.getCenter(new THREE.Vector3()); mid.y -= .35;
  const n = new THREE.Vector3(), q = new THREE.Quaternion(), X = new THREE.Vector3(), Y = new THREE.Vector3(), p = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), v = new THREE.Vector3(), nn = new THREE.Vector3();
  for (const l of lumps) {
    const rr = (l.s.x + l.s.y + l.s.z) / 3, count = Math.max(5, Math.round(26 * S.n * Math.min(1.7, rr / .6))), size = S.size * Math.min(1.25, .55 + rr * .6);
    for (let i = 0; i < count; i++) {
      const y = 1 - (i + .5) / count * 2, a = i * 2.39996 + R() * .6, r = Math.sqrt(1 - y * y); n.set(Math.cos(a) * r, y * (1 - (S.flat || 0) * .3), Math.sin(a) * r); const k = .55 + .42 * Math.sqrt(R()); p.set(l.c.x + n.x * l.s.x * k, l.c.y + n.y * l.s.y * k, l.c.z + n.z * l.s.z * k); let sx = size * R.range(.8, 1.2), sy = sx;
      if (S.hang) { p.y -= .42 + R() * .5; sy = sx * 2.1; v.set(n.x, 0, n.z).normalize(); q.setFromUnitVectors(Z, v); } else { v.copy(n).add(nn.set(R() - .5, R() * .5, R() - .5).multiplyScalar(1.1)).normalize(); q.setFromUnitVectors(Z, v); }
      X.set(1, 0, 0).applyQuaternion(q); Y.set(0, 1, 0).applyQuaternion(q); if (!S.hang) { const t = S.flat ? R.range(-.4, .4) : R() * 6.28, cx = X.clone(); X.multiplyScalar(Math.cos(t)).addScaledVector(Y, Math.sin(t)); Y.multiplyScalar(Math.cos(t)).addScaledVector(cx, -Math.sin(t)); }
      nn.copy(n).multiplyScalar(.55).add(v.copy(p).sub(mid).normalize()).normalize(); const o = P.length / 3, low = Math.min(1, Math.max(0, .5 + (p.y - l.c.y) / (l.s.y * 2.4))), ao = Math.min(1, k * k * .55 + low * .62), fl = R() > .5 ? 1 : 0;
      for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(p.x + X.x * dx * sx / 2 + Y.x * dy * sy / 2, p.y + X.y * dx * sx / 2 + Y.y * dy * sy / 2, p.z + X.z * dx * sx / 2 + Y.z * dy * sy / 2); N.push(nn.x, nn.y, nn.z); U.push(fl ? (1 - dx) / 2 : (1 + dx) / 2, (1 + dy) / 2); C.push(p.x, p.y, p.z); A.push(ao); }
      I.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
  }
  const g = new THREE.BufferGeometry(), F = (k, a, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); F('position', P, 3); F('normal', N, 3); F('card', U, 2); F('cen', C, 3); F('ao', A, 1); g.setIndex(I); return g;
}

/** 자산을 읽은 뒤 한 번: 식물 모델을 배치기가 쓰는 목록으로 준비한다. 꽃은 '모델*'이라는 별도 키로 나눠 색을 따로 준다 */
export function prepareFlora() {
  const mats = {}; for (const k in LEAF) mats[k] = leafMaterial(k, LEAF[k]);
  const seasonal = new Map(), shown = (cls, show) => { const k = cls + show.join(); if (!seasonal.has(k)) { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide }); m.name = 'bloom' + k; patch(m, { key: m.name, snow: false, map: SHOWN(show) }); seasonal.set(k, m); } return seasonal.get(k); };
  const wrap = list => { const box = new THREE.Box3(); for (const { geo } of list) { geo.computeBoundingBox(); box.union(geo.boundingBox); } return { list, box, radius: Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z), height: box.max.y }; };
  const merge = ps => { const gs = ps.map(p => { const g = p.geo.clone(); g.deleteAttribute('glow'); return g; }); return gs.length > 1 ? mergeGeometries(gs) : gs[0]; };
  for (const [id, P] of Object.entries(PLANTS)) {
    const raw = Assets.raw[P.model], can = raw.filter(p => p.name.startsWith('canopy')), rest = raw.filter(p => !p.name.startsWith('canopy')), isBloom = p => P.show && (/bloom|petal|core/.test(p.name) || p.mat === 'petal' || P.kind === 'patch'), by = new Map(); for (const p of rest) if (!isBloom(p)) by.set(p.cls, [...(by.get(p.cls) || []), p]);
    const petals = rest.filter(p => isBloom(p) && !/stem|core/.test(p.name)), fixed = rest.filter(p => isBloom(p) && /stem|core/.test(p.name)); if (by.size) Assets.models[id + '|wood'] = wrap([...by].map(([cls, ps]) => ({ cls, geo: merge(ps) })));
    if (can.length) Assets.models[id + '|leaf'] = wrap([{ cls: 'leaf', geo: cards(can, LEAF[P.leaf], can.length * 31 + id.length), ...mats[P.leaf] }]);
    if (petals.length) { const g = merge(petals), c = g.attributes.color; if (P.kind === 'patch') for (let i = 0; i < c.count; i++) c.setXYZ(i, 1, 1, 1); Assets.models[id + '|bloom'] = wrap([{ cls: 'plain', geo: g, mat: shown('p', P.show) }]); } if (fixed.length) Assets.models[id + '|stem'] = wrap([{ cls: 'plain', geo: merge(fixed), mat: shown('p', P.show), noShadow: true }]);
  }
}

/** 식물 하나(또는 한 무더기)의 인스턴스 목록 */
export function plantList(o, H) {
  const P = PLANTS[o.k], tint = P.vars[(o.v || 0) % P.vars.length], R = makeRng(o.seed), out = [], s = o.s || 1, has = k => Assets.models[o.k + '|' + k];
  if (P.kind === 'patch') {
    for (let i = 0; i < P.n; i++) {
      const a = i * 2.39996 + R(), r = Math.sqrt((i + .5) / P.n) * P.rad * s * R.range(.85, 1.1), x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r, h = R.range(...P.h) * (.8 + .2 * s), y = H(x, z); if (y < .12) continue; const m = new THREE.Matrix4().makeRotationY(R() * 6.28).scale(new THREE.Vector3(1.05, h, 1.05)).setPosition(x, y - .02, z), c = tint[Math.floor(R() * tint.length)], j = .88 + R() * .24;
      if (P.kind === 'patch' && has('bloom')) out.push({ k: o.k + '|bloom', m, c: c.map(v => v * j) }, { k: o.k + '|stem', m }); else out.push({ k: o.k + '|wood', m, c: c.map(v => v * j) });
    } return out;
  }
  const m = new THREE.Matrix4().makeRotationY(o.rot || 0).scale(new THREE.Vector3(s, s * (.94 + R() * .12), s)).setPosition(o.x, o.y ?? H(o.x, o.z), o.z), j = .92 + R() * .16; out.push({ k: o.k + '|wood', m }); if (has('leaf')) out.push({ k: o.k + '|leaf', m, c: (P.kind === 'bush' && has('bloom') ? W1 : tint).map(v => v * j) }); if (has('bloom')) out.push({ k: o.k + '|bloom', m, c: P.kind === 'bush' ? tint : W1 }); return out;
}
export const plantSize = o => { const P = PLANTS[o.k], M = Assets.models[o.k + '|leaf'] || Assets.models[o.k + '|wood'] || Assets.models[o.k + '|bloom'], s = o.s || 1; return P.kind === 'patch' ? { r: P.rad * s, h: 1 } : { r: Math.min(M.radius, 2.2) * s * .8, h: M.height * s }; };

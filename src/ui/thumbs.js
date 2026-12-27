// 트레이의 작은 그림: 같은 렌더러로 물건 하나씩 그려 캔버스에 옮긴다
import * as THREE from 'three';
import { G } from '../gfx/uniforms.js';
import { Batch } from '../world/batch.js';
import { buildHouse } from '../world/house.js';
import { buildPath, WALLS } from '../world/lines.js';
import { plantList } from '../world/flora.js';
import { rig, SPIRITS } from '../world/critters.js';
import { Assets } from '../assets.js';
import { PROPS } from '../game/catalog.js';

const PX = 132, M = (x = 0, y = 0, z = 0, r = 0, s = 1) => new THREE.Matrix4().makeRotationY(r).scale(new THREE.Vector3(s, s, s)).setPosition(x, y, z);
export class Thumbs {
  constructor(game) { this.g = game; this.cache = new Map(); this.q = []; this.rt = new THREE.WebGLRenderTarget(PX, PX, { samples: 4, type: THREE.HalfFloatType }); this.cam = new THREE.PerspectiveCamera(22, 1, .1, 200); game.updaters.push(() => { for (let i = 0; i < 2 && this.q.length; i++) this.q.shift()(); }); }
  /** 캔버스를 바로 돌려주고 그림은 다음 프레임들에 채운다 */
  get(type, k, v = 0) { const c = document.createElement('canvas'); c.width = c.height = PX; const key = `${type}/${k}/${v}`, draw = src => c.getContext('2d').putImageData(src, 0, 0); if (this.cache.has(key)) draw(this.cache.get(key)); else this.q.push(() => { if (!this.cache.has(key)) this.cache.set(key, this.shoot(type, k, v)); draw(this.cache.get(key)); }); return c; }
  shoot(type, k, v) {
    const sc = new THREE.Scene(), b = new Batch(sc), sun = new THREE.DirectionalLight(0xfff0d8, 3.6), H = () => 0; sun.position.set(-4, 7, 5); sc.add(sun, new THREE.HemisphereLight(0xdfe9ff, 0xb8a888, 2.2)); let free = null, yaw = .55, el = .34;
    if (type === 'house') { const o = { style: k, shape: k === 'nugak' ? 'hex' : 'rect', w: k === 'nugak' ? 4 : 5.5, d: 4, floors: 1, v, seed: 3, shallow: 1 }, h = buildHouse(o); b.set(1, [...h.list, ...h.doors.map(d => ({ k: d.k, c: d.c, m: M(d.x, d.y, d.z, d.a) }))]); const g = h.mesher.build(true); sc.add(g); free = g; }
    else if (type === 'wall') b.set(1, [-1.02, 0, 1.02].map(x => ({ k: WALLS[k].model, m: M(x) }))); else if (type === 'path') { if (k === 'step') b.set(1, [[-.5, .5], [.1, 0], [.6, -.6]].map(([x, z], i) => ({ k: 'stone_step', m: M(x, 0, z, i) }))); else if (k === 'wood') b.set(1, buildPath({ k, pts: [[-1, 1.3], [1, -1.3]], seed: 2 }, { H, waterY: () => null }).list); else { const m = new THREE.Mesh(new THREE.BoxGeometry(1.7, .14, 2.8), new THREE.MeshStandardMaterial({ map: Assets.tex(k === 'soil' ? 'soil' : 'paving'), roughness: 1 })); m.rotation.y = -.3; sc.add(m); free = m; } }
    else if (type === 'plant') b.set(1, plantList({ t: 'plant', k, x: 0, z: 0, v, s: 1, seed: 5 }, H)); else if (type === 'prop') { b.set(1, [{ k: PROPS[k].model || 'prop_' + k, m: M() }]); yaw = .4; } else if (type === 'critter') { const { group } = rig('pet_' + k); sc.add(group); yaw = .75; el = .22; } else if (type === 'spirit') { const d = SPIRITS.find(s => s.id === k), { group } = rig('spirit', d.acc, d.tint); sc.add(group); yaw = .35; el = .16; }
    b.flush(); const box = new THREE.Box3(), t = new THREE.Box3(), mt = new THREE.Matrix4(); sc.updateMatrixWorld(true); sc.traverse(m => { if (!m.isMesh) return; m.geometry.boundingBox || m.geometry.computeBoundingBox(); if (m.isInstancedMesh) for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, mt); box.union(t.copy(m.geometry.boundingBox).applyMatrix4(mt)); } else box.union(t.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)); });
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), r = Math.max(s.y * .56, Math.hypot(s.x, s.z) * .46, .2), D = r / Math.tan(11 * Math.PI / 180) * 1.04; this.cam.position.set(c.x + Math.sin(yaw) * Math.cos(el) * D, c.y + Math.sin(el) * D, c.z + Math.cos(yaw) * Math.cos(el) * D); this.cam.lookAt(c); this.cam.near = D * .2; this.cam.far = D * 3; this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    // 계절·밤·비의 영향을 받지 않는 고른 빛에서 찍는다
    const keep = {}, set = (n, val) => { keep[n] = G[n].value; G[n].value = val; }, P = { cherry: 0, plum: 0, azalea: 0, yuchae: 0, mugunghwa: 1, hydrangea: 1, maple: 2, ginkgo: 2, persimmon: 2, cosmos: 2, camellia: 3 }[k] ?? (type === 'plant' ? 1 : 0), one = new THREE.Vector4(...[0, 1, 2, 3].map(i => +(i === P))); if (P === 3) one.set(1, 0, 0, 0); if (type === 'plant' || true) { set('uSeasonA', one); set('uSeasonB', one); } set('uNight', type === 'house' ? 0 : .15); set('uRain', 0); set('uFogDen', 0); set('uLampP', Array.from({ length: 12 }, () => new THREE.Vector4(0, -99, 0, 0)));
    const R = this.g.pipe.r, buf = new Uint16Array(PX * PX * 4), old = R.shadowMap.enabled; R.shadowMap.autoUpdate = false; R.setRenderTarget(this.rt); R.setClearColor(0, 0); R.clear(); R.render(sc, this.cam); R.readRenderTargetPixels(this.rt, 0, 0, PX, PX, buf); R.setRenderTarget(null); R.shadowMap.autoUpdate = true; for (const n in keep) G[n].value = keep[n];
    b.set(1, []); for (const e of b.keys.values()) for (const m of e.meshes || []) m.dispose(); free?.traverse?.(m => m.geometry?.dispose());
    const img = new ImageData(PX, PX), f = THREE.DataUtils.fromHalfFloat, g = x => Math.pow(Math.min(1, x * .92 / (x * .55 + .62)), 1 / 2.2) * 255; for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) { const i = (y * PX + x) * 4, j = ((PX - 1 - y) * PX + x) * 4, a = Math.min(1, f(buf[i + 3])); if (a <= 0) continue; for (let q = 0; q < 3; q++) img.data[j + q] = g(f(buf[i + q]) / a); img.data[j + 3] = a * 255; } return img;
  }
}

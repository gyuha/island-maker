// 모델 묶음과 텍스처를 읽는다. sculta 모델의 부품을 재질별로 합치고 상자 투영 UV를 입힌다
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { classOf, glowOf, grained, uvScale } from './gfx/materials.js';

const BASE = import.meta.env?.BASE_URL ?? '/';
const TILES = ['plaster', 'hwangto', 'wood', 'giwa', 'thatch', 'shingle', 'granite', 'basalt', 'fieldstone', 'cliff', 'grass', 'sand', 'soil', 'paving', 'dancheong', 'hanji', 'onggi', 'bark', 'ondol'];
const CARDS = ['leaf_broad', 'leaf_pine', 'leaf_blossom', 'leaf_maple', 'leaf_ginkgo', 'leaf_willow', 'leaf_bamboo'], PICS = ['minhwa_tiger', 'minhwa_sun'];

export const Assets = {
  textures: {}, meta: {}, raw: {}, models: {},
  tex(name) { const t = this.textures[name]; if (!t) throw new Error(`텍스처 없음: ${name}`); return t; },
  mean(name) { return this.meta[name].mean; },

  async load(onProgress) {
    const total = TILES.length * 2 + CARDS.length + PICS.length + 2; let done = 0; const tick = () => onProgress(++done / total);
    this.meta = await (await fetch(`${BASE}tex/meta.json`)).json(); tick();
    const loader = new THREE.TextureLoader();
    const one = async (name, srgb, wrap) => {
      const t = await loader.loadAsync(`${BASE}tex/${name}.webp`);
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      this.textures[name] = t; tick();
    };
    const pack = async () => {
      const buf = await (await fetch(`${BASE}models/models.pack`)).arrayBuffer(), n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), gl = new GLTFLoader();
      await Promise.all(Object.entries(head).map(async ([name, [at, len]]) => { this.raw[name] = this.parts(await gl.parseAsync(buf.slice(4 + n + at, 4 + n + at + len), '')); })); tick();
    };
    await Promise.all([pack(), ...TILES.flatMap(n => [one(n, true, true), one(n + '_n', false, true)]), ...CARDS.map(n => one(n, true, false)), ...PICS.map(n => one(n, true, false))]);
  },

  // glTF 장면 → [{name, mat, geo, pivot}] (위치는 모델 좌표로 굽는다)
  parts(gltf) {
    const out = []; gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(m => {
      if (!m.isMesh) return; const mat = m.material.name || 'plain', c = m.material.color; let node = m; while (!node.name && node.parent) node = node.parent;
      const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(), g = new THREE.BufferGeometry();
      g.setAttribute('position', src.attributes.position.clone()); g.setAttribute('normal', src.attributes.normal.clone()); g.applyMatrix4(m.matrixWorld);
      const n = g.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n).fill(glowOf(mat)), 1));
      const cls = classOf(mat); boxUV(g, uvScale(cls), grained(cls), cls === 'thatch' || cls === 'bark');
      out.push({ name: node.name || m.name, mat, cls, geo: g, pivot: new THREE.Vector3().setFromMatrixPosition(m.matrixWorld) });
    });
    return out;
  },

  /** 부품을 움직이는 것(이름이 pat에 맞는 것)과 나머지로 나눈다. still: 배치기용 모델 이름 */
  split(name, pat) {
    const key = name + '|still'; if (this.models[key + 'm']) return this.models[key + 'm']; const re = new RegExp(pat), mv = this.raw[name].filter(p => re.test(p.name)), rest = this.raw[name].filter(p => !re.test(p.name)), pv = mv[0].pivot;
    const join = (ps, off) => { const by = new Map(); for (const p of ps) by.set(p.cls, [...(by.get(p.cls) || []), p.geo]); return [...by].map(([cls, gs]) => { const geo = gs.length > 1 ? mergeGeometries(gs) : gs[0].clone(); if (off) geo.translate(-off.x, -off.y, -off.z); if (cls !== 'glow') geo.deleteAttribute('glow'); return { cls, geo }; }); };
    if (rest.length) this.models[key] = { list: join(rest) }; return this.models[key + 'm'] = { still: rest.length ? key : null, move: { pivot: pv, list: join(mv, pv) } };
  },

  /** 움직이지 않는 모델: 재질별로 합친 지오메트리 목록 */
  model(name) {
    if (this.models[name]) return this.models[name];
    const parts = this.raw[name]; if (!parts) throw new Error(`모델 없음: ${name}`);
    const by = new Map(); for (const p of parts) { if (p.name.startsWith('canopy')) continue; if (!by.has(p.cls)) by.set(p.cls, []); by.get(p.cls).push(p.geo); }
    const list = [...by].map(([cls, gs]) => { const geo = gs.length > 1 ? mergeGeometries(gs) : gs[0]; if (cls !== 'glow') geo.deleteAttribute('glow'); return { cls, geo }; });
    const box = new THREE.Box3(); for (const { geo } of list) { geo.computeBoundingBox(); box.union(geo.boundingBox); }
    return this.models[name] = { list, box, radius: Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z), height: box.max.y };
  }
};

// 삼각형마다 가장 넓게 보이는 축으로 투영. 결이 있는 재질은 긴 축을 따라 결을 세운다
function boxUV(g, scale, grain, roundOk) {
  const p = g.attributes.position, n = p.count, uv = new Float32Array(n * 2), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nm = new THREE.Vector3();
  g.computeBoundingBox(); const s = g.boundingBox.getSize(new THREE.Vector3()), ct = g.boundingBox.getCenter(new THREE.Vector3()), dims = [s.x, s.y, s.z], long = dims.indexOf(Math.max(...dims));
  const round = roundOk && Math.abs(s.x - s.z) < s.x * .06 && s.x > .6;
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); nm.copy(b).sub(a).cross(c.clone().sub(a)); const w = [Math.abs(nm.x), Math.abs(nm.y), Math.abs(nm.z)], ax = w.indexOf(Math.max(...w));
    const base = Math.atan2(a.z - ct.z, a.x - ct.x);
    for (let k = 0; k < 3; k++) {
      const q = [a, b, c][k], v = [q.x, q.y, q.z]; let u, t;
      if (round) { let th = Math.atan2(q.z - ct.z, q.x - ct.x); if (th - base > Math.PI) th -= Math.PI * 2; if (base - th > Math.PI) th += Math.PI * 2; const r = Math.hypot(q.x - ct.x, q.z - ct.z); u = th * s.x * .32; t = q.y * .6 - r; }
      else { const o = [0, 1, 2].filter(j => j !== ax); let up = o.includes(1) ? 1 : 2; if (grain && o.includes(long)) up = long; t = v[up]; u = v[o.find(j => j !== up)]; }
      uv[(i + k) * 2] = u * scale; uv[(i + k) * 2 + 1] = t * scale;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

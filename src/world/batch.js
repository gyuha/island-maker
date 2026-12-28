// 같은 모델을 한 번에 그리는 배치기. 주인(물체 id)별로 행렬 묶음을 맡기면 모델마다 하나로 합친다
import * as THREE from 'three';
import { Assets } from '../assets.js';
import { material } from '../gfx/materials.js';

export class Batch {
  constructor(scene) { this.scene = scene; this.keys = new Map(); this.dirty = new Set(); this.byOwner = new Map(); this.special = {}; }
  /** list: [{k:모델이름('#lit' 붙이면 밤에 빛남), m:Matrix4, c?:[r,g,b]}] */
  set(owner, list) {
    const group = new Map(); for (const it of list) { let g = group.get(it.k); if (!g) group.set(it.k, g = []); g.push(it); }
    for (const k of this.byOwner.get(owner) || []) if (!group.has(k)) { this.keys.get(k).owners.delete(owner); this.dirty.add(k); }
    for (const [k, items] of group) {
      const M = new Float32Array(items.length * 16), C = new Float32Array(items.length * 3); items.forEach((it, i) => { M.set(it.m.elements, i * 16); C.set(it.c || [1, 1, 1], i * 3); });
      let e = this.keys.get(k); if (!e) this.keys.set(k, e = { owners: new Map(), meshes: null, cap: 0 }); e.owners.set(owner, { M, C, n: items.length }); this.dirty.add(k);
    }
    if (group.size) this.byOwner.set(owner, [...group.keys()]); else this.byOwner.delete(owner);
  }
  remove(owner) { this.set(owner, []); }
  flush() {
    for (const k of this.dirty) {
      const e = this.keys.get(k); let n = 0; for (const o of e.owners.values()) n += o.n;
      if (n > e.cap || !e.meshes) {
        for (const m of e.meshes || []) { this.scene.remove(m); m.dispose(); }
        e.cap = Math.max(16, Math.ceil(n * 1.4)); const [name, lit] = k.split('#');
        e.meshes = Assets.model(name).list.map(({ cls, geo, mat, depth, noShadow }) => {
          const m = new THREE.InstancedMesh(geo, mat || material(cls, !!lit), e.cap); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(e.cap * 3), 3);
          m.castShadow = !noShadow && cls !== 'glow'; m.receiveShadow = true; m.frustumCulled = false; if (depth) m.customDepthMaterial = depth; this.scene.add(m); return m;
        });
      }
      for (const m of e.meshes) { let at = 0; for (const o of e.owners.values()) { m.instanceMatrix.array.set(o.M, at * 16); m.instanceColor.array.set(o.C, at * 3); at += o.n; } m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
    } this.dirty.clear();
  }
}

/** 재질별 상자·면을 모아 하나의 지오메트리로 만든다 (집 벽처럼 크기가 변하는 것) */
export class Mesher {
  constructor() { this.b = new Map(); }
  bucket(cls) { let b = this.b.get(cls); if (!b) this.b.set(cls, b = { p: [], n: [], u: [], c: [], i: [] }); return b; }
  /** 중심 (x,y,z), 크기 (sx,sy,sz), y축 회전 ry, 색 */
  box(cls, col, x, y, z, sx, sy, sz, ry = 0, uv = 1) {
    if (sx < .004 || sy < .004 || sz < .004) return; const b = this.bucket(cls), c = Math.cos(ry), s = Math.sin(ry), hx = sx / 2, hy = sy / 2, hz = sz / 2;
    for (const [nx, ny, nz, ux, uy, uz, vx, vy, vz] of FACES) {
      const o = b.p.length / 3; for (const [a, d] of CORN) { const lx = nx * hx + ux * a * hx + vx * d * hx, ly = ny * hy + uy * a * hy + vy * d * hy, lz = nz * hz + uz * a * hz + vz * d * hz; b.p.push(x + lx * c + lz * s, y + ly, z - lx * s + lz * c); b.n.push(nx * c + nz * s, ny, -nx * s + nz * c); b.c.push(...col); const wx = x * c - z * s + lx, wz = x * s + z * c + lz; b.u.push((Math.abs(nx) ? wz : wx) * uv, (Math.abs(ny) ? wz : y + ly) * uv); }
      b.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
  }
  /** 격자 면: P(i,j)→[x,y,z], UV(i,j)→[u,v] */
  grid(cls, col, nu, nv, P, UV, flip = false) {
    const b = this.bucket(cls), o = b.p.length / 3, n0 = b.n.length, pts = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = P(i / nu, j / nv); pts.push(q); b.p.push(...q); b.u.push(...UV(i / nu, j / nv)); b.c.push(...col); }
    const A = (i, j) => pts[Math.max(0, Math.min(nv, j)) * (nu + 1) + Math.max(0, Math.min(nu, i))], sg = flip ? -1 : 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = A(i - 1, j), d = A(i + 1, j), e = A(i, j - 1), f = A(i, j + 1), u = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], v = [f[0] - e[0], f[1] - e[1], f[2] - e[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; b.n.push(n[0] / l * sg, n[1] / l * sg, n[2] / l * sg); }
    // 한 점으로 모인 줄(박공 꼭대기 등)은 법선을 못 구한다. 길이 0이면 셰이더에서 NaN이 되므로 옆줄 것을 빌린다
    const w = (nu + 1) * 3, N = b.n; for (let k = n0; k < N.length; k += 3) if (Math.hypot(N[k], N[k + 1], N[k + 2]) < .5) { const q = k - n0 >= w ? k - w : k + w; for (let c = 0; c < 3; c++) N[k + c] = N[q + c]; }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = o + j * (nu + 1) + i; if (flip) b.i.push(k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2); else b.i.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); }
  }
  build(lit) {
    const g = new THREE.Group(); for (const [cls, b] of this.b) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); geo.setIndex(b.i); const m = new THREE.Mesh(geo, material(cls, lit)); m.castShadow = m.receiveShadow = true; g.add(m); } return g;
  }
}
const CORN = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
// [법선, u축, v축] — u×v = 법선
const FACES = [[1, 0, 0, 0, 0, -1, 0, 1, 0], [-1, 0, 0, 0, 0, 1, 0, 1, 0], [0, 1, 0, 1, 0, 0, 0, 0, -1], [0, -1, 0, 1, 0, 0, 0, 0, 1], [0, 0, 1, 1, 0, 0, 0, 1, 0], [0, 0, -1, -1, 0, 0, 0, 1, 0]];

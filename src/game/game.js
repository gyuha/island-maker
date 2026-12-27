// 게임의 중심: 장면, 놓인 물체의 저장소, 되돌리기, 매 프레임 갱신
import * as THREE from 'three';
import { G } from '../gfx/uniforms.js';
import { Pipeline, makeNoise } from '../gfx/pipeline.js';
import { Sky } from '../gfx/sky.js';
import { Field } from '../world/field.js';
import { Ground } from '../world/ground.js';
import { Batch } from '../world/batch.js';
import { build, drawPaths, reach } from './objects.js';
import { clamp, damp, hypot } from '../util.js';

const UNDO_MAX = 40;

export class Game {
  constructor(canvas) {
    this.pipe = new Pipeline(canvas); G.uNoise.value = makeNoise(); this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, .3, 700);
    this.sky = new Sky(this.scene); this.field = new Field(); this.ground = new Ground(this.scene, this.field); this.batch = new Batch(this.scene);
    this.view = { x: 0, z: 1, y: .8, dist: 58, yaw: .42, pitch: .56 }; this.goal = { ...this.view };
    this.objs = new Map(); this.built = new Map(); this.nextId = 1; this.undoStack = []; this.redoStack = []; this.time = 0; this.updaters = []; this.lampClock = 0; this.listeners = {};
  }
  on(ev, fn) { (this.listeners[ev] ||= []).push(fn); } emit(ev, ...a) { for (const f of this.listeners[ev] || []) f(...a); }

  // ---- 물체 저장소 ----
  add(o) { o.id ||= this.nextId++; o.seed ??= o.id * 7919; this.objs.set(o.id, o); this.refresh(o); return o; }
  remove(id) { const b = this.built.get(id); if (b) this.dispose(id, b); const o = this.objs.get(id); this.objs.delete(id); if (o?.t === 'path') this.paths(); }
  dispose(id, b) { this.batch.remove(id); if (b.group) { this.scene.remove(b.group); b.group.traverse(m => m.geometry?.dispose()); } b.free?.(); this.built.delete(id); }
  refresh(o) {
    const old = this.built.get(o.id); if (old) this.dispose(o.id, old); const b = build(o, this); this.built.set(o.id, b); b.gy = this.field.H(o.x ?? 0, o.z ?? 0);
    this.batch.set(o.id, b.list); if (b.group) this.scene.add(b.group); if (o.t === 'path') this.paths(); return b;
  }
  paths() { drawPaths(this); this.ground.mask.needsUpdate = true; }
  /** 지형이 바뀐 자리의 물체를 땅에 다시 앉힌다 */
  settle(x = 0, z = 0, r = 1e9) { for (const o of [...this.objs.values()]) { if (o.t === 'house' || o.x === undefined) { if (o.pts && o.pts.some(p => hypot(p[0] - x, p[1] - z) < r + 2)) this.refresh(o); continue; } if (hypot(o.x - x, o.z - z) < r + 1 && Math.abs(this.built.get(o.id).gy - this.field.H(o.x, o.z)) > .004) this.refresh(o); } }

  // ---- 되돌리기 ----
  state(withField) { return { objs: JSON.stringify([...this.objs.values()]), next: this.nextId, field: withField ? this.field.snapshot() : null }; }
  /** 바꾸기 직전에 부른다. 땅을 건드리는 일이면 withField=true */
  begin(withField = false) { this.pending = this.state(withField); }
  commit() { if (!this.pending) return; this.undoStack.push(this.pending); if (this.undoStack.length > UNDO_MAX) this.undoStack.shift(); this.redoStack.length = 0; this.pending = null; this.emit('change'); }
  cancel() { if (this.pending) { this.apply(this.pending); this.pending = null; } }
  undo() { return this.swap(this.undoStack, this.redoStack); } redo() { return this.swap(this.redoStack, this.undoStack); }
  swap(from, to) { const s = from.pop(); if (!s) return false; to.push(this.state(!!s.field)); this.apply(s); this.emit('change'); return true; }
  apply(s) {
    if (s.field) { this.field.restore(s.field); this.ground.sync(); } const next = new Map(JSON.parse(s.objs).map(o => [o.id, o])); this.nextId = s.next;
    for (const [id, o] of [...this.objs]) if (!next.has(id)) this.remove(id);
    for (const [id, o] of next) if (JSON.stringify(this.objs.get(id)) !== JSON.stringify(o)) { this.objs.set(id, o); this.refresh(o); }
    if (s.field) this.settle(); this.paths();
  }
  clear() { for (const id of [...this.objs.keys()]) this.remove(id); this.undoStack.length = this.redoStack.length = 0; }

  // ---- 고르기 ----
  ray(px, py) { const v = new THREE.Vector3(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2, .5).unproject(this.cam), o = this.cam.position, d = v.sub(o).normalize(); return { o, d }; }
  groundAt(px, py, water = false) { const { o, d } = this.ray(px, py); return this.field.raycast(o, d, water); }
  pick(px, py, types) {
    const { o, d } = this.ray(px, py), g = this.field.raycast(o, d, true); let best = null, bt = g ? g.t + .6 : 1e9;
    for (const [id, ob] of this.objs) { if (types && !types.includes(ob.t)) continue; const b = this.built.get(id), h = reach(ob, b, o, d, this); if (h && h.t < bt) { bt = h.t; best = { o: ob, ...h }; } }
    return best;
  }

  // ---- 매 프레임 ----
  lamps() {
    const f = this.walking?.pos || { x: this.view.x, z: this.view.z }, all = []; for (const b of this.built.values()) for (const l of b.lamps || []) all.push([hypot(l[0] - f.x, l[2] - f.z) - l[3] * .6, l]); all.sort((a, b) => a[0] - b[0]);
    const k = G.uNight.value; for (let i = 0; i < 12; i++) { const l = all[i]?.[1]; G.uLampP.value[i].set(...(l && k > .01 ? [l[0], l[1], l[2], l[3] * 1.35] : [0, -99, 0, 0])); if (l) G.uLampC.value[i].set(l[4], l[5], l[6]).multiplyScalar(k * 1.5); }
  }
  placeCam() {
    const v = this.view, c = Math.cos(v.pitch), s = Math.sin(v.pitch); this.cam.position.set(v.x + Math.sin(v.yaw) * c * v.dist, v.y + s * v.dist, v.z + Math.cos(v.yaw) * c * v.dist); this.cam.position.y = Math.max(this.cam.position.y, this.field.H(this.cam.position.x, this.cam.position.z) + .6, .5);
    this.cam.lookAt(v.x, v.y, v.z); this.pipe.focus = v.dist;
  }
  update(dt) {
    this.time += dt; G.uTime.value = this.time; const v = this.view, g = this.goal; g.y = Math.max(.4, this.field.H(g.x, g.z) * .7);
    if (!this.walking) { for (const k of ['x', 'z', 'y', 'dist', 'pitch', 'yaw']) v[k] = damp(v[k], g[k], 9, dt); this.placeCam(); }
    for (const f of this.updaters) f(dt); this.cam.updateMatrixWorld();
    const s = this.sky.sun.shadow.camera, half = clamp(Math.ceil((this.walking ? 26 : v.dist * .52) / 6) * 6, 18, 48); if (s.right !== half) { s.left = s.bottom = -half; s.right = s.top = half; s.updateProjectionMatrix(); }
    this.sky.update(dt, this.walking ? this.walking.pos : v); if ((this.lampClock -= dt) < 0) { this.lampClock = .2; this.lamps(); } this.batch.flush();
  }
  frame(dt) { this.update(dt); this.pipe.render(this.scene, this.cam); }
  resize() { this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix(); this.pipe.resize(); }
}

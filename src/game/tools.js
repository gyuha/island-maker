// 도구 11종: 포인터 입력을 섬의 변화로 바꾼다
import * as THREE from 'three';
import { CATALOG, CRITTERS, PROPS } from './catalog.js';
import { footprint, STYLES } from '../world/house.js';
import { PLANTS } from '../world/flora.js';
import { distTo } from './objects.js';
import { angleTo, clamp, hypot, resample, simplify } from '../util.js';

export const TOOLS = [
  { id: 'hand', name: '손', tip: '물체를 끌어 옮기고, 지붕을 위로 당기면 층이 올라가요' }, { id: 'isle', name: '섬', tip: '바다를 문지르면 땅이 솟아나요' }, { id: 'house', name: '한옥', tip: '풀밭에서 끌어 집터를 잡아요' }, { id: 'wall', name: '담', tip: '끌어서 담을 둘러요. 길이 지나면 문이 생겨요' }, { id: 'path', name: '길', tip: '끌어서 길을 내요. 물 위로 가면 다리가 돼요' }, { id: 'land', name: '땅', tip: '누르고 있으면 땅이 솟거나 꺼져요' },
  { id: 'water', name: '물', tip: '끌어서 시내를 내거나 연못을 파요' }, { id: 'plant', name: '초목', tip: '눌러서 심고, 끌면 여러 그루를 심어요' }, { id: 'prop', name: '살림', tip: '눌러서 놓고, 누른 채 돌리면 방향이 바뀌어요' }, { id: 'critter', name: '동물', tip: '눌러서 데려와요' }, { id: 'erase', name: '지우개', tip: '문지르면 지워져요' }
];
const BRUSH = { isle: [2, 8, 4], land: [1.2, 6, 2.6], water: [.8, 4, 1.4], erase: [.5, 4, .9] }, q5 = v => Math.round(v * 2) / 2, FAR = 41;

export class Tools {
  constructor(game, el) {
    this.g = game; this.el = el; this.id = 'hand'; this.kind = Object.fromEntries(Object.entries(CATALOG).map(([k, v]) => [k, Object.keys(v)[0]])); this.variant = 0; this.size = Object.fromEntries(Object.entries(BRUSH).map(([k, v]) => [k, v[2]])); this.shape = 'rect'; this.keys = new Set(); this.touch = new Map(); this.sel = null; this.cur = null; this.off = false;
    const on = (t, e, f, o) => t.addEventListener(e, f, o); on(el, 'pointerdown', e => this.down(e)); on(window, 'pointermove', e => this.move(e)); on(window, 'pointerup', e => this.up(e)); on(window, 'pointercancel', e => this.up(e)); on(el, 'wheel', e => this.wheel(e), { passive: false }); on(el, 'contextmenu', e => e.preventDefault());
    on(window, 'keydown', e => this.key(e, true)); on(window, 'keyup', e => this.key(e, false)); on(window, 'blur', () => this.keys.clear()); game.updaters.push(dt => this.tick(dt));
  }
  set(id) { this.finish(); this.id = id; this.select(null); this.g.emit('tool', id); }
  choose(k) { this.kind[this.id] = k; this.g.emit('tool', this.id); }
  select(o) { this.sel = o ? o.id : null; this.g.emit('select', o); }
  get selected() { return this.sel ? this.g.objs.get(this.sel) : null; }
  brushOf() { return this.id === 'water' && this.kind.water !== 'dry' ? null : this.size[this.id]; }

  // ---- 카메라 ----
  wheel(e) { e.preventDefault(); if (this.g.walking) return this.g.walking.zoom(e.deltaY); if (e.shiftKey && this.size[this.id]) { const [a, b] = BRUSH[this.id]; this.size[this.id] = clamp(this.size[this.id] * Math.exp(-(e.deltaY || e.deltaX) * .0015), a, b); this.g.emit('brush'); return; } const v = this.g.goal; v.dist = clamp(v.dist * Math.exp(e.deltaY * .0011), 9, 110); this.bound(); }
  pan(dx, dy) { const v = this.g.goal, k = v.dist * .0011, c = Math.cos(v.yaw), s = Math.sin(v.yaw), a = -dx * k, b = -dy * k / Math.max(.45, Math.sin(v.pitch)); v.x += a * c + b * s; v.z += -a * s + b * c; this.bound(); }
  orbit(dx, dy) { const v = this.g.goal; v.yaw -= dx * .0055; v.pitch = clamp(v.pitch + dy * .0042, .10, 1.42); }
  bound() { const v = this.g.goal, d = hypot(v.x, v.z); if (d > 42) { v.x *= 42 / d; v.z *= 42 / d; } }

  // ---- 포인터 ----
  down(e) {
    if (this.off) return; this.el.setPointerCapture?.(e.pointerId); if (document.activeElement !== document.body) document.activeElement?.blur?.(); this.g.emit('touch');
    if (e.pointerType === 'touch') { this.touch.set(e.pointerId, [e.clientX, e.clientY]); if (this.touch.size === 2) { this.abort(); this.drag = { mode: 'pinch' }; return; } if (this.touch.size > 2) return; }
    this.at = [e.clientX, e.clientY]; this.from = [e.clientX, e.clientY]; this.moved = 0;
    if (this.g.walking) { this.drag = { mode: 'look' }; return; } if (e.button === 2) { this.drag = { mode: 'orbit' }; return; } if (e.button === 1 || this.keys.has('Space')) { this.drag = { mode: 'pan' }; return; } if (e.button === 0) this.start(e.clientX, e.clientY);
  }
  move(e) {
    if (e.pointerType === 'touch' && this.touch.has(e.pointerId)) { const old = this.touch.get(e.pointerId); if (this.drag?.mode === 'pinch') { const o = [...this.touch.entries()].find(([k]) => k !== e.pointerId)?.[1]; if (o) { const d0 = hypot(old[0] - o[0], old[1] - o[1]), d1 = hypot(e.clientX - o[0], e.clientY - o[1]), a0 = Math.atan2(old[1] - o[1], old[0] - o[0]), a1 = Math.atan2(e.clientY - o[1], e.clientX - o[0]); this.g.goal.dist = clamp(this.g.goal.dist * d0 / Math.max(20, d1), 9, 110); this.g.goal.yaw += angleTo(a0, a1); this.pan((e.clientX - old[0]) / 2, (e.clientY - old[1]) / 2); } } this.touch.set(e.pointerId, [e.clientX, e.clientY]); if (this.drag?.mode === 'pinch') return; }
    const dx = e.clientX - (this.at?.[0] ?? e.clientX), dy = e.clientY - (this.at?.[1] ?? e.clientY); this.at = [e.clientX, e.clientY]; this.inside = e.target === this.el; if (!this.drag) return; this.moved += Math.abs(dx) + Math.abs(dy);
    if (this.drag.mode === 'orbit') this.orbit(dx, dy); else if (this.drag.mode === 'pan') this.pan(dx, dy); else if (this.drag.mode === 'look') this.g.walking?.look(dx, dy); else this.go(e.clientX, e.clientY, dx, dy);
  }
  up(e) { this.touch.delete(e.pointerId); if (!this.drag) return; const d = this.drag; this.drag = null; if (['orbit', 'pan', 'pinch'].includes(d.mode)) return; if (d.mode === 'look') { if (this.moved < 6) this.tap(e.clientX, e.clientY); return; } this.end(d, e.clientX, e.clientY); }
  abort() { if (this.drag?.live) { this.g.cancel(); } this.drag = null; }
  finish() { if (this.drag?.live) { const d = this.drag; this.drag = null; this.end(d, ...this.at); } }

  /** 도깨비나 동물을 눌러 인사한다 */
  tap(x, y) { const { o, d } = this.g.ray(x, y), s = this.g.spirits.pick(o, d); if (s) { this.g.spirits.greet(s.s); this.g.emit('sound', 'spirit'); return true; } const c = this.g.pick(x, y, ['critter']); if (c) { this.g.built.get(c.o.id).critter.greet(); this.g.emit('voice', c.o.k); return true; } return false; }

  start(x, y) {
    const g = this.g, T = this.id, p = g.groundAt(x, y, true), land = g.groundAt(x, y); if (T === 'hand') return this.grab(x, y); if (!p) return; const k = this.kind[T];
    if (T === 'isle') { g.begin(true); this.drag = { mode: 'isle', live: true, last: null }; this.paint(0); }
    else if (T === 'land' || (T === 'water' && k === 'dry')) { g.begin(true); this.drag = { mode: T === 'land' ? 'land' : 'dry', live: true, ref: land?.y ?? 0, seen: [] }; }
    else if (T === 'water') { if (g.field.waterY(p.x, p.z) === 0) return this.no('여기는 이미 바다예요'); g.begin(true); this.drag = { mode: k, live: true, pts: [[p.x, p.z]] }; }
    else if (T === 'house') { if (hypot(p.x, p.z) > FAR) return; if (g.field.H(p.x, p.z) < .1 || g.field.waterY(p.x, p.z) !== null) return this.no('집은 땅 위에 지을 수 있어요'); g.begin(true); this.drag = { mode: 'build', live: true, o0: [p.x, p.z], rot: g.view.yaw, base: g.field.snapshot(), obj: null }; }
    else if (T === 'wall' || T === 'path') { if (T === 'wall' && g.field.waterY(p.x, p.z) !== null) return this.no('담은 땅 위에 둘러요'); g.begin(); this.drag = { mode: 'line', live: true, pts: [[p.x, p.z]], obj: null }; }
    else if (T === 'erase') { g.begin(true); this.drag = { mode: 'erase', live: true, n: 0 }; this.rub(x, y); }
    else { g.begin(); const o = this.drop(p.x, p.z); if (!o) { g.pending = null; return; } this.drag = { mode: T === 'plant' ? 'scatter' : T === 'prop' ? 'turn' : 'held', live: true, last: [p.x, p.z], obj: o }; if (T === 'critter') { this.drag = null; g.commit(); } }
  }
  go(x, y) {
    const g = this.g, d = this.drag, p = g.groundAt(x, y, true); if (!p) return;
    if (d.mode === 'line' || d.mode === 'river') { const l = d.pts.at(-1); if (hypot(p.x - l[0], p.z - l[1]) < .35 || hypot(p.x, p.z) > FAR + 3) return; d.pts.push([p.x, p.z]); if (d.mode === 'line' && d.pts.length % 2 === 0) this.redraw(d); }
    else if (d.mode === 'pond') d.r = clamp(hypot(p.x - d.pts[0][0], p.z - d.pts[0][1]), 1, 6);
    else if (d.mode === 'build') this.stretch(d, p); else if (d.mode === 'erase') this.rub(x, y);
    else if (d.mode === 'scatter') { const P = PLANTS[this.kind.plant], gap = P.kind === 'tree' ? 2.6 : P.kind === 'bush' ? 1.3 : 1.6; if (hypot(p.x - d.last[0], p.z - d.last[1]) > gap) { const j = () => (Math.random() - .5) * gap * .5; if (this.drop(p.x + j(), p.z + j())) d.last = [p.x, p.z]; } }
    else if (d.mode === 'turn') { const a = p.x - d.last[0], b = p.z - d.last[1]; if (hypot(a, b) > .5) { const r = Math.atan2(a, b); if (Math.abs(angleTo(d.obj.rot, r)) > .06) { d.obj.rot = r; g.refresh(d.obj); } } }
    else if (d.mode === 'carry') this.carry(d, p, y); else if (d.mode === 'pull') this.pull(d, x, y, p);
  }
  end(d, x, y) {
    const g = this.g, f = g.field; let kept = true;
    if (d.mode === 'isle' || d.mode === 'land' || d.mode === 'dry') { this.reseat(d.seen || []); this.ground(); }
    else if (d.mode === 'river') { const P = simplify(d.pts, .25); if (d.pts.length < 4 || !f.river(P, this.size.water)) kept = false; else { this.clearWet(); this.ground(); g.emit('sound', 'splash'); } }
    else if (d.mode === 'pond') { if (!f.pond(...d.pts[0], d.r || 2)) { kept = false; this.no('연못을 파기엔 땅이 낮아요'); } else { this.clearWet(); this.ground(); g.emit('sound', 'splash'); } }
    else if (d.mode === 'build') { if (!d.obj) { const [cx, cz] = d.o0; this.stretch(d, { x: cx, z: cz }, true); } const o = d.obj; if (!o) kept = false; else { this.under(o); this.ground(); g.pop(o); const b = footprint(o); g.fx.puff('dust', o.x, o.y + .1, o.z, 14, { r: hypot(b.w, b.d) / 2 }); g.emit('sound', 'build'); } }
    else if (d.mode === 'line') { if (d.pts.length < 3) { kept = false; if (d.obj) g.remove(d.obj.id); } else { this.redraw(d, true); g.emit('sound', this.id === 'wall' ? 'stone' : 'wood'); } }
    else if (d.mode === 'erase') { kept = d.n > 0; if (kept) this.ground(); }
    else if (d.mode === 'carry') { kept = this.settleCarry(d); if (this.moved < 6) kept = false; } else if (d.mode === 'pull') { kept = d.changed; if (kept) { this.under(d.obj); this.ground(); g.emit('sound', 'build'); } }
    if (kept) g.commit(); else if (g.pending) { if (d.mode === 'erase' || (d.mode === 'carry' && this.moved < 6)) g.pending = null; else g.cancel(); } if (d.after) d.after();
  }
  no(msg) { this.g.emit('say', { note: msg }); this.g.emit('sound', 'no'); }
  ground() { const g = this.g; g.ground.sync(); g.settle(); g.paths(); g.walls(); }

  // ---- 붓 ----
  paint(dt) {
    const g = this.g, d = this.drag, r = this.size[this.id], p = g.groundAt(...this.at, true); if (!p) return; let hit = false;
    if (d.mode === 'isle') { const l = d.last; if (l && hypot(l[0] - p.x, l[1] - p.z) < r * .22) return; d.last = [p.x, p.z]; hit = g.field.grow(p.x, p.z, r, this.kind.isle); if (hit) { g.fx.puff('splash', p.x, .2, p.z, 6); g.emit('sound', 'splash'); } }
    else if (d.mode === 'dry') hit = g.field.dry(p.x, p.z, r); else { g.field.sculpt(this.kind.land, p.x, p.z, r, dt * (this.kind.land === 'raise' ? 2.6 : 2.4), d.ref); hit = true; if (Math.random() < .25) g.fx.puff('dust', p.x, p.y, p.z, 1, { r: r * .6 }); }
    if (hit) { g.ground.sync(true); (d.seen ||= []).push([p.x, p.z, r]); if (!(d.n = ((d.n || 0) + 1) % 4)) g.settle(p.x, p.z, r * 1.8); }
  }
  /** 땅이 바뀐 자리의 집은 제 높이로 터를 다시 고른다. 물에 잠긴 초목은 치운다 */
  reseat(seen) { const g = this.g; for (const o of g.objs.values()) if (o.t === 'house' && seen.some(([x, z, r]) => hypot(o.x - x, o.z - z) < r * 1.8 + hypot(o.w, o.d))) g.seat(o, false); this.clearWet(); }
  clearWet() { const g = this.g; for (const o of [...g.objs.values()]) if (o.t === 'plant' && (g.field.H(o.x, o.z) < .08 || g.field.waterY(o.x, o.z) !== null)) g.remove(o.id); }

  // ---- 집 ----
  /** 끌어 만든 네모를 집으로. 카메라 쪽이 앞이다 */
  stretch(d, p, click = false) {
    const g = this.g, c = Math.cos(d.rot), s = Math.sin(d.rot), dx = p.x - d.o0[0], dz = p.z - d.o0[1], lx = dx * c - dz * s, lz = dx * s + dz * c, hex = this.shape === 'hex'; if (!click && Math.max(Math.abs(lx), Math.abs(lz)) < 1.6) return;
    let w = clamp(q5(Math.abs(lx)), 3, 14), dd = clamp(q5(Math.abs(lz)), 3, 9); if (click) { w = hex ? 4 : 5.5; dd = hex ? 4 : 3.8; } if (hex) w = dd = clamp(Math.max(w, dd), 3, 7); const mx = click ? 0 : Math.sign(lx || 1) * w / 2, mz = click ? 0 : Math.sign(lz || 1) * dd / 2, x = d.o0[0] + mx * c + mz * s, z = d.o0[1] - mx * s + mz * c, o = d.obj; if (o && o.w === w && o.d === dd && Math.abs(o.x - x) < .05 && Math.abs(o.z - z) < .05) return; if (hypot(x, z) > FAR) return;
    g.field.restore(d.base); const n = Object.assign(o || { t: 'house', rot: d.rot, floors: 1, v: this.variant % 4, style: this.kind.house, shape: this.shape }, { x, z, w, d: dd }); g.seat(n); g.ground.sync(true); if (o) g.refresh(o); else d.obj = g.add(n); g.emit('sound', 'tick');
  }
  /** 집터에 걸린 초목·소품은 비켜 준다 */
  under(o) { const g = this.g; for (const q of [...g.objs.values()]) if ((q.t === 'plant' || q.t === 'prop') && g.houseAt(q.x, q.z, .45)?.o === o) g.remove(q.id); }
  pull(d, x, y) {
    const g = this.g, o = d.obj, S = STYLES[o.style]; if (d.part === 'roof') { const pxH = innerHeight / (2 * Math.tan(g.cam.fov * Math.PI / 360) * g.view.dist), n = clamp(Math.round(d.f0 + (d.y0 - y) / pxH / (S.H * .8 + .6)), 1, 5); if (n === o.floors) return; o.floors = n; g.refresh(o); g.pop(o); g.emit('sound', 'wood'); d.changed = true; return; }
    const p = g.groundAt(x, y, true); if (!p) return; const c = Math.cos(o.rot), s = Math.sin(o.rot), dx = p.x - d.c[0], dz = p.z - d.c[1], lx = dx * c - dz * s, lz = dx * s + dz * c, ax = d.axis, sg = d.sign, len = clamp(q5(d.s0 + ((ax ? lz : lx) - d.l0) * sg), 3, ax ? 9 : 14); if (len === (ax ? o.d : o.w)) return;
    if (o.shape === 'hex') { o.w = o.d = clamp(len, 3, 7); } else { o[ax ? 'd' : 'w'] = len; const k = (len - d.s0) / 2 * sg; o.x = d.c[0] + (ax ? k * s : k * c); o.z = d.c[1] + (ax ? k * c : -k * s); } g.field.restore(d.base); g.seat(o, false); g.ground.sync(true); g.refresh(o); g.emit('sound', 'tick'); d.changed = true;
  }

  // ---- 손 ----
  grab(x, y) {
    const g = this.g; if (this.tap(x, y)) { const c = g.pick(x, y, ['critter']); if (c) { g.begin(); const k = g.built.get(c.o.id).critter; k.held = { x: k.p.x, y: k.p.y + .5, z: k.p.z }; this.drag = { mode: 'carry', live: true, obj: c.o, crit: k }; this.select(c.o); } return; }
    const h = g.pick(x, y, ['house', 'plant', 'prop', 'wall', 'path']); if (!h) { this.select(null); this.drag = { mode: 'pan' }; return; } const o = h.o, was = this.sel === o.id; this.select(o); const p = g.groundAt(x, y, true) || { x: o.x, z: o.z };
    if (o.t === 'house') {
      const c = Math.cos(o.rot), s = Math.sin(o.rot), r = g.ray(x, y), hx = r.o.x + r.d.x * h.t, hz = r.o.z + r.d.z * h.t, dx = hx - o.x, dz = hz - o.z, lx = dx * c - dz * s, lz = dx * s + dz * c, ax = Math.abs(lz) / o.d > Math.abs(lx) / o.w ? 1 : 0;
      if (h.part === 'roof') { g.begin(true); this.drag = { mode: 'pull', live: true, obj: o, part: 'roof', y0: y, f0: o.floors }; } else if (was) { g.begin(true); const gx = p.x - o.x, gz = p.z - o.z; this.drag = { mode: 'pull', live: true, obj: o, part: 'wall', axis: ax, sign: (ax ? lz : lx) > 0 ? 1 : -1, s0: ax ? o.d : o.w, l0: ax ? gx * s + gz * c : gx * c - gz * s, c: [o.x, o.z], base: g.field.snapshot() }; } else { g.begin(true); this.drag = { mode: 'carry', live: true, obj: o, off: [o.x - p.x, o.z - p.z], from: [o.x, o.z] }; }
    } else { g.begin(); this.drag = { mode: 'carry', live: true, obj: o, off: o.pts ? null : [o.x - p.x, o.z - p.z], from: o.pts ? [p.x, p.z] : [o.x, o.z], pts: o.pts }; }
  }
  carry(d, p) {
    const g = this.g, o = d.obj; if (this.moved < 6) return; if (d.crit) { d.crit.held = { x: p.x, y: p.y + 1.0, z: p.z }; return; }
    if (d.pts) { const dx = p.x - d.from[0], dz = p.z - d.from[1]; o.pts = d.pts.map(([a, b]) => [a + dx, b + dz]); g.refresh(o); return; } o.x = p.x + d.off[0]; o.z = p.z + d.off[1]; const l = hypot(o.x, o.z); if (l > FAR) { o.x *= FAR / l; o.z *= FAR / l; } if (o.t === 'house') o.y = Math.max(.35, g.field.H(o.x, o.z)); g.refresh(o);
  }
  settleCarry(d) {
    const g = this.g, o = d.obj; if (d.crit) { const c = d.crit, p = c.p; c.held = null; if (this.moved < 6) return false; if (!this.fits('critter', o.k, p.x, p.z)) { c.p.x = o.x; c.p.z = o.z; this.no('거기는 못 내려놓아요'); return false; } o.x = p.x; o.z = p.z; c.home = [p.x, p.z]; c.goal = null; return true; } if (this.moved < 6) return false;
    if (o.t === 'house') { if (g.field.H(o.x, o.z) < .08) { this.no('집은 땅 위에 지을 수 있어요'); return false; } g.seat(o); g.refresh(o); this.under(o); this.ground(); g.fx.puff('dust', o.x, o.y, o.z, 12, { r: o.w / 2 }); g.emit('sound', 'build'); return true; } if (o.pts) { g.refresh(o); g.walls(); } else if (!this.fits(o.t, o.k, o.x, o.z)) { this.no('거기는 놓을 수 없어요'); return false; } else g.pop(o); g.emit('sound', 'place'); return true;
  }

  // ---- 놓기 ----
  fits(t, k, x, z) { const f = this.g.field, w = f.waterY(x, z), h = f.H(x, z); if (hypot(x, z) > FAR + 2) return false; if (t === 'plant') return w === null && h > .1; if (t === 'critter') return CRITTERS[k].swim ? hypot(x, z) < 40 : w === null && h > .1; const P = PROPS[k]; return P.water ? w !== null : P.free ? h > -1.4 : w === null && h > .05; }
  drop(x, z) {
    const g = this.g, t = this.id, k = this.kind[t]; if (!this.fits(t, k, x, z)) { this.no(t === 'prop' && PROPS[k].water ? '물 위에 띄워 주세요' : '땅 위에 놓아 주세요'); return null; } if (t !== 'critter' && g.houseAt(x, z, .3)) { this.no('집과 겹쳐요'); return null; }
    const o = g.add({ t, k, x, z, v: this.variant % 4, s: t === 'plant' ? .82 + Math.random() * .36 : 1, rot: t === 'prop' ? g.view.yaw : Math.random() * 6.28 }, true), y = g.field.H(x, z); if (PROPS[k]?.water && t === 'prop') g.fx.puff('splash', x, 0, z, 8); else g.fx.puff('dust', x, y, z, 6); g.emit(t === 'critter' ? 'voice' : 'sound', t === 'critter' ? k : t === 'plant' ? 'plant' : 'place'); return o;
  }
  redraw(d, last = false) { const g = this.g, P = simplify(d.pts, last ? .16 : .12), a = P[0], b = P.at(-1); if (last && P.length > 3 && hypot(a[0] - b[0], a[1] - b[1]) < 1.4) P[P.length - 1] = a.slice(); if (d.obj) { d.obj.pts = P; g.refresh(d.obj); if (last && d.obj.t === 'path') g.walls(); } else if (d.pts.length > 2) { d.obj = g.add({ t: this.id, k: this.kind[this.id], pts: P }); } }
  rub(x, y) {
    const g = this.g, d = this.drag, r = this.size.erase, h = g.pick(x, y), hit = []; if (h) hit.push(h.o); if (r > 1) { const p = g.groundAt(x, y, true); if (p) for (const o of g.objs.values()) if (o.t !== 'house' && distTo(o, g.built.get(o.id), p.x, p.z) < r) hit.push(o); }
    for (const o of new Set(hit)) { const b = g.built.get(o.id), p = b.critter?.p || { x: o.x ?? o.pts[0][0], z: o.z ?? o.pts[0][1] }; g.fx.puff('dust', p.x, o.y ?? g.field.H(p.x, p.z), p.z, o.t === 'house' ? 20 : 7, { r: o.t === 'house' ? o.w / 2 : .4 }); g.remove(o.id); d.n++; g.emit('sound', 'erase'); }
  }

  // ---- 고른 물체 다루기 ----
  edit(fn, field = false) { const o = this.selected; if (!o) return; const g = this.g; g.begin(field); fn(o); if (o.t === 'house' && field) { g.seat(o, false); g.refresh(o); this.under(o); this.ground(); } else g.refresh(o); if (o.t !== 'critter') g.pop(o); g.commit(); g.emit('sound', 'place'); g.emit('select', o); }
  removeSel() { const o = this.selected; if (!o) return; this.g.begin(); this.g.remove(o.id); this.g.commit(); this.select(null); this.g.emit('sound', 'erase'); }
  cloneSel() {
    const o = this.selected; if (!o) return; const g = this.g, n = JSON.parse(JSON.stringify(o)); delete n.id; delete n.seed; const off = o.t === 'house' ? o.w + 2.5 : 1.8, a = g.view.yaw; g.begin(true);
    if (n.pts) n.pts = n.pts.map(([x, z]) => [x + Math.cos(a) * 1.8, z - Math.sin(a) * 1.8]); else { let ok = false; for (let i = 0; i < 12 && !ok; i++) { const t = a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .52; n.x = o.x + Math.cos(t) * off; n.z = o.z - Math.sin(t) * off; ok = o.t === 'house' ? g.field.H(n.x, n.z) > .2 && g.field.waterY(n.x, n.z) === null && !g.houseAt(n.x, n.z, o.w / 2) : this.fits(o.t, o.k, n.x, n.z) && !g.houseAt(n.x, n.z, .3); } if (!ok) { g.pending = null; return this.no('놓을 자리가 없어요'); } }
    if (n.t === 'house') g.seat(n); g.add(n, true); if (n.t === 'house') { this.under(n); this.ground(); } g.commit(); this.select(n); g.emit('sound', 'place');
  }

  // ---- 자판 ----
  key(e, on) {
    if (e.target.matches?.('input,textarea')) return; const c = e.code; if (on) this.keys.add(c); else this.keys.delete(c); if (this.off || !on) return; const mod = e.ctrlKey || e.metaKey; if (c === 'Space') e.preventDefault(); if (this.g.walking) return;
    if (mod && c === 'KeyZ') { e.preventDefault(); this.finish(); this.select(null); if (e.shiftKey ? this.g.redo() : this.g.undo()) this.g.emit('sound', 'tick'); } else if (mod && c === 'KeyY') { e.preventDefault(); this.select(null); this.g.redo(); } else if (c === 'Delete' || c === 'Backspace') this.removeSel(); else if (c === 'Escape') this.set('hand'); else if (!mod && /^Digit\d$/.test(c)) { const i = (+c[5] + 9) % 10; if (TOOLS[i]) this.set(TOOLS[i].id); } else if (!mod && c === 'KeyR' && this.selected?.rot !== undefined) this.edit(o => { o.rot += Math.PI / 8; }, this.selected.t === 'house');
  }
  tick(dt) {
    const g = this.g, K = this.keys, d = this.drag; if (d && ['isle', 'land', 'dry'].includes(d.mode)) this.paint(dt); if (!g.walking && !this.off) { const s = 420 * dt, a = (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0) - (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0), b = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0); if (a || b) this.pan(a * s, b * s); if (K.has('KeyQ')) g.goal.yaw -= dt * 1.4; if (K.has('KeyE')) g.goal.yaw += dt * 1.4; }
    // 붓 자국 고리와 선 미리보기
    const B = g.ground.brush.value, r = this.brushOf(), show = !this.off && !g.walking && this.at && this.inside && (r || d?.mode === 'pond' || d?.mode === 'river'); if (show && !(d && ['orbit', 'pan'].includes(d.mode))) { const p = g.groundAt(...this.at, true); if (p) B.set(d?.mode === 'pond' ? d.pts[0][0] : p.x, d?.mode === 'pond' ? d.pts[0][1] : p.z, d?.mode === 'pond' ? d.r || 2 : d?.mode === 'river' ? this.size.water / 2 + .2 : r, 1); this.ring(p, r); } else { B.w = 0; if (this.halo) this.halo.visible = false; }
    this.outline();
  }
  /** 바다 위에서도 보이는 붓 고리 */
  ring(p, r) { const g = this.g; if (!this.halo) { this.halo = new THREE.Mesh(new THREE.RingGeometry(.965, 1, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff6dc, transparent: true, opacity: .9, depthWrite: false })); this.halo.renderOrder = 12; g.scene.add(this.halo); } const sea = p && r && g.field.waterY(p.x, p.z) !== null; this.halo.visible = !!sea; if (sea) { this.halo.position.set(p.x, p.y + .12, p.z); this.halo.scale.setScalar(r); } }
  /** 고른 물체 둘레의 점선 */
  outline() {
    const g = this.g, o = this.selected; if (!this.mark) { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { t: { value: 0 }, n: { value: 20 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float t,n;void main(){if(fract(u.x*n+t)>.58)discard;gl_FragColor=vec4(1.,.97,.86,.95);}' }); this.mark = new THREE.Mesh(new THREE.BufferGeometry(), m); this.mark.renderOrder = 13; this.mark.frustumCulled = false; g.scene.add(this.mark); }
    this.mark.visible = !!o && !g.walking && !this.off; if (!this.mark.visible) return; const b = g.built.get(o.id); if (!b) return this.select(null); let P;
    if (o.t === 'house') { const f = b.foot, c = Math.cos(o.rot), s = Math.sin(o.rot), m = .9, x0 = f.x0 - m, x1 = f.x1 + m, z0 = f.z0 - m, z1 = f.z1 + m; P = [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]].map(([x, z]) => [o.x + x * c + z * s, o.z - x * s + z * c]); P = P.slice(0, -1).flatMap((a, i) => Array.from({ length: 12 }, (_, k) => [a[0] + (P[i + 1][0] - a[0]) * k / 12, a[1] + (P[i + 1][1] - a[1]) * k / 12])); P.push(P[0]); } else if (o.pts) P = b.pts; else { const q = b.critter ? b.critter.group.position : o, r = Math.max(.5, b.r * .85); P = Array.from({ length: 41 }, (_, i) => [q.x + Math.cos(i * .15708) * r, q.z + Math.sin(i * .15708) * r]); }
    const pos = [], uv = [], ix = [], n = P.length, w = .045; let l = 0; for (let i = 0; i < n; i++) { const a = P[Math.max(0, i - 1)], c = P[Math.min(n - 1, i + 1)], dx = c[0] - a[0], dz = c[1] - a[1], k = hypot(dx, dz) || 1, y = Math.max(g.field.H(...P[i]), g.field.waterY(...P[i]) ?? -9, o.y ?? -9) + .08; if (i) l += hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); pos.push(P[i][0] - dz / k * w, y, P[i][1] + dx / k * w, P[i][0] + dz / k * w, y, P[i][1] - dx / k * w); uv.push(l, 0, l, 1); if (i) ix.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1); }
    const G2 = this.mark.geometry; G2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G2.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G2.setIndex(ix); this.mark.material.side = THREE.DoubleSide; this.mark.material.uniforms.n.value = 2.2; this.mark.material.uniforms.t.value = g.time * .6;
  }
}

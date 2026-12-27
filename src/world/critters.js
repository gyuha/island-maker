// 살아 움직이는 것들: 동물 11종과 꼬마 도깨비 8종
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Assets } from '../assets.js';
import { material } from '../gfx/materials.js';
import { CRITTERS } from '../game/catalog.js';
import { G } from '../gfx/uniforms.js';
import { angleTo, clamp, damp, hypot, makeRng, PI } from '../util.js';

const rigs = new Map(), LIMB = /^(head|leg_[a-z]+|arm_[lr]|tail|wing_[lr]|acc)/;
/** 부품 이름의 앞부분을 뼈대로 삼아 묶는다. keep: 남길 장신구 이름, tint: 몸통 색 */
export function rig(name, keep, tint) {
  const key = name + (keep || '') + (tint || ''); if (!rigs.has(key)) {
    const by = new Map(); for (const p of Assets.raw[name]) { if (p.name.startsWith('acc_') && p.name !== keep) continue; let l = (p.name.match(LIMB) || ['body'])[0]; l = l.replace(/^leg_([lr])shoe$/, 'leg_$1').replace(/^(arm|leg)_([lr]).*/, (m, a, b) => a === 'leg' && /^leg_[fb]/.test(p.name) ? p.name : `${a}_${b}`); if (l === 'acc') l = 'body'; if (!by.has(l)) by.set(l, []); by.get(l).push(p); }
    const pick = ps => (ps.find(p => p.pivot.lengthSq() > 1e-6) || ps[0]).pivot;
    rigs.set(key, [...by].map(([l, ps]) => { const pv = l === 'body' ? new THREE.Vector3() : pick(ps), gs = ps.map(p => { const g = p.geo.clone(); g.deleteAttribute('glow'); if (tint && p.mat === 'spirit') { const c = g.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, ...tint); } return g.translate(-pv.x, -pv.y, -pv.z); }); return { l, pv, geo: mergeGeometries(gs) }; }));
  }
  const g = new THREE.Group(), L = {}; for (const { l, pv, geo } of rigs.get(key)) { const m = new THREE.Mesh(geo, material('fur')); m.castShadow = m.receiveShadow = true; m.position.copy(pv); g.add(m); L[l] = m; } return { group: g, L };
}

/** 땅 위를 돌아다니는 공통 움직임 */
class Walker {
  constructor(o, game) { this.o = o; this.g = game; this.R = makeRng(o.seed); this.p = new THREE.Vector3(o.x, game.field.H(o.x, o.z), o.z); this.yaw = this.R() * 6.28; this.home = [o.x, o.z]; this.wait = this.R() * 2; this.goal = null; this.phase = 0; this.v = 0; this.near = 0; }
  ok(x, z, swim) { const f = this.g.field, w = f.waterY(x, z), h = f.H(x, z); if (w !== null) return swim ? w - h > .05 && hypot(x, z) < 40 : false; return h > .14 && f.slope(x, z) < 1.1; }
  choose(range, swim) { for (let i = 0; i < 10; i++) { const a = this.R() * 6.28, r = range * (.3 + this.R() * .7), x = this.home[0] + Math.cos(a) * r, z = this.home[1] + Math.sin(a) * r; if (this.ok(x, z, swim)) { this.goal = [x, z]; return true; } } this.wait = 1.5; return false; }
  /** 목표로 한 걸음. 막히면 목표를 버린다 */
  step(dt, sp, swim, r) {
    const dx = this.goal[0] - this.p.x, dz = this.goal[1] - this.p.z, d = hypot(dx, dz); if (d < .25) { this.goal = null; this.wait = this.R.range(1.2, 5); return; }
    this.yaw += clamp(angleTo(this.yaw, Math.atan2(dx, dz)), -3.2 * dt, 3.2 * dt); const turn = Math.abs(angleTo(this.yaw, Math.atan2(dx, dz))), s = sp * (turn > 1 ? .25 : 1) * dt, n = { x: this.p.x + Math.sin(this.yaw) * s, z: this.p.z + Math.cos(this.yaw) * s }; this.g.push(n, r);
    if (!this.ok(n.x, n.z, swim) || (this.stuck = hypot(n.x - this.p.x, n.z - this.p.z) < s * .35 ? (this.stuck || 0) + dt : 0) > .6) { this.goal = null; this.stuck = 0; this.wait = .4; return; } this.p.x = n.x; this.p.z = n.z; this.v = sp; this.phase += s * 5.2;
  }
  floor(dt, swim, sink = 0) { const w = this.g.field.waterY(this.p.x, this.p.z), h = this.g.floorAt(this.p.x, this.p.z, this.p.y), y = swim && w !== null ? w - sink : h; this.p.y = damp(this.p.y, y, 14, dt); return w !== null && y !== h; }
}

export class Critter extends Walker {
  constructor(o, game) {
    super(o, game); this.def = CRITTERS[o.k]; const { group, L } = rig('pet_' + o.k); this.group = group; this.L = L; const M = Assets.model('pet_' + o.k); this.s = (o.s || 1) * 1.05; group.scale.setScalar(this.s); this.radius = Math.max(.4, M.radius * this.s); this.height = M.height * this.s; this.act = 0; this.fly = 0; if (this.def.swim && game.field.waterY(o.x, o.z) !== null) this.p.y = game.field.waterY(o.x, o.z); this.tick(0, 0);
  }
  tick(dt, t) {
    const { def, L, group } = this, night = G.uNight.value; this.v = 0; const wet = this.g.field.waterY(this.p.x, this.p.z) !== null, swim = def.swim && wet;
    if (this.held) { this.p.y = damp(this.p.y, this.held.y, 12, dt); this.p.x = damp(this.p.x, this.held.x, 16, dt); this.p.z = damp(this.p.z, this.held.z, 16, dt); this.phase += dt * 14; this.v = 1; }
    else if (this.fly > 0) { this.fly -= dt / this.flyLen; const k = 1 - Math.max(0, this.fly), [ax, ay, az, bx, bz] = this.route, by = this.g.floorAt(bx, bz, 0); this.p.set(ax + (bx - ax) * k, ay + (by - ay) * k + Math.sin(k * PI) * 3.4, az + (bz - az) * k); this.yaw = Math.atan2(bx - ax, bz - az); if (this.fly <= 0) { this.wait = this.R.range(2, 6); this.act = 1; } }
    else {
      const hero = this.g.walking?.pos; if (hero && hypot(hero.x - this.p.x, hero.z - this.p.z) < 2.2 && (this.o.k === 'jindo' || this.o.k === 'cat')) { const d = hypot(hero.x - this.p.x, hero.z - this.p.z); if (d > 1.1) this.goal = [hero.x, hero.z]; else { this.goal = null; this.wait = 1; this.yaw += angleTo(this.yaw, Math.atan2(hero.x - this.p.x, hero.z - this.p.z)) * Math.min(1, dt * 5); } }
      if (this.goal) this.step(dt, def.sp * (1 - night * .3) * .8, def.swim && wet, .25);
      else if ((this.wait -= dt * (1 - night * .55)) < 0) { if (def.fly && this.R() < .4 && this.choose(8)) { const d = hypot(this.goal[0] - this.p.x, this.goal[1] - this.p.z); this.route = [this.p.x, this.p.y, this.p.z, ...this.goal]; this.goal = null; this.fly = 1; this.flyLen = 1.4 + d * .22; } else { this.act = this.R() < .55 ? 1 : 0; if (this.R() < .7) this.choose(def.swim && wet ? 3.5 : 5, def.swim && wet); else this.wait = this.R.range(2, 5); } }
      this.floor(dt, def.swim, this.o.k === 'otter' ? .22 : .10);
    }
    this.near = Math.max(0, this.near - dt); const walk = this.v > 0, sw = walk ? Math.sin(this.phase * (def.hop ? .8 : 1)) : 0, flying = this.fly > 0; group.position.copy(this.p); group.rotation.set(0, this.yaw, 0);
    if (def.hop && walk) { group.position.y += Math.abs(Math.sin(this.phase * .7)) * .20; group.rotation.x = -Math.cos(this.phase * .7) * .18; } if (this.near > 0) group.position.y += Math.abs(Math.sin(this.near * 9)) * .16; if (swim) { group.position.y += Math.sin(t * 1.8 + this.o.id) * .02; }
    const leg = (n, a) => { if (L[n]) L[n].rotation.x = a; }; if (def.hop) { leg('leg_fl', sw * .7); leg('leg_fr', sw * .7); leg('leg_bl', -sw * .7); leg('leg_br', -sw * .7); } else { const k = flying ? 0 : .55; leg('leg_fl', flying ? 1.2 : sw * k); leg('leg_fr', flying ? 1.2 : -sw * k); leg('leg_bl', -sw * k); leg('leg_br', sw * k); }
    if (L.tail) { L.tail.rotation.y = Math.sin(t * (this.o.k === 'jindo' ? 9 : 2.2) + this.o.id) * (this.o.k === 'jindo' ? .45 : .22); }
    if (L.head) { const down = this.act && !walk && !flying && (def.graze || def.peck); this.hd = damp(this.hd || 0, down ? (def.peck ? (Math.sin(t * 5 + this.o.id) > .1 ? .95 : .2) : .75) : 0, def.peck ? 16 : 3, dt); L.head.rotation.x = this.hd + (walk ? Math.abs(sw) * .05 : 0); L.head.rotation.y = walk || down ? 0 : Math.sin(t * .6 + this.o.id * 2) * .45; }
    for (const [n, q] of [['wing_l', 1], ['wing_r', -1]]) if (L[n]) L[n].rotation.z = damp(L[n].rotation.z, flying ? q * (1.1 + Math.sin(t * 15) * .75) * -1 : 0, 18, dt);
  }
  greet() { this.near = .7; this.goal = null; this.wait = 1.6; this.g.fx?.puff('heart', this.p.x, this.p.y + this.height + .15, this.p.z, 3); }
}

// ---- 꼬마 도깨비 ----
const n = (g, t, f = () => true) => { let c = 0; for (const o of g.objs.values()) if (o.t === t && f(o)) c++; return c; };
export const SPIRITS = [
  { id: 'dew', name: '이슬이', acc: 'acc_leaf', tint: [.42, .68, .36], hint: '풀과 나무를 여섯 그루 심으면 찾아와요', say: '아침 이슬은 내가 제일 먼저 마셔!', when: g => n(g, 'plant') >= 6 },
  { id: 'gat', name: '갓도령', acc: 'acc_gat', tint: [.80, .72, .58], hint: '기와집이나 전각을 지으면 찾아와요', say: '에헴, 기와가 반듯하구먼.', when: g => n(g, 'house', o => ['giwa', 'gung', 'nugak', 'jeol'].includes(o.style)) >= 1 },
  { id: 'bloom', name: '꽃님이', acc: 'acc_flower', tint: [.90, .52, .58], hint: '꽃밭과 꽃나무를 네 곳에 심으면 찾아와요', say: '꽃잎을 세다가 잠들었어.', when: g => n(g, 'plant', o => ['cherry', 'plum', 'camellia', 'azalea', 'mugunghwa', 'hydrangea', 'wild', 'yuchae', 'cosmos'].includes(o.k)) >= 4 },
  { id: 'lamp', name: '등불이', acc: 'acc_lantern', tint: [.94, .60, .28], hint: '등을 셋 밝히고 밤을 맞으면 찾아와요', say: '밤길은 내가 비춰 줄게.', when: g => n(g, 'prop', o => ['seokdeung', 'cheongsa', 'yeondeung', 'modakbul', 'deungdae'].includes(o.k)) >= 3 && G.uNight.value > .6 },
  { id: 'shell', name: '소라', acc: 'acc_shell', tint: [.42, .68, .78], hint: '바다로 나가는 나무다리를 놓으면 찾아와요', say: '소라 껍데기 속에서 파도 소리가 나.', when: g => [...g.objs.values()].some(o => o.t === 'path' && (g.built.get(o.id)?.wet || 0) >= 6) },
  { id: 'stone', name: '돌멩이', acc: 'acc_stone', tint: [.62, .60, .58], hint: '돌탑을 쌓거나 담을 길게 두르면 찾아와요', say: '…천천히 해도 돼.', when: g => n(g, 'prop', o => o.k === 'doltap' || o.k === 'seoktap') >= 1 || n(g, 'wall') >= 2 },
  { id: 'mush', name: '송이', acc: 'acc_mushroom', tint: [.72, .48, .36], hint: '나무가 다섯 그루 있을 때 비가 오면 찾아와요', say: '비 냄새가 나면 키가 커져!', when: g => n(g, 'plant') >= 5 && g.sky.rain > .5 },
  { id: 'snow', name: '눈송이', acc: 'acc_snow', tint: [.80, .88, .96], hint: '겨울이 되면 찾아와요', say: '따뜻한 아랫목은 사양할게.', when: g => g.sky.season === 3 && g.sky.wave >= 1 }
];

class Spirit extends Walker {
  constructor(def, game) {
    let x = 0, z = 0; const R = makeRng(def.id.length * 977 + Math.floor(game.time * 1000)); for (let i = 0; i < 80; i++) { x = R.range(-14, 14); z = R.range(-10, 14); const h = game.field.H(x, z); if (h > .3 && game.field.waterY(x, z) === null) break; }
    super({ x, z, seed: def.id.charCodeAt(0) * 131, id: def.id.charCodeAt(1) }, game); this.def = def; const r = rig('spirit', def.acc, def.tint); this.group = r.group; this.group.scale.setScalar(.01); this.age = 0; game.scene.add(this.group);
  }
  tick(dt, t) { this.age += dt; this.v = 0; if (this.goal) this.step(dt, .62, false, .22); else if ((this.wait -= dt) < 0) { this.home = [this.home[0] * .8, this.home[1] * .8]; this.choose(9); } this.floor(dt); this.near = Math.max(0, this.near - dt); const s = Math.min(1, this.age * 1.6), pop = s < 1 ? s * (1 + Math.sin(s * PI) * .6) : 1, b = this.v ? Math.abs(Math.sin(this.phase * 1.1)) : Math.abs(Math.sin(t * 1.4)) * .12, q = this.near > 0 ? Math.abs(Math.sin(this.near * 8)) * .35 : 0; this.group.position.set(this.p.x, this.p.y + b * .12 + q, this.p.z); this.group.rotation.set(0, this.yaw, this.v ? Math.sin(this.phase * 1.1) * .13 : 0); this.group.scale.set(pop * (1 + (b < .2 ? .05 : -.03)), pop * (1 - (b < .2 ? .06 : -.05)), pop * (1 + (b < .2 ? .05 : -.03))); }
}

/** 조건이 맞으면 도깨비가 이사 온다. 한 번 만나면 도감에 남는다 */
export class SpiritHouse {
  constructor(game) { this.g = game; this.met = new Set(); this.live = new Map(); this.clock = 3; }
  reset(met = []) { for (const s of this.live.values()) this.g.scene.remove(s.group); this.live.clear(); this.met = new Set(met); for (const d of SPIRITS) if (this.met.has(d.id)) this.live.set(d.id, new Spirit(d, this.g)); }
  tick(dt, t) {
    for (const s of this.live.values()) s.tick(dt, t); if ((this.clock -= dt) > 0) return; this.clock = 1.6;
    for (const d of SPIRITS) if (!this.met.has(d.id) && d.when(this.g)) { this.met.add(d.id); const s = new Spirit(d, this.g); this.live.set(d.id, s); this.g.fx?.puff('spark', s.p.x, s.p.y + .3, s.p.z, 10); this.g.emit('spirit', d); this.clock = 5; break; }
  }
  pick(ro, rd) { let best = null, bt = 1e9; for (const s of this.live.values()) { const p = s.group.position, dx = p.x - ro.x, dy = p.y + .3 - ro.y, dz = p.z - ro.z, t = dx * rd.x + dy * rd.y + dz * rd.z, d2 = dx * dx + dy * dy + dz * dz - t * t; if (d2 < .2 && t < bt) { bt = t; best = s; } } return best && { s: best, t: bt }; }
  greet(s) { s.near = .8; s.goal = null; s.wait = 2; this.g.fx?.puff('heart', s.p.x, s.p.y + .8, s.p.z, 3); this.g.emit('say', s.def); }
}

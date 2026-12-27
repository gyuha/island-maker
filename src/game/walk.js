// 산책: 색동저고리 아이가 되어 섬을 걷는다. V로 1인칭/3인칭
import { rig } from '../world/critters.js';
import { G } from '../gfx/uniforms.js';
import { angleTo, clamp, damp, hypot, PI } from '../util.js';

export class Walk {
  constructor(game, tools) {
    this.g = game; this.k = tools.keys; const { group, L } = rig('hero'); this.group = group; this.L = L; game.scene.add(group); this.pos = { x: 0, y: 0, z: 0 }; this.spawn(); this.yaw = game.view.yaw + PI; this.cy = game.view.yaw; this.cp = .24; this.dist = 5.4; this.first = false; this.vy = 0; this.sp = 0; this.phase = 0; this.t = 0; this.stick = [0, 0]; this.camD = 5.4; this.old = game.pipe.dof; game.walking = this; group.position.set(this.pos.x, this.pos.y, this.pos.z);
  }
  spawn() { const g = this.g, v = g.view, ok = (x, z) => g.field.H(x, z) > .15 && g.field.waterY(x, z) === null && !g.houseAt(x, z, .6); for (let r = 0; r < 40; r += .5) for (let i = 0; i < 12; i++) { const a = v.yaw + i * .5236, x = v.x + Math.sin(a) * r, z = v.z + Math.cos(a) * r; if (ok(x, z)) { this.pos.x = x; this.pos.z = z; this.pos.y = g.floorAt(x, z); return; } } }
  look(dx, dy) { this.cy -= dx * .0052; this.cp = clamp(this.cp + dy * .0040, this.first ? -1.1 : -.25, this.first ? 1.1 : 1.25); }
  zoom(d) { this.dist = clamp(this.dist * Math.exp(d * .001), 2.2, 11); }
  toggle() { this.first = !this.first; this.cp = this.first ? 0 : .24; }
  tick(dt) {
    const g = this.g, K = this.k, p = this.pos, on = (...c) => c.some(k => K.has(k)); this.t += dt; let mx = (on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0) + this.stick[0], mz = (on('KeyS', 'ArrowDown') ? 1 : 0) - (on('KeyW', 'ArrowUp') ? 1 : 0) + this.stick[1]; const m = hypot(mx, mz), run = on('ShiftLeft', 'ShiftRight');
    const wy = g.field.waterY(p.x, p.z), swim = wy !== null && wy - g.field.H(p.x, p.z) > .75 && g.floorAt(p.x, p.z, p.y) < wy; this.sp = damp(this.sp, m > .1 ? Math.min(1, m) * (swim ? 1.5 : run ? 4.6 : 2.5) : 0, 10, dt); if (m > .1) { const a = Math.atan2(mx, mz) + this.cy; this.dir = a; this.yaw += angleTo(this.yaw, a) * Math.min(1, dt * 11); }
    if (this.sp > .02 && this.dir !== undefined) {
      const n = { x: p.x + Math.sin(this.dir) * this.sp * dt, z: p.z + Math.cos(this.dir) * this.sp * dt }; g.push(n, .24); const l = hypot(n.x, n.z); if (l > 44) { n.x *= 44 / l; n.z *= 44 / l; } const h0 = g.floorAt(p.x, p.z, p.y), h1 = g.floorAt(n.x, n.z, p.y); if (h1 - Math.max(h0, p.y) < 1.0) { p.x = n.x; p.z = n.z; } this.phase += this.sp * dt * (run ? 2.6 : 3.4); const st = Math.floor(this.phase / PI); if (st !== this.st && this.air !== true) { this.st = st; g.emit('sound', wy !== null && !swim && g.floorAt(p.x, p.z, p.y) < wy ? 'wade' : g.houseAt(p.x, p.z, .4) || g.colliders().decks.some(d => hypot(d[0] - p.x, d[1] - p.z) < d[3]) ? 'stepw' : 'step'); if (wy !== null) g.fx.puff('splash', p.x, wy, p.z, 2); }
    }
    const h = swim ? wy - .52 : g.floorAt(p.x, p.z, p.y); if (on('Space') && !this.air && p.y - h < .06) { this.vy = 4.6; g.emit('sound', 'jump'); } this.vy -= 13 * dt; p.y += this.vy * dt; this.air = p.y > h + .12 && this.vy > -9; if (p.y <= h || (!this.air && this.vy < 0)) { p.y = p.y < h ? damp(p.y, h, 18, dt) : damp(p.y, h, 14, dt); this.vy = 0; this.air = false; }
    const s = Math.sin(this.phase), a = Math.min(1, this.sp / 2.5), L = this.L; this.group.position.set(p.x, p.y + Math.abs(s) * .045 * a + (swim ? Math.sin(this.t * 2) * .04 : 0), p.z); this.group.rotation.set(swim ? .5 : 0, this.yaw, s * .035 * a); if (L.leg_l) { L.leg_l.rotation.x = this.air ? .5 : s * .75 * a; L.leg_r.rotation.x = this.air ? -.4 : -s * .75 * a; } if (L.arm_l) { L.arm_l.rotation.x = this.air ? -1.6 : -s * .7 * a; L.arm_r.rotation.x = this.air ? -1.6 : s * .7 * a; } if (L.head) { L.head.rotation.y = a < .1 ? Math.sin(this.t * .7) * .3 : 0; L.head.rotation.x = Math.sin(this.t * 1.6) * .025; }
    const P = g.ground.pushers.value; P[0].set(p.x, p.z, .75, 0); this.doors(dt);
    // 카메라
    const cam = g.cam, inside = g.houseAt(p.x, p.z, -.05), first = this.first; this.group.visible = !first; if (first) { const c = Math.cos(this.cp); cam.position.set(p.x, p.y + 1.02, p.z); cam.lookAt(p.x - Math.sin(this.cy) * c, p.y + 1.02 - Math.sin(this.cp), p.z - Math.cos(this.cy) * c); g.pipe.focus = 4; cam.fov = damp(cam.fov, 62, 6, dt); }
    else {
      const c = Math.cos(this.cp), dx = Math.sin(this.cy) * c, dy = Math.sin(this.cp), dz = Math.cos(this.cy) * c, ty = p.y + .95; let D = inside ? Math.min(this.dist, 3) : this.dist; for (const [ax, az, bx, bz] of g.colliders().segs) { const q = dx * (bz - az) - dz * (bx - ax); if (Math.abs(q) < 1e-6) continue; const t = ((ax - p.x) * (bz - az) - (az - p.z) * (bx - ax)) / q, u = ((ax - p.x) * dz - (az - p.z) * dx) / q; if (t > .05 && t < D && u >= -.02 && u <= 1.02) { const yy = ty + dy * t, H = g.houseAt((ax + bx) / 2, (az + bz) / 2, .3) ? 2.3 : 1.1; if (yy < g.field.H(p.x, p.z) + H + (inside ? 1 : 0)) D = Math.max(.35, t - .22); } }
      this.camD = D < this.camD ? damp(this.camD, D, 22, dt) : damp(this.camD, D, 4, dt); let cy = ty + dy * this.camD; const cx = p.x + dx * this.camD, cz = p.z + dz * this.camD; if (inside) cy = Math.min(cy, inside.y + 1.85); cy = Math.max(cy, g.field.H(cx, cz) + .28, (g.field.waterY(cx, cz) ?? -9) + .25); cam.position.set(cx, cy, cz); cam.lookAt(p.x, ty, p.z); this.group.visible = this.camD > .8; g.pipe.focus = Math.max(3, this.camD + 1); cam.fov = damp(cam.fov, 46, 6, dt);
    } cam.near = .08; cam.updateProjectionMatrix(); g.pipe.dof = this.pdof ?? (first ? .06 : .26);
  }
  /** 문 앞에 서면 미닫이가 열린다 */
  doors(dt) { const p = this.pos; for (const b of this.g.built.values()) if (b.doors) { let mv = false; for (const d of b.doors) { const near = hypot(d.x - p.x, d.z - p.z) < 1.9 ? 1 : 0, o = d.open; d.open = damp(d.open, near, 7, dt); if (near && o < .02) this.g.emit('sound', 'door'); if (Math.abs(d.open - o) > .001) mv = true; else if (d.open < .01 && o) { d.open = 0; mv = true; } } if (mv) b.moveDoors(); } }
  end() { const g = this.g; g.scene.remove(this.group); g.walking = null; g.cam.fov = 30; g.cam.near = .3; g.cam.updateProjectionMatrix(); g.pipe.dof = this.old; g.ground.pushers.value[0].set(0, -99, 0, 0); for (const b of g.built.values()) if (b.doors) { b.doors.forEach(d => { d.open = 0; }); b.moveDoors(); } g.goal.x = this.pos.x; g.goal.z = this.pos.z; }
}

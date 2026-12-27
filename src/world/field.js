// 섬의 높이장: 지형과 물의 순수 데이터 (화면과 무관해서 그대로 테스트한다)
import { clamp, fbm, hypot, lerp, noise2, resample, segDist, smooth } from '../util.js';
export const N = 241, CELL = .4, HALF = (N - 1) * CELL / 2, DRY = -99, REACH = HALF - 5;
const at = (x, z) => [(x + HALF) / CELL, (z + HALF) / CELL];
export const ISLE_KINDS = ['meadow', 'beach', 'hill', 'crag'];

export class Field {
  constructor() { const n = N * N; for (const k of ['h', 'w', 'fx', 'fz', 'sand', 'rock', 'shore']) this[k] = new Float32Array(n); this.sea = new Uint8Array(n); this.w.fill(DRY); }
  snapshot() { return Object.fromEntries(['h', 'w', 'fx', 'fz', 'sand', 'rock'].map(k => [k, this[k].slice()])); }
  restore(s) { for (const k in s) this[k].set(s[k]); this.flood(); }

  sample(a, x, z) {
    const [u, v] = at(x, z), i = clamp(Math.floor(u), 0, N - 2), j = clamp(Math.floor(v), 0, N - 2), s = clamp(u - i), t = clamp(v - j), k = j * N + i;
    return lerp(lerp(a[k], a[k + 1], s), lerp(a[k + N], a[k + N + 1], s), t);
  }
  H(x, z) { return this.sample(this.h, x, z); }
  slope(x, z) { const e = .35; return hypot(this.H(x + e, z) - this.H(x - e, z), this.H(x, z + e) - this.H(x, z - e)) / (2 * e); }
  shoreAt(x, z) { return this.sample(this.shore, x, z); }
  /** 그 자리의 수면 높이. 물이 없으면 null */
  waterY(x, z) {
    const g = this.H(x, z), [u, v] = at(x, z), k = clamp(Math.round(v), 0, N - 1) * N + clamp(Math.round(u), 0, N - 1);
    if (this.w[k] > DRY + 1 && this.w[k] > g + .03) return this.w[k]; return g < 0 && this.sea[k] ? 0 : null;
  }
  each(x, z, r, fn) {
    const [u, v] = at(x, z), q = r / CELL, i0 = Math.max(1, Math.floor(u - q)), i1 = Math.min(N - 2, Math.ceil(u + q)), j0 = Math.max(1, Math.floor(v - q)), j1 = Math.min(N - 2, Math.ceil(v + q));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const px = i * CELL - HALF, pz = j * CELL - HALF, d = hypot(px - x, pz - z); if (d <= r) fn(j * N + i, px, pz, d); }
  }

  generate(kind = 'isle') {
    const { h, w, sand, rock } = this; w.fill(DRY); this.fx.fill(0); this.fz.fill(0); sand.fill(0); rock.fill(0);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i * CELL - HALF, z = j * CELL - HALF, a = Math.atan2(z, x), r = hypot(x, z), k = j * N + i, n = fbm(x * .11 + 31, z * .11 + 7, 4) - .5, bump = (cx, cz, s, m) => m * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (s * s));
      const R = kind === 'tiny' ? 7.5 + .7 * Math.sin(3 * a + 1) : 15.8 + 1.5 * Math.sin(2 * a + .9) + 1.1 * Math.sin(3 * a - .7) + .5 * Math.sin(7 * a);
      const d = R - r + n * 2.4; let y = kind === 'tiny' ? .9 + n * .4 : 1.02 + n * .85 + bump(-7.5, -9, 5.2, 3.9) + bump(-1.5, -12, 4, 1.6); let front = smooth(1, 11, z);
      const beach = lerp(2.0, 5.2, front); y = d > 0 ? lerp(.02, y, smooth(0, beach, d)) : Math.max(-6.5, d * lerp(.62, .30, front) - .02);
      if (kind !== 'tiny') { const cliff = smooth(-3, -8, z) * smooth(9, 1, Math.abs(x + 5)); if (d > 0) y = lerp(y, Math.max(y, (1.02 + n + bump(-7.5, -9, 5.2, 3.9)) * smooth(0, .9, d)), cliff); rock[k] = cliff * smooth(5, 1, Math.abs(d)); }
      h[k] = y; sand[k] = d > 0 ? smooth(beach * .95, beach * .35, d + n * 2) * (1 - rock[k]) : 1 - rock[k];
    }
    if (kind !== 'tiny') { this.river([[-5.4, -7.2], [-3.2, -5.6], [.4, -4.6], [3.8, -2.4], [7.6, -1.6], [11.4, .4], [16.5, 1.8]], 1.5); }
    this.flood(); return this;
  }

  /** 섬 넓히기. 바꾼 칸이 있으면 true */
  grow(x, z, r, kind = 'meadow') {
    if (hypot(x, z) > REACH) return false; const top = { meadow: 1.0, beach: .34, hill: 3.4, crag: 3.0 }[kind]; let hit = false;
    this.each(x, z, r * 1.75, (k, px, pz, d) => {
      const n = fbm(px * .16 + 5, pz * .16 + 11, 3) - .5, q = d / r + n * .5, edge = smooth(REACH + 3.5, REACH - 1, hypot(px, pz)); let y;
      if (kind === 'hill') y = lerp(-3, .8 + top * smooth(.95, .0, q) + n, smooth(1.5, .72, q));
      else if (kind === 'crag') { const s = (top + n * 2.2) * smooth(1.12, .84, q); y = lerp(-3.4, Math.floor(s / 1.1) * 1.1 + smooth(.1, .75, s / 1.1 % 1) * 1.1, smooth(1.42, .98, q)); }
      else y = lerp(-3, top + n * (kind === 'beach' ? .25 : .7), smooth(kind === 'beach' ? 1.7 : 1.45, kind === 'beach' ? .55 : .62, q));
      y = lerp(-6, y, edge * smooth(r * 1.75, r * 1.3, d)); if (y > this.h[k] + .001) { const wasSea = this.h[k] < .05; this.h[k] = y; hit = true; if (wasSea) { this.w[k] = DRY; } const m = smooth(1.35, .5, q); if (kind === 'crag') { this.rock[k] = Math.max(this.rock[k], m); this.sand[k] *= 1 - m; } else if (kind === 'beach') this.sand[k] = Math.max(this.sand[k], y > -.5 ? 1 : this.sand[k]); else { this.sand[k] = lerp(this.sand[k], smooth(.75, .35, y), m); this.rock[k] *= 1 - m * .6; } }
    });
    if (hit) this.flood(); return hit;
  }

  sculpt(mode, x, z, r, amount, ref = 0) {
    this.each(x, z, r, (k, px, pz, d) => {
      const f = smooth(1, .15, d / r) * amount, o = this.h[k], lim = smooth(REACH + 3, REACH - 1, hypot(px, pz));
      if (mode === 'raise') this.h[k] = Math.min(14, o + f * (.75 + noise2(px * .5, pz * .5) * .5) * lim); else if (mode === 'dig') this.h[k] = Math.max(-6, o - f);
      else if (mode === 'flat') this.h[k] = lerp(o, ref, Math.min(1, f * 2.2)); else this.h[k] = lerp(o, (this.h[k - 1] + this.h[k + 1] + this.h[k - N] + this.h[k + N]) / 4, Math.min(1, f * 5));
      if (this.w[k] > DRY + 1 && this.h[k] > this.w[k] + .25) this.w[k] = DRY;
    }); this.flood();
  }

  /** 물길: 그은 선을 따라 땅을 파고, 물이 거꾸로 오르지 않게 수면을 낮춰 간다 */
  river(pts, width) {
    const P = resample(pts, CELL), n = P.length; if (n < 3) return false; if (this.H(...P[0]) < this.H(...P[n - 1])) P.reverse();
    const L = P.map(p => this.H(...p) - .16); for (let i = 1; i < n; i++) L[i] = Math.min(L[i], L[i - 1] - .0015); for (let t = 0; t < 3; t++) for (let i = 1; i < n - 1; i++) L[i] = Math.min(L[i - 1], (L[i - 1] + L[i] + L[i + 1]) / 3);
    const depth = Math.min(.62, .28 + width * .14), out = width / 2 + 1.5, best = new Map();
    for (let i = 0; i < n - 1; i++) {
      const [ax, az] = P[i], [bx, bz] = P[i + 1], l = hypot(bx - ax, bz - az) || 1, half = width / 2 * smooth(-3, 6, i) * (.9 + .25 * noise2(i * .23, 3.1));
      this.each((ax + bx) / 2, (az + bz) / 2, out + CELL, (k, px, pz) => { const [d, t] = segDist(px, pz, ax, az, bx, bz), b = best.get(k); if (!b || d < b[0]) best.set(k, [d, lerp(L[i], L[i + 1], t), half, (bx - ax) / l, (bz - az) / l, (L[i] - L[i + 1]) / l]); });
    }
    for (const [k, [d, lv, half, dx, dz, drop]] of best) {
      if (d > out) continue; const q = d / half, bed = lv - depth * (1 - Math.min(1, q * q)), bank = lv + .10 + (d - half) * .55; this.h[k] = q < 1 ? Math.min(this.h[k], bed) : Math.min(this.h[k], Math.max(bank, lerp(bank, this.h[k], smooth(half, out, d))));
      if (d < half + CELL * 1.6 && lv > .02) { this.w[k] = lv; const s = .5 + Math.min(2, drop * 3); this.fx[k] = dx * s; this.fz[k] = dz * s; } if (q < 1.25) this.sand[k] = Math.max(this.sand[k], .75);
    }
    this.flood(); return true;
  }
  pond(x, z, r) {
    let lv = 1e9; for (let a = 0; a < 16; a++) lv = Math.min(lv, this.H(x + Math.cos(a * .3927) * r * 1.15, z + Math.sin(a * .3927) * r * 1.15)); if (lv < .22) return false; lv -= .10;
    this.each(x, z, r * 1.5, (k, px, pz, d) => { const q = d / r + (noise2(px * .6, pz * .6) - .5) * .28; if (q < 1.25) { this.h[k] = Math.min(this.h[k], q < 1 ? lv - .8 * (1 - q * q) : lv + (q - 1) * r * .7 + .02); this.sand[k] = Math.max(this.sand[k], smooth(1.25, .95, q)); } if (q < 1 + CELL * 1.8 / r) { this.w[k] = lv; this.fx[k] = this.fz[k] = 0; } });
    this.flood(); return true;
  }
  /** 물 메우기 */
  dry(x, z, r) { let hit = false; this.each(x, z, r, (k, px, pz, d) => { if (this.w[k] > DRY + 1) { this.h[k] = Math.max(this.h[k], this.w[k] + .12 * smooth(r, r * .6, d)); this.w[k] = DRY; this.sand[k] *= .3; hit = true; } }); if (hit) this.flood(); return hit; }
  /** 집터 다지기: 네모 바닥을 y로 고르고 둘레는 완만하게 잇는다 */
  level(x, z, w, d, rot, y, soft = 1.6) {
    const c = Math.cos(rot), s = Math.sin(rot); this.each(x, z, hypot(w, d) / 2 + soft, (k, px, pz) => {
      const dx = px - x, dz = pz - z, lx = Math.abs(dx * c - dz * s) - w / 2, lz = Math.abs(dx * s + dz * c) - d / 2, o = Math.max(lx, lz, 0) === 0 ? 0 : hypot(Math.max(lx, 0), Math.max(lz, 0)); if (o >= soft) return;
      this.h[k] = lerp(y, this.h[k], smooth(0, soft, o)); if (o < .5) this.w[k] = DRY;
    }); this.flood();
  }

  /** 바깥 바다와 이어진 물을 찾고 해안까지의 거리를 잰다 (바다 +, 뭍 -) */
  flood() {
    const { h, sea, shore, w } = this, q = this.queue ||= new Int32Array(N * N); let a = 0, b = 0; sea.fill(0);
    const push = k => { if (!sea[k] && h[k] < 0) { sea[k] = 1; q[b++] = k; } }; for (let i = 0; i < N; i++) { push(i); push((N - 1) * N + i); push(i * N); push(i * N + N - 1); }
    while (a < b) { const k = q[a++], i = k % N; if (i > 0) push(k - 1); if (i < N - 1) push(k + 1); if (k >= N) push(k - N); if (k < N * (N - 1)) push(k + N); }
    const inD = this.inD ||= new Float32Array(N * N), D = Math.SQRT2; for (let k = 0; k < N * N; k++) { shore[k] = sea[k] ? 1e3 : 0; inD[k] = sea[k] ? 0 : 1e3; if (sea[k] && w[k] <= .02) w[k] = DRY; }
    for (const F of [shore, inD]) {
      for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; F[k] = Math.min(F[k], F[k - 1] + 1, F[k - N] + 1, F[k - N - 1] + D, F[k - N + 1] + D); }
      for (let j = N - 2; j > 0; j--) for (let i = N - 2; i > 0; i--) { const k = j * N + i; F[k] = Math.min(F[k], F[k + 1] + 1, F[k + N] + 1, F[k + N + 1] + D, F[k + N - 1] + D); }
    }
    for (let k = 0; k < N * N; k++) shore[k] = Math.min(30, sea[k] ? shore[k] : -inD[k]) * CELL;
  }
  landArea() { let n = 0; for (let k = 0; k < N * N; k++) if (!this.sea[k] && this.h[k] > 0) n++; return n * CELL * CELL; }
  /** 광선과 지형(선택하면 수면도)의 만남 */
  raycast(o, d, water = false) {
    let t = 0, last = 0; const hy = (x, z) => { if (Math.abs(x) > HALF || Math.abs(z) > HALF) return water ? 0 : -6; const g = this.H(x, z); if (!water) return g; const y = this.waterY(x, z); return y === null ? g : Math.max(g, y); };
    if (o.y > 16 && d.y < 0) t = last = (o.y - 16) / -d.y;
    for (let i = 0; i < 900; i++) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y < hy(x, z)) { let a = last, b = t; for (let k = 0; k < 12; k++) { const m = (a + b) / 2; if (o.y + d.y * m < hy(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; } return { x: o.x + d.x * b, z: o.z + d.z * b, y: hy(o.x + d.x * b, o.z + d.z * b), t: b }; }
      last = t; t += .16 + Math.max(0, y - 14) * .3; if (t > 420) break;
    } return null;
  }
}

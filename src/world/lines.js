// 선으로 긋는 것들: 담, 길, 다리
import * as THREE from 'three';
import { clamp, hypot, lerp, makeRng, resample, smooth } from '../util.js';

export const WALLS = { giwa: { name: '꽃담', model: 'wall_giwa' }, stone: { name: '돌담', model: 'wall_stone' }, ssari: { name: '싸리울', model: 'wall_ssari' }, bamboo: { name: '대울타리', model: 'wall_bamboo' }, fort: { name: '성벽', model: 'wall_fort' } };
export const PATHS = { soil: { name: '흙길', w: 1.5 }, pave: { name: '박석길', w: 1.7 }, step: { name: '디딤돌', w: .9 }, wood: { name: '나무길', w: 1.5 } };
const HAND = { wall: .5, gate: 1.12 };

/** 두 점을 잇는 토막 하나: x축을 비탈에 맞춰 기울이되 기둥은 곧게 세운다 */
function shear(ax, ay, az, bx, by, bz, sx = 1) { const dx = bx - ax, dz = bz - az, l = hypot(dx, dz) || 1; return new THREE.Matrix4().set(dx * sx, 0, -dz / l, (ax + bx) / 2, (by - ay) * sx, 1, 0, (ay + by) / 2, dz * sx, 0, dx / l, (az + bz) / 2, 0, 0, 0, 1); }

const cross = (a, b, c, d) => { const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], q = r[0] * s[1] - r[1] * s[0]; if (Math.abs(q) < 1e-6) return null; const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / q, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / q; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null; };

/** 담이 길과 만나는 자리에는 일각문을 세운다 */
export function buildWall(o, H, paths) {
  const P = resample(o.pts, 1), list = [], solids = [], R = makeRng(o.seed), model = WALLS[o.k].model, cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const len = cum.at(-1);
  const at = d => { d = clamp(d, 0, len); let i = 0; while (i < P.length - 2 && cum[i + 1] < d) i++; const t = (d - cum[i]) / (cum[i + 1] - cum[i] || 1); return [lerp(P[i][0], P[i + 1][0], t), lerp(P[i][1], P[i + 1][1], t)]; }, gates = [];
  for (const p of paths) for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < p.length - 1; j++) { const t = cross(P[i], P[i + 1], p[j], p[j + 1]); if (t !== null) { const d = cum[i] + t * (cum[i + 1] - cum[i]); if (len > 2.6 && !gates.some(g => Math.abs(g - d) < 2.6)) gates.push(clamp(d, HAND.gate, len - HAND.gate)); } }
  gates.sort((a, b) => a - b); let from = 0; const spans = []; for (const g of gates) { spans.push([from, g - HAND.gate]); from = g + HAND.gate; } spans.push([from, len]);
  for (const g of gates) { const a = at(g - HAND.gate), b = at(g + HAND.gate), y = Math.min(H(...a), H(...b), H(...at(g))), m = new THREE.Matrix4().makeRotationY(Math.atan2(-(b[1] - a[1]), b[0] - a[0])).setPosition((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2); list.push({ k: 'wall_gate', m }); }
  for (const [a, b] of spans) {
    if (b - a < .25) continue; const n = Math.max(1, Math.round(b - a)), step = (b - a) / n; for (let i = 0; i < n; i++) {
      const p = at(a + i * step), q = at(a + (i + 1) * step), ya = H(...p), yb = H(...q); if (Math.max(ya, yb) < -.4) continue; const f = .93 + R() * .14, flat = o.k === 'giwa' || o.k === 'fort'; list.push({ k: model, m: shear(p[0], ya - .03, p[1], q[0], yb - .03, q[1], (R() > .5 || flat ? 1 : -1) * 1.02), c: [f, f, f] }); if (!flat && list.at(-1).m.determinant() < 0) list.at(-1).m = shear(q[0], yb - .03, q[1], p[0], ya - .03, p[1], 1.02);
    } let p = at(a); for (let i = 1; i <= n; i++) { const q = at(a + i * step); solids.push([...p, ...q, 0]); p = q; }
  } return { list, solids, gates: gates.length };
}

/** 길: 뭍에서는 덮개 그림, 물 위에서는 나무다리. decks는 걸을 수 있는 판자의 높이 */
export function buildPath(o, field) {
  const P = resample(o.pts, .5), n = P.length, R = makeRng(o.seed), list = [], decks = [], H = (x, z) => field.H(x, z), rails = [];
  const wet = P.map(p => { const w = field.waterY(...p); return w !== null && w - H(...p) > .05 ? w : null; }), deck = wet.map((w, i) => o.k === 'wood' || (w !== null && o.k !== 'step') || (o.k !== 'step' && (wet[i - 1] ?? wet[i + 1] ?? null) !== null)), dir = i => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const Y = P.map(p => H(...p) + .10); // 다리 구간의 높이: 양 끝 땅을 잇고 가운데를 살짝 들어 올린다
  for (let i = 0; i < n;) {
    if (wet[i] === null) { i++; continue; } let j = i; while (j < n - 1 && wet[j + 1] !== null) j++; const w = Math.max(...wet.slice(i, j + 1)), a = Math.max(1, i - 1), b = Math.min(n - 2, j + 1), y0 = i > 0 ? Math.max(H(...P[Math.max(0, i - 1)]) + .1, w + .34) : w + .62, y1 = j < n - 1 ? Math.max(H(...P[Math.min(n - 1, j + 1)]) + .1, w + .34) : w + .62, L = (j - i + 1) * .5, arch = i > 0 && j < n - 1 ? Math.min(.75, L * .085) : 0;
    for (let k = i - 1; k <= j + 1; k++) if (k >= 0 && k < n) { const t = (k - i + 1) / (j - i + 2); Y[k] = Math.max(lerp(y0, y1, t) + Math.sin(t * Math.PI) * arch, H(...P[k]) + .06); }
    for (let q = 1; q < 4; q++) for (const [k, s] of [[i - 1 - q, 1], [j + 1 + q, -1]]) if (k >= 0 && k < n && Y[k + s] - Y[k] > .16) { Y[k] = Y[k + s] - .16; deck[k] = true; } i = j + 1;
  }
  for (let i = 0; i < n; i++) {
    const [dx, dz] = dir(i), [x, z] = P[i], ang = Math.atan2(dx, dz);
    if (o.k === 'step') { const w = wet[i]; if (i % 2 && n > 2) continue; const s = R.range(.9, 1.15), y = w !== null ? Math.max(w + .08, H(x, z)) : H(x, z) + .02; if (w === null || w - H(x, z) < 1.6) { list.push({ k: 'stone_step', m: new THREE.Matrix4().makeRotationY(R() * 6.28).scale(new THREE.Vector3(s, w !== null ? 3.4 : 1, s)).setPosition(x, y, z), c: [.9 + R() * .15, .9 + R() * .15, .9 + R() * .12] }); if (w !== null) decks.push([x, z, y + .06, .55]); } continue; }
    if (!deck[i]) { if (o.k === 'soil' && R() < .35) { const s = R() > .5 ? 1 : -1, px = x + dz * s * (.62 + R() * .3), pz = z - dx * s * (.62 + R() * .3); list.push({ k: 'stone_flat', m: new THREE.Matrix4().makeRotationY(R() * 6).scale(new THREE.Vector3(1, 1, 1).multiplyScalar(R.range(.3, .55))).setPosition(px, H(px, pz) + .01, pz) }); } continue; }
    const pit = Math.atan2((Y[Math.min(n - 1, i + 1)] - Y[Math.max(0, i - 1)]) / (i && i < n - 1 ? 2 : 1), .5), m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-pit, ang, 0, 'YXZ')).setPosition(x, Y[i], z), c = .66 + R() * .2; list.push({ k: 'deck', m, c: [c * .92, c, c * 1.12] }); decks.push([x, z, Y[i] + .03, .82]);
    const high = wet[i] !== null || Y[i] - H(x, z) > .3; if (high) { if (i % 5 === 0 || i === n - 1) list.push({ k: 'deck_post', m: new THREE.Matrix4().makeRotationY(ang).setPosition(x, Y[i], z) }); if (i < n - 1 && (wet[i + 1] !== null || wet[i] !== null)) { const q = P[i + 1], l = hypot(q[0] - x, q[1] - z); rails.push([x + dz * .74, z - dx * .74], [x - dz * .74, z + dx * .74]); list.push({ k: 'deck_rail', m: new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-Math.atan2(Y[i + 1] - Y[i], l), Math.atan2(q[0] - x, q[1] - z), 0, 'YXZ')).scale(new THREE.Vector3(1, 1, l)).setPosition((x + q[0]) / 2, (Y[i] + Y[i + 1]) / 2, (z + q[1]) / 2) }); } }
  }
  const solids = []; for (let i = 0; i + 2 < rails.length; i += 2) if (hypot(rails[i][0] - rails[i + 2][0], rails[i][1] - rails[i + 2][1]) < .9) solids.push([...rails[i], ...rails[i + 2], 0], [...rails[i + 1], ...rails[i + 3], 0]);
  return { list, decks, solids, wet: wet.filter(w => w !== null).length };
}

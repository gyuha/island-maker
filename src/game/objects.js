// 놓인 물체 하나를 화면에 필요한 것들(인스턴스 목록, 벽, 등불, 충돌선)로 바꾼다
import * as THREE from 'three';
import { buildHouse, footprint } from '../world/house.js';
import { hypot } from '../util.js';

const T = new THREE.Matrix4();
export function build(o, game) { return KIND[o.t](o, game); }

const KIND = {
  house(o, game) {
    const h = buildHouse(o), W = new THREE.Matrix4().makeRotationY(o.rot).setPosition(o.x, o.y, o.z), c = Math.cos(o.rot), s = Math.sin(o.rot), P = (x, z) => [o.x + x * c + z * s, o.z - x * s + z * c];
    for (const it of h.list) it.m.premultiply(W); const group = h.mesher.build(o.lit !== false); group.applyMatrix4(W);
    const lamps = h.lamps.map(([x, y, z, ...r]) => { const [a, b] = P(x, z); return [a, o.y + y, b, ...r]; }), solids = h.solids.map(([ax, az, bx, bz, f]) => [...P(ax, az), ...P(bx, bz), f]);
    const doors = h.doors.map(d => { const [x, z] = P(d.x, d.z); return { ...d, x, z, y: o.y + d.y, a: d.a + o.rot, open: 0 }; });
    const place = () => game.batch.set('door' + o.id, doors.flatMap(d => { const m = T.clone().makeRotationY(d.a).setPosition(d.x, d.y, d.z); return [-1, 1].map(q => ({ k: d.k, c: d.c, m: m.clone().multiply(new THREE.Matrix4().makeScale(.5, d.sy, 1).setPosition(q * (.315 + d.open * .60), 0, d.open > .01 ? .09 : 0)) })); }));
    place(); const sm = h.smoke && [...P(h.smoke[0], h.smoke[2])];
    return { list: h.list, group, lamps, solids, doors, moveDoors: place, smoke: sm && [sm[0], o.y + h.smoke[1], sm[1]], foot: h.foot, height: h.height, top: h.top, floorY: o.y + h.floorY, free: () => game.batch.remove('door' + o.id) };
  }
};

/** 길과 집터를 덮개 그림에 다시 그린다 */
export function drawPaths(game) {
  const { mctx: c, maskCanvas: cv } = game.ground, k = cv.width / 96, X = v => (v + 48) * k; c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height); c.globalCompositeOperation = 'lighter';
  for (const o of game.objs.values()) if (o.t === 'house') {
    const f = footprint(o); c.save(); c.translate(X(o.x), X(o.z)); c.rotate(-o.rot); c.scale(k, k); c.filter = 'blur(5px)'; c.fillStyle = 'rgb(0,0,235)'; c.beginPath(); c.roundRect(f.x0 - 1.1, f.z0 - 1.0, f.w + 2.2, f.d + 2.6, 1.6); c.fill(); c.restore();
  }
}

/** 광선이 물체에 닿는 거리와 자리 (집은 지붕/벽 구분) */
export function reach(o, b, ro, rd, game) {
  if (o.t === 'house') {
    const c = Math.cos(o.rot), s = Math.sin(o.rot), dx = ro.x - o.x, dz = ro.z - o.z, p = [dx * c - dz * s, ro.y - o.y, dx * s + dz * c], d = [rd.x * c - rd.z * s, rd.y, rd.x * s + rd.z * c], f = b.foot, m = .5, lo = [f.x0 - m, 0, f.z0 - m], hi = [f.x1 + m, b.height, f.z1 + m]; let t0 = 0, t1 = 1e9;
    for (let i = 0; i < 3; i++) { let a = (lo[i] - p[i]) / d[i], e = (hi[i] - p[i]) / d[i]; if (a > e) [a, e] = [e, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, e); } if (t0 > t1) return null; const y = p[1] + d[1] * t0; return { t: t0, part: y > b.top - .25 ? 'roof' : 'wall' };
  }
}

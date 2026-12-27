// 놓인 물체 하나를 화면에 필요한 것들(인스턴스 목록, 벽, 등불, 충돌선)로 바꾼다
import * as THREE from 'three';
import { buildHouse, footprint } from '../world/house.js';
import { buildPath, buildWall, PATHS } from '../world/lines.js';
import { plantList, plantSize, PLANTS } from '../world/flora.js';
import { PROPS } from './catalog.js';
import { Critter } from '../world/critters.js';
import { Assets } from '../assets.js';
import { material } from '../gfx/materials.js';
import { hypot, resample, segDist, TAU } from '../util.js';

const M4 = () => new THREE.Matrix4(), V3 = (x, y = x, z = x) => new THREE.Vector3(x, y, z);
export function build(o, game) { return KIND[o.t](o, game); }

const KIND = {
  house(o, game) {
    const h = buildHouse(o), W = M4().makeRotationY(o.rot).setPosition(o.x, o.y, o.z), c = Math.cos(o.rot), s = Math.sin(o.rot), P = (x, z) => [o.x + x * c + z * s, o.z - x * s + z * c];
    for (const it of h.list) it.m.premultiply(W); const group = h.mesher.build(o.lit !== false); group.applyMatrix4(W);
    const lamps = h.lamps.map(([x, y, z, ...r]) => { const [a, b] = P(x, z); return [a, o.y + y, b, ...r]; }), solids = h.solids.map(([ax, az, bx, bz, f]) => [...P(ax, az), ...P(bx, bz), f]);
    const doors = h.doors.map(d => { const [x, z] = P(d.x, d.z); return { ...d, x, z, y: o.y + d.y, a: d.a + o.rot, open: 0 }; });
    const place = () => game.batch.set('door' + o.id, doors.flatMap(d => { const m = M4().makeRotationY(d.a).setPosition(d.x, d.y, d.z); return [-1, 1].map(q => ({ k: d.k, c: d.c, m: m.clone().multiply(M4().makeScale(.5, d.sy, 1).setPosition(q * (.315 + d.open * .60), 0, d.open > .01 ? .09 : 0)) })); }));
    place(); const sm = h.smoke && P(h.smoke[0], h.smoke[2]);
    return { list: h.list, group, lamps, solids, doors, moveDoors: place, smoke: sm && [sm[0], o.y + h.smoke[1], sm[1]], foot: h.foot, height: h.height, top: h.top, floorY: o.y + h.floorY, free: () => game.batch.remove('door' + o.id) };
  },
  wall(o, game) { return { ...buildWall(o, (x, z) => game.field.H(x, z), [...game.objs.values()].filter(p => p.t === 'path').map(p => resample(p.pts, .5))), pts: resample(o.pts, .5) }; },
  path(o, game) { return { ...buildPath(o, game.field), pts: resample(o.pts, .5) }; },
  plant(o, game) { const P = PLANTS[o.k]; return { list: plantList(o, (x, z) => game.field.H(x, z)), ...plantSize(o), cyl: P.r && P.r * (o.s || 1) }; },
  prop(o, game) {
    const P = PROPS[o.k], s = (o.s || 1) * (P.s || 1), name = P.model || 'prop_' + o.k, w = game.field.waterY(o.x, o.z), g = game.field.H(o.x, o.z), y = P.water || (P.free && w !== null && o.k === 'tewak') ? Math.max(w ?? g, g) : g, m = M4().makeRotationY(o.rot || 0).scale(V3(s)).setPosition(o.x, y, o.z), full = Assets.model(name), out = { r: full.radius * s, h: full.height * s, y };
    out.cyl = P.solid * (o.s || 1); if (P.posts) { const c = Math.cos(o.rot || 0) * P.posts, q = Math.sin(o.rot || 0) * P.posts; out.posts = [[o.x + c, o.z - q], [o.x - c, o.z + q]]; }
    if (P.lamp) out.lamps = [[o.x, y + P.lamp[0] * s, o.z, ...P.lamp.slice(1)]]; if (P.smoke) out.smoke = [o.x, y + P.smoke[1] * s, o.z];
    if (P.move || P.bob) {
      const { still, move } = Assets.split(name, P.move || /./), group = new THREE.Group(), part = new THREE.Group(); group.applyMatrix4(m); part.position.copy(move.pivot); for (const { cls, geo } of move.list) { const q = new THREE.Mesh(geo, material(cls)); q.castShadow = cls !== 'glow'; q.receiveShadow = true; part.add(q); } group.add(part);
      out.list = still ? [{ k: still, m }] : []; out.group = group; out.shared = true; const ph = o.id * 1.7, base = group.position.y;
      out.tick = (dt, t) => { if (P.move === 'wheel') part.rotation.z = -t * .7; else if (P.move === 'swing') part.rotation.x = Math.sin(t * 1.5 + ph) * .30; else if (P.move === 'kite') { part.rotation.z = Math.sin(t * .9 + ph) * .10; part.position.x = move.pivot.x + Math.sin(t * .6 + ph) * .22; part.position.y = move.pivot.y + Math.sin(t * .8 + ph) * .20; } else { group.position.y = base + Math.sin(t * 1.1 + ph) * .05; group.rotation.z = Math.sin(t * .9 + ph) * .035; } };
    } else out.list = [{ k: name, m }];
    return out;
  },
  critter(o, game) { const c = new Critter(o, game); return { list: [], group: c.group, shared: true, tick: (dt, t) => c.tick(dt, t), critter: c, get r() { return c.radius; }, h: c.height }; }
};

/** 길과 집터를 덮개 그림에 다시 그린다 */
export function drawPaths(game) {
  const { mctx: c, maskCanvas: cv } = game.ground, k = cv.width / 96, X = v => (v + 48) * k; c.globalCompositeOperation = 'source-over'; c.filter = 'none'; c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height); c.globalCompositeOperation = 'lighter';
  for (const o of game.objs.values()) if (o.t === 'house') {
    const f = footprint(o); c.save(); c.filter = 'blur(5px)'; c.translate(X(o.x), X(o.z)); c.rotate(-o.rot); c.scale(k, k); c.fillStyle = 'rgb(0,0,235)'; c.beginPath(); c.roundRect(f.x0 - 1.1, f.z0 - 1.0, f.w + 2.2, f.d + 2.6, 1.6); c.fill(); c.restore();
  } else if (o.t === 'path') {
    const pts = game.built.get(o.id)?.pts || resample(o.pts, .5); c.save(); c.filter = 'blur(2px)'; c.lineCap = c.lineJoin = 'round'; c.lineWidth = PATHS[o.k].w * k * (o.k === 'step' ? .5 : .82); c.strokeStyle = { soil: '#ff0000', pave: '#00ff00', step: '#000060', wood: '#0000b0' }[o.k]; c.beginPath(); pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](X(p[0]), X(p[1]))); c.stroke(); c.restore();
  } else if (o.t === 'prop' && PROPS[o.k].solid > .5 && !PROPS[o.k].water) { c.save(); c.filter = 'blur(3px)'; c.fillStyle = 'rgb(0,0,170)'; c.beginPath(); c.arc(X(o.x), X(o.z), (PROPS[o.k].solid + .1) * k, 0, TAU); c.fill(); c.restore(); }
}

/** 광선이 물체에 닿는 거리와 자리 (집은 지붕/벽 구분) */
export function reach(o, b, ro, rd, game) {
  if (o.t === 'house') {
    const c = Math.cos(o.rot), s = Math.sin(o.rot), dx = ro.x - o.x, dz = ro.z - o.z, p = [dx * c - dz * s, ro.y - o.y, dx * s + dz * c], d = [rd.x * c - rd.z * s, rd.y, rd.x * s + rd.z * c], f = b.foot, m = .5, lo = [f.x0 - m, 0, f.z0 - m], hi = [f.x1 + m, b.height, f.z1 + m]; let t0 = 0, t1 = 1e9;
    for (let i = 0; i < 3; i++) { let a = (lo[i] - p[i]) / d[i], e = (hi[i] - p[i]) / d[i]; if (a > e) [a, e] = [e, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, e); } if (t0 > t1) return null; const y = p[1] + d[1] * t0; return { t: t0, part: y > b.top - .25 ? 'roof' : 'wall' };
  }
  if (o.t === 'wall' || o.t === 'path') { const g = game.field.raycast(ro, rd, true); if (!g) return null; let dm = 1e9; for (let i = 1; i < b.pts.length; i++) dm = Math.min(dm, segDist(g.x, g.z, ...b.pts[i - 1], ...b.pts[i])[0]); return dm < (o.t === 'wall' ? .8 : .7) ? { t: g.t - (o.t === 'wall' ? .5 : -.3) } : null; }
  // 나머지는 세운 원기둥
  const p = b.critter ? b.critter.group.position : { x: o.x, y: b.y ?? game.field.H(o.x, o.z), z: o.z }, r = Math.max(.35, b.r * .8), ox = ro.x - p.x, oz = ro.z - p.z, A = rd.x * rd.x + rd.z * rd.z, B = ox * rd.x + oz * rd.z, C = ox * ox + oz * oz - r * r, D = B * B - A * C; if (D < 0) return null; const s = Math.sqrt(D), t0 = Math.max(0, (-B - s) / A), t1 = (-B + s) / A; if (t1 < 0) return null;
  const y0 = ro.y + rd.y * t0 - p.y, y1 = ro.y + rd.y * t1 - p.y, h = b.h + .2; if (Math.min(y0, y1) > h || Math.max(y0, y1) < -.1) return null; return { t: y0 > h ? t0 + (h - y0) / rd.y : t0 };
}
/** 물체의 대표 자리와 크기 (선택 표시·지우개용) */
export const distTo = (o, b, x, z) => o.pts ? Math.min(...b.pts.slice(1).map((p, i) => segDist(x, z, ...b.pts[i], ...p)[0])) : b.critter ? hypot(b.critter.group.position.x - x, b.critter.group.position.z - z) : hypot(o.x - x, o.z - z);

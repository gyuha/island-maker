// 한옥 생성기: 크기·층수·모양을 받아 sculta 부재를 제자리에 놓고 벽을 짠다
import * as THREE from 'three';
import { Mesher } from './batch.js';
import { clamp, hypot, lerp, makeRng, PI, smooth } from '../util.js';

const col = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
export const STYLES = {
  giwa: { name: '기와집', roof: 'tile', type: 'paljak', wall: 'plaster', foot: 'fieldstone', base: .46, H: 2.42, over: .95, pitch: .66, lift: .42, end: .55, vars: [{ wall: '#f2ead8', wood: [1, 1, 1], roof: [1, 1, 1] }, { wall: '#ecd3a2', wood: [.92, .82, .78], roof: [1.35, 1.12, .96] }, { wall: '#f4f1ea', wood: [.62, .56, .54], roof: [.80, .88, 1.05] }, { wall: '#dfe5d8', wood: [1.12, .92, .80], roof: [.92, 1.22, 1.14] }] },
  choga: { name: '초가집', roof: 'thatch', type: 'dome', wall: 'hwangto', foot: 'fieldstone', base: .30, H: 2.14, over: .82, pitch: .80, lift: 0, vars: [{ wall: '#e6c391', wood: [1, .92, .86], roof: '#e6c078' }, { wall: '#efe3cb', wood: [.86, .78, .74], roof: '#cfa865' }, { wall: '#d9a877', wood: [1, .9, .82], roof: '#f0d295' }, { wall: '#cdbf9c', wood: [.75, .72, .70], roof: '#b99a6a' }] },
  neowa: { name: '너와집', roof: 'shingle', type: 'gable', wall: 'log', foot: 'fieldstone', base: .30, H: 2.16, over: .78, pitch: .70, lift: 0, vars: [{ wall: '#a87848', wood: [1, .92, .84], roof: [1, 1, 1] }, { wall: '#8c6848', wood: [.8, .76, .72], roof: [.78, .82, .86] }, { wall: '#bd8a58', wood: [1.1, .94, .82], roof: [1.3, 1.06, .84] }, { wall: '#94734f', wood: [.9, .84, .76], roof: [.86, 1, .80] }] },
  jeju: { name: '제주 돌집', roof: 'thatch', type: 'dome', net: 1, wall: 'basalt', foot: 'basalt', base: .20, H: 1.98, over: .52, pitch: .60, lift: 0, vars: [{ wall: '#8a8582', wood: [1, .9, .8], roof: '#d6b36e' }, { wall: '#a39a90', wood: [.55, .85, .95], roof: '#c79f5c' }, { wall: '#77747a', wood: [1.25, .62, .50], roof: '#e2c88c' }, { wall: '#8f8a80', wood: [.62, 1.05, .74], roof: '#bfa06a' }] },
  gung: { name: '궁궐 전각', roof: 'tile', type: 'paljak', wall: 'plaster', foot: 'granite', base: .82, H: 2.72, over: 1.22, pitch: .70, lift: .62, end: 1, bracket: 1, guard: 1, vars: [{ wall: '#dba86a', wood: [1.75, .72, .60], roof: [.95, 1, 1.05] }, { wall: '#e9dcbf', wood: [1.7, .72, .60], roof: [.78, 1.15, 1.10] }, { wall: '#e6c79c', wood: [.95, 1.22, 1.05], roof: [1, 1, 1] }, { wall: '#ead7ae', wood: [1.5, .62, .56], roof: [1.95, 1.42, .72] }] },
  jeol: { name: '산사 법당', roof: 'tile', type: 'gable', wall: 'hwangto', foot: 'granite', base: .62, H: 2.55, over: 1.10, pitch: .74, lift: .34, end: .7, bracket: 1, vars: [{ wall: '#ecc98e', wood: [1.25, .74, .62], roof: [1, 1, 1] }, { wall: '#e9e0cb', wood: [.86, 1.05, .92], roof: [.95, 1, 1.08] }, { wall: '#d6a878', wood: [1.45, .70, .58], roof: [1.2, 1.1, 1] }, { wall: '#e6d2a6', wood: [.78, .72, .70], roof: [.84, 1.02, .98] }] },
  nugak: { name: '누각', roof: 'tile', type: 'paljak', wall: 'open', foot: 'granite', base: .28, H: 2.55, over: 1.10, pitch: .68, lift: .60, end: .7, bracket: 1, stilt: 1, vars: [{ wall: '#e9dcbf', wood: [1.6, .74, .60], roof: [1, 1, 1] }, { wall: '#e9dcbf', wood: [.92, .84, .80], roof: [.95, 1, 1.1] }, { wall: '#e9dcbf', wood: [.72, 1.10, .92], roof: [1.1, 1.05, 1] }, { wall: '#e9dcbf', wood: [1.3, .62, .55], roof: [.8, 1.15, 1.08] }] }
};
export const SHAPES = { rect: '일자집', ell: 'ㄱ자집', cup: 'ㄷ자집', hex: '육모집' };

const profile = t => t * (.70 + .30 * t); // 처마 쪽은 완만하고 마루 쪽은 가파르다
const WING = 3.2;

/** 집을 이루는 덩어리: 가운데와 크기 (로컬 좌표, 앞 = +z) */
export function blocksOf(o) {
  const { w, d, shape } = o; if (shape === 'hex') return [{ x: 0, z: 0, w: Math.min(w, d), d: Math.min(w, d), hex: 1 }];
  const main = { x: 0, z: 0, w, d }, wing = s => { const k = Math.min(WING, w * .45), len = Math.max(2.4, d * .85); return { x: s * (w / 2 - k / 2), z: d / 2 + len / 2 - .6, w: k, d: len + 1.2, wing: 1 }; };
  return shape === 'ell' ? [main, wing(1)] : shape === 'cup' ? [main, wing(1), wing(-1)] : [main];
}
export const footprint = o => { const B = blocksOf(o); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const b of B) { x0 = Math.min(x0, b.x - b.w / 2); x1 = Math.max(x1, b.x + b.w / 2); z0 = Math.min(z0, b.z - b.d / 2); z1 = Math.max(z1, b.z + b.d / 2); } return { x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 }; };
const floorH = (S, i) => i ? S.H * .80 : S.H;
export const eaveTop = o => { const S = STYLES[o.style]; let y = S.base; for (let i = 0; i < o.floors; i++) y += floorH(S, i) + (i ? .62 : 0); return y + (S.bracket ? .34 : .04); };

/** 지붕 한 채: 면마다 (s: 처마를 따라, t: 처마0→마루1) 좌표를 준다 */
function roofOf(S, b, top, opt = {}) {
  const over = S.over * (opt.shrink || 1), hexN = b.hex ? 6 : 0;
  if (hexN) {
    const R = b.w / 2 + over, run = R, rise = run * S.pitch * 1.12, y0 = top - rise * profile(over / run) + .10, tan = Math.tan(PI / hexN), tc = opt.skirt || 1;
    const faces = Array.from({ length: hexN }, (_, i) => { const a = i * 2 * PI / hexN; return { nx: Math.sin(a), nz: Math.cos(a), R, run, half: t => R * (1 - t) * tan, tmax: s => Math.min(tc, 1 - Math.abs(s) / (R * tan)) }; });
    return finish({ b, faces, rise, y0, over, run, lift: S.lift * .8, corners: faces.map((_, i) => { const a = (i + .5) * 2 * PI / hexN, l = R / Math.cos(PI / hexN); return { p: t => [Math.sin(a) * l * (1 - t), Math.cos(a) * l * (1 - t)], t1: tc }; }), ridge: 0, tc, peak: !opt.skirt });
  }
  const swap = b.d > b.w, W = swap ? b.d : b.w, D = swap ? b.w : b.d, type = opt.skirt ? 'skirt' : S.type === 'dome' ? 'hip' : S.type, ex = type === 'gable' ? over * .82 : over, A = W / 2 + ex, B = D / 2 + over, run = B, rise = run * S.pitch, y0 = top - rise * profile(over / run) + .10;
  const hipT = type === 'paljak' ? .40 : type === 'skirt' ? opt.skirt : 1, xg = A - hipT * B, faces = [], n = (x, z) => swap ? { nx: z, nz: x } : { nx: x, nz: z };
  const long = type === 'gable' ? { half: () => A, tmax: s => Math.abs(s) <= A ? 1 : 0 } : type === 'paljak' ? { half: t => t < hipT ? A - t * B : xg, tmax: s => Math.abs(s) <= xg ? 1 : (A - Math.abs(s)) / B } : { half: t => A - t * B, tmax: s => Math.min(hipT, (A - Math.abs(s)) / B) };
  for (const z of [1, -1]) faces.push({ ...n(0, z), R: B, run, ...long, main: 1 });
  if (type !== 'gable') for (const x of [1, -1]) faces.push({ ...n(x, 0), R: A, run, half: t => B * (1 - t), tmax: s => Math.min(hipT, 1 - Math.abs(s) / B) });
  const map = (x, z) => swap ? [z, x] : [x, z], corners = type === 'gable' ? [] : [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => ({ p: t => map(x * (A - t * B), z * (B - t * B)), t1: hipT }));
  return finish({ b, faces, rise, y0, over, run, lift: S.lift, corners, type, A, B, xg: type === 'gable' ? A - .06 : type === 'paljak' ? xg : A - B, hipT, swap, map, tc: type === 'skirt' ? hipT : 1, ridge: type === 'skirt' ? 0 : type === 'gable' ? A : type === 'paljak' ? xg : Math.max(0, A - B) });
}
function finish(r) {
  const { b, y0, rise, lift } = r;
  r.at = (f, s, t) => { const h = Math.max(.01, f.half(Math.min(t, .999))), q = Math.min(1, Math.abs(s) / h), d = f.R - t * f.run, L = lift * q ** 3.4 * (1 - t) ** 2; return [b.x + f.nx * d + f.nz * s, y0 + rise * profile(t) + L, b.z + f.nz * d - f.nx * s]; };
  /** 지점 위의 지붕 높이 (안에 없으면 -Infinity) */
  r.top = (x, z) => { x -= b.x; z -= b.z; let t = 1; for (const f of r.faces) t = Math.min(t, (f.R - (x * f.nx + z * f.nz)) / f.run); if (r.type === 'gable' && Math.abs(r.swap ? z : x) > r.A) return -Infinity; return t < 0 ? -Infinity : y0 + rise * profile(Math.min(t, r.tc)); };
  return r;
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), M = () => new THREE.Matrix4();
const basis = (X, Y, Z, p, s = [1, 1, 1]) => { const m = M().makeBasis(X.clone().multiplyScalar(s[0]), Y.clone().multiplyScalar(s[1]), Z.clone().multiplyScalar(s[2])); return m.setPosition(p); };
const place = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx) => M().makeRotationY(ry).scale(V(sx, sy, sz)).setPosition(x, y, z);

export function buildHouse(o) {
  const S = STYLES[o.style], v = S.vars[o.v % 4], R = makeRng(o.seed), out = [], mesh = new Mesher(), B = blocksOf(o), wallC = col(v.wall), wood = v.wood, lit = o.lit !== false, lamps = [], doors = [], solids = [], WOOD = [.36 * wood[0], .20 * wood[1], .115 * wood[2]], sfx = lit ? '#lit' : '';
  const put = (k, m, c) => out.push({ k, m, c }), inside = (x, z, m, skip) => B.some((b, i) => i !== skip && !b.hex && Math.abs(x - b.x) < b.w / 2 - m && Math.abs(z - b.z) < b.d / 2 - m);
  const DEEP = o.shallow ? .1 : 2.6, RB = S.bracket ? .34 : .04, top = eaveTop(o), roofs = [], roofC = Array.isArray(v.roof) ? v.roof : null;

  B.forEach((b, bi) => {
    // 기단
    const bw = b.w + 1.0, bd = b.d + 1.0, foot = S.foot === 'fieldstone' ? [.50, .45, .38] : S.foot === 'basalt' ? [.17, .165, .16] : [.56, .53, .47];
    if (b.hex) mesh.grid(S.foot, foot, 6, 1, (u, q) => { const a = (u * 6 + .5) * PI / 3, r = (b.w / 2 + .55) / Math.cos(PI / 6); return [Math.sin(a) * r, q ? S.base : -DEEP, Math.cos(a) * r]; }, (u, q) => [u * 9, q * 3]), mesh.grid(S.foot, foot, 6, 1, (u, q) => { const a = (u * 6 + .5) * PI / 3, r = (1 - q) * (b.w / 2 + .55) / Math.cos(PI / 6); return [Math.sin(a) * r, S.base, Math.cos(a) * r]; }, (u, q) => [u * 6, q * 2]);
    else { mesh.box(S.foot, foot, b.x, (S.base - DEEP) / 2 - .04, b.z, bw, S.base + DEEP - .08, bd, 0, .62); mesh.box('granite', S.foot === 'basalt' ? [.23, .22, .215] : [.62, .59, .53], b.x, S.base - .045, b.z, bw + .10, .09, bd + .10, 0, .8); }

    let y = S.base;
    for (let f = 0; f < o.floors; f++) {
      const inset = f * .55, W = b.w - inset * 2, D = b.d - inset * 2, H = floorH(S, f), last = f === o.floors - 1, fb = { ...b, w: W, d: D };
      storey(fb, bi, y, H, f); y += H;
      if (!last) { const run = Math.min(W, D) / 2 + S.over, sk = clamp((S.over * .86 + .55) / run, .1, .8), r = roofOf(S, fb, y + RB, { skirt: sk, shrink: .86 }); roofs.push(r); y += .62; } else roofs.push(roofOf(S, fb, y + RB));
    }
  });
  const main = roofs.slice(); roofs.forEach((r, i) => S.roof === 'thatch' ? thatch(r) : cover(r, i));

  // ---- 한 층: 기둥, 벽, 문과 창 ----
  function storey(b, bi, y, H, f) {
    const open = S.wall === 'open' || (S.stilt && f === 0 && o.floors > 1), sides = b.hex ? Array.from({ length: 6 }, (_, i) => { const a = i * PI / 3; return { a, len: b.w * Math.tan(PI / 6), dist: b.w / 2 }; }) : [{ a: 0, len: b.w, dist: b.d / 2 }, { a: PI / 2, len: b.d, dist: b.w / 2 }, { a: PI, len: b.w, dist: b.d / 2 }, { a: -PI / 2, len: b.d, dist: b.w / 2 }];
    const floorC = S.wall === 'open' ? [.50, .33, .20] : [.80, .56, .24], fy = y + (f ? .0 : .03), cls = S.wall === 'open' || f ? 'wood' : 'ondol';
    if (b.hex) mesh.grid(cls, floorC, 6, 1, (u, q) => { const a = (u * 6 + .5) * PI / 3, r = (1 - q) * b.w / 2 / Math.cos(PI / 6); return [Math.sin(a) * r, fy + .02, Math.cos(a) * r]; }, (u, q) => [u * 3, q]); else mesh.box(cls, floorC, b.x, fy, b.z, b.w, .06, b.d, 0, .6);
    sides.forEach((sd, si) => {
      const nx = Math.sin(sd.a), nz = Math.cos(sd.a), P = s => [b.x + nx * sd.dist + nz * s, b.z + nz * sd.dist - nx * s], n = Math.max(1, Math.round(sd.len / 1.75)), bay = sd.len / n, front = b.wing ? (b.x > 0 ? si === 3 : si === 1) : si === 0, mid = (n - 1) / 2;
      for (let i = 0; i <= n; i++) {
        if (i === n && !b.hex && si % 2) continue; if (b.hex && i === n) continue; const [x, z] = P(-sd.len / 2 + i * bay); if (inside(x, z, .1, bi)) continue; if (!b.hex && si % 2 && i === 0) continue;
        put('kit_column', place(x, y, z, 0, S.guard ? 1.15 : 1, H, S.guard ? 1.15 : 1), wood); if (!f) put('kit_base', place(x, y - .13, z, R() * 3, S.guard ? 1.15 : .95), S.foot === 'basalt' ? [.35, .34, .34] : [1, 1, 1]);
        if (S.bracket) put('kit_bracket', place(x, y + H + .03, z, sd.a, .80));
      }
      for (let i = 0; i < n; i++) {
        const s = -sd.len / 2 + (i + .5) * bay, [x, z] = P(s); if (inside(x, z, -.05, bi)) continue; const inn = bay - .16;
        mesh.box(S.bracket ? 'dancheong' : 'wood', S.bracket ? [.62, .60, .50] : WOOD, x, y + H - .12, z, bay, .24, .17, sd.a, S.bracket ? 1.4 : .9);
        if (S.bracket) mesh.box('hwangto', [.50, .30, .20], x, y + H + .16, z, bay, .36, .08, sd.a, .8);
        if (S.bracket && bay > 1.3) put('kit_bracket', place(x, y + H + .03, z, sd.a, .66));
        if (open) { const door = si === 0 && Math.abs(i - mid) < .6; if (!(S.stilt && f === 0 && o.floors > 1) && !door) { put('kit_rail', place(x + nx * .02, y + .02, z + nz * .02, sd.a, inn, 1, 1), wood); solids.push([...P(s - bay / 2), ...P(s + bay / 2), f]); } continue; }
        const isDoor = !f && front && Math.abs(i - Math.round(mid)) < .1 && bay > 1.3, win = !isDoor && bay > 1.15 && (front || f || (si === 2 ? i % 2 === 0 : Math.abs(i - Math.floor(mid)) < .1));
        wall(x, z, sd.a, inn, y, H - .22, isDoor ? 'door' : win ? 'win' : 'solid', front, f);
        if (isDoor) { const [ax, az] = P(s - bay / 2), [bx, bz] = P(s - .62), [cx, cz] = P(s + .62), [dx, dz] = P(s + bay / 2); solids.push([ax, az, bx, bz, f], [cx, cz, dx, dz, f]); } else solids.push([...P(s - bay / 2), ...P(s + bay / 2), f]);
      }
    });
    if (S.bracket && !b.hex) for (const sx of [-1, 1]) for (const sz of [-1, 1]) if (!inside(b.x + sx * b.w / 2, b.z + sz * b.d / 2, .1, bi)) put('kit_bracket', place(b.x + sx * b.w / 2, y + H + .03, b.z + sz * b.d / 2, Math.atan2(sx, sz), .92));
    if (!f && !bi) furnish(b, y);
  }
  function wall(x, z, a, len, y, H, kind, front, f) {
    const nx = Math.sin(a), nz = Math.cos(a), at = (s, h, sx, sy, cls, c, t = .14, out_ = 0, uv = 1) => mesh.box(cls, c, x + nz * s + nx * out_, y + h, z - nx * s + nz * out_, sx, sy, t, a, uv), low = S.wall === 'plaster' || S.wall === 'hwangto' ? .46 : 0;
    const fill = (s, h, sx, sy) => {
      if (S.wall === 'log') { const n = Math.max(1, Math.round(sy / .2)); for (let i = 0; i < n; i++) at(s, h - sy / 2 + (i + .5) * sy / n, sx, sy / n - .022, 'wood', wallC.map(c => c * (.86 + R() * .26)), .19 + (i % 2) * .02, 0, .9); at(s, h, sx, sy, 'hwangto', [.42, .28, .16], .11); }
      else at(s, h, sx, sy, S.wall === 'basalt' ? 'fieldstone' : S.wall, S.wall === 'basalt' ? [.22 * wallC[0] / .25, .215 * wallC[1] / .25, .21 * wallC[2] / .25] : wallC, S.wall === 'basalt' ? .30 : .14, 0, S.wall === 'basalt' ? .9 : .5);
    };
    if (kind === 'door') {
      const w = 1.46, h = Math.min(2.06, H), side = (len - w) / 2; if (side > .03) for (const q of [-1, 1]) fill(q * (w / 2 + side / 2), H / 2, side, H); if (H > h + .03) fill(0, (H + h) / 2, w, H - h);
      put('kit_doorframe', place(x, y, z, a, 1, h / 2.06, 1), wood); const leaf = o.style === "neowa" ? 'kit_plankdoor' : 'kit_doorleaf'; doors.push({ x, y, z, a, sy: h / 2.06, k: leaf + sfx, c: wood });
      const sx = x + nx * .82, sz = z + nz * .82; if (S.base > .55) put('kit_stair', place(x + nx * .92, 0, z + nz * .92, a, 1, S.base / .48, 1)); else { mesh.box('wood', [.50 * wood[0], .32 * wood[1], .19 * wood[2]], x + nx * .36, y + .04, z + nz * .36, Math.min(len + .1, 3.2), .08, .60, a, .9); put('kit_step', place(sx, y - S.base, sz, a, 1, Math.max(.8, S.base / .30), 1)); }
      for (const q of [-1, 1]) { const lx = x + nz * q * .98 + nx * .50, lz = z - nx * q * .98 + nz * .50; put('kit_lantern' + sfx, place(lx, y + H - .26, lz, a, .82)); if (lit) lamps.push([lx, y + H - .6, lz, 5.2, 1.05, .56, .28]); }
      if (S.bracket) put('kit_bell', place(x + nx * S.over * .9 + nz * len, y + H + .02, z + nz * S.over * .9 - nx * len, a, 1.2)); return;
    }
    if (low) { at(0, low / 2, len, low, S.foot, S.foot === 'granite' ? [.55, .50, .43] : [.50, .44, .36], .18, 0, .7); at(0, low + .05, len, .10, 'wood', WOOD, .16); }
    const h0 = low ? low + .10 : 0; if (kind === 'solid') { fill(0, (h0 + H) / 2, len, H - h0); if (low) { at(0, h0 + (H - h0) * .56, len, .08, 'wood', WOOD, .155); at(0, h0 + (H - h0) * .28, .08, (H - h0) * .56, 'wood', WOOD, .155); } return; }
    const ww = Math.min(1.05, len - .1), wh = Math.min(1.05, H - h0 - .12), cy = (h0 + H) / 2 + .04, side = (len - ww) / 2; if (side > .02) for (const q of [-1, 1]) fill(q * (ww / 2 + side / 2), (h0 + H) / 2, side, H - h0); fill(0, (h0 + cy - wh / 2) / 2, ww, cy - wh / 2 - h0); fill(0, (H + cy + wh / 2) / 2, ww, H - cy - wh / 2);
    const m = place(x, y + cy, z, a, ww / 1.05, wh / 1.05, S.wall === 'basalt' ? 2.2 : 1); put('kit_window' + sfx, m, wood); if (lit && front && !f) lamps.push([x + nx * .5, y + cy, z + nz * .5, 3.2, .62, .36, .16]);
  }
  function furnish(b, y) {
    if (S.wall === 'open' || b.hex || b.w < 3.6 || b.d < 3) return; const hw = b.w / 2, hd = b.d / 2; put('in_bandaji', place(b.x - hw + .85, y + .06, b.z - hd + .42)); put('in_deungjan' + sfx, place(b.x + hw * .25, y + .06, b.z - hd * .1, .3)); if (lit) lamps.push([b.x + hw * .25 + .5, y + .9, b.z, Math.max(hw, hd) * 1.3, .9, .52, .24]);
    // 여섯 폭 병풍
    const n = 4, pw = .55, x0 = b.x + hw * .35; for (let i = 0; i < n; i++) { const a = i % 2 ? .28 : -.28, px = x0 + (i - (n - 1) / 2) * pw * .95; mesh.grid(o.seed % 2 ? 'minhwa_tiger' : 'minhwa_sun', [1, 1, 1], 1, 1, (u, q) => [px + (u - .5) * pw * Math.cos(a), y + .12 + q * 1.35, b.z - hd + .38 + (u - .5) * pw * Math.sin(a)], (u, q) => [(i + u) / n, q]); mesh.box('wood', [.10, .05, .035], px, y + .78, b.z - hd + .355, pw, 1.46, .02, -a); }
  }

  // ---- 기와·너와 지붕 ----
  function cover(r, ri) {
    const hid = (x, y, z) => main.some((q, i) => i !== ri && q.b !== r.b && Math.abs(q.y0 - r.y0) < 1.5 && q.top(x, z) > y + .03), sh = S.roof === 'shingle', stepS = sh ? .30 : .30, stepT = sh ? .36 : .40, X = V(), Y = V(), Z = V(), P = V(), dark = sh ? [.16, .11, .07] : [.045 * roofC[0], .052 * roofC[1], .06 * roofC[2]], under = S.bracket ? [.17, .28, .21] : [.40, .27, .17];
    r.faces.forEach(f => {
      const len = f.half(0), arc = hypot(f.run, r.rise), nc = Math.max(1, Math.floor(2 * len / stepS)), X0 = V(f.nz, 0, -f.nx), nRow = Math.ceil(arc / stepT);
      for (let i = 0; i < nc; i++) {
        const s = (i - (nc - 1) / 2) * (2 * len / nc), tm = f.tmax(s); if (tm <= .01) continue; const kx = 2 * len / nc / .30;
        for (let j = 0; j < nRow; j++) {
          const t = (j + .5) / nRow; if (t > tm + (r.tc < 1 ? 0 : .25 / nRow)) break; const ss = sh ? s + (j % 2 ? .15 : 0) : s, a = r.at(f, ss, Math.max(0, t - .02)), c = r.at(f, ss, Math.min(1, t + .02)), p = r.at(f, ss, t); if (hid(...p)) continue;
          const e = r.at(f, ss + .05, t); X.set(e[0] - p[0], e[1] - p[1], e[2] - p[2]).normalize(); if (X.dot(X0) < .5) X.copy(X0); Z.set(a[0] - c[0], a[1] - c[1], a[2] - c[2]).normalize(); Y.crossVectors(Z, X).normalize(); X.crossVectors(Y, Z); P.set(...p).addScaledVector(Y, sh ? .05 : .045);
          const g = .86 + R() * .26; if (sh) { const q = .7 + R() * .6; put('kit_shingle', basis(X, Y, Z, P, [kx * (.9 + R() * .14), 1, 1.02]), roofC.map(k => k * q)); } else { put('kit_tile', basis(X, Y, Z, P, [kx, 1, arc / nRow / .40]), roofC.map(k => k * g)); if (!j) put('kit_tile_end', basis(X, Y, Z, V(...r.at(f, ss, 0)).addScaledVector(Y, .045), [kx, 1, 1]), roofC); }
        }
      }
      // 바탕과 처마 밑
      const nu = 14, nv = 8, q = (u, w) => { const t = w * r.tc, h = f.half(Math.min(t, .9999)); return r.at(f, (u * 2 - 1) * h, t); };
      mesh.grid(sh ? 'wood' : 'giwa', dark, nu, nv, q, (u, w) => [u * 6, w * 3]); mesh.grid('wood', under, nu, nv, (u, w) => { const p = q(u, w); return [p[0] - f.nx * .03, p[1] - .13, p[2] - f.nz * .03]; }, (u, w) => [w * 4, u * len * 1.2], true);
      mesh.grid('wood', S.bracket ? [.40, .12, .08] : under.map(c => c * .8), nu, 1, (u, w) => { const p = q(u, 0); return [p[0], p[1] - w * .13, p[2]]; }, (u, w) => [w, u * 4], true);
      // 서까래
      const tw = Math.min(r.over / f.run * 1.25, r.tc), nr = Math.max(2, Math.floor(2 * len / (S.bracket ? .30 : .38))); for (let i = 0; i < nr; i++) { const s = ((i + .5) / nr * 2 - 1) * (len - .12), t1 = Math.min(tw, f.tmax(s)); if (t1 < .06) continue; const a = V(...r.at(f, s, .012)), c = V(...r.at(f, s, t1)); if (hid(a.x, a.y, a.z)) continue; Z.copy(a).sub(c); const l = Z.length(); Z.normalize(); X.copy(X0); Y.crossVectors(Z, X).normalize(); put('kit_rafter', basis(X, Y, Z, a.add(c).multiplyScalar(.5).addScaledVector(Y, -.17), [.95, .95, l]), S.bracket ? [.42, 1.35, 1.5] : wood); }
    });
    const line = (pts, scale, liftEnd = 0, k = 'kit_ridge') => { for (let i = 0; i < pts.length - 1; i++) { const a = V(...pts[i]), c = V(...pts[i + 1]), m = a.clone().add(c).multiplyScalar(.5); if (hid(m.x, m.y - .15, m.z)) continue; X.copy(c).sub(a); const l = X.length(); X.normalize(); Z.crossVectors(X, V(0, 1, 0)).normalize(); Y.crossVectors(Z, X); put(k, basis(X, Y, Z, a, [1, 1, 1]).multiply(M().makeTranslation(l / 2, 0, 0)).scale(V(l / .5 * 1.03, scale, scale)), sh ? undefined : roofC); } };
    if (r.ridge > .05) {
      const n = Math.max(2, Math.round(r.ridge * 2 / .5)), yr = r.y0 + r.rise, pts = Array.from({ length: n + 1 }, (_, i) => { const u = i / n * 2 - 1, [x, z] = r.map(u * r.ridge, 0); return [r.b.x + x, yr + (sh ? .05 : .02) + (sh ? 0 : .20 * Math.abs(u) ** 3 * (S.lift ? 1 : 0)), r.b.z + z]; });
      if (sh) { const a = pts[0], c = pts[n]; mesh.box('wood', [.30, .20, .13], (a[0] + c[0]) / 2, yr + .10, (a[2] + c[2]) / 2, r.ridge * 2 + .1, .16, .22, r.swap ? PI / 2 : 0); for (const f of r.faces) for (const t of [.25, .62]) { const m = r.at(f, 0, t); mesh.box('wood', [.36, .25, .16], m[0], m[1] + .13, m[2], r.ridge * 2, .06, .07, Math.atan2(f.nx, f.nz)); for (let i = 0; i < r.ridge; i++) { const s = r.at(f, R.range(-r.A * .9, r.A * .9), t); put('rock3', place(s[0], s[1] + .16, s[2], R() * 6, R.range(.16, .26))); } } }
      else { line(pts, S.guard ? 1.25 : .95); for (const q of [-1, 1]) { const e = pts[q < 0 ? 0 : n], a = r.swap ? (q > 0 ? -PI / 2 : PI / 2) : (q > 0 ? 0 : PI); if (!hid(e[0], e[1] - .1, e[2])) put('kit_chimi', place(e[0], e[1] + .12, e[2], a, S.end || .6), roofC); } }
      // 합각·박공 벽과 내림마루
      const t0 = r.type === 'gable' ? r.over / r.run : r.hipT; for (const q of [-1, 1]) for (const zs of [-1, 1]) {
        const xw = r.type === 'gable' ? r.A - r.over * .82 : r.xg - .10, zt = t => zs * r.B * (1 - t), yy = t => r.y0 + r.rise * profile(t); mesh.grid(S.roof === 'shingle' ? 'wood' : S.bracket ? 'dancheong' : 'hwangto', S.roof === 'shingle' ? [.42, .29, .18] : S.bracket ? [.55, .52, .42] : [.62, .36, .24], 1, 8, (u, w) => { const t = lerp(t0 * .9, 1, w), [x, z] = r.map(q * xw, zt(t) * u); return [r.b.x + x, yy(t) - .08 - (1 - u) * 0, r.b.z + z]; }, (u, w) => [u * 2, w * 2], (q * zs > 0) !== !!r.swap);
        if (r.type === 'gable') for (const back of [false, true]) mesh.grid(S.wall === 'log' ? 'wood' : S.wall === 'open' ? 'wood' : S.wall === 'basalt' ? 'basalt' : S.wall, wallC, 1, 6, (u, w) => { const t = lerp(t0 * .55, .98, w), [x, z] = r.map(q * (r.A - r.over * .82), zt(t) * u); return [r.b.x + x, yy(t) - .10, r.b.z + z]; }, (u, w) => [u, w], ((q * zs > 0) !== !!r.swap) !== back);
        if (!sh && r.type !== 'hip') { const m = Math.max(2, Math.round((1 - t0) * hypot(r.run, r.rise) / .5)), g = Array.from({ length: m + 1 }, (_, i) => { const t = lerp(r.type === 'gable' ? .02 : t0 - .03, .98, i / m), [x, z] = r.map(q * (r.xg - .02), zt(t)); return [r.b.x + x, yy(t) + .05 + (r.type === 'gable' ? r.lift * (1 - t) ** 2 : 0), r.b.z + z]; }); line(g, .62); }
        else if (sh) { const a = r.at(r.faces[zs > 0 ? 0 : 1], q * r.A * (zs > 0 ? 1 : -1), 0), c = r.at(r.faces[zs > 0 ? 0 : 1], q * r.A * (zs > 0 ? 1 : -1), 1); X.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); put('kit_rope', M()); out.pop(); }
      }
    }
    for (const cn of r.corners) { const m = Math.max(2, Math.round(cn.t1 * hypot(r.run * 1.4, r.rise) / .5)), pts = Array.from({ length: m + 1 }, (_, i) => { const t = i / m * cn.t1, [x, z] = cn.p(t); return [r.b.x + x, r.y0 + r.rise * profile(t) + r.lift * (1 - t) ** 2 + .06, r.b.z + z]; }); line(pts, .62); const a = pts[0], b = pts[1]; if (!hid(a[0], a[1] - .1, a[2])) { put('kit_chimi', place(a[0], a[1] + .08, a[2], Math.atan2(a[2] - b[2], -(a[0] - b[0])) + PI, .28), roofC); if (S.guard) for (let i = 0; i < 4; i++) { const u = .5 + i * .42, j = Math.min(m - 1, Math.floor(u)), k = u - j; put('kit_japsang', place(lerp(pts[j][0], pts[j + 1][0], k), lerp(pts[j][1], pts[j + 1][1], k) + .20, lerp(pts[j][2], pts[j + 1][2], k), Math.atan2(a[0] - b[0], a[2] - b[2]), .95), roofC); } if (S.bracket) put('kit_bell', place(a[0] * .985 + r.b.x * .015, a[1] - .22, a[2] * .985 + r.b.z * .015, 0, 1.3)); } }
    if (r.b.hex && r.peak) { const p = r.y0 + r.rise; put('prop_seokdeung_cap', M()); out.pop(); mesh.box('giwa', [.07, .08, .09], r.b.x, p + .12, r.b.z, .42, .30, .42, .5); mesh.box('granite', [.60, .57, .50], r.b.x, p + .38, r.b.z, .24, .26, .24, .2); }
  }

  // ---- 초가 지붕: 둥글게 부푼 이엉 ----
  function thatch(r) {
    const { b } = r, sw = b.d > b.w, ov = r.over, A = (sw ? b.d : b.w) / 2 + ov, C = (sw ? b.w : b.d) / 2 + ov, c = col(v.roof), n = 48, map = (x, z) => sw ? [b.x + z, b.z - x] : [b.x + x, b.z + z], sk = r.tc < 1, rr = b.hex ? C : C * .82, rise = r.rise * .98, y0 = r.y0 + .20, hs = b.hex ? 0 : Math.max(0, A - C * .92);
    // 둘레: 모서리를 크게 굴린 네모
    const len = [], O = u => { const a = u * 2 * PI, x = Math.cos(a), z = Math.sin(a), e = .52, k = (v_, m) => Math.sign(v_) * Math.abs(v_) ** e * m; return b.hex ? [x * C, z * C] : [k(x, A), k(z, C)]; };
    const IN = u => { const [x] = O(u); return [clamp(x, -hs, hs), 0]; }, hid = (x, y, z) => roofs.some(q => q !== r && q.b !== r.b && q.b.x !== r.b.x && hypot(0) === 0 && insideDome(q, x, z) > y + .06);
    const Y = q => y0 + rise * (1 - Math.abs(q) ** 2.15) * (.86 + .14 * (1 - q)), wob = (u, q) => Math.sin(u * 40) * .012 + Math.sin(u * 91 + q * 9) * .010, P = (u, q) => { const [ox, oz] = O(u), [ix, iz] = IN(u), k = lerp(sk ? .42 : -.01, 1, q), [x, z] = map(lerp(ix, ox, k), lerp(iz, oz, k)); return [x, Y(k) + wob(u, q), z]; };
    r.dome = { A, C, hs, Y, map, sw };
    mesh.grid('thatch', c, n, 10, P, (u, q) => [u * (A + C) * 2.3 * .7, q * C * .9], false);
    mesh.grid('thatch', c.map(k => k * .70), n, 3, (u, q) => { const p = P(u, 1), o_ = [b.x, b.z]; const s = 1 - q * .035; return [o_[0] + (p[0] - o_[0]) * (1 + Math.sin(q * PI) * .012) * s, p[1] - q * .30, o_[1] + (p[2] - o_[1]) * (1 + Math.sin(q * PI) * .012) * s]; }, (u, q) => [u * (A + C) * 2.3 * .9, q * .3], false);
    mesh.grid('thatch', c.map(k => k * .30), 32, 6, (u, q) => { const p = P(u, q); return [p[0], p[1] - .12, p[2]]; }, (u, q) => [u * 9, q * 3], true); mesh.box('thatch', c.map(k => k * .30), b.x, Y(0) - .17, b.z, sw ? .5 : hs * 2 + .5, .06, sw ? hs * 2 + .5 : .5); // 안에서 올려다본 지붕 속
    mesh.grid('thatch', c.map(k => k * .42), n, 2, (u, q) => { const p = P(u, 1), s = .965 - q * .42; return [b.x + (p[0] - b.x) * s, p[1] - .30 + q * .34, b.z + (p[2] - b.z) * s]; }, (u, q) => [u * 9, q], false);
    const rope = (a, d) => { const X = V(d[0] - a[0], d[1] - a[1], d[2] - a[2]), l = X.length(); X.normalize(); const Z = V().crossVectors(X, V(0, 1, 0)).normalize(), N = V().crossVectors(Z, X); put('kit_rope', basis(Z, N, X.clone().negate(), V((a[0] + d[0]) / 2, (a[1] + d[1]) / 2 + .022, (a[2] + d[2]) / 2), [1, 1, l * 1.02])); };
    const nl = S.net ? 30 : 14; for (let i = 0; i < nl; i++) { const u = (i + .5) / nl; let a = P(u, S.net ? .12 : .18); for (let k = 1; k <= 6; k++) { const d = P(u, lerp(S.net ? .12 : .18, 1, k / 6)); if (!hid(d[0], d[1], d[2])) rope(a, d); a = d; } } for (const q of S.net ? [.3, .48, .66, .84, .98] : [.62, .97]) { let a = P(0, q); for (let i = 1; i <= 40; i++) { const d = P(i / 40, q); if (!hid(d[0], d[1], d[2])) rope(a, d); a = d; } }
    if (!sk && !S.net) { const m = Math.max(1, Math.round(hs * 2 / .5)); for (let i = 0; i < m; i++) { const [x, z] = map(-hs + (i + .5) * hs * 2 / m, 0); put('kit_yongmareum', place(x, Y(0) + .02, z, sw ? PI / 2 : 0, hs * 2 / m / .5 * 1.02, 1, 1.1), c.map((k, j) => k / [.79, .53, .19][j])); } }
  }
  function insideDome(q, x, z) { if (!q.dome) return -1e9; const { A, C, hs, Y, sw } = q.dome, lx = sw ? -(z - q.b.z) : x - q.b.x, lz = sw ? x - q.b.x : z - q.b.z, dx = Math.max(0, Math.abs(lx) - hs) / (A - hs), dz = Math.abs(lz) / C, k = (dx ** 2.6 + dz ** 2.6) ** (1 / 2.6); return k > 1 ? -1e9 : Y(k); }

  // 굴뚝
  let smoke = null; if (S.wall !== 'open' && !S.guard) { const b = B[0], x = b.x + b.w / 2 + .42, z = b.z - b.d / 2 + .5; if (S.bracket || S.roof === 'tile') { put('kit_chimney', place(x + .5, -.1, z, 0, .92)); smoke = [x + .5, 1.85, z]; } else { mesh.box('fieldstone', [.44, .38, .31], x + .3, .55, z, .42, 1.3, .42, .2, .9); smoke = [x + .3, 1.3, z]; } }
  const f = footprint(o); return { list: out, mesher: mesh, lamps, doors, solids, smoke, height: Math.max(...roofs.map(r => r.y0 + r.rise)) + .4, top, foot: f, floorY: S.base + .06 };
}

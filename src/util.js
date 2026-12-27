// 공용 수학: 보간, 난수, 잡음
export const PI = Math.PI, TAU = PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const hypot = Math.hypot;
export const angleTo = (a, b) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };

export function makeRng(seed) {
  let s = (Math.imul(seed | 0, 1597334677) ^ 0x5bd1e995) >>> 0;
  const next = () => { s = (s + 0x9e3779b9) >>> 0; let t = s ^ (s >>> 16); t = Math.imul(t, 0x21f0aaad); t ^= t >>> 15; t = Math.imul(t, 0x735a2d97); return ((t ^ (t >>> 15)) >>> 0) / 4294967296; };
  next.range = (a, b) => a + next() * (b - a);
  next.pick = arr => arr[Math.floor(next() * arr.length)];
  return next;
}
const hash = (x, y) => { let n = Math.imul(x, 1836311903) ^ Math.imul(y, 2971215073); n = Math.imul(n ^ (n >>> 15), 2246822519); return ((n ^ (n >>> 13)) >>> 0) / 4294967296; };
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), u = smooth(0, 1, x - xi), v = smooth(0, 1, y - yi);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}
export function fbm(x, y, oct = 4) { let s = 0, a = .5, n = 0; for (let i = 0; i < oct; i++) { s += a * noise2(x, y); n += a; a *= .5; x = x * 2.03 + 19.1; y = y * 2.03 - 7.7; } return s / n; }

// 점과 선분 사이 거리와 선분 위 비율
export function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l ? clamp(((px - ax) * dx + (pz - az) * dz) / l) : 0;
  return [hypot(px - ax - dx * t, pz - az - dz * t), t];
}
// 선을 일정한 간격으로 다시 나눈다 (Catmull-Rom으로 부드럽게)
export function resample(pts, step) {
  if (pts.length < 2) return pts.map(p => p.slice());
  const fine = [], n = pts.length, at = i => pts[clamp(i, 0, n - 1)];
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < 8; k++) {
    const t = k / 8, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    fine.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
  }
  fine.push(pts[n - 1]);
  let len = 0; for (let i = 1; i < fine.length; i++) len += hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]);
  const m = Math.max(1, Math.round(len / step)), s = len / m, out = [fine[0].slice()]; let acc = 0, next = s;
  for (let i = 1; i < fine.length && out.length < m; i++) {
    const a = fine[i - 1], b = fine[i], l = hypot(b[0] - a[0], b[1] - a[1]);
    while (acc + l >= next && out.length < m) { const t = (next - acc) / l; out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); next += s; }
    acc += l;
  }
  out.push(pts[n - 1].slice()); return out;
}
// Ramer–Douglas–Peucker
export function simplify(pts, eps) {
  if (pts.length < 3) return pts.slice();
  let k = 0, m = 0; const a = pts[0], b = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) { const d = segDist(pts[i][0], pts[i][1], a[0], a[1], b[0], b[1])[0]; if (d > m) { m = d; k = i; } }
  return m < eps ? [a, b] : [...simplify(pts.slice(0, k + 1), eps).slice(0, -1), ...simplify(pts.slice(k), eps)];
}

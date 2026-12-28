import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { blocksOf, buildHouse, eaveTop, footprint, STYLES } from '../../src/world/house.js';
import { buildPath, buildWall } from '../../src/world/lines.js';
import { Field } from '../../src/world/field.js';
import { CATALOG, PROPS } from '../../src/game/catalog.js';
import { PLANTS } from '../../src/world/flora.js';

const MODELS = new Set(fs.readdirSync('assets/models').filter(f => f.endsWith('.sculta')).map(f => f.slice(0, -7))), house = (style, x = {}) => ({ style, shape: 'rect', w: 6, d: 4, floors: 1, v: 0, seed: 7, ...x }), finite = l => l.every(i => i.m.elements.every(Number.isFinite)), count = (h, k) => h.list.filter(i => i.k.split('#')[0] === k).length;
describe('한옥', () => {
  for (const style of Object.keys(STYLES)) for (const shape of ['rect', 'ell', 'cup', 'hex']) it(`${style} ${shape}: 부재가 모두 sculta 모델이고 수가 유한하다`, () => { for (const floors of [1, 3]) { const h = buildHouse(house(style, { shape, floors, w: shape === 'hex' ? 5 : 8, d: 5 })); expect(finite(h.list)).toBe(true); for (const i of h.list) expect(MODELS.has(i.k.split('#')[0]), i.k).toBe(true); for (const b of h.mesher.b.values()) { expect(b.p.every(Number.isFinite)).toBe(true); expect(Math.max(...b.i)).toBeLessThan(b.p.length / 3); } expect(count(h, 'kit_column')).toBeGreaterThan(3); } });
  // 길이 0 법선은 셰이더에서 NaN이 되어 화면을 검은 네모로 덮는다 (Windows 크롬)
  it('모든 면의 법선 길이가 1이다', () => { const bad = []; for (const style of Object.keys(STYLES)) for (const shape of ['rect', 'ell', 'cup', 'hex']) for (const floors of [1, 3]) for (const [cls, b] of buildHouse(house(style, { shape, floors, w: shape === 'hex' ? 5 : 8, d: 5 })).mesher.b) for (let i = 0; i < b.n.length; i += 3) if (!(Math.abs(Math.hypot(b.n[i], b.n[i + 1], b.n[i + 2]) - 1) < 1e-3)) { bad.push(`${style} ${shape} ${floors}층 ${cls}`); break; } expect(bad).toEqual([]); });
  it('지붕 재료가 양식을 따른다', () => { expect(count(buildHouse(house('giwa')), 'kit_tile')).toBeGreaterThan(200); expect(count(buildHouse(house('choga')), 'kit_tile')).toBe(0); expect(count(buildHouse(house('choga')), 'kit_rope')).toBeGreaterThan(20); expect(count(buildHouse(house('neowa')), 'kit_shingle')).toBeGreaterThan(100); });
  it('넓히면 기와가 늘고, 층을 올리면 높아진다', () => { const a = buildHouse(house('gung')), b = buildHouse(house('gung', { w: 10 })), c = buildHouse(house('gung', { floors: 3 })); expect(count(b, 'kit_tile')).toBeGreaterThan(count(a, 'kit_tile') * 1.3); expect(c.height).toBeGreaterThan(a.height + 3); expect(eaveTop(house('gung', { floors: 3 }))).toBeGreaterThan(eaveTop(house('gung')) + 3); });
  it('사람이 사는 집은 문이 하나 있고 문 자리는 벽이 막지 않는다', () => { for (const s of ['giwa', 'choga', 'neowa', 'jeju', 'gung', 'jeol']) { const h = buildHouse(house(s)), d = h.doors[0]; expect(h.doors.length, s).toBe(1); for (const [ax, az, bx, bz] of h.solids) if (Math.abs(az - d.z) < .01 && Math.abs(bz - d.z) < .01) expect((ax - d.x) * (bx - d.x)).toBeGreaterThan(0); } });
  it('같은 씨앗이면 같은 집이다', () => { const f = h => JSON.stringify(h.list.map(i => [i.k, ...i.m.elements])); expect(f(buildHouse(house('giwa')))).toBe(f(buildHouse(house('giwa')))); });
  it('ㄱ자·ㄷ자집은 덩어리가 둘·셋이고 앞마당 쪽으로 나온다', () => { expect(blocksOf(house('giwa', { shape: 'ell' }))).toHaveLength(2); const c = house('giwa', { shape: 'cup', w: 9 }); expect(blocksOf(c)).toHaveLength(3); expect(footprint(c).z1).toBeGreaterThan(footprint({ ...c, shape: 'rect' }).z1); });
});
describe('담과 길', () => {
  const wall = { k: 'giwa', pts: [[-5, 0], [5, 0]], seed: 1 };
  it('담은 길과 만나는 곳에만 문을 낸다', () => { expect(buildWall(wall, () => 1, []).gates).toBe(0); const w = buildWall(wall, () => 1, [[[0, -3], [0, 3]]]); expect(w.gates).toBe(1); expect(w.solids.every(([ax, , bx]) => (ax + bx) / 2 < -1 || (ax + bx) / 2 > 1)).toBe(true); });
  it('물 위의 길은 수면보다 높은 다리가 된다', () => { const f = new Field().generate('isle'), p = buildPath({ k: 'soil', pts: [[0, 12], [0, 26]], seed: 1 }, f); expect(p.wet).toBeGreaterThan(6); const sea = p.decks.filter(d => f.waterY(d[0], d[1]) !== null); expect(sea.length).toBeGreaterThan(6); for (const d of sea) expect(d[2]).toBeGreaterThan(.25); });
});
describe('목록', () => { it('모든 항목에 이름과 sculta 모델이 있다', () => { for (const c of Object.values(CATALOG)) for (const [k, d] of Object.entries(c)) expect(d.name, k).toBeTruthy(); for (const [k, p] of Object.entries(PROPS)) expect(MODELS.has(p.model || 'prop_' + k), k).toBe(true); for (const p of Object.values(PLANTS)) expect(MODELS.has(p.model), p.model).toBe(true); for (const k in CATALOG.critter) expect(MODELS.has('pet_' + k), k).toBe(true); }); });

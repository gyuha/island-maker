import { describe, expect, it } from 'vitest';
import { DRY, Field, N } from '../../src/world/field.js';
import { decodeField, encodeField } from '../../src/game/save.js';

const isle = () => new Field().generate('isle'), diff = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };
describe('섬 만들기', () => {
  it('시작 섬은 가운데가 뭍이고 둘레는 바다다', () => { const f = isle(); expect(f.H(0, 2)).toBeGreaterThan(.3); expect(f.waterY(40, 40)).toBe(0); expect(f.landArea()).toBeGreaterThan(500); });
  it('넓히기는 바다를 뭍으로 바꾸고 바깥 한계에서는 거절한다', () => { const f = isle(), a = f.landArea(); expect(f.waterY(24, 6)).toBe(0); expect(f.grow(24, 6, 5, 'meadow')).toBe(true); expect(f.waterY(24, 6)).toBeNull(); expect(f.landArea()).toBeGreaterThan(a + 40); expect(f.grow(60, 0, 5, 'meadow')).toBe(false); });
  it('언덕과 벼랑은 풀밭보다 높다', () => { const h = k => { const f = isle(); f.grow(24, 6, 6, k); return f.H(24, 6); }; expect(h('hill')).toBeGreaterThan(h('meadow') + 1.5); expect(h('crag')).toBeGreaterThan(h('meadow') + 1); expect(h('beach')).toBeLessThan(h('meadow')); });
});
describe('땅 다듬기', () => {
  it.each([['raise', 1], ['dig', -1]])('%s', (mode, sign) => { const f = isle(), a = f.H(2, 8); f.sculpt(mode, 2, 8, 3, .5); expect(Math.sign(f.H(2, 8) - a)).toBe(sign); });
  it('고르기는 기준 높이에 가까워진다', () => { const f = isle(); for (let i = 0; i < 20; i++) f.sculpt('flat', -7, -9, 2.5, .4, 2); expect(f.H(-7, -9)).toBeCloseTo(2, 1); });
  it('집터는 네모 안이 평평하다', () => { const f = isle(); f.level(-5, -3, 6, 4, .4, 1.5); for (const [x, z] of [[-5, -3], [-4, -2.4], [-6, -3.6]]) expect(f.H(x, z)).toBeCloseTo(1.5, 3); });
});
describe('물', () => {
  it('시내의 수면은 하류로 갈수록 낮거나 같다', () => { const f = new Field().generate('isle'); f.w.fill(DRY); expect(f.river([[-6, -9], [-6, -4], [-6, 1], [-6, 6], [-6, 11]], 1.4)).toBe(true); let last = Infinity; for (let z = -7; z < 9; z += .8) { const y = f.waterY(-6, z); if (y === null || y === 0) continue; expect(y).toBeLessThanOrEqual(last + 1e-4); last = y; } expect(last).toBeLessThan(Infinity); });
  it('연못을 파고 메운다', () => { const f = isle(); expect(f.pond(4, 6, 2)).toBe(true); expect(f.waterY(4, 6)).not.toBeNull(); expect(f.dry(4, 6, 4)).toBe(true); expect(f.waterY(4, 6)).toBeNull(); });
});
describe('되돌리기와 저장', () => {
  it('사진을 찍어 두면 그대로 돌아온다', () => { const f = isle(), s = f.snapshot(), h = f.h.slice(), sea = f.sea.slice(); f.grow(22, 0, 6, 'crag'); f.pond(4, 6, 2); expect(diff(f.h, h)).toBeGreaterThan(.5); f.restore(s); expect(diff(f.h, h)).toBe(0); expect(diff(f.sea, sea)).toBe(0); });
  it('저장했다 불러오면 높이 오차가 1mm 아래다', () => { const f = isle(); f.pond(4, 6, 2); const g = new Field(); decodeField(g, JSON.parse(JSON.stringify(encodeField(f)))); expect(diff(f.h, g.h)).toBeLessThan(.001); expect(diff(f.w, g.w)).toBeLessThan(.003); expect(diff(f.sea, g.sea)).toBe(0); });
  it('크기가 다른 파일은 거절한다', () => { const d = encodeField(isle()); d.h = d.h.slice(0, 400); expect(() => decodeField(new Field(), d)).toThrow(); expect(N).toBe(241); });
});

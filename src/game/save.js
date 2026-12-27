// 저장: 땅은 정수로 눌러 담고, 물체는 목록 그대로 적는다
import { N } from '../world/field.js';
export const KEY = 'doran-island.v1', Q = { h: [Int16Array, 1500], w: [Int16Array, 300], fx: [Int8Array, 40], fz: [Int8Array, 40], sand: [Uint8Array, 255], rock: [Uint8Array, 255] };
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export function encodeField(f) { const out = {}; for (const [k, [T, m]] of Object.entries(Q)) { const a = new T(N * N), lim = T === Int16Array ? 32767 : T === Int8Array ? 127 : 255; for (let i = 0; i < a.length; i++) a[i] = Math.max(T === Uint8Array ? 0 : -lim, Math.min(lim, Math.round(f[k][i] * m))); out[k] = b64(new Uint8Array(a.buffer)); } return out; }
export function decodeField(f, d) { for (const [k, [T, m]] of Object.entries(Q)) { const a = new T(un64(d[k]).buffer); if (a.length !== N * N) throw new Error('저장 파일의 땅 크기가 다릅니다'); for (let i = 0; i < a.length; i++) f[k][i] = a[i] / m; } f.flood(); }

export function serialize(g) { return JSON.stringify({ v: 1, name: g.name || '도란섬', field: encodeField(g.field), objs: [...g.objs.values()], next: g.nextId, met: [...g.spirits.met], sky: { hour: +g.sky.hour.toFixed(2), season: g.sky.season, weather: g.sky.weather, flow: g.sky.flow } }); }
export function load(g, text) {
  const d = JSON.parse(text); if (d.v !== 1 || !d.field || !Array.isArray(d.objs)) throw new Error('도란섬 저장 파일이 아닙니다');
  g.clear(); decodeField(g.field, d.field); g.ground.sync(true); g.name = d.name; g.nextId = d.next; for (const o of d.objs) g.add(o); g.sky.hour = d.sky.hour; g.sky.target = null; g.sky.flow = d.sky.flow; g.sky.weather = d.sky.weather; g.sky.setSeason(d.sky.season, 0, 0, true); g.ground.sync(); g.paths(); g.walls(); g.spirits.reset(d.met); g.emit('sky');
}
export const store = { get() { try { return localStorage.getItem(KEY); } catch { return null; } }, set(s) { try { localStorage.setItem(KEY, s); return true; } catch { return false; } }, drop() { try { localStorage.removeItem(KEY); } catch { /* 저장소를 못 쓰는 환경 */ } } };

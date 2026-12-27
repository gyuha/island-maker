// 검사용 브라우저: 빌드된 게임을 GPU가 켜진 크롬으로 연다
import { chromium } from 'playwright';
import { build, preview } from 'vite';

export async function serve() { await build({ logLevel: 'error' }); const s = await preview({ logLevel: 'error', preview: { port: 0, open: false } }); return { url: s.resolvedUrls.local[0], close: () => s.close() }; }
export async function open(url, { w = 1200, h = 760, start = true } = {}) {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await (await b.newContext({ viewport: { width: w, height: h }, acceptDownloads: true })).newPage(), errors = [];
  p.on('pageerror', e => errors.push('예외: ' + (e.stack || e.message).slice(0, 400))); p.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && /GL_|WebGL|shader/i.test(m.text()))) errors.push(m.text().slice(0, 400)); });
  await p.goto(url); await p.waitForSelector('.cover.ready', { timeout: 30000 }); if (start) { await p.mouse.click(w / 2, h * .85); await p.waitForSelector('.cover', { state: 'detached' }); }
  return { b, p, errors };
}
/** 화면에서 쓰는 손잡이 모음: 모두 진짜 마우스 입력으로 움직인다 */
export function hands(p) {
  const T = {
    game: (fn, arg) => p.evaluate(([f, a]) => (0, eval)(`(${f})`)(window.doran, a), [fn.toString(), arg]),
    at: (x, z, up = 0) => T.game(({ game: g }, [x, z, up]) => { const y = Math.max(g.field.H(x, z), g.field.waterY(x, z) ?? -9) + up, v = g.cam.position.clone().set(x, y, z).project(g.cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }, [x, z, up]),
    view: async v => { await T.game(({ game: g }, v) => { Object.assign(g.goal, v); Object.assign(g.view, g.goal); g.view.y = g.goal.y = Math.max(.4, g.field.H(g.goal.x, g.goal.z) * .7); }, v); await T.frames(3); },
    /** 조건이 될 때까지 기다린다. 느린 컴퓨터에서도 같은 결과가 나오게 고정 시간 대신 쓴다 */
    until: async (fn, msg, ms = 15000) => { const t = Date.now(); while (!await T.game(fn)) { check(Date.now() - t < ms, msg); await p.waitForTimeout(100); } },
    frames: n => p.evaluate(n => new Promise(r => { const f = () => (n-- ? requestAnimationFrame(f) : r()); f(); }), n),
    tool: async (id, kind) => { await p.click(`[data-tool="${id}"]`); if (kind) { const b = p.locator(`.item[data-kind="${kind}"]`); await b.scrollIntoViewIfNeeded(); await b.click(); } },
    click: async (x, z, up) => { const q = await T.at(x, z, up); check(await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id === 'view', q), `(${x}, ${z})가 단추에 가려 있음`); await p.mouse.move(...q); await p.mouse.down(); await T.frames(1); await p.mouse.up(); await T.frames(1); },
    drag: async (pts, up = 0, steps = 5) => { await p.mouse.move(...await T.at(...pts[0], up)); await p.mouse.down(); for (const q of pts.slice(1)) { await p.mouse.move(...await T.at(...q, up), { steps }); await T.frames(1); } await p.mouse.up(); await T.frames(2); },
    hold: async (x, z, ms) => { await p.mouse.move(...await T.at(x, z)); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up(); await T.frames(2); },
    count: (t, k) => T.game(({ game: g }, [t, k]) => [...g.objs.values()].filter(o => o.t === t && (!k || (o.k || o.style) === k)).length, [t, k]),
    last: () => T.game(({ game: g }) => JSON.parse(JSON.stringify([...g.objs.values()].at(-1)))),
    H: (x, z) => T.game(({ game: g }, [x, z]) => g.field.H(x, z), [x, z]), water: (x, z) => T.game(({ game: g }, [x, z]) => g.field.waterY(x, z), [x, z]),
    /** 빈 풀밭: 놓기 검사를 위해 넓고 평평한 섬을 만든다 */
    plain: () => T.game(({ game: g }) => { g.clear(); const f = g.field; for (let j = 0; j < 241; j++) for (let i = 0; i < 241; i++) { const r = Math.hypot(i - 120, j - 120) * .4, k = j * 241 + i; f.h[k] = r < 24 ? 1 : Math.max(-5, 1 - (r - 24) * .8); f.w[k] = -99; f.sand[k] = 0; f.rock[k] = 0; f.fx[k] = f.fz[k] = 0; } f.flood(); g.ground.sync(); g.paths(); })
  }; return T;
}
export const check = (ok, msg) => { if (!ok) throw new Error(msg); };

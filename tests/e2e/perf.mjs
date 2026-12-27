// npm run perf — 1400×800 기본 섬에서 한 프레임을 그리는 데 걸리는 시간. 화면 갱신 간격과, GPU가 다 그릴 때까지의 시간을 함께 잰다
import { open, serve } from './browser.mjs';
const s = await serve(), { b, p, errors } = await open(s.url, { w: 1400, h: 800 }); await p.waitForTimeout(2500);
const r = await p.evaluate(async () => {
  const { game: g } = window.doran, gl = g.pipe.r.getContext(), px = new Uint8Array(4), raf = [], gpu = []; let last = 0;
  await new Promise(done => { const t0 = performance.now(), f = t => { if (last) raf.push(t - last); last = t; if (t - t0 > 6000) done(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await new Promise(done => { let n = 0; const f = () => { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const a = performance.now(); g.frame(.016); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gpu.push(performance.now() - a); if (++n > 120) done(); else setTimeout(f); }; f(); });
  const q = (a, k) => a.sort((x, y) => x - y)[Math.floor(a.length * k)]; return { raf: [q(raf, .5), q(raf, .95)], gpu: [q(gpu, .5), q(gpu, .95)] };
}); await b.close(); await s.close();
const ok = r.raf[0] <= 20 && !errors.length; console.log(`${ok ? '✓' : '✗'} 프레임 간격 중앙값 ${r.raf[0].toFixed(1)}ms, 95% ${r.raf[1].toFixed(1)}ms (기준 20ms) · 한 장 그리는 실제 시간 ${r.gpu[0].toFixed(1)}ms, 95% ${r.gpu[1].toFixed(1)}ms`); if (errors.length) console.log(errors); process.exit(ok ? 0 : 1);

// npm run e2e [시나리오 이름 일부] — 시나리오를 나란히 돌린다
import fs from 'node:fs';
import { hands, open, serve } from './browser.mjs';
import { SCENES } from './scenes.mjs';
const only = process.argv[2], s = await serve(), t0 = Date.now(); fs.mkdirSync('shots', { recursive: true });
const res = await Promise.all(Object.entries(SCENES).filter(([n]) => !only || n.includes(only)).map(async ([name, fn], i) => {
  const t = Date.now(); let o; try { o = await open(s.url); const note = await Promise.race([fn(o.p, hands(o.p)), new Promise((_, no) => setTimeout(() => no(new Error('90초 안에 끝나지 않음')), 90000))]); if (o.errors.length) throw new Error('콘솔 오류 ' + o.errors.length + '건\n    ' + [...new Set(o.errors)].slice(0, 4).join('\n    ')); console.log(`✓ ${name} ${note || ''} (${((Date.now() - t) / 1000).toFixed(1)}초)`); return true; } catch (e) { console.log(`✗ ${name} (${((Date.now() - t) / 1000).toFixed(1)}초)\n    ${e.message.split('\n').slice(0, 6).join('\n    ')}`); if (o?.errors.length) console.log('    콘솔: ' + [...new Set(o.errors)].slice(0, 3).join('\n    ')); await o?.p.screenshot({ path: `shots/fail-${i}.png` }).catch(() => {}); return false; } finally { await o?.b.close(); }
})); await s.close(); console.log(`${res.filter(Boolean).length}/${res.length} 통과, ${((Date.now() - t0) / 1000).toFixed(0)}초`); process.exit(res.every(Boolean) ? 0 : 1);

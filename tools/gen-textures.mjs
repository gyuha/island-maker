// Draw Things(HTTP API)로 원본 텍스처를 만든다. 이미 있는 파일은 건너뛴다.
// 사용법: node tools/gen-textures.mjs [이름 ...]   (--force 로 다시 생성)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DIR = 'assets/textures';
const spec = JSON.parse(fs.readFileSync(`${DIR}/textures.json`, 'utf8'));
const force = process.argv.includes('--force');
const only = process.argv.slice(2).filter(a => !a.startsWith('--'));
const logFile = `${DIR}/provenance.json`;
const log = fs.existsSync(logFile) ? JSON.parse(fs.readFileSync(logFile, 'utf8')) : {};
const seedOf = name => parseInt(crypto.createHash('md5').update(name).digest('hex').slice(0, 6), 16);
const jobs = [
  ...Object.entries(spec.tiles).map(([n, p]) => [n, spec.tileStyle + p]),
  ...Object.entries(spec.cards).map(([n, p]) => [n, spec.cardStyle + p]),
  ...Object.entries(spec.pictures).map(([n, p]) => [n, p])
].filter(([n]) => !only.length || only.includes(n));

const model = (await (await fetch(new URL('/', spec.endpoint))).json()).model;
for (const [name, prompt] of jobs) {
  const out = path.join(DIR, 'raw', `${name}.png`);
  if (fs.existsSync(out) && !force) continue;
  const { size, steps, guidance_scale } = spec.defaults, seed = spec.seeds?.[name] ?? seedOf(name), t = Date.now();
  const res = await fetch(spec.endpoint, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ prompt, negative_prompt: '', width: size, height: size, steps, guidance_scale, seed, batch_count: 1 })
  });
  if (!res.ok) throw new Error(`${name}: Draw Things ${res.status}`);
  const buf = Buffer.from((await res.json()).images[0].replace(/^data:.*?,/, ''), 'base64');
  fs.writeFileSync(out, buf);
  log[name] = { model, prompt, seed, steps, size, sha256: crypto.createHash('sha256').update(buf).digest('hex') };
  fs.writeFileSync(logFile, JSON.stringify(log, null, 2) + '\n');
  console.log(name, ((Date.now() - t) / 1000).toFixed(1) + 's');
}
console.log('done');

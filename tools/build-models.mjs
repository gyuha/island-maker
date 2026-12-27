// assets/models/*.sculta 를 strict로 빌드해 public/models/models.pack 하나로 묶는다.
// 형식: [헤더 길이 u32 LE][헤더 JSON {이름:[시작,길이]}][GLB들]
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { pathToFileURL } from 'node:url';
const run = promisify(execFile), SRC = 'assets/models';

export async function buildPack() {
  const names = fs.readdirSync(SRC).filter(f => f.endsWith('.sculta')).map(f => f.slice(0, -7)).sort();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'models-')), queue = [...names];
  const work = async () => {
    for (let n; (n = queue.shift());) {
      try { await run('sculta', ['eval', '--strict', '--scene', '--out', `${tmp}/${n}.glb`, `${SRC}/${n}.sculta`]); }
      catch (e) { throw new Error(`${n}: ${e.stdout}${e.stderr}`); }
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  const bufs = names.map(n => { const b = fs.readFileSync(`${tmp}/${n}.glb`); return Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4)]); });
  fs.rmSync(tmp, { recursive: true });
  let at = 0; const head = {}; names.forEach((n, i) => { head[n] = [at, bufs[i].length]; at += bufs[i].length; });
  let h = Buffer.from(JSON.stringify(head)); h = Buffer.concat([h, Buffer.alloc((4 - h.length % 4) % 4, 32)]);
  const len = Buffer.alloc(4); len.writeUInt32LE(h.length);
  return { names, pack: Buffer.concat([len, h, ...bufs]) };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { names, pack } = await buildPack();
  fs.mkdirSync('public/models', { recursive: true }); fs.writeFileSync('public/models/models.pack', pack);
  console.log(`모델 ${names.length}개 · ${(pack.length / 1048576).toFixed(1)}MB`);
}

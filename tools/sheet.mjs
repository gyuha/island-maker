// sculta 미리보기를 한 장으로 모은다. 사용법: node tools/sheet.mjs out.png 이름...
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import os from 'node:os'; import path from 'node:path'; import fs from 'node:fs';
import sharp from 'sharp';
const run = promisify(execFile), [, , out, ...names] = process.argv, S = 320, C = 6;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sheet-'));
await Promise.all(names.map(n => run('sculta', ['render', '--scene', '--view', 'iso', '--size', String(S), '--out', `${tmp}/${n}.png`, `assets/models/${n}.sculta`])));
const label = n => Buffer.from(`<svg width="${S}" height="24"><text x="6" y="18" font-size="16" font-family="sans-serif" fill="#fff" stroke="#000" stroke-width=".6">${n}</text></svg>`);
await sharp({ create: { width: S * Math.min(C, names.length), height: S * Math.ceil(names.length / C), channels: 3, background: '#445' } })
  .composite(names.flatMap((n, i) => { const left = i % C * S, top = Math.floor(i / C) * S; return [{ input: `${tmp}/${n}.png`, left, top }, { input: label(n), left, top }]; })).png().toFile(out);

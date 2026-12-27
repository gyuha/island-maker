// 정지 조건 C1: 모델은 원본에서 다시 빌드해도 같고, 텍스처는 모두 Draw Things 기록과 맞아야 한다
import fs from 'node:fs'; import crypto from 'node:crypto'; import sharp from 'sharp';
import { buildPack } from './build-models.mjs';
const bad = [], sha = b => crypto.createHash('sha256').update(b).digest('hex');
const { names, pack } = await buildPack();
if (sha(pack) !== sha(fs.readFileSync('public/models/models.pack'))) bad.push('models.pack이 sculta 원본과 다르다 → npm run models');
const spec = JSON.parse(fs.readFileSync('assets/textures/textures.json')), log = JSON.parse(fs.readFileSync('assets/textures/provenance.json'));
const all = [...Object.keys(spec.tiles), ...Object.keys(spec.cards), ...Object.keys(spec.pictures)];
await Promise.all(all.map(async n => {
  const raw = `assets/textures/raw/${n}.png`, out = `public/tex/${n}.webp`;
  if (!fs.existsSync(raw) || !fs.existsSync(out)) return bad.push(`${n}: 파일 없음`);
  if (!log[n] || log[n].sha256 !== sha(fs.readFileSync(raw))) bad.push(`${n}: Draw Things 기록과 다름`);
  const { channels } = await sharp(raw).stats(), sd = Math.max(...channels.map(c => c.stdev)); if (sd < 6) bad.push(`${n}: 거의 단색 (표준편차 ${sd.toFixed(1)})`);
  if (n in spec.cards) { const { channels: c } = await sharp(out).stats(), a = c[3].mean / 255; if (a < .15 || a > .9) bad.push(`${n}: 잎 카드 알파 비율 ${a.toFixed(2)}`); }
}));
console.log(`모델 ${names.length}개, 텍스처 ${all.length}장 검사`); if (bad.length) { console.error(bad.join('\n')); process.exit(1); } console.log('통과');

// raw → 게임용 텍스처: 저주파 명암 제거, 이음매 섞기, 노멀맵, 잎 카드 알파
import fs from 'node:fs';
import sharp from 'sharp';
import { pathToFileURL } from 'node:url';
const DIR = 'assets/textures', OUT = 'public/tex', spec = JSON.parse(fs.readFileSync(`${DIR}/textures.json`, 'utf8'));
const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
const S = 512, wrap = i => (i + S) % S;
// 구조가 있는 무늬는 저주파 보정을 약하게
const FLAT = { dancheong: 0, ondol: .5, paving: .7, fieldstone: .7, shingle: .7 };

async function tile(name) {
  const src = sharp(`${DIR}/raw/${name}.png`).removeAlpha().resize(S, S);
  const a = await src.clone().raw().toBuffer(), low = await src.clone().blur(60).raw().toBuffer(), n = S * S, mean = [0, 0, 0];
  for (let i = 0; i < n * 3; i++) mean[i % 3] += a[i] / n;
  const k = FLAT[name] ?? 1, f = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) f[i] = a[i] + (mean[i % 3] - low[i]) * k;
  // 가장자리는 반 칸 밀린 사본으로 덮는다. 경계는 밝기로 흔들어 뭉개짐을 줄인다
  const o = Buffer.alloc(n * 3), h = new Float32Array(n);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 3, j = (wrap(y + S / 2) * S + wrap(x + S / 2)) * 3, e = Math.min(x, y, S - 1 - x, S - 1 - y) / S;
    let w = (e - .06) / .09 + (f[i] + f[i + 1] - f[j] - f[j + 1]) / 500 * (e > .02 ? 1 : 0); w = Math.max(0, Math.min(1, w)); w = w * w * (3 - 2 * w);
    if (e < .012) w = 0;
    let s = 0; for (let c = 0; c < 3; c++) { const v = Math.max(0, Math.min(255, f[i + c] * w + f[j + c] * (1 - w))); o[i + c] = v; s += v; } h[y * S + x] = s / 765;
  }
  const nm = Buffer.alloc(n * 3), m = [0, 0, 0], H = (x, y) => h[wrap(y) * S + wrap(x)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (H(x - 1, y) - H(x + 1, y)) * 3.2, dy = (H(x, y + 1) - H(x, y - 1)) * 3.2, l = Math.hypot(dx, dy, 1), i = (y * S + x) * 3;
    nm[i] = (dx / l * .5 + .5) * 255; nm[i + 1] = (dy / l * .5 + .5) * 255; nm[i + 2] = (1 / l * .5 + .5) * 255;
    for (let c = 0; c < 3; c++) m[c] += lin(o[i + c]) / n;
  }
  const raw = { raw: { width: S, height: S, channels: 3 } };
  await sharp(o, raw).webp({ quality: 88 }).toFile(`${OUT}/${name}.webp`);
  await sharp(nm, raw).webp({ quality: 88 }).toFile(`${OUT}/${name}_n.webp`);
  return m.map(v => +v.toFixed(4));
}
async function card(name) {
  const N = 256, { data } = await sharp(`${DIR}/raw/${name}.png`).removeAlpha().resize(N, N).raw().toBuffer({ resolveWithObject: true });
  const o = Buffer.alloc(N * N * 4), m = [0, 0, 0]; let cnt = 0;
  for (let i = 0; i < N * N; i++) {
    let [r, g, b] = data.subarray(i * 3, i * 3 + 3); const over = b - Math.max(r, g), al = Math.max(0, Math.min(1, 1 - (over - 24) / 70));
    b = Math.min(b, Math.max(r, g) + 4); // 파란 배경 번짐 제거
    o.set([r, g, b, al * 255], i * 4); if (al > .8) { cnt++; [r, g, b].forEach((v, c) => { m[c] += lin(v); }); }
  }
  // 투명한 곳에도 잎 색을 깔아 밉맵 테두리를 막는다
  const avg = m.map(v => v / cnt), back = avg.map(v => Math.round((v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055) * 255));
  for (let i = 0; i < N * N; i++) if (o[i * 4 + 3] < 40) o.set(back, i * 4);
  await sharp(o, { raw: { width: N, height: N, channels: 4 } }).webp({ quality: 90, alphaQuality: 95, exact: true }).toFile(`${OUT}/${name}.webp`);
  return { mean: avg.map(v => +v.toFixed(4)), cover: +(cnt / N / N).toFixed(3) };
}
export async function processAll() {
  fs.mkdirSync(OUT, { recursive: true }); const meta = {}, has = n => fs.existsSync(`${DIR}/raw/${n}.png`);
  await Promise.all([
    ...Object.keys(spec.tiles).filter(has).map(async n => { meta[n] = { mean: await tile(n) }; }),
    ...Object.keys(spec.cards).filter(has).map(async n => { meta[n] = await card(n); }),
    ...Object.keys(spec.pictures).filter(has).map(n => sharp(`${DIR}/raw/${n}.png`).resize(512, 512).webp({ quality: 86 }).toFile(`${OUT}/${n}.webp`))
  ]);
  fs.writeFileSync(`${OUT}/meta.json`, JSON.stringify(Object.fromEntries(Object.entries(meta).sort()), null, 1) + '\n'); return meta;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) console.log(await processAll());

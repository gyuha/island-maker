// raw → 게임용 텍스처: 저주파 명암 제거, 이음매 섞기, 노멀맵, 잎 카드 알파
import fs from 'node:fs';
import sharp from 'sharp';
import { pathToFileURL } from 'node:url';
const DIR = 'assets/textures', OUT = 'public/tex', spec = JSON.parse(fs.readFileSync(`${DIR}/textures.json`, 'utf8'));
const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
const S = 512, wrap = i => (i + S) % S;
// 구조가 있는 무늬는 저주파 보정을 약하게
const FLAT = { dancheong: 0, ondol: .5, paving: .7, fieldstone: .7, shingle: .7 };
// 재질 색은 게임이 정하고 텍스처는 결만 준다. 채널이 0에 가까우면 평균으로 나눌 때 튀므로 채도를 누른다
const CHROMA = { dancheong: 1 };

async function tile(name) {
  // 생성 이미지의 테두리 효과를 피하려고 안쪽 88%만 쓴다
  const cut = sharp(`${DIR}/raw/${name}.png`).removeAlpha(), W = (await cut.metadata()).width, c0 = Math.round(W * .06);
  const src = sharp(await cut.extract({ left: c0, top: c0, width: W - c0 * 2, height: W - c0 * 2 }).resize(S, S).png().toBuffer());
  const a = await src.clone().raw().toBuffer(), low = await src.clone().blur(60).raw().toBuffer(), n = S * S, mean = [0, 0, 0];
  for (let i = 0; i < n * 3; i++) mean[i % 3] += a[i] / n;
  const k = FLAT[name] ?? 1, f = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) f[i] = a[i] + (mean[i % 3] - low[i]) * k;
  // 가로·세로를 따로, 반 칸 밀린 사본으로 가장자리를 덮는다. 경계는 밝기 차이로 흔들어 뭉개짐을 줄인다
  const blend = (f, ax) => {
    const o = new Float32Array(n * 3);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 3, j = ax ? (wrap(y + S / 2) * S + x) * 3 : (y * S + wrap(x + S / 2)) * 3, q = ax ? y : x, e = Math.min(q, S - 1 - q) / S;
      let w = Math.max(0, Math.min(1, (e - .05) / .07 + (f[i] + f[i + 1] - f[j] - f[j + 1]) / 260)); w = e < .012 ? 0 : e > .3 ? 1 : w * w * (3 - 2 * w);
      for (let c = 0; c < 3; c++) o[i + c] = f[i + c] * w + f[j + c] * (1 - w);
    }
    return o;
  };
  const g = blend(blend(f, 0), 1), ck = CHROMA[name] ?? .5;
  for (let i = 0; i < n * 3; i += 3) { const l = g[i] * .3 + g[i + 1] * .55 + g[i + 2] * .15; for (let c = 0; c < 3; c++) g[i + c] = l + (g[i + c] - l) * ck; }
  const o = Buffer.from(Uint8Array.from(g, v => Math.max(0, Math.min(255, v)))), h = new Float32Array(n);
  for (let i = 0; i < n; i++) h[i] = (o[i * 3] + o[i * 3 + 1] + o[i * 3 + 2]) / 765;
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
  const N = 256, src = sharp(`${DIR}/raw/${name}.png`).removeAlpha(), W = (await src.metadata()).width, full = await src.raw().toBuffer(), alpha = (r, g, b) => {
    const a = Math.max(0, Math.min(1, 1 - (b - Math.max(r, g) - 24) / 70)), trunk = !/maple|ginkgo/.test(name) && r > g * 1.12 && r > b * 1.25 && r < 190; return trunk ? 0 : a; // 갈색 밑동과 가지는 뺀다
  };
  // 잎이 있는 네모만 남긴다
  const row = new Int32Array(W), col = new Int32Array(W); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 3; if (alpha(full[i], full[i + 1], full[i + 2]) > .8) { row[y]++; col[x]++; } }
  const ends = a => [a.findIndex(v => v > W * .03), W - 1 - [...a].reverse().findIndex(v => v > W * .03)], [y0, y1] = ends(row), [x0, x1] = ends(col);
  const data = await sharp(await src.clone().extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }).png().toBuffer()).resize(N, N, { fit: 'fill' }).raw().toBuffer();
  const o = Buffer.alloc(N * N * 4), m = [0, 0, 0]; let cnt = 0;
  for (let i = 0; i < N * N; i++) {
    let [r, g, b] = data.subarray(i * 3, i * 3 + 3); const al = alpha(r, g, b);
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

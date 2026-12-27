import './ui/style.css';
import { Assets } from './assets.js';
import { Game } from './game/game.js';
import { prepareFlora } from './world/flora.js';
import { starter } from './game/starter.js';
import { Tools } from './game/tools.js';
import { load, store } from './game/save.js';
import { Sound } from './audio.js';
import { UI } from './ui/ui.js';
import { SKETCH, animateSketch } from './ui/sketch.js';

const canvas = document.getElementById('view'), cover = document.createElement('div'); cover.className = 'cover';
cover.innerHTML = `<div class="pic">${SKETCH}</div><div class="title"><h1 aria-label="도란섬">${[...'도란섬'].map((c, i) => `<span data-c="${c}" style="--c:${['#ef6f5b', '#ffcf4d', '#7cc7d8'][i]}">${c}</span>`).join('')}</h1><p>바다 위에 짓는 나만의 작은 한국 섬</p></div><div class="start" role="status">섬을 그리는 중…</div>`; document.body.append(cover);
const draw = animateSketch(cover.querySelector('.pic')), start = cover.querySelector('.start'); let shown = 0, want = 0, sk = true; const sketch = () => { shown += (want - shown) * .12; draw(shown); if (sk) requestAnimationFrame(sketch); }; sketch();

try {
  await Assets.load(k => { want = k * .92; }); prepareFlora(); const game = new Game(canvas), saved = store.get(); let ok = false;
  if (saved) try { load(game, saved); ok = true; } catch (e) { console.warn('저장된 섬을 읽지 못해 새 섬으로 시작합니다', e); }
  if (!ok) starter(game); game.resize(); addEventListener('resize', () => game.resize());
  const tools = new Tools(game, canvas), sound = new Sound(game), ui = new UI(game, tools, sound); tools.off = true; want = 1; Object.assign(game.view, { dist: 86, yaw: -.35, pitch: .26 }); Object.assign(game.goal, { dist: 66, yaw: .05, pitch: .20, z: -1 });
  let last = performance.now(), intro = true; const loop = now => { const dt = Math.min(.05, (now - last) / 1000); last = now; if (intro) game.goal.yaw += dt * .035; game.frame(dt); requestAnimationFrame(loop); }; game.frame(.016); requestAnimationFrame(loop);
  window.doran = { game, tools, sound, ui, Assets }; document.getElementById('hud').style.opacity = 0; await new Promise(r => setTimeout(r, 500)); sk = false; draw(1); cover.classList.add('ready'); start.textContent = '눌러서 시작';
  const begin = () => { if (!intro) return; intro = false; cover.classList.add('go'); setTimeout(() => cover.remove(), 600); tools.off = false; sound.start(); Object.assign(game.goal, { dist: 54, yaw: .32, pitch: .44, z: 1 }); document.getElementById('hud').style.cssText = 'transition:opacity .6s'; removeEventListener('keydown', begin); }; cover.addEventListener('click', begin); addEventListener('keydown', begin);
} catch (e) { sk = false; console.error(e); start.textContent = `섬을 열지 못했어요: ${e.message}`; }

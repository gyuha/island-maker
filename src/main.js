import './ui/style.css';
import { Assets } from './assets.js';
import { Game } from './game/game.js';
import { prepareFlora } from './world/flora.js';
import { starter } from './game/starter.js';

const canvas = document.getElementById('view');
await Assets.load(() => {}); prepareFlora();
const game = new Game(canvas); window.doran = { game, Assets };
starter(game); game.resize(); addEventListener('resize', () => game.resize());
let last = performance.now();
const loop = now => { const dt = Math.min(.05, (now - last) / 1000); last = now; game.frame(dt); requestAnimationFrame(loop); };
requestAnimationFrame(loop);

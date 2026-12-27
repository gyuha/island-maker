import './ui/style.css';
import { Assets } from './assets.js';
import { Game } from './game/game.js';

const canvas = document.getElementById('view');
await Assets.load(() => {});
const game = new Game(canvas); window.doran = { game, Assets };
game.field.generate(); game.ground.sync(); game.paths(); game.resize(); addEventListener('resize', () => game.resize());
let last = performance.now();
const loop = now => { const dt = Math.min(.05, (now - last) / 1000); last = now; game.frame(dt); requestAnimationFrame(loop); };
requestAnimationFrame(loop);

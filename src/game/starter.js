// 처음 만나는 섬: 언덕과 시내, 기와집과 초가, 벚꽃과 소나무
export function starter(game, kind = 'isle') {
  game.clear(); game.field.generate(kind); game.ground.sync(true); if (kind === 'tiny') { game.ground.sync(); game.paths(); return; }
  const house = (style, x, z, w, d, rot, extra = {}) => { const o = { t: 'house', style, shape: 'rect', x, z, w, d, rot, floors: 1, v: 0, ...extra }; game.seat(o); return o; }, H = [house('giwa', -4.6, .4, 7.2, 4.2, .12, { shape: 'ell' }), house('choga', 8.6, 6.0, 5.2, 3.6, -.38), house('nugak', 5.4, -7.0, 4.0, 4.0, .3, { shape: 'hex' })];
  game.ground.sync(true); H.forEach(o => game.add(o));
  const path = (k, pts) => game.add({ t: 'path', k, pts }), wall = (k, pts) => game.add({ t: 'wall', k, pts }), plant = (k, x, z, s = 1, v = 0, rot = x * 3) => game.add({ t: 'plant', k, x, z, s, v, rot }), prop = (k, x, z, rot = 0, s = 1) => game.add({ t: 'prop', k, x, z, rot, s }), pet = (k, x, z) => game.add({ t: 'critter', k, x, z });
  path('pave', [[-5.6, 3.6], [-5.2, 6.4], [-4.6, 9.0], [-6.2, 11.6]]); path('wood', [[-6.2, 11.6], [-8.2, 14.4], [-10.2, 18.0], [-11.8, 21.2]]); path('soil', [[-4.9, 7.8], [-1.0, 7.6], [3.4, 7.4], [7.2, 8.4]]); path('soil', [[1.4, 7.5], [2.3, 3.0], [2.8, -.6], [3.4, -4.0]]);
  wall('giwa', [[-10.0, 2.0], [-9.9, 5.6], [-7.2, 6.3], [-4.6, 6.3]]); wall('ssari', [[5.2, 9.9], [8.6, 10.7], [12.4, 9.2]]);
  plant('pine', -8.2, -8.4, 1.25); plant('pine', -10.6, -6.2, 1.0, 2); plant('pine', -5.4, -11.2, .9); plant('pine', -11.8, -1.6, .85);
  plant('cherry', -10.0, 7.8, 1.1); plant('cherry', .8, 9.6, 1.0, 1); plant('cherry', 11.8, -4.6, .95); plant('plum', .9, .6, .8); plant('zelkova', 10.8, 1.6, .74); plant('willow', 5.6, .8, .85); plant('maple', 1.0, -8.6, .95); plant('persimmon', 13.0, 7.0, .85); plant('bamboo', -11.8, 1.8, .9); plant('ginkgo', -1.0, -7.4, .8);
  plant('azalea', -7.0, -4.6, 1, 0); plant('azalea', -9.4, -3.4, .9, 1); plant('mugunghwa', 1.0, 4.2, .8); plant('hydrangea', -8.8, 4.2); plant('boxwood', -7.0, 7.6, .9); plant('boxwood', -2.6, 6.9, .8); plant('yuchae', 4.6, 2.4); plant('yuchae', 6.8, 11.4); plant('yuchae', 4.6, 11.0); plant('wild', -1.0, 8.6); plant('wild', 9.0, -3.0, 1, 1); plant('wild', -12.4, 5.0, 1, 2); plant('eoksae', 13.6, 2.6); plant('eoksae', -13.2, 1.2);
  prop('jangdok', -8.8, 2.4, .5); prop('umul', 4.4, 4.8, .3, .85); prop('pyeongsang', 9.8, 2.8, .6); prop('seokdeung', -7.6, 4.6, 0, .9); prop('sotdae', -8.0, 11.0, .4); prop('jangseung', -4.3, 11.4, .1); prop('doltap', -9.6, -9.6, 0, .9); prop('cheongsa', -6.0, 9.6, .3); prop('mulle', 7.6, -2.9, 2.75, .8); prop('rock1', -14.2, 8.6, 1); prop('rock2', 14.4, -4.0, 2); prop('rock3', 3.6, 14.4, .4); prop('rock1', -12.6, -8.2, 3); prop('nareutbae', -9.0, 20.6, 1.1); prop('gamasot', 12.4, 3.6, -.6, .9);
  pet('jindo', -1.2, 7.4); pet('hen', 7.4, 9.8); pet('hen', 6.4, 8.8); pet('cat', -4.6, 5.0); pet('magpie', 3.0, 10.6); pet('crane', 9.6, -.6); pet('rabbit', -6.4, -5.8);
  game.settle(); game.ground.sync(); game.paths(); game.walls();
}

// 고를 수 있는 것들의 목록 (도구 트레이, 저장 파일, 테스트가 함께 쓴다)
import { STYLES } from '../world/house.js';
import { PATHS, WALLS } from '../world/lines.js';
import { PLANTS } from '../world/flora.js';

// lamp: [높이, 반경, r, g, b], solid: 부딪히는 반지름, water: 물 위에 놓음
const FIRE = [1.1, .55, .24], WARM = [1.0, .60, .32];
export const PROPS = {
  jangdok: { name: '장독대', solid: .9 }, umul: { name: '우물', solid: .95 }, pyeongsang: { name: '평상', solid: .8 }, soban: { name: '밥상과 방석', solid: .5 }, gamasot: { name: '가마솥', solid: .6, smoke: [0, .95, 0], lamp: [.3, 2.6, ...FIRE] }, maetdol: { name: '맷돌', solid: .45 }, jige: { name: '지게', solid: .4 }, ppallae: { name: '빨랫줄', solid: 0 },
  seokdeung: { name: '석등', solid: .4, lamp: [1.35, 5.5, ...WARM] }, cheongsa: { name: '청사초롱', solid: .15, lamp: [1.9, 5, 1.0, .46, .34] }, yeondeung: { name: '연등', solid: .1, lamp: [2.1, 6, 1.0, .56, .42] }, modakbul: { name: '모닥불', solid: .55, lamp: [.6, 7, ...FIRE], smoke: [0, .9, 0] }, deungdae: { name: '작은 등대', solid: .8, lamp: [4.1, 9, 1, .82, .55] },
  jangseung: { name: '장승', solid: .6 }, sotdae: { name: '솟대', solid: .3 }, doltap: { name: '돌탑', solid: .55 }, dolhareubang: { name: '돌하르방', solid: .45 }, hongsalmun: { name: '홍살문', solid: 0, posts: 1.45 }, haetae: { name: '해태', solid: .7 }, seoktap: { name: '석탑', solid: .7 }, cheomseongdae: { name: '첨성대', solid: 1.2 },
  mojeong: { name: '모정', solid: 0 }, mulle: { name: '물레방아', solid: 1.2, move: 'wheel', free: 1 }, geune: { name: '그네', solid: 0, move: 'swing', posts: 1.25 }, yeon: { name: '방패연', solid: .3, move: 'kite' }, buk: { name: '큰북', solid: .8 }, heosuabi: { name: '허수아비', solid: .3 }, moonjar: { name: '달항아리', solid: .4 }, snowman: { name: '눈사람', solid: .5 },
  lotus: { name: '연꽃', solid: 0, water: 1 }, nareutbae: { name: '나룻배', solid: 1.1, water: 1, bob: 1 }, tewak: { name: '해녀 테왁', solid: .5, free: 1 }, rock1: { name: '너럭바위', solid: .7, model: 'rock1', s: 1.5, free: 1 }, rock2: { name: '선바위', solid: .5, model: 'rock2', s: 1.6, free: 1 }, rock3: { name: '납작바위', solid: .7, model: 'rock3', s: 1.3, free: 1 }
};
const C = (name, sp, extra = {}) => ({ name, sp, ...extra });
export const CRITTERS = {
  jindo: C('진돗개', 1.5, { say: '멍멍!' }), cat: C('고양이', 1.1, { say: '야옹' }), rabbit: C('토끼', 1.6, { hop: 1, say: '깡충' }), hen: C('닭', .8, { peck: 1, say: '꼬꼬' }), cow: C('누렁소', .55, { graze: 1, say: '음매' }), deer: C('꽃사슴', 1.3, { graze: 1, say: '…' }), tiger: C('호랑이', 1.0, { say: '어흥' }),
  otter: C('수달', 1.2, { swim: 1, say: '뀨' }), duck: C('오리', .8, { swim: 1, say: '꽥' }), magpie: C('까치', 1.2, { fly: 1, peck: 1, say: '까악' }), crane: C('두루미', .7, { fly: 1, wade: 1, peck: 1, say: '뚜루루' })
};
export const ISLES = { meadow: { name: '풀밭' }, beach: { name: '모래톱' }, hill: { name: '언덕' }, crag: { name: '바위 벼랑' } };
export const LANDS = { raise: { name: '돋우기' }, dig: { name: '파기' }, flat: { name: '고르기' }, smooth: { name: '다듬기' } };
export const WATERS = { river: { name: '시내' }, pond: { name: '연못' }, dry: { name: '물 메우기' } };
export const CATALOG = { isle: ISLES, house: STYLES, wall: WALLS, path: PATHS, land: LANDS, water: WATERS, plant: PLANTS, prop: PROPS, critter: CRITTERS };

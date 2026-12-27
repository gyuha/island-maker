// 재질 공장: 표준 PBR 재질에 계절(눈), 등불, 바람, 안개를 더한다
import * as THREE from 'three';
import { G, GLSL_COMMON, GLSL_LAMPS } from './uniforms.js';
import { Assets } from '../assets.js';

// 재질 이름 → [텍스처, 1m당 반복, 거칠기, 금속성, 노멀 세기]
const TABLE = {
  wood: ['wood', .9, .78, 0, .5], giwa: ['giwa', 1.4, .74, 0, .7], granite: ['granite', .8, .92, 0, .8], basalt: ['basalt', 1, .95, 0, 1], cliff: ['cliff', .42, .95, 0, 1],
  thatch: ['thatch', .7, .96, 0, 1], plaster: ['plaster', .5, .95, 0, .8], hwangto: ['hwangto', .5, .96, 0, .8], fieldstone: ['fieldstone', .62, .92, 0, 1.2], onggi: ['onggi', 1.1, .34, 0, .3],
  hanji: ['hanji', 1.2, .9, 0, .2], bark: ['bark', .7, .95, 0, 1.2], soil: ['soil', .6, .97, 0, .8], ondol: ['ondol', .5, .45, 0, .3], shingle: ['shingle', .45, .95, 0, 1], dancheong: ['dancheong', .7, .8, 0, .3],
  brick: ['hwangto', .8, .9, 0, .6], paint_r: ['wood', .9, .62, 0, .25], dan_g: ['wood', 1, .7, 0, .25], dan_r: ['wood', 1, .7, 0, .2], dan_b: ['wood', 1, .7, 0, .2], cloth: [null, 1, .95, 0, 0],
  iron: [null, 1, .5, .55, 0], bronze: [null, 1, .42, .6, 0], white: [null, 1, .4, 0, 0], water: [null, 1, .08, 0, 0], fur: [null, 1, .92, 0, 0], skin: [null, 1, .75, 0, 0]
};
const GLOW = { glow: 2.4, lamp_red: 1.5, lamp_blue: 1.3, lamp_pink: 1.5, lamp_yellow: 1.7, lamp_green: 1.3, fire: 3.2, fire2: 4.5, tip: 0 };
export const classOf = name => name in TABLE ? name : GLOW[name] ? 'glow' : 'plain';
export const glowOf = name => GLOW[name] || 0;

/** 표준 재질에 공통 셰이더 조각을 넣는다. opt: leaf | snow | lit | wind | fur */
export function patch(mat, opt = {}) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, G, opt.uniforms || {}, { uMean: { value: new THREE.Vector3(...(opt.mean || [1, 1, 1])) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vWp;varying vec3 vWn;uniform float uTime,uWind;${opt.vHead || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${opt.vBegin || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wp_=vec4(transformed,1.);vec3 wn_=objectNormal;
      #ifdef USE_INSTANCING
      wp_=instanceMatrix*wp_;wn_=mat3(instanceMatrix)*wn_;
      #endif
      vWp=(modelMatrix*wp_).xyz;vWn=mat3(modelMatrix)*wn_;vWn/=max(length(vWn),1e-5);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWp;varying vec3 vWn;uniform vec3 uMean;${GLSL_COMMON}${GLSL_LAMPS}${opt.fHead || ''}`)
      .replace('#include <map_fragment>', opt.map || `#ifdef USE_MAP
      vec4 tx_=texture2D(map,vMapUv);diffuseColor.rgb*=mix(vec3(1.),tx_.rgb/uMean,${(opt.texK ?? .85).toFixed(2)});
      #endif`)
      .replace('#include <emissivemap_fragment>', `${opt.fMid || ''}
      vec4 se_=seasonAt(vWp.xz);${opt.snow === false ? '' : `
      {vec3 up_=normalize(vWn);float sn=se_.w*smoothstep(.38,.72,up_.y+(texture2D(uNoise,vWp.xz*.35).r-.5)*.5);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.90,.97),sn*${(opt.snowK ?? .94).toFixed(2)});roughnessFactor=mix(roughnessFactor,.9,sn);}`}
      diffuseColor.rgb*=1.-uRain*.22;roughnessFactor=mix(roughnessFactor,roughnessFactor*.55,uRain);
      totalEmissiveRadiance+=diffuseColor.rgb*lampLight(vWp,normalize(vWn));${opt.fEnd || ''}`)
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb=fogged(gl_FragColor.rgb,vWp);if(!(dot(gl_FragColor.rgb,vec3(1.))<1e4))gl_FragColor.rgb=vec3(.1);')
      .replace('#include <opaque_fragment>', `${opt.fOut || ''}\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => (opt.key || mat.name) + JSON.stringify([opt.mean, opt.texK]);
  return mat;
}

const cache = new Map();
/** 이름으로 재질을 얻는다. lit=true면 밤에 창호가 빛난다 */
export function material(cls, lit = false) {
  const key = cls + (lit ? '#lit' : ''); if (cache.has(key)) return cache.get(key);
  const [tex, , rough, metal, nk] = TABLE[cls] || [null, 1, cls === 'glow' ? .6 : .72, 0, 0];
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal }); m.name = key;
  const pic = cls.startsWith('minhwa'); if (pic) m.map = Assets.tex(cls); // 병풍 그림은 색을 그대로 쓴다
  if (tex) { m.map = Assets.tex(tex); m.normalMap = Assets.tex(tex + '_n', false); m.normalScale.set(nk, nk); }
  const opt = { key, mean: tex ? Assets.mean(tex) : undefined, texK: pic ? 1 : { onggi: .55, paint_r: .35, dan_g: .3, dan_r: .3, dan_b: .3, brick: .6 }[cls] };
  if (cls === 'hanji') opt.fEnd = lit ? 'totalEmissiveRadiance+=vec3(1.,.66,.30)*(uNight*1.75+.03)*(.75+.5*diffuseColor.g);' : '';
  if (cls === 'glow') { opt.vHead = 'attribute float glow;varying float vGlow;'; opt.vBegin = 'vGlow=glow;'; opt.fHead = 'varying float vGlow;'; opt.snow = false; opt.fEnd = 'totalEmissiveRadiance+=diffuseColor.rgb*vGlow*mix(.32,1.25,uNight)*(.93+.07*sin(uTime*7.+vWp.x*5.));'; }
  if (cls === 'fur') opt.fOut = 'outgoingLight+=diffuseColor.rgb*uAmb*pow(1.-max(dot(normalize(vWn),normalize(cameraPosition-vWp)),0.),2.5)*.7;';
  cache.set(key, patch(m, opt)); return m;
}
export const uvScale = cls => (TABLE[cls] || [0, 1])[1];
export const grained = cls => ['wood', 'bark', 'paint_r', 'thatch', 'dan_g', 'dan_r', 'dan_b'].includes(cls);

// 모든 재질이 나눠 쓰는 값
import * as THREE from 'three';
export const G = {
  uTime: { value: 0 }, uNight: { value: 0 }, uWind: { value: 1 }, uRain: { value: 0 },
  uSeasonA: { value: new THREE.Vector4(1, 0, 0, 0) }, uSeasonB: { value: new THREE.Vector4(1, 0, 0, 0) }, uWave: { value: new THREE.Vector3(0, 0, 999) },
  uSunDir: { value: new THREE.Vector3(.5, .7, .3).normalize() }, uSunCol: { value: new THREE.Color(1, 1, 1) },
  uSkyTop: { value: new THREE.Color() }, uSkyHor: { value: new THREE.Color() }, uSkySun: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() },
  uFogDen: { value: .006 }, uCloud: { value: .5 },
  uLampP: { value: Array.from({ length: 12 }, () => new THREE.Vector4(0, -99, 0, 0)) }, uLampC: { value: Array.from({ length: 12 }, () => new THREE.Vector3()) },
  uNoise: { value: null }, uHeight: { value: null }, uShore: { value: null }, uMask: { value: null }, uBio: { value: null }
};
// NaN·무한대 픽셀 하나가 블룸에서 검은 네모로 번진다. Direct3D 컴파일러가 비교식(x!=x, !(x<y))은 지워 버리므로 비트로 가른다
export const GLSL_SANE = 'vec3 sane(vec3 c){return any(equal(floatBitsToUint(c)&uvec3(0x7f800000u),uvec3(0x7f800000u)))?vec3(.1):c;}';
export const GLSL_COMMON = /* glsl */`${GLSL_SANE}
uniform float uTime,uNight,uRain,uFogDen,uCloud;uniform vec4 uSeasonA,uSeasonB;uniform vec3 uWave,uSunDir,uSunCol,uSkyTop,uSkyHor,uSkySun,uAmb;uniform sampler2D uNoise;
vec4 seasonAt(vec2 p){float n=texture2D(uNoise,p*.045).r*5.;return mix(uSeasonA,uSeasonB,smoothstep(1.5,-1.5,length(p-uWave.xy)+n-uWave.z));}
vec3 skyBase(vec3 d){float h=max(d.y,0.);vec3 c=mix(uSkyHor,uSkyTop,1.-exp(-h*4.2));float s=max(dot(d,uSunDir),0.);c+=uSkySun*(pow(s,6.)*.22+pow(s,48.)*.45)*(1.-smoothstep(.0,.9,h)*.4);return c;}
vec3 fogged(vec3 c,vec3 wp){vec3 v=wp-cameraPosition;float d=length(v);float f=1.-exp(-pow(d*uFogDen,1.35));return mix(c,skyBase(normalize(vec3(v.x,max(v.y,0.)*.3+.0,v.z))),f);}
`;
export const GLSL_LAMPS = /* glsl */`
uniform vec4 uLampP[12];uniform vec3 uLampC[12];
vec3 lampLight(vec3 p,vec3 n){vec3 s=vec3(0.);for(int i=0;i<12;i++){vec4 L=uLampP[i];if(L.w<=0.)continue;vec3 d=L.xyz-p;float r=length(d);float a=clamp(1.-r/L.w,0.,1.);s+=uLampC[i]*a*a*(.35+.65*max(dot(n,d/max(r,.01)),0.));}return s;}
`;

// 공기: 연기·먼지·하트 같은 입자, 비·눈·꽃잎, 반딧불, 먼 섬과 갈매기
import * as THREE from 'three';
import { Assets } from '../assets.js';
import { G, GLSL_COMMON } from '../gfx/uniforms.js';
import { material } from '../gfx/materials.js';
import { rig } from './critters.js';
import { damp, hypot } from '../util.js';

const MAX = 420, KINDS = { smoke: 0, dust: 0, splash: 0, heart: 1, spark: 2 };
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };

export class Fx {
  constructor(game) {
    this.g = game; this.p = []; this.smokeAt = 0; const g = quad(), at = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.aP = at('ip', 4); this.aC = at('ic', 4); this.aK = at('ik', 2); g.instanceCount = 0; this.geo = g;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...G }, vertexShader: 'attribute vec4 ip,ic;attribute vec2 ik;varying vec2 vP;varying vec4 vC;varying vec2 vK;varying vec3 vWp;void main(){vP=position.xy;vC=ic;vK=ik;float c=cos(ik.y),s=sin(ik.y);vec4 v=viewMatrix*vec4(ip.xyz,1.);v.xy+=mat2(c,s,-s,c)*position.xy*ip.w;vWp=ip.xyz;gl_Position=projectionMatrix*v;}',
      fragmentShader: `varying vec2 vP;varying vec4 vC;varying vec2 vK;varying vec3 vWp;${GLSL_COMMON}void main(){float a;vec3 c=vC.rgb;if(vK.x<.5){float r=length(vP);a=smoothstep(1.,.1,r+(texture2D(uNoise,vP*.14+vK.y).r-.5)*.7);c*=uAmb*1.1+uSunCol*.20;}else if(vK.x<1.5){vec2 q=vP*1.25;q.y-=.15;q.y-=sqrt(abs(q.x))*.55;a=smoothstep(.08,-.02,length(q*vec2(1.,1.1))-.72);}else{vec2 q=abs(vP);a=smoothstep(.16,.0,q.x*q.y*3.)*smoothstep(1.,.2,max(q.x,q.y));c*=1.6;}a*=vC.a;if(a<.01)discard;gl_FragColor=vec4(fogged(c,vWp),a);}` });
    const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = 9; game.scene.add(q); this.air(); this.far();
  }
  puff(kind, x, y, z, n = 1, o = {}) {
    for (let i = 0; i < n && this.p.length < MAX; i++) { const a = Math.random() * 6.28, r = Math.random(); this.p.push(kind === 'smoke' ? { k: 0, x, y, z, vx: .16 + r * .1, vy: .55 + r * .2, vz: .06, s: .16, g: .24, l: 3.6, c: [.86, .85, .84], a: .42, r: a } : kind === 'dust' ? { k: 0, x: x + Math.cos(a) * (o.r || .4), y: y + .1, z: z + Math.sin(a) * (o.r || .4), vx: Math.cos(a) * (.5 + r), vy: .25 + r * .5, vz: Math.sin(a) * (.5 + r), s: .16 + r * .16, g: .35, l: .75 + r * .3, c: o.c || [.80, .68, .50], a: .6, r: a } : kind === 'splash' ? { k: 0, x: x + Math.cos(a) * .3, y, z: z + Math.sin(a) * .3, vx: Math.cos(a) * r, vy: 1.6 + r * 1.4, vz: Math.sin(a) * r, s: .07 + r * .08, g: 0, gr: 6, l: .7, c: [.9, .97, 1], a: .85, r: a } : kind === 'heart' ? { k: 1, x: x + (r - .5) * .4, y: y + i * .1, z: z, vx: (r - .5) * .3, vy: .75, vz: 0, s: .11 + r * .05, g: .02, l: 1.3 + r * .4, c: [.94, .32, .34], a: 1, r: (r - .5) * .5 } : { k: 2, x: x + Math.cos(a) * r * .6, y: y + r * .5, z: z + Math.sin(a) * r * .6, vx: Math.cos(a) * .4, vy: .5 + r * .6, vz: Math.sin(a) * .4, s: .10 + r * .12, g: 0, l: .8 + r * .6, c: [1, .86, .42], a: 1, r: a }); }
  }
  // 비·눈·꽃잎·낙엽: 카메라 둘레 상자 안에서 되풀이되는 GPU 입자
  air() {
    const N = 2600, g = quad(), a = new Float32Array(N * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); g.setAttribute('sd', new THREE.InstancedBufferAttribute(a, 4)); this.airGeo = g; g.instanceCount = 0; this.airN = N;
    this.airU = { uC: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(40, 18, 40) }, uKind: { value: 0 }, uCol: { value: new THREE.Color() }, uCol2: { value: new THREE.Color() }, uA: { value: 1 } };
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...G, ...this.airU }, vertexShader: `attribute vec4 sd;varying vec2 vP;varying float vS;varying vec3 vWp;uniform vec3 uC,uBox;uniform float uKind,uTime,uWind;void main(){vP=position.xy;vS=sd.w;float t=uTime;vec3 v=uKind<.5?vec3(-2.5,-17.,1.):uKind<1.5?vec3(.7,-1.1,.3):vec3(1.1,-.75,.5)*uWind;vec3 p=sd.xyz*uBox+v*t*(.8+.4*sd.w);if(uKind>.5)p+=vec3(sin(t*1.3+sd.w*40.),sin(t*2.+sd.x*30.)*.25,cos(t*1.1+sd.z*37.))*.5;p=mod(p-uC,uBox)-uBox*.5+uC;p.y+=uBox.y*.36;vWp=p;vec4 q;
      if(uKind<.5){vec3 d=normalize(v),s=normalize(cross(d,p-cameraPosition));q=vec4(p+s*position.x*.010+d*position.y*.34,1.);}else if(uKind<1.5){vec4 e=viewMatrix*vec4(p,1.);e.xy+=position.xy*(.035+.04*sd.w);gl_Position=projectionMatrix*e;return;}else{float a=t*(1.5+sd.w*2.)+sd.x*20.,b=t*1.1+sd.y*20.;vec3 u=vec3(cos(a),sin(a)*.6,sin(a)),w=vec3(-sin(b)*.5,cos(b),cos(b)*.6);q=vec4(p+(u*position.x*.055+w*position.y*.075)*(uKind>2.5?1.5:1.),1.);}gl_Position=projectionMatrix*viewMatrix*q;}`,
      fragmentShader: `varying vec2 vP;varying float vS;varying vec3 vWp;uniform float uKind,uA;uniform vec3 uCol,uCol2;${GLSL_COMMON}void main(){float a=1.;if(uKind<.5)a=(1.-abs(vP.y))*.34;else a=smoothstep(1.,uKind<1.5?.2:.85,length(vP));vec3 c=mix(uCol,uCol2,vS)*(uAmb*1.1+uSunCol*.24);if(a<.02)discard;gl_FragColor=vec4(fogged(c,vWp),a*uA);}` });
    this.airMesh = new THREE.Mesh(g, m); this.airMesh.frustumCulled = false; this.airMesh.renderOrder = 8; this.g.scene.add(this.airMesh);
    // 반딧불
    const f = quad(), b = new Float32Array(90 * 4); for (let i = 0; i < b.length; i++) b[i] = Math.random(); f.setAttribute('sd', new THREE.InstancedBufferAttribute(b, 4)); f.instanceCount = 90; this.flyU = { uK: { value: 0 } };
    const fm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...G, ...this.flyU }, vertexShader: `attribute vec4 sd;varying vec2 vP;varying float vB;uniform float uTime,uK;uniform sampler2D uHeight;void main(){vP=position.xy;float t=uTime*.35;vec3 p=vec3((sd.x-.5)*34.+sin(t+sd.w*50.)*1.6,0.,(sd.y-.5)*32.+cos(t*.8+sd.z*50.)*1.6);float h=texture2D(uHeight,p.xz/96.+.5).r;p.y=h+.35+sd.z*1.3+sin(t*2.+sd.w*30.)*.25;vB=uK*step(.25,h)*pow(max(.5+.5*sin(uTime*(1.2+sd.w)+sd.z*60.),0.),2.);vec4 e=viewMatrix*vec4(p,1.);e.xy+=position.xy*.13;gl_Position=projectionMatrix*e;}`, fragmentShader: 'varying vec2 vP;varying float vB;void main(){float r=length(vP);gl_FragColor=vec4(vec3(.95,1.,.35)*(smoothstep(1.,0.,r)*.5+smoothstep(.35,0.,r)*3.)*vB,1.);}' });
    this.flies = new THREE.Mesh(f, fm); this.flies.frustumCulled = false; this.flies.renderOrder = 9; this.g.scene.add(this.flies);
  }
  far() {
    const put = (name, x, z, s, ry) => { for (const { cls, geo } of Assets.model(name).list) { const m = new THREE.Mesh(geo, material(cls)); m.position.set(x, -.4, z); m.scale.setScalar(s); m.rotation.y = ry; this.g.scene.add(m); } };
    put('far1', -150, -215, 2.3, .4); put('far2', 130, -255, 2.6, 1.2); put('far3', 255, -90, 2.0, 2.4); put('far3', -262, 30, 2.2, .9); put('far2', -90, 270, 2.2, 3.6); put('far1', 190, 210, 2.2, 5.2);
    this.gulls = Array.from({ length: 6 }, (_, i) => { const { group, L } = rig('gull'); this.g.scene.add(group); return { group, L, r: 17 + i * 5.2, h: 9 + (i * 2.7) % 7, w: .10 + (i % 3) * .022, ph: i * 1.31, cx: (i % 3 - 1) * 9, cz: (i % 2) * 12 - 6 }; });
    // 지나가는 돛단배
    this.boat = new THREE.Group(); for (const { cls, geo } of Assets.model('prop_nareutbae').list) this.boat.add(new THREE.Mesh(geo, material(cls))); const sail = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.3, 4, 1), new THREE.MeshStandardMaterial({ color: 0xd9b98a, side: THREE.DoubleSide, roughness: .95 })); sail.position.set(.2, 1.75, 0); sail.rotation.y = .5; this.boat.add(sail); this.boat.scale.setScalar(2.2); this.g.scene.add(this.boat);
  }
  tick(dt, t) {
    const g = this.g; if ((this.smokeAt -= dt) < 0) { this.smokeAt = .42; for (const b of g.built.values()) if (b.smoke) this.puff('smoke', ...b.smoke); }
    let n = 0; this.p = this.p.filter(p => (p.t = (p.t || 0) + dt) < p.l); for (const p of this.p) { if (p.gr) p.vy -= p.gr * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const k = p.t / p.l; this.aP.array.set([p.x, p.y, p.z, p.s + p.g * p.t], n * 4); this.aC.array.set([...p.c, p.a * Math.min(1, k * 6) * (1 - k)], n * 4); this.aK.array.set([p.k, p.r], n * 2); n++; } this.geo.instanceCount = n; this.aP.needsUpdate = this.aC.needsUpdate = this.aK.needsUpdate = true;
    const s = g.sky, u = this.airU, c = g.walking ? g.walking.pos : g.view, wint = s.mix[3], rain = s.rain; let want = 0, kind = this.kind || 0, col = [.8, .9, 1], col2 = col; // 지금 날릴 것
    if (rain > .08) { kind = wint > .5 ? 1 : 0; want = rain; if (kind) col = col2 = [1, 1, 1]; } else if (s.mix[0] > .6 && this.trees('cherry', 'plum')) { kind = 2; want = .055 * Math.min(3, this.trees('cherry', 'plum')); col = [.95, .62, .66]; col2 = [.98, .84, .84]; } else if (s.mix[2] > .6 && this.trees('maple', 'ginkgo', 'zelkova', 'cherry')) { kind = 3; want = .045 * Math.min(3, this.trees('maple', 'ginkgo', 'zelkova', 'cherry')); col = [.70, .12, .05]; col2 = [.86, .56, .08]; } else if (wint > .6) { kind = 1; want = .22; col = col2 = [1, 1, 1]; }
    this.amt = damp(this.amt || 0, kind === this.kind ? want : 0, 2, dt); if (kind !== this.kind && this.amt < .02) this.kind = kind; if (this.kind === kind) { u.uCol.value.setRGB(...col); u.uCol2.value.setRGB(...col2); } u.uKind.value = this.kind || 0; u.uC.value.set(c.x, 6 + (g.walking ? c.y : 0), c.z); this.airGeo.instanceCount = Math.floor(this.airN * Math.min(1, this.amt)); this.airMesh.visible = this.airGeo.instanceCount > 0;
    this.flyU.uK.value = s.night * Math.max(s.mix[1], s.mix[0] * .5) * (1 - rain); this.flies.visible = this.flyU.uK.value > .02;
    for (const q of this.gulls) { const a = t * q.w + q.ph, f = Math.sin(t * 1.1 + q.ph * 3) > .1; q.group.position.set(q.cx + Math.cos(a) * q.r, q.h + Math.sin(t * .5 + q.ph) * 1.2, q.cz + Math.sin(a) * q.r); q.group.rotation.set(0, -a, -.25, 'YXZ'); const w = f ? Math.sin(t * 9 + q.ph) * .55 : .12; q.L.wing_l.rotation.z = -w; q.L.wing_r.rotation.z = w; q.group.visible = s.night < .7 && rain < .5; }
    const ba = t * .008 + 2.2; this.boat.position.set(Math.cos(ba) * 95, Math.sin(t * .9) * .10 - .15, Math.sin(ba) * 80 - 20); this.boat.rotation.set(Math.sin(t * .8) * .03, -ba - Math.PI / 2, 0);
  }
  trees(...ks) { if ((this.tc ||= {}).at !== Math.floor(this.g.time)) { this.tc = { at: Math.floor(this.g.time) }; for (const o of this.g.objs.values()) if (o.t === 'plant') this.tc[o.k] = (this.tc[o.k] || 0) + 1; } return ks.reduce((a, k) => a + (this.tc[k] || 0), 0); }
}

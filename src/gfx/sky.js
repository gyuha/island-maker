// 하늘과 시간대·계절·날씨
import * as THREE from 'three';
import { G, GLSL_COMMON } from './uniforms.js';
import { clamp, lerp, smooth, damp } from '../util.js';

// [시각, 해 색, 하늘빛(주변광), 천정, 지평선, 해 주변]
const KEYS = [
  [0, [.30, .42, .82], [.20, .27, .50], [.012, .022, .080], [.050, .080, .200], [.10, .14, .30]],
  [5, [.36, .38, .66], [.23, .27, .47], [.035, .055, .180], [.24, .20, .36], [.45, .28, .34]],
  [6.4, [3.0, 1.55, .90], [.52, .50, .64], [.14, .24, .48], [.98, .68, .54], [1.4, .78, .46]],
  [9, [4.3, 3.35, 2.30], [.66, .74, .92], [.11, .29, .60], [.70, .80, .88], [1.0, .82, .58]],
  [13, [4.7, 4.0, 3.05], [.68, .78, .96], [.085, .26, .60], [.60, .76, .90], [.85, .78, .62]],
  [16, [5.1, 3.70, 2.25], [.64, .72, .92], [.080, .24, .58], [.74, .80, .84], [1.15, .88, .58]],
  [17.6, [5.0, 2.65, 1.20], [.58, .58, .78], [.10, .21, .50], [1.00, .74, .54], [1.7, .92, .46]],
  [18.9, [2.7, 1.10, .62], [.44, .40, .62], [.12, .14, .36], [.92, .50, .42], [1.6, .64, .34]],
  [20, [.46, .42, .72], [.26, .28, .52], [.040, .060, .210], [.30, .22, .42], [.5, .26, .32]],
  [21.5, [.32, .44, .84], [.21, .28, .52], [.014, .026, .095], [.062, .092, .225], [.12, .16, .34]],
  [24, [.30, .42, .82], [.20, .27, .50], [.012, .022, .080], [.050, .080, .200], [.10, .14, .30]]
];
export const SEASONS = ['봄', '여름', '가을', '겨울'];
const oneHot = i => [0, 1, 2, 3].map(k => +(k === i));

export class Sky {
  constructor(scene) {
    this.hour = 15.4; this.target = null; this.flow = false; this.season = 0; this.mix = oneHot(0); this.from = oneHot(0); this.wave = 1; this.weather = 'clear'; this.rain = 0; this.night = 0;
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.sun.castShadow = true; const s = this.sun.shadow; s.mapSize.set(4096, 4096); s.bias = -.0004; s.normalBias = .035; s.radius = 2.4; Object.assign(s.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 190 });
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(this.sun, this.sun.target, this.hemi);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: { ...G },
      vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: `varying vec3 vD;${GLSL_COMMON}
      float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
      void main(){vec3 d=normalize(vD);vec3 c=skyBase(d);
      if(d.y>.0){vec2 q=vec2(atan(d.z,d.x)*42.,d.y*46.),id=floor(q);float h=h21(id);if(h>.82){float r=length(fract(q)-vec2(h21(id+3.),h21(id+9.))*.7-.15);c+=vec3(.9,.95,1.2)*smoothstep(.10*h,.0,r)*(.6+.4*sin(uTime*(1.+h*3.)+h*90.))*uNight*uNight*smoothstep(.02,.2,d.y);}
      vec3 md=normalize(vec3(-.42,.36,-.62));float m=dot(d,md);c+=vec3(1.6,1.5,1.2)*smoothstep(.9988,.9991,m)*uNight*(.75+.4*texture2D(uNoise,d.xy*5.).r)+vec3(.30,.36,.55)*pow(max(m,0.),60.)*.6*uNight;
      vec2 p=d.xz/(d.y+.16);float n=texture2D(uNoise,p*.045+uTime*.0011).r*.62+texture2D(uNoise,p*.13-uTime*.0016).g*.28+texture2D(uNoise,p*.38).b*.12;float k=smoothstep(.62-uCloud*.26,.88-uCloud*.22,n)*smoothstep(.015,.16,d.y);
      float s2=texture2D(uNoise,(p+uSunDir.xz*.9)*.045+uTime*.0011).r;vec3 lit=mix(uSkyHor*1.05+uSunCol*.10,uSkyHor*.72+uAmb*.10,smoothstep(.35,.8,s2));c=mix(c,lit,k*.86);
      c+=uSkySun*smoothstep(.9993,.9997,dot(d,uSunDir))*6.*(1.-uNight);}
      gl_FragColor=vec4(c,1.);}`
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat); this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    this.apply(0, new THREE.Vector3());
  }
  setSeason(i, x = 0, z = 0, instant = false) {
    if (i === this.season && !instant) return; this.from = this.mix.slice(); this.season = i; const to = oneHot(i);
    G.uSeasonB.value.set(...to); G.uWave.value.set(x, z, instant ? 999 : -4); this.wave = instant ? 1 : 0;
    if (instant) { this.mix = to; G.uSeasonA.value.set(...to); } else G.uSeasonA.value.set(...this.from);
  }
  setHour(h) { this.target = ((h % 24) + 24) % 24; }
  update(dt, focus) {
    if (this.flow) this.hour = (this.hour + dt * .06) % 24;
    else if (this.target !== null) { let d = this.target - this.hour; if (d > 12) d -= 24; if (d < -12) d += 24; if (Math.abs(d) < .02) { this.hour = this.target; this.target = null; } else this.hour = (this.hour + clamp(d * 2.2, -6, 6) * dt + 24) % 24; }
    if (this.wave < 1) {
      this.wave = Math.min(1, this.wave + dt / 4.2); G.uWave.value.z = lerp(-4, 130, this.wave ** 1.7); const k = smooth(.05, .55, this.wave); this.mix = oneHot(this.season).map((v, i) => lerp(this.from[i], v, k));
      if (this.wave >= 1) { G.uSeasonA.value.copy(G.uSeasonB.value); G.uWave.value.z = 999; this.mix = oneHot(this.season); }
    }
    this.rain = damp(this.rain, this.weather === 'rain' ? 1 : 0, 1.2, dt); this.apply(dt, focus);
  }
  apply(dt, focus) {
    const h = this.hour; let i = 0; while (h >= KEYS[i + 1][0] && i < KEYS.length - 2) i++; const a = KEYS[i], b = KEYS[i + 1], t = smooth(0, 1, (h - a[0]) / (b[0] - a[0])), mix = k => a[k].map((v, c) => lerp(v, b[k][c], t));
    const night = this.night = h > 12 ? smooth(18.6, 20.6, h) : 1 - smooth(4.8, 6.6, h), wet = this.rain, wint = this.mix[3], sun = mix(1), amb = mix(2), top = mix(3), hor = mix(4), sg = mix(5), grey = (c, k) => { const l = c[0] * .3 + c[1] * .55 + c[2] * .15; return c.map(v => lerp(v, l, k)); };
    const w = .72 * wet, set = (u, c) => u.value.setRGB(c[0], c[1], c[2]);
    set(G.uSunCol, grey(sun, w * .6).map(v => v * (1 - w * .82))); set(G.uAmb, grey(amb, w * .5).map(v => v * (1 - w * .1))); set(G.uSkyTop, grey(top, w).map((v, c) => lerp(v, hor[c] * .55, w))); set(G.uSkyHor, grey(hor, w).map(v => v * (1 - w * .28))); set(G.uSkySun, sg.map(v => v * (1 - w)));
    // 낮에는 해, 밤에는 달이 빛을 준다. 길이 넘어가는 동안 방향이 튀지 않도록 고도만 접는다
    const day = clamp((h - 5.4) / 13.8), az = lerp(-2.05, .72, day), el = Math.sin(clamp(day, .07, .93) * Math.PI) * .92 + .10;
    const sd = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), -Math.sin(az) * Math.cos(el)).normalize(), md = new THREE.Vector3(-.42, .62, -.52).normalize(); G.uSunDir.value.copy(sd.lerp(md, night).normalize());
    G.uNight.value = night; G.uRain.value = wet * (1 - wint); G.uCloud.value = lerp(.42, 1.15, wet); G.uWind.value = 1 + wet * 1.1; G.uFogDen.value = lerp(.0052, .0092, wet);
    this.sun.color.copy(G.uSunCol.value); this.sun.intensity = .92; this.hemi.color.copy(G.uAmb.value); this.hemi.groundColor.setRGB(amb[0] * .50, amb[1] * .47, amb[2] * .38); this.hemi.intensity = 1.65;
    // 그림자 상자는 보는 곳을 따라가되 텍셀 단위로만 움직여 떨림을 막는다
    const q = 52 / 4096 * 8, tx = Math.round(focus.x / q) * q, tz = Math.round(focus.z / q) * q; this.sun.target.position.set(tx, 0, tz); this.sun.position.copy(G.uSunDir.value).multiplyScalar(90).add(this.sun.target.position);
  }
}

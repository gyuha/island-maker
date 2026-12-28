// 땅·물·풀의 화면
import * as THREE from 'three';
import { G, GLSL_COMMON, GLSL_LAMPS } from '../gfx/uniforms.js';
import { patch } from '../gfx/materials.js';
import { Assets } from '../assets.js';
import { CELL, DRY, HALF, N } from './field.js';
import { clamp, fbm, makeRng, noise2, smooth } from '../util.js';

export const MASK = 768; // 길·집터를 그리는 덮개 해상도
const TINT = /* glsl */`
vec3 grassTint(vec4 s,vec2 p){float n=texture2D(uNoise,p*.022).r;vec3 a=mix(vec3(.082,.150,.026),vec3(.150,.205,.040),n),b=mix(vec3(.048,.130,.020),vec3(.092,.178,.030),n),c=mix(vec3(.200,.140,.038),vec3(.290,.180,.048),n),d=vec3(.80,.85,.93);return a*s.x+b*s.y+c*s.z+d*s.w;}`;

function halfTex(ch) { const d = new Uint16Array(N * N * ch), t = new THREE.DataTexture(d, N, N, ch === 1 ? THREE.RedFormat : ch === 2 ? THREE.RGFormat : THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }

export class Ground {
  constructor(scene, field) {
    this.f = field; this.scene = scene; G.uHeight.value = halfTex(2); G.uShore.value = halfTex(1);
    const bio = this.bio = new THREE.DataTexture(new Uint8Array(N * N * 4), N, N); bio.magFilter = bio.minFilter = THREE.LinearFilter; G.uBio.value = bio;
    const cv = this.maskCanvas = document.createElement('canvas'); cv.width = cv.height = MASK; this.mctx = cv.getContext('2d', { willReadFrequently: true }); const mt = this.mask = new THREE.CanvasTexture(cv); mt.flipY = false; mt.colorSpace = THREE.NoColorSpace; mt.generateMipmaps = false; mt.minFilter = THREE.LinearFilter; mt.premultiplyAlpha = false; G.uMask.value = mt;
    this.pushers = { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -99, 0, 0)) }; this.brush = { value: new THREE.Vector4(0, 0, 0, 0) };
    this.buildLand(); this.buildSea(); this.buildInland(); this.buildGrass();
  }
  buildLand() {
    const g = this.landGeo = new THREE.BufferGeometry(), pos = new Float32Array(N * N * 3), idx = new Uint32Array((N - 1) * (N - 1) * 6); let q = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) pos.set([i * CELL - HALF, 0, j * CELL - HALF], (j * N + i) * 3);
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i, b = a + 1, c = a + N, d = c + 1; idx.set((i + j) % 2 ? [a, c, b, b, c, d] : [a, c, d, a, d, b], q); q += 6; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * N * 3), 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const t = n => ({ value: Assets.tex(n) }), mv = n => new THREE.Vector3(...Assets.mean(n)), m = this.landMat = new THREE.MeshStandardMaterial({ roughness: .95 }); m.name = 'land';
    patch(m, {
      key: 'land', snow: false, uniforms: { tGrass: t('grass'), tSand: t('sand'), tSoil: t('soil'), tPave: t('paving'), tCliff: t('cliff'), tCliffN: t('cliff_n'), tSoilN: t('soil_n'), uBrush: this.brush },
      fHead: `uniform sampler2D tGrass,tSand,tSoil,tPave,tCliff,tCliffN,tSoilN,uMask,uBio,uShore,uHeight;uniform vec4 uBrush;float gRock;vec3 gTN;${TINT}
      const vec3 mG=vec3(${mv('grass').toArray()}),mS=vec3(${mv('sand').toArray()}),mO=vec3(${mv('soil').toArray()}),mP=vec3(${mv('paving').toArray()}),mC=vec3(${mv('cliff').toArray()});`,
      map: `{vec2 p=vWp.xz,fu=p/${(HALF * 2).toFixed(1)}+.5,gu=(p+${HALF.toFixed(1)})/${CELL.toFixed(2)}/${N}.+.5/${N}.;vec3 n=normalize(vWn);vec4 s=seasonAt(p);vec4 mk=texture2D(uMask,fu);vec4 bi=texture2D(uBio,gu);float nz=texture2D(uNoise,p*.09).r,nf=texture2D(uNoise,p*.6).g;
      vec3 g1=texture2D(tGrass,p*.27).rgb/mG,g2=texture2D(tGrass,p.yx*.083+.37).rgb/mG;vec3 grass=grassTint(s,p)*mix(vec3(1.),g1*mix(vec3(1.),g2,.5),.62*(1.-s.w*.85));
      vec3 sand=vec3(.52,.415,.29)*mix(vec3(1.),texture2D(tSand,p*.30).rgb/mS,.8);float wet=smoothstep(.34,.02,vWp.y+(nz-.5)*.16);sand*=mix(1.,.62,wet*step(-.8,vWp.y));sand=mix(sand,vec3(.36,.44,.38),smoothstep(-.4,-3.5,vWp.y)*.7);
      vec3 w3=pow(abs(n),vec3(4.));w3/=w3.x+w3.y+w3.z;vec3 cl=(texture2D(tCliff,vWp.zy*.22).rgb*w3.x+texture2D(tCliff,p*.22).rgb*w3.y+texture2D(tCliff,vWp.xy*.22).rgb*w3.z)/mC;vec3 rock=vec3(.27,.245,.215)*mix(vec3(1.),cl,.9);rock*=mix(.72,1.,smoothstep(-.1,.7,vWp.y));
      float slope=1.-n.y;gRock=smoothstep(.20,.36,slope+(nf-.5)*.12+bi.g*.10);gRock=max(gRock,bi.g*smoothstep(.25,.6,bi.g+(nz-.5)*.7)*smoothstep(.05,.16,slope));
      float sd=smoothstep(.38,.62,bi.r+(nz-.5)*.45);sd=max(sd,smoothstep(.36,.16,vWp.y+(nz-.5)*.22));vec3 c=mix(grass,sand,sd);c=mix(c,rock,gRock);
      vec3 soil=vec3(.29,.200,.125)*mix(vec3(1.),texture2D(tSoil,p*.34).rgb/mO,.85),pave=vec3(.40,.37,.32)*mix(vec3(1.),texture2D(tPave,p*.36).rgb/mP,.95);
      float e=(texture2D(uNoise,p*.8).g-.5)*.5;float kS=smoothstep(.34,.62,mk.r+e),kP=smoothstep(.38,.58,mk.g+e*.8),kB=smoothstep(.3,.7,mk.b+e);
      c=mix(c,mix(soil,vec3(.60,.48,.33)*texture2D(tSand,p*.3).rgb/mS,sd),kS*(1.-gRock*.6));c=mix(c,pave,kP*(1.-gRock*.6));c=mix(c,mix(soil*.9,sand,sd),kB*.75);
      float sn=s.w*smoothstep(.55,.80,n.y+(nf-.5)*.22)*smoothstep(.10,.55,vWp.y+(nz-.5)*.2)*(1.-kP*.55*smoothstep(.45,.6,nf))*(1.-kS*.35);c=mix(c,vec3(.80,.855,.95)*(.94+.08*nf),sn);gRock*=1.-sn;
      float ca=0.;if(vWp.y<0.){vec2 q=p*.16+vec2(uTime*.012,-uTime*.009);float a=texture2D(uNoise,q).r,b=texture2D(uNoise,q*1.3-vec2(uTime*.02,.3)).g;ca=smoothstep(.12,.0,abs(a-b))*smoothstep(0.,-.35,vWp.y)*smoothstep(-3.2,-.6,vWp.y);}c*=1.+ca*1.1*(1.-uNight);
      gTN=((texture2D(tCliffN,vWp.zy*.22).xyz*2.-1.).zyx*w3.x+(texture2D(tCliffN,p*.22).xyz*2.-1.).xzy*w3.y+(texture2D(tCliffN,vWp.xy*.22).xyz*2.-1.)*w3.z)*gRock*1.1+(texture2D(tSoilN,p*.34).xyz*2.-1.).xzy*max(kS,kP)*.5;gTN-=n*dot(gTN,n);
      diffuseColor.rgb=c;if(uBrush.w>0.){float bd=length(p-uBrush.xy)-uBrush.z;float a=atan(p.y-uBrush.y,p.x-uBrush.x);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.97,.88),smoothstep(.10,.03,abs(bd))*step(.35,fract(a*uBrush.z*1.1+uTime*.3))*uBrush.w);}}`,
      fMid: 'normal=normalize(normal+(viewMatrix*vec4(gTN,0.)).xyz);'
    });
    this.land = new THREE.Mesh(g, m); this.land.receiveShadow = this.land.castShadow = true; this.land.frustumCulled = false; this.scene.add(this.land);
  }
  buildSea() {
    const g = new THREE.PlaneGeometry(1, 1, 220, 220); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = v => Math.sign(v) * (Math.abs(v) * 90 + Math.max(0, Math.abs(v) - .38) ** 2 * 46000); p.setXYZ(i, f(p.getX(i)), 0, f(p.getZ(i))); }
    const m = this.seaMat = new THREE.ShaderMaterial({
      transparent: true, uniforms: { ...G },
      vertexShader: `varying vec3 vWp;uniform float uTime,uWind;uniform sampler2D uShore;void main(){vec3 q=position;vec2 uv=(q.xz+${HALF.toFixed(1)})/${(CELL * N).toFixed(2)};float s=(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.)?12.:texture2D(uShore,uv).r;float a=smoothstep(.2,7.,s)*uWind;
        q.y+=(sin(q.x*.32+uTime*.9)*.055+sin(q.z*.41-uTime*.75+q.x*.13)*.05+sin((q.x+q.z)*.9+uTime*1.5)*.018)*a+sin(uTime*.55)*.02;vWp=q;gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);}`,
      fragmentShader: `varying vec3 vWp;uniform sampler2D uHeight,uShore;${GLSL_COMMON}${GLSL_LAMPS}
        vec2 wv(vec2 p,float s,vec2 d){vec2 q=p*s+d*uTime;float e=.012;float a=texture2D(uNoise,q).r;return vec2(texture2D(uNoise,q+vec2(e,0.)).r-a,texture2D(uNoise,q+vec2(0.,e)).r-a)/e;}
        void main(){vec2 p=vWp.xz,uv=(p+${HALF.toFixed(1)})/${(CELL * N).toFixed(2)};bool inb=uv.x>0.&&uv.y>0.&&uv.x<1.&&uv.y<1.;float hy=inb?texture2D(uHeight,uv).r:-6.5,sh=inb?texture2D(uShore,uv).r:12.;float edge=inb?smoothstep(0.,.10,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y))):0.;hy=mix(-6.5,hy,edge);sh=mix(12.,sh,edge);
        float dep=max(vWp.y-hy,0.);vec3 V=cameraPosition-vWp;float dist=length(V);V/=dist;float far=smoothstep(30.,170.,dist);
        vec2 g=wv(p,.055,vec2(.010,.006))*.019*(1.-far*.5)+wv(p,.16,vec2(-.016,.012))*.013*(1.-far*.6)+wv(p,.52,vec2(.03,.025))*.012*(1.-far);g*=.8+.7*uRain;vec3 N=normalize(vec3(-g.x,.32+far*.25,-g.y));
        float sw=texture2D(uNoise,p*.012+uTime*.001).r;vec3 shal=vec3(.085,.400,.360),mid=vec3(.018,.195,.225),deep=vec3(.010,.070,.120);vec3 c=mix(shal,mid,smoothstep(.25,2.4,dep+(sw-.5)*1.2));c=mix(c,deep,smoothstep(2.2,6.2,dep+(sw-.5)*2.6));
        c*=(uAmb*1.05+uSunCol*.26*max(uSunDir.y,.15));c+=shal*uSunCol*.035*pow(max(dot(V,-normalize(uSunDir+N*.6)),0.),3.);
        float F=.025+.72*pow(clamp(1.-dot(N,V),0.,1.),4.6);vec3 R=reflect(-V,N);R.y=abs(R.y);c=mix(c,skyBase(R),clamp(F,0.,.82));
        vec3 H=normalize(V+uSunDir);float sp=pow(max(dot(N,H),0.),420.)*2.2+pow(max(dot(N,H),0.),70.)*.10;c+=uSunCol*sp*(1.-uRain)*(1.-uNight*.65);
        float n1=texture2D(uNoise,p*.10+uTime*.006).g,n2=texture2D(uNoise,p*.34-uTime*.011).r;float ph=sh*.62-uTime*.34+n1*2.4;float band=pow(max(.5+.5*sin(ph*3.14159),0.),9.);float reach=smoothstep(4.6,.3,sh)*step(.0,dep);
        float fo=smoothstep(.46,.60,band*reach*.95+n2*.34);fo=max(fo,smoothstep(.17+.10*sin(uTime*.55+n1*7.),.02,dep)*smoothstep(.30,.55,n2+.12));fo*=smoothstep(.36,.52,n2+.16*reach+.10);fo=clamp(fo,0.,1.)*smoothstep(7.,1.,sh);
        fo=max(fo,smoothstep(.84,.92,n1*.55+n2*.55)*.22*smoothstep(3.,9.,sh)*(1.-far));vec3 foam=vec3(.86,.93,.95)*(uAmb*.95+uSunCol*.24*max(uSunDir.y,.2));c+=lampLight(vWp,N)*.35;
        float al=1.-exp(-dep*1.15);al=max(al*.97,F*.9);al=mix(al,1.,smoothstep(3.,6.,dep));c=mix(c,foam,fo*.92);al=max(al,fo*.92);if(dep<=.0)al=0.;
        float ice=seasonAt(p).w;c=mix(c,c*vec3(.86,.96,1.12)+.015,ice);gl_FragColor=vec4(fogged(c,vWp),al);}`
    });
    this.sea = new THREE.Mesh(g, m); this.sea.frustumCulled = false; this.sea.renderOrder = 5; this.scene.add(this.sea);
  }
  buildInland() {
    const m = new THREE.ShaderMaterial({
      transparent: true, uniforms: { ...G }, vertexShader: 'attribute vec2 flow;varying vec2 vF;varying vec3 vWp,vN;void main(){vF=flow;vWp=position;vN=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 vF;varying vec3 vWp,vN;uniform sampler2D uHeight;${GLSL_COMMON}${GLSL_LAMPS}
        void main(){vec2 p=vWp.xz,uv=(p+${HALF.toFixed(1)})/${(CELL * N).toFixed(2)};float dep=vWp.y-texture2D(uHeight,uv+.5/${N}.-.5/${N}.).r;if(dep<.0)discard;vec2 f=vF;float sp=length(f);float t=uTime*.45,a=fract(t),b=fract(t+.5),k=abs(a*2.-1.);
        #define S(s) mix(texture2D(uNoise,p*s-f*a*s*1.6).rg,texture2D(uNoise,p*s+.37-f*b*s*1.6).rg,k)
        vec2 n=S(.55),n2=S(1.7);vec2 e=(n-.5)*.34+(n2-.5)*.22;e*=.35+min(sp,1.4)*.55;vec3 N=normalize(vec3(e.x,1.,e.y)+vN*vec3(1.,0.,1.)*.6);vec3 V=normalize(cameraPosition-vWp);
        vec3 c=mix(vec3(.10,.36,.33),vec3(.025,.17,.21),smoothstep(.1,.8,dep))*(uAmb+uSunCol*.22);float F=.03+.70*pow(clamp(1.-dot(N,V),0.,1.),4.);vec3 R=reflect(-V,N);R.y=abs(R.y);c=mix(c,skyBase(R),F);c+=uSunCol*pow(max(dot(N,normalize(V+uSunDir)),0.),300.)*1.6*(1.-uRain);
        float steep=smoothstep(.985,.86,normalize(vN).y);float fo=smoothstep(.55,.72,n2.x*.6+n.y*.35+steep*.55+smoothstep(.10,.02,dep)*.14)*(.18+.82*max(steep,smoothstep(.9,1.8,sp)));c=mix(c,vec3(.88,.94,.96)*(uAmb+uSunCol*.2),clamp(fo,0.,1.)*.9);
        float ice=seasonAt(p).w;float ck=smoothstep(.03,.0,abs(texture2D(uNoise,p*.21).r-.5));c=mix(c,(vec3(.62,.76,.86)+ck*.2)*(uAmb*.85+uSunCol*.2),ice*(1.-steep)*.82);c+=lampLight(vWp,N)*.3;
        float al=max(clamp(1.-exp(-dep*4.6),0.,.94),max(fo*.9,F*.8))*smoothstep(0.,.05,dep);gl_FragColor=vec4(fogged(c,vWp),mix(al,.94,ice*.8*smoothstep(0.,.05,dep)));}`
    });
    this.inland = new THREE.Mesh(new THREE.BufferGeometry(), m); this.inland.frustumCulled = false; this.inland.renderOrder = 6; this.scene.add(this.inland);
  }
  buildGrass() {
    const pos = [], bend = [], R = makeRng(77); for (let b = 0; b < 6; b++) { const a = R() * 6.28, r = R() * .11, x = Math.cos(a) * r, z = Math.sin(a) * r, h = R.range(.14, .29), wd = R.range(.011, .019), d = R() * 6.28, dx = Math.cos(d), dz = Math.sin(d), lx = R.range(-.09, .09), lz = R.range(-.09, .09), at = (t, s) => { pos.push(x + dx * wd * s * (1 - t * .9) + lx * t * t, h * t, z + dz * wd * s * (1 - t * .9) + lz * t * t); bend.push(t); }; for (const [t0, t1] of [[0, .5], [.5, 1]]) { at(t0, -1); at(t0, 1); at(t1, 1); if (t1 < 1) { at(t0, -1); at(t1, 1); at(t1, -1); } } }
    const g = this.grassGeo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => +(i % 3 === 1)), 3)); g.setAttribute('bend', new THREE.Float32BufferAttribute(bend, 1));
    this.MAXG = 70000; g.setAttribute('inst', new THREE.InstancedBufferAttribute(new Float32Array(this.MAXG * 4), 4)); g.instanceCount = 0;
    const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .9 }); m.name = 'blade';
    patch(m, {
      key: 'blade', snow: false, uniforms: { uPush: this.pushers },
      vHead: 'attribute vec4 inst;attribute float bend;varying float vB,vH;uniform sampler2D uMask;uniform sampler2D uNoise;uniform vec4 uPush[4];uniform vec4 uSeasonB;',
      vBegin: `vB=bend;vH=fract(inst.w*7.31);{float sc=fract(inst.w)*.6+.62;float a=inst.w*13.7;mat2 r=mat2(cos(a),-sin(a),sin(a),cos(a));vec4 mk=texture2D(uMask,inst.xz/${(HALF * 2).toFixed(1)}+.5);sc*=1.-smoothstep(.12,.42,max(max(mk.r,mk.g),mk.b));sc*=mix(1.,.42,uSeasonB.w);
        transformed.xz=r*transformed.xz;transformed*=sc;float w=texture2D(uNoise,inst.xz*.03+uTime*.045*vec2(1.,.4)).r-.42;transformed.xz+=vec2(1.,.45)*w*bend*bend*.34*uWind*sc;
        for(int i=0;i<4;i++){vec2 d=inst.xz-uPush[i].xy;float k=1.-smoothstep(0.,uPush[i].z,length(d));transformed.xz+=normalize(d+.001)*k*bend*.22;transformed.y*=1.-k*.65;}transformed+=vec3(inst.x,inst.y-.015,inst.z);}`,
      fHead: `varying float vB,vH;${TINT}`, fMid: 'normal=normalize((viewMatrix*vec4(vWn,0.)).xyz);', map: 'diffuseColor.rgb=grassTint(seasonAt(vWp.xz),vWp.xz)*mix(.55,1.55,vB)*(.82+.36*vH);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.35,1.12,.55),step(.86,vH)*.5);',
      fEnd: 'totalEmissiveRadiance+=diffuseColor.rgb*uSunCol*.055*vB*pow(max(dot(normalize(vWp-cameraPosition),uSunDir),0.),2.);'
    });
    this.grass = new THREE.Mesh(g, m); this.grass.frustumCulled = false; this.grass.receiveShadow = true; this.scene.add(this.grass);
  }

  /** 높이장이 바뀐 뒤 화면을 맞춘다. fast=true면 풀은 나중에 */
  sync(fast = false) {
    const { h, w, fx, fz, sand, rock, shore, sea } = this.f, P = this.landGeo.attributes.position, Q = this.landGeo.attributes.normal, p = P.array, q = Q.array, hf = THREE.DataUtils.toHalfFloat, H = G.uHeight.value, S = G.uShore.value, B = this.bio.image.data;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x0 = h[i ? k - 1 : k], x1 = h[i < N - 1 ? k + 1 : k], z0 = h[j ? k - N : k], z1 = h[j < N - 1 ? k + N : k], nx = (x0 - x1) / (2 * CELL), nz = (z0 - z1) / (2 * CELL), l = Math.sqrt(nx * nx + nz * nz + 1);
      p[k * 3 + 1] = h[k]; q[k * 3] = nx / l; q[k * 3 + 1] = 1 / l; q[k * 3 + 2] = nz / l; H.image.data[k * 2] = hf(h[k]); H.image.data[k * 2 + 1] = hf(w[k]); S.image.data[k] = hf(shore[k]); B[k * 4] = clamp(sand[k]) * 255; B[k * 4 + 1] = clamp(rock[k]) * 255;
    }
    P.needsUpdate = Q.needsUpdate = H.needsUpdate = S.needsUpdate = this.bio.needsUpdate = true;
    const pos = [], nor = [], fl = [], idx = [], id = new Map(), wy = k => { if (w[k] > DRY + 1) return w[k]; let m = DRY; for (const n of [k - 1, k + 1, k - N, k + N]) m = Math.max(m, w[n]); return m > DRY + 1 ? m : h[k]; };
    const vert = k => { if (id.has(k)) return id.get(k); const n = pos.length / 3, i = k % N, j = (k - i) / N, y = wy(k), nx = (wy(k - 1) - wy(k + 1)) / (2 * CELL), nz = (wy(k - N) - wy(k + N)) / (2 * CELL), l = Math.hypot(nx, nz, 1); pos.push(i * CELL - HALF, y, j * CELL - HALF); nor.push(nx / l, 1 / l, nz / l); fl.push(fx[k], fz[k]); id.set(k, n); return n; };
    for (let j = 2; j < N - 3; j++) for (let i = 2; i < N - 3; i++) { const a = j * N + i, c = [a, a + 1, a + N, a + N + 1]; if (!c.some(k => w[k] > DRY + 1 && w[k] > h[k]) || c.every(k => sea[k])) continue; const [v0, v1, v2, v3] = c.map(vert); idx.push(v0, v2, v1, v1, v2, v3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('flow', new THREE.Float32BufferAttribute(fl, 2)); g.setIndex(idx); this.inland.geometry.dispose(); this.inland.geometry = g; this.inland.visible = idx.length > 0;
    if (!fast) this.seedGrass();
  }
  seedGrass() {
    const A = this.grassGeo.attributes.inst, a = A.array, f = this.f, area = Math.max(1, f.landArea()), dens = Math.min(46, this.MAXG / area * .93), step = 1 / Math.sqrt(dens); let n = 0; const R = makeRng(5);
    for (let z = -HALF + 2; z < HALF - 2; z += step) for (let x = -HALF + 2; x < HALF - 2; x += step) {
      const r1 = R(), r2 = R(), px = x + (r1 - .5) * step * 1.6, pz = z + (r2 - .5) * step * 1.6; if (n >= this.MAXG) break; const y = f.H(px, pz); if (y < .3) continue;
      const nz = noise2(px * .9, pz * .9), sd = f.sample(f.sand, px, pz) + (nz - .5) * .5; if (sd > .42 || f.sample(f.rock, px, pz) + nz * .3 > .62) continue; if (f.slope(px, pz) > .62) continue; const w = f.waterY(px, pz); if (w !== null && w > y - .02) continue; if (fbm(px * .35, pz * .35, 2) < .24 + R() * .14) continue;
      a[n * 4] = px; a[n * 4 + 1] = y; a[n * 4 + 2] = pz; a[n * 4 + 3] = R() * 40; n++;
    }
    this.grassGeo.instanceCount = n; A.needsUpdate = true;
  }
}

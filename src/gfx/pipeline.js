// 렌더러와 후처리: HDR → 앰비언트 오클루전 → 블룸 → 틸트시프트 흐림 → 색 보정
import * as THREE from 'three';
import { G, GLSL_SANE } from './uniforms.js';

const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false });
const U = v => ({ value: v });

export const FILTERS = ['자연', '수채화', '수묵화', '옛 필름', '달밤'];

export class Pipeline {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera();
    this.dof = .62; this.filter = 0; this.focus = 30; this.scale = 1;
    const tex = U(null), px = U(new THREE.Vector2()), depth = U(null), proj = U(new THREE.Matrix4()), inv = U(new THREE.Matrix4()), nf = U(new THREE.Vector2(.3, 700));
    const DEPTH = 'uniform sampler2D tDepth;uniform vec2 uNF;float linZ(vec2 u){float z=texture2D(tDepth,u).r*2.-1.;return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));}';
    this.m = {
      ao: pass(`varying vec2 vUv;uniform mat4 uProj,uInv;uniform vec2 uPx;${DEPTH}
        vec3 pos(vec2 u){vec2 q=vec2(textureSize(tDepth,0));u=(floor(u*q)+.5)/q;float z=linZ(u);vec4 p=uInv*vec4(u*2.-1.,1.,1.);vec3 d=p.xyz/p.w;return d*(z/-d.z);}
        void main(){vec3 p=pos(vUv);if(-p.z>220.){gl_FragColor=vec4(1.);return;}
        vec3 a=pos(vUv+vec2(uPx.x,0.))-p,b=p-pos(vUv-vec2(uPx.x,0.)),c=pos(vUv+vec2(0.,uPx.y))-p,e=p-pos(vUv-vec2(0.,uPx.y));
        vec3 n=cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e);n/=max(length(n),1e-12);
        float rnd=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),o=0.,R=clamp(-p.z*.035,.28,1.1);
        for(int i=0;i<14;i++){float fi=(float(i)+rnd)/14.,an=float(i)*2.399+rnd*6.283;vec2 u=vUv+vec2(cos(an)*uProj[0][0],sin(an)*uProj[1][1])*R*fi/-p.z*.5;
        vec3 v=pos(u)-p;float l=length(v);o+=max(dot(n,v/max(l,1e-4))-.10,0.)*smoothstep(R*1.6,R*.2,l);}
        gl_FragColor=vec4(vec3(clamp(1.-o/14.*2.6,0.,1.)),1.);}`, { tDepth: depth, uProj: proj, uInv: inv, uPx: px, uNF: nf }),
      aoBlur: pass(`varying vec2 vUv;uniform sampler2D tMap;uniform vec2 uPx;${DEPTH}
        void main(){float z=linZ(vUv),s=0.,w=0.;for(int x=-2;x<=2;x++)for(int y=-2;y<=2;y++){vec2 u=vUv+vec2(x,y)*uPx;float k=exp(-abs(linZ(u)-z)*3./max(z*.05,.2));s+=texture2D(tMap,u).r*k;w+=k;}gl_FragColor=vec4(vec3(s/w),1.);}`, { tMap: tex, tDepth: depth, uPx: px, uNF: nf }),
      down: pass(`varying vec2 vUv;uniform sampler2D tMap;uniform vec2 uPx;uniform float uFirst;${GLSL_SANE}
        vec3 g(vec2 o){vec3 c=texture2D(tMap,vUv+o*uPx).rgb;if(uFirst>.5){c=sane(c);float l=max(c.r,max(c.g,c.b));c*=min(1.,8./max(l,1e-3));c*=smoothstep(.75,1.8,l);}return c;}
        void main(){vec3 c=g(vec2(0.))*.25;c+=(g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.,1.)))*.125;c+=(g(vec2(-2.,0.))+g(vec2(2.,0.))+g(vec2(0.,-2.))+g(vec2(0.,2.)))*.0625;gl_FragColor=vec4(c,1.);}`, { tMap: tex, uPx: px, uFirst: U(0) }),
      up: pass(`varying vec2 vUv;uniform sampler2D tMap,tLow;uniform vec2 uPx;
        void main(){vec3 s=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){float w=(x==0?2.:1.)*(y==0?2.:1.);s+=texture2D(tLow,vUv+vec2(x,y)*uPx).rgb*w;}gl_FragColor=vec4(texture2D(tMap,vUv).rgb+s/16.*.85,1.);}`, { tMap: tex, tLow: U(null), uPx: px }),
      dof: pass(`varying vec2 vUv;uniform sampler2D tMap;uniform vec2 uPx;uniform float uFocus,uDof;${DEPTH}${GLSL_SANE}
        float coc(vec2 u){float z=linZ(u),d=(z-uFocus)/max(z,uFocus*.35);float c=smoothstep(.10,.85,abs(d))*(d>0.?.72:1.05);c=max(c,smoothstep(.72,1.15,abs(u.y-.46)*2.)*.6);return clamp(c*uDof,0.,1.);}
        void main(){float c0=coc(vUv),R=c0*uPx.y*17.;vec4 s=vec4(sane(texture2D(tMap,vUv).rgb),1.);float asp=uPx.x/uPx.y,rn=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583))))*.9;
        if(c0>.02)for(int i=1;i<36;i++){float fi=float(i),r=sqrt(fi/36.),a=fi*2.39996+rn;vec2 o=vec2(cos(a)*asp,sin(a))*r*R;vec2 u=vUv+o;float c=coc(u);float w=clamp(c*1.2/max(r*c0,.05),0.,1.);w=max(w,step(linZ(vUv)-.5,linZ(u))*.0);vec3 k=min(sane(texture2D(tMap,u).rgb),vec3(1.6));w*=1.+min(max(k.r,k.g)*.22,.9);s+=vec4(k*w,w);}
        gl_FragColor=vec4(s.rgb/s.a,c0);}`, { tMap: tex, tDepth: depth, uPx: px, uFocus: U(30), uDof: U(.6), uNF: nf }),
      out: pass(`varying vec2 vUv;uniform sampler2D tMap,tBlur,tBloom,tAO,tDepth;uniform vec2 uPx;uniform float uTime,uNight,uFilter;uniform sampler2D uNoise;${GLSL_SANE}
        vec3 tone(vec3 x){x*=.92;vec3 a=x*(x*2.38+.045),b=x*(x*2.30+.62)+.13;return clamp(a/b,0.,1.);}
        vec3 base(vec2 u){vec4 b=texture2D(tBlur,u);vec3 c=sane(texture2D(tMap,u).rgb)*mix(texture2D(tAO,u).r,1.,.12);return mix(c,b.rgb*mix(1.,texture2D(tAO,u).r,.6*(1.-b.a)),smoothstep(.02,.22,b.a));}
        float lum(vec3 c){return dot(c,vec3(.25,.65,.10));}
        void main(){vec2 u=vUv;vec3 c=base(u);
        if(uFilter>.5&&uFilter<2.5){float R=uFilter<1.5?3.5:4.5;vec3 best=c;float bv=1e9;for(int q=0;q<4;q++){vec2 d=vec2(q==0||q==2?-1.:1.,q<2?-1.:1.);vec3 m=vec3(0.),s=vec3(0.);for(int i=0;i<3;i++)for(int j=0;j<3;j++){vec3 k=tone(base(u+d*vec2(i,j)*uPx*R*.5));m+=k;s+=k*k;}m/=9.;s=abs(s/9.-m*m);float v=s.r+s.g+s.b;if(v<bv){bv=v;best=m;}}c=best;}
        else{c+=texture2D(tBloom,u).rgb*(.038+.05*uNight);c=tone(c);}
        float l=lum(c);c=mix(vec3(l),c,1.14);c=mix(c,c*vec3(1.035,1.0,.955)+vec3(.006,.002,0.),.8);c=mix(c,smoothstep(vec3(-.01),vec3(1.0),c),.42);c+=vec3(-.006,.0,.012)*(1.-l);
        if(uFilter>.5&&uFilter<1.5){float p=texture2D(uNoise,u*vec2(5.,3.)).g*.5+texture2D(uNoise,u*vec2(19.,11.)).r*.5;vec3 e=tone(base(u+uPx*1.5))-tone(base(u-uPx*1.5));c=mix(c,vec3(1.,.985,.94),.10+.16*p);c-=clamp(length(e)*.35,0.,.22);c=floor(c*14.+p)/14.*.35+c*.65;}
        else if(uFilter>1.5&&uFilter<2.5){float k=lum(tone(base(u))),e=length(tone(base(u+uPx*vec2(1.5,0.)))-tone(base(u-uPx*vec2(1.5,0.))))+length(tone(base(u+uPx*vec2(0.,1.5)))-tone(base(u-uPx*vec2(0.,1.5))));float p=texture2D(uNoise,u*vec2(4.,2.5)).r,f=texture2D(uNoise,u*vec2(23.,13.)).g;float ink=smoothstep(.02,.92,k+(p-.5)*.18);ink=floor(ink*6.+f*.9)/6.*.5+ink*.5;ink-=smoothstep(.12,.55,e)*.6;vec3 paper=vec3(.955,.925,.855)-f*.035;vec3 red=c.r>c.g*1.55?c:vec3(-1.);c=mix(vec3(.10,.10,.115),paper,clamp(ink,0.,1.));if(red.r>0.)c=mix(c,red,.45);}
        else if(uFilter>2.5&&uFilter<3.5){c=mix(c,vec3(lum(c))*vec3(1.12,.98,.78),.55);c=c*.86+.07;c+=(fract(sin(dot(gl_FragCoord.xy+uTime*7.,vec2(12.98,78.23)))*43758.5)-.5)*.07;}
        else if(uFilter>3.5){c=mix(c,vec3(lum(c))*vec3(.62,.80,1.28),.62);c*=.92;}
        vec2 q=vUv-.5;c*=1.-dot(q,q)*.42;
        c=mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5)-.5)/255.;
        gl_FragColor=vec4(c,1.);}`, { tMap: tex, tBlur: U(null), tBloom: U(null), tAO: U(null), tDepth: depth, uPx: px, uTime: G.uTime, uNight: G.uNight, uFilter: U(0), uNoise: G.uNoise })
    };
    this.u = { tex, px, depth, proj, inv, nf }; this.resize();
  }
  resize(w = innerWidth, h = innerHeight, ratio = Math.min(devicePixelRatio, 1.5) * this.scale) {
    this.r.setPixelRatio(ratio); this.r.setSize(w, h, false); const W = this.W = Math.floor(w * ratio), H = this.H = Math.floor(h * ratio), o = { type: THREE.HalfFloatType, depthBuffer: false };
    for (const t of this.all || []) t.dispose();
    this.main = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 }); this.main.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
    const rt = k => new THREE.WebGLRenderTarget(Math.max(1, W >> k), Math.max(1, H >> k), o);
    this.ao = rt(1); this.ao2 = rt(1); this.blur = rt(1); this.mips = [1, 2, 3, 4, 5, 6].map(rt); this.ups = [1, 2, 3, 4, 5].map(rt); this.all = [this.main, this.ao, this.ao2, this.blur, ...this.mips, ...this.ups];
  }
  draw(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.qs, this.qc); }
  render(scene, cam) {
    const { r, m, u } = this; r.info.reset(); r.setRenderTarget(this.main); r.render(scene, cam);
    u.depth.value = this.main.depthTexture; u.proj.value.copy(cam.projectionMatrix); u.inv.value.copy(cam.projectionMatrixInverse); u.nf.value.set(cam.near, cam.far);
    const px = t => u.px.value.set(1 / t.width, 1 / t.height);
    px(this.ao); this.draw(m.ao, this.ao); u.tex.value = this.ao.texture; this.draw(m.aoBlur, this.ao2);
    let src = this.main; this.mips.forEach((t, i) => { u.tex.value = src.texture; px(src); m.down.uniforms.uFirst.value = i ? 0 : 1; this.draw(m.down, t); src = t; });
    for (let i = this.ups.length - 1; i >= 0; i--) { u.tex.value = this.mips[i].texture; m.up.uniforms.tLow.value = src.texture; px(src); this.draw(m.up, this.ups[i]); src = this.ups[i]; }
    u.tex.value = this.main.texture; m.dof.uniforms.uFocus.value = this.focus; m.dof.uniforms.uDof.value = this.dof; px(this.blur); this.draw(m.dof, this.blur);
    const o = m.out.uniforms; o.tBlur.value = this.blur.texture; o.tBloom.value = this.ups[0].texture; o.tAO.value = this.ao2.texture; o.uFilter.value = this.filter; px(this.main); this.draw(m.out, null);
  }
}

// 이음매 없는 잡음 텍스처 (RGBA 서로 다른 옥타브 묶음)
export function makeNoise(S = 256) {
  const d = new Uint8Array(S * S * 4), rand = (x, y, k) => { let n = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(k + 7, 83492791); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  for (let c = 0; c < 4; c++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let s = 0, a = .5, t = 0; for (let o = 0, f = [4, 8, 16, 4][c]; o < 5; o++, f *= 2) {
      const X = x / S * f, Y = y / S * f, xi = Math.floor(X), yi = Math.floor(Y); let u = X - xi, v = Y - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const g = (i, j) => rand((xi + i) % f, (yi + j) % f, c * 9 + o);
      s += a * ((g(0, 0) * (1 - u) + g(1, 0) * u) * (1 - v) + (g(0, 1) * (1 - u) + g(1, 1) * u) * v); t += a; a *= .55;
    } d[(y * S + x) * 4 + c] = Math.max(0, Math.min(255, ((s / t - .5) * 1.7 + .5) * 255));
  }
  const tx = new THREE.DataTexture(d, S, S); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.magFilter = THREE.LinearFilter; tx.minFilter = THREE.LinearMipmapLinearFilter; tx.generateMipmaps = true; tx.needsUpdate = true; return tx;
}

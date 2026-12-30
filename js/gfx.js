// 渲染管线：HDR 画布 + 多重采样 + 静/动两张阴影图 + 泛光 + 调色。画质可热切换
import * as THREE from 'three';
import { G, SUN } from './toon.js';
export const L_MAIN = 0, L_DYN = 2, L_STAT = 3;
// mp: 渲染像素上限（百万）。手机按像素预算而不是设备倍率来定分辨率
export const TIERS = { high: { ms: 4, dpr: 2, mp: 2.4, sh: 2048, sts: 4096, bloom: 5, grass: 1, lite: 0 }, mid: { ms: 4, dpr: 2, mp: 1.15, sh: 1536, sts: 2048, bloom: 4, grass: .5, lite: 1 }, low: { ms: 0, dpr: 1.6, mp: .62, sh: 1024, sts: 2048, bloom: 3, grass: .2, lite: 1 } };
const DEPTH_V = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
void main(){ vec3 transformed=position;
#include <skinbase_vertex>
#ifdef USE_SKINNING
 mat4 sm=bindMatrixInverse*(skinWeight.x*boneMatX+skinWeight.y*boneMatY+skinWeight.z*boneMatZ+skinWeight.w*boneMatW)*bindMatrix; transformed=(sm*vec4(transformed,1.)).xyz;
#endif
gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(transformed,1.); }`;
export const depthMat = new THREE.ShaderMaterial({ vertexShader: DEPTH_V, fragmentShader: 'void main(){ gl_FragColor=vec4(1.); }', colorWrite: false, side: THREE.DoubleSide });
const FSV = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
export class Gfx {
  constructor(canvas, tier = 'high') {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' }); r.autoClear = false; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; r.setClearColor(0xcfe6ff, 1);
    this.fmt = this.probe(r); this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true; this.cam = new THREE.PerspectiveCamera(36, 1, .3, 900); this.scale = 1; this.fx = { flash: 0, sat: 1, vig: .22, lines: 0, blur: 0, fade: 0, tint: new THREE.Color(1, 1, 1) };
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)).setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2)), null); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera(); this.mats(); this.sc = [0, 1].map(() => new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 160)); this.sc[0].layers.set(L_STAT); this.sc[1].layers.set(L_DYN); this.setTier(tier);
  }
  probe(r) { // 找到这台设备真正能渲染的最省格式
    const gl = r.getContext(), f = !!gl.getExtension('EXT_color_buffer_float'), h = !!gl.getExtension('EXT_color_buffer_half_float'), ok = (i, fm, t) => { const tx = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, tx); gl.texImage2D(gl.TEXTURE_2D, 0, i, 4, 4, 0, fm, t, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx, 0); const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER) == gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteTexture(tx); return s; };
    let o = { type: THREE.UnsignedByteType, format: THREE.RGBAFormat }; if (f && ok(gl.R11F_G11F_B10F, gl.RGB, gl.UNSIGNED_INT_10F_11F_11F_REV)) o = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat }; else if ((f || h) && ok(gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT)) o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat }; r.resetState(); return o;
  }
  mats() {
    const m = (f, u) => new THREE.ShaderMaterial({ vertexShader: FSV, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false }); const T = () => ({ value: null });
    this.mDown = m(`varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(vec2 o){ return min(texture2D(t,v+o*px).rgb,vec3(6.)); }
    void main(){ vec3 a=s(vec2(-1.,-1.)),b=s(vec2(1.,-1.)),c=s(vec2(-1.,1.)),d=s(vec2(1.,1.)),e=s(vec2(0.)); vec3 k; if(first>.5){ vec4 w=1./(1.+vec4(dot(a,vec3(.33)),dot(b,vec3(.33)),dot(c,vec3(.33)),dot(d,vec3(.33)))); k=(a*w.x+b*w.y+c*w.z+d*w.w)/(w.x+w.y+w.z+w.w); float l=max(k.r,max(k.g,k.b)); float q=clamp(l-.86,0.,.5); q=q*q/2.; k*=max(q,l-1.02)/max(l,1e-4); } else k=(a+b+c+d)*.1875+e*.25; gl_FragColor=vec4(k,1.); }`, { t: T(), px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.mUp = m(`varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float k; void main(){ vec3 c=vec3(0.); for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){ float w=(2.-abs(float(i)))*(2.-abs(float(j))); c+=texture2D(t,v+vec2(i,j)*px).rgb*w; } gl_FragColor=vec4(c/16.*k,1.); }`, { t: T(), px: { value: new THREE.Vector2() }, k: { value: 1 } }); this.mUp.blending = THREE.AdditiveBlending; this.mUp.transparent = true;
    this.mOut = m(`varying vec2 v; uniform sampler2D t,b; uniform vec2 res; uniform float uT,flash,sat,vig,lines,blur,fade,aa; uniform vec3 tint; uniform vec2 ctr;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    vec3 S(vec2 u){ return texture2D(t,u).rgb; }
    vec3 fx(vec2 u){ vec2 p=1./res; vec3 m=S(u); if(aa<.5) return m; vec3 L=vec3(.3,.59,.11); vec3 a=S(u+vec2(-1.,-1.)*p),b=S(u+vec2(1.,-1.)*p),c=S(u+vec2(-1.,1.)*p),d=S(u+vec2(1.,1.)*p); float la=min(1.,dot(a,L)),lb=min(1.,dot(b,L)),lc=min(1.,dot(c,L)),ld=min(1.,dot(d,L)),lm=min(1.,dot(m,L)); float mn=min(lm,min(min(la,lb),min(lc,ld))),mx=max(lm,max(max(la,lb),max(lc,ld))); if(mx-mn<.045) return m; vec2 g=vec2(-((la+lb)-(lc+ld)),((la+lc)-(lb+ld))); float r=max((la+lb+lc+ld)*.03125,.0078); g=clamp(g/(min(abs(g.x),abs(g.y))+r),-8.,8.)*p; vec3 A=.5*(S(u+g*(1./3.-.5))+S(u+g*(2./3.-.5))); vec3 B=A*.5+.25*(S(u-g*.5)+S(u+g*.5)); float l=min(1.,dot(B,L)); return l<mn||l>mx?A:B; }
    void main(){ vec3 c=fx(v); vec2 q=v-ctr; if(blur>.001){ for(int i=1;i<7;i++) c+=S(ctr+q*(1.-blur*float(i)*.022)); c/=7.; } c+=texture2D(b,v).rgb*.62; c*=tint;
      c=max(c,0.); vec3 x=c*1.02; c=mix(x,1.-exp(-(x-.72)/.34)*.28,step(.72,x)); // 只压高光肩部，中暗部保持通透
      float l=dot(c,vec3(.25,.62,.13)); c=mix(vec3(l),c,1.10*sat); c=mix(c,c*c*(3.-2.*c),.16); c+=vec3(-.004,.000,.010)*(1.-l)*(1.-l); c*=mix(vec3(1.),vec3(1.012,1.,.985),l);
      float vg=dot(q*vec2(1.,.82),q*vec2(1.,.82)); c*=1.-vig*smoothstep(.12,.62,vg); if(lines>.001){ float a=atan(q.y*res.y,q.x*res.x); float n=h(vec2(floor(a*42.),floor(uT*22.))); float s=smoothstep(.30,.62,length(q)*1.25)*step(.62,n)*lines; c=mix(c,vec3(1.),s*.55); }
      c=mix(c,vec3(1.),flash); c*=1.-fade; c=clamp(c,0.,1.); c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c)); c+=(h(gl_FragCoord.xy+fract(uT)*61.)-.5)/255.; gl_FragColor=vec4(c,1.); }`,
      { t: T(), b: T(), res: { value: new THREE.Vector2(1, 1) }, uT: G.uTime, flash: { value: 0 }, sat: { value: 1 }, vig: { value: .2 }, lines: { value: 0 }, blur: { value: 0 }, fade: { value: 0 }, aa: { value: 0 }, tint: { value: this.fx.tint }, ctr: { value: new THREE.Vector2(.5, .5) } });
  }
  setTier(k) { this.tier = k; this.T = TIERS[k]; for (const s of this.sh || []) { s.depthTexture.dispose(); s.dispose(); } this.sh = [this.T.sts, this.T.sh].map(n => { const d = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; return new THREE.WebGLRenderTarget(n, n, { depthTexture: d, depthBuffer: true, stencilBuffer: false, format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); }); G.uShS.value = this.sh[0].depthTexture; G.uShD.value = this.sh[1].depthTexture; G.uShPx.value.set(1 / this.T.sts, 1 / this.T.sh); G.uLite.value = this.T.lite; this.staticDirty = true; if (this.w) this.resize(this.w, this.h); }
  resize(w, h) {
    this.w = w; this.h = h; const d = Math.min(this.maxDpr || window.devicePixelRatio || 1, this.T.dpr, Math.sqrt(this.T.mp * 1e6 / Math.max(1, w * h))) * this.scale, W = Math.max(2, Math.round(w * d)), H = Math.max(2, Math.round(h * d)); this.r.setPixelRatio(1); this.r.setSize(W, H, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.main?.dispose(); (this.bl || []).forEach(b => b.dispose());
    const o = this.fmt; const mk = (a, b, s = 0, dp = false) => new THREE.WebGLRenderTarget(a, b, { ...o, samples: s, depthBuffer: dp, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); this.main = mk(W, H, this.T.ms, true); this.bl = []; let a = W, b = H; for (let i = 0; i < this.T.bloom; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.bl.push(mk(a, b)); } G.uRes.value.set(W, H); this.mOut.uniforms.res.value.set(W, H); this.W = W; this.H = H;
  }
  pass(m, rt) { this.quad.material = m; this.r.setRenderTarget(rt); this.r.render(this.qs, this.qc); }
  fitShadow(i, c, hw, hh) { // 正交光照相机，动态那张对齐到像素避免抖动
    const k = this.sc[i], n = i ? this.T.sh : this.T.sts; const up = new THREE.Vector3(0, 0, -1), z = SUN.clone(), x = up.clone().cross(z).normalize(), y = z.clone().cross(x); if (i) { const px = 2 * hw / n, py = 2 * hh / n, a = c.dot(x), b = c.dot(y); c = c.clone().addScaledVector(x, Math.round(a / px) * px - a).addScaledVector(y, Math.round(b / py) * py - b); }
    k.left = -hw; k.right = hw; k.top = hh; k.bottom = -hh; k.near = 1; k.far = 150; k.up.copy(y); k.position.copy(c).addScaledVector(z, 70); k.lookAt(c); k.updateProjectionMatrix(); k.updateMatrixWorld(true); const m = i ? G.uShDM.value : G.uShSM.value; m.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(k.projectionMatrix).multiply(k.matrixWorldInverse);
  }
  render(focus) {
    if (this.skip) return;
    const r = this.r, S = this.scene; r.info.reset(); S.updateMatrixWorld(); S.matrixWorldAutoUpdate = false; const bg = S.background; S.background = null;
    if (this.staticDirty) { this.fitShadow(0, new THREE.Vector3(0, 0, -4), 46, 34); r.setRenderTarget(this.sh[0]); r.clear(true, true, false); r.render(S, this.sc[0]); this.staticDirty = false; this.bakeDue = this.T.lite; }
    this.fitShadow(1, focus, 19, 17); r.setRenderTarget(this.sh[1]); r.clear(true, true, false); r.render(S, this.sc[1]); if (this.bakeDue) { this.bakeDue = 0; this.onStatic?.(); }
    r.setRenderTarget(this.main); r.clear(true, true, false); r.render(S, this.cam); S.matrixWorldAutoUpdate = true; S.background = bg;
    const D = this.mDown.uniforms, U = this.mUp.uniforms; let src = this.main; this.bl.forEach((b, i) => { D.t.value = src.texture; D.px.value.set((i ? 1 : 1) / src.width, 1 / src.height); D.first.value = i ? 0 : 1; this.pass(this.mDown, b); src = b; }); for (let i = this.bl.length - 1; i > 0; i--) { const a = this.bl[i]; U.t.value = a.texture; U.px.value.set(1 / a.width, 1 / a.height); U.k.value = .92; this.pass(this.mUp, this.bl[i - 1]); }
    const O = this.mOut.uniforms, f = this.fx; O.t.value = this.main.texture; O.b.value = this.bl[0].texture; O.flash.value = f.flash; O.sat.value = f.sat; O.vig.value = f.vig; O.lines.value = f.lines; O.blur.value = f.blur; O.fade.value = f.fade; O.aa.value = this.T.ms ? 0 : 1; this.pass(this.mOut, null);
  }
}

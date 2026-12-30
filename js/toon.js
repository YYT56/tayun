// 动画风格着色：角色分层明暗、发丝高光、边缘光、描边；全场共用光照与双层阴影
import * as THREE from 'three';
import { unpack } from './unpack.js';
export const M = { SKIN: 0, FACE: 1, HAIR: 2, JERSEY: 3, TRIM: 4, WHITE: 5, BLACK: 6, MAIN: 7, SUB: 8, ACC: 9, LEATHER: 10, GOLD: 11, STEEL: 12, FUR: 13, GLOW: 14, PANEL: 15, PANEL2: 16, SOLE: 17, SOCK: 18, TEAM: 19 };
// 给一名角色上色：h 为名册里的配色，T 为队伍
export function dress(u, h, T) { const p = u.uPal.value, s = (k, c) => p[M[k]].set(c), c = h.pal; s('SKIN', h.skin); s('FACE', h.skin); s('HAIR', h.hair); s('JERSEY', T.c1); s('TRIM', T.c2); s('WHITE', c.white || '#fbfbff'); s('BLACK', c.black || '#2c2738'); s('MAIN', c.main); s('SUB', c.sub); s('ACC', c.acc); s('LEATHER', c.leather || '#7a4a34'); s('GOLD', c.gold || '#f2b740'); s('STEEL', c.steel || '#c3cde0'); s('FUR', c.fur || '#ffffff'); s('GLOW', c.glow); s('PANEL', c.panel == 'team' ? T.c1 : c.panel || c.main); s('PANEL2', c.panel2 == 'team' ? T.c1 : c.panel2 || c.sub); s('SOLE', c.sole || '#ffffff'); s('SOCK', c.sock == 'team' ? T.c1 : c.sock || T.c1); s('TEAM', T.c1); u.uTip.value.set(h.tip); u.uTeam2.value.set(T.c2); u.uTipA.value.set(c.tipA == 'team' ? T.c2 : c.tipA || c.acc); u.uTipB.value.set(c.tipB == 'team' ? T.c2 : c.tipB || c.acc); for (const k in M) { const q = CLS[c.cls?.[k] || BASE[k]]; u.uMA.value[M[k]].set(...q[0]); u.uMB.value[M[k]].set(...q[1]); } u.uRim.value.set(T.rim || '#c4d4ff'); u.uPat.value.set(...(c.pat || [0, 0, .1, .1])); u.uFaceE.value = h.face?.glow || 0; }
const C = h => new THREE.Color(h);
export const SUN = new THREE.Vector3(-.52, .80, .36).normalize();
// 全局共享 uniform：任何材质引用同一对象，改一处全场生效
export const G = {
  uSun: { value: SUN }, uSunCol: { value: C('#fff1d6').multiplyScalar(1.06) }, uSky: { value: C('#bcd8ff') }, uGnd: { value: C('#b7d98c') },
  uShTint: { value: C('#a7a0dc') }, uFogA: { value: C('#a9cdf5') }, uFogB: { value: C('#ffd9b0') }, uFog: { value: new THREE.Vector4(48, 210, .92, 0) },
  uTime: { value: 0 }, uShS: { value: null }, uShD: { value: null }, uShSM: { value: new THREE.Matrix4() }, uShDM: { value: new THREE.Matrix4() }, uShPx: { value: new THREE.Vector2(1 / 4096, 1 / 2048) }, uRes: { value: new THREE.Vector2(1, 1) }, uLite: { value: 0 }, uFill: { value: 0 },
};
export const SHADOW_GLSL = /* glsl */`
uniform highp sampler2DShadow uShS, uShD; uniform mat4 uShSM, uShDM; uniform vec2 uShPx; uniform float uLite;
float pcf9(highp sampler2DShadow m, vec3 c, float px){ // 四次硬件双线性拼成 3x3 高斯
  vec2 uv=c.xy/px+.5, b=floor(uv), f=uv-b; vec2 w0=1.5-f*1., w1=.5+f; // 近似帐篷核
  vec2 o0=(.5+ (1.-f)*.0)/w0-1., o1=f/w1+0.; vec4 u=vec4(b.x-.5+(1.-.5*f.x)/w0.x*1.-1., b.y-.5+(1.-.5*f.y)/w0.y*1.-1., b.x-.5+(.5*f.x)/w1.x*1.+1., b.y-.5+(.5*f.y)/w1.y*1.+1.)*px;
  return (texture(m,vec3(u.xy,c.z))*w0.x*w0.y+texture(m,vec3(u.zy,c.z))*w1.x*w0.y+texture(m,vec3(u.xw,c.z))*w0.x*w1.y+texture(m,vec3(u.zw,c.z))*w1.x*w1.y)*.25; }
float pcf4(highp sampler2DShadow m, vec3 c, float px){ return uLite>.5?texture(m,c):pcf9(m,c,px); } // 省电档一次取样
float shStatic(vec3 p, float bias){ vec3 c=(uShSM*vec4(p,1.)).xyz; if(any(lessThan(c.xy,vec2(.002)))||any(greaterThan(c.xy,vec2(.998)))) return 1.; c.z-=bias; return pcf4(uShS,c,uShPx.x); }
float shSoft(vec3 p, float bias){ vec3 c=(uShSM*vec4(p,1.)).xyz; if(any(lessThan(c.xy,vec2(.002)))||any(greaterThan(c.xy,vec2(.998)))) return 1.; c.z-=bias; return pcf9(uShS,c,uShPx.x); } // 建筑面积小，省电档也用柔边
float shDyn(vec3 p, float bias){ vec3 c=(uShDM*vec4(p,1.)).xyz; vec2 e=abs(c.xy-.5); float k=max(e.x,e.y); if(k>.498) return 1.; c.z-=bias; return mix(pcf4(uShD,c,uShPx.y),1.,smoothstep(.44,.498,k)); }`;
export const FOG_GLSL = /* glsl */`
uniform vec3 uFogA, uFogB; uniform vec4 uFog;
vec3 fogged(vec3 c, vec3 p, vec3 cam){ vec3 d=p-cam; float l=length(d); float f=1.-exp(-max(0.,l-uFog.x)/uFog.y); f*=uFog.z; float s=pow(max(0.,dot(d/l,normalize(vec3(uSun.x,.05,uSun.z)))),3.); return mix(c,mix(uFogA,uFogB,s*.8),f); }`;

// 材质手感：[高光, 光泽, 金属, 磨损] [斑驳, 笔触, 织纹, 裂痕]
const CLS = { cloth: [[.05, .20, 0, .45], [.55, .10, .55, 0]], skin: [[.16, .34, 0, 0], [.10, 0, 0, 0]], hair: [[.24, .44, 0, .30], [.16, .10, 0, -1]], leather: [[.30, .42, 0, .85], [.60, .10, .10, .55]], metal: [[1, .62, 1, .75], [.40, .25, 0, .45]], bone: [[.16, .36, 0, .55], [.62, .12, 0, .60]], rock: [[.05, .18, 0, .80], [.95, .10, 0, .85]], wood: [[.10, .28, 0, .95], [.45, .85, 0, .35]], fur: [[.05, .16, 0, .22], [.30, .30, 0, 0]], gem: [[1, .80, 0, 0], [0, 0, 0, 0]], rubber: [[.18, .34, 0, .40], [.25, 0, 0, .15]], leaf: [[.10, .30, 0, .50], [.80, .35, 0, 0]], straw: [[.10, .28, 0, .55], [.35, .55, 0, .10]], snow: [[.14, .42, 0, .10], [.12, 0, 0, 0]] };
const BASE = { SKIN: 'skin', FACE: 'skin', HAIR: 'hair', JERSEY: 'cloth', TRIM: 'cloth', WHITE: 'cloth', BLACK: 'leather', MAIN: 'cloth', SUB: 'cloth', ACC: 'cloth', LEATHER: 'leather', GOLD: 'metal', STEEL: 'metal', FUR: 'fur', GLOW: 'gem', PANEL: 'cloth', PANEL2: 'cloth', SOLE: 'rubber', SOCK: 'cloth', TEAM: 'cloth' };
export const charUniforms = () => ({
  uPal: { value: Array.from({ length: 20 }, () => C('#888')) }, uMA: { value: Array.from({ length: 20 }, () => new THREE.Vector4()) }, uMB: { value: Array.from({ length: 20 }, () => new THREE.Vector4()) }, uTip: { value: C('#fff') }, uTeam2: { value: C('#fff') }, uTipA: { value: C('#fff') }, uTipB: { value: C('#fff') }, uRim: { value: C('#bcd0ff') }, uPat: { value: new THREE.Vector4(0, 0, .10, .10) }, uFace: { value: null }, uFaceCell: { value: new THREE.Vector2(0, 0) }, uJersey: { value: null }, uJer: { value: new THREE.Vector4(1.85, 1.95, .44, 1) }, uHC: { value: new THREE.Vector3(0, 1.165, 0) }, uHS: { value: 1 },
  uFlash: { value: new THREE.Vector4(1, 1, 1, 0) }, uFreeze: { value: 0 }, uShade: { value: 1 }, uAlpha: { value: 1 }, uGlowK: { value: .25 }, uFaceE: { value: 0 }, uDet: { value: 1 },
});
// 手绘细节贴图：R 斑驳色块 G 顺纹笔触 B 粗布织纹 A 裂痕划痕
let detail; export function detailTex(S = 512) {
  if (detail) return detail; let sd = 9; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647, out = new Uint8Array(S * S * 4), mk = fn => { const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true }); fn(x); return x.getImageData(0, 0, S, S).data; }, wrap = (x, px, py, r, f) => { for (const a of [-S, 0, S]) for (const b of [-S, 0, S]) if (px + a > -r && px + a < S + r && py + b > -r && py + b < S + r) { x.save(); x.translate(px + a, py + b); f(); x.restore(); } };
  const ch = [
    mk(x => { x.fillStyle = '#808080'; x.fillRect(0, 0, S, S); for (let i = 0; i < 620; i++) { const w = 16 + R() * 58, h = 6 + R() * 22, a = -.5 + R() * 1.0 + (R() < .3 ? 1.3 : 0), v = R() < .5 ? 60 + R() * 40 : 160 + R() * 60, al = .10 + R() * .16; wrap(x, R() * S, R() * S, 80, () => { x.rotate(a); const g = x.createLinearGradient(-w, 0, w, 0); g.addColorStop(0, `rgba(${v},${v},${v},0)`); g.addColorStop(.3, `rgba(${v},${v},${v},${al})`); g.addColorStop(.85, `rgba(${v},${v},${v},${al})`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); x.fillStyle = g; x.beginPath(); x.ellipse(0, 0, w, h, 0, 0, 7); x.fill(); }); } }),
    mk(x => { x.fillStyle = '#808080'; x.fillRect(0, 0, S, S); x.lineCap = 'round'; for (let i = 0; i < 1500; i++) { const l = 30 + R() * 120, v = R() < .5 ? 40 + R() * 50 : 170 + R() * 70; const cx = (R() - .5) * 14; wrap(x, R() * S, R() * S, 160, () => { x.strokeStyle = `rgba(${v},${v},${v},${.16 + R() * .22})`; x.lineWidth = 1 + R() * 4.5; x.beginPath(); x.moveTo(0, -l / 2); x.quadraticCurveTo(cx, 0, 0, l / 2); x.stroke(); }); } }),
    mk(x => { x.fillStyle = '#808080'; x.fillRect(0, 0, S, S); const n = 64, d = S / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = (i + j) & 1, v = 116 + R() * 26, px = i * d, py = j * d; const g = o ? x.createLinearGradient(px, 0, px + d, 0) : x.createLinearGradient(0, py, 0, py + d); g.addColorStop(0, `rgb(${v * .62},${v * .62},${v * .62})`); g.addColorStop(.5, `rgb(${v * 1.32},${v * 1.32},${v * 1.32})`); g.addColorStop(1, `rgb(${v * .62},${v * .62},${v * .62})`); x.fillStyle = g; x.fillRect(px, py, d, d); } }),
    mk(x => { x.fillStyle = '#000'; x.fillRect(0, 0, S, S); x.lineCap = x.lineJoin = 'round'; for (let i = 0; i < 46; i++) { const px = R() * S, py = R() * S; let a = R() * 6.28; const P = [[0, 0]]; let X = 0, Y = 0; const n = 3 + Math.floor(R() * 5); for (let k = 0; k < n; k++) { a += (R() - .5) * 1.5; const l = 9 + R() * 22; X += Math.cos(a) * l; Y += Math.sin(a) * l; P.push([X, Y]); } const w = 1.2 + R() * 3.4; wrap(x, px, py, 150, () => { for (let k = 1; k < P.length; k++) { x.strokeStyle = `rgba(255,255,255,${.95 - k / P.length * .5})`; x.lineWidth = w * (1.25 - k / P.length); x.beginPath(); x.moveTo(...P[k - 1]); x.lineTo(...P[k]); x.stroke(); } }); } for (let i = 0; i < 130; i++) { const l = 8 + R() * 40, a = R() * 3.14; wrap(x, R() * S, R() * S, 60, () => { x.rotate(a); x.strokeStyle = `rgba(255,255,255,${.15 + R() * .30})`; x.lineWidth = .8 + R() * 1.2; x.beginPath(); x.moveTo(-l / 2, 0); x.lineTo(l / 2, 0); x.stroke(); }); } })];
  for (let i = 0; i < S * S; i++) for (let c = 0; c < 4; c++) out[i * 4 + c] = ch[c][i * 4]; { const A = ch[3]; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) v += A[(((y + j) & S - 1) * S + ((x + i) & S - 1)) * 4] * (2 - Math.abs(i)) * (2 - Math.abs(j)); out[(y * S + x) * 4 + 3] = v / 16; } } const t = new THREE.DataTexture(out, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return detail = t;
}
const VTX = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
attribute vec4 aMat, aEx; // aMat: 材质, 随机/横向, 遮蔽, 沿程   aEx: 顶光可见度, 边缘曲率
varying vec3 vN, vW, vR, vRN, vSph; varying vec4 vK; varying float vE; flat varying int vP; flat varying vec3 vB, vG; flat varying vec4 vA, vD;
uniform vec3 uHC; uniform vec3 uPal[20]; uniform vec4 uMA[20], uMB[20];`;
const SKIN_V = /* glsl */`vec3 transformed=position, objectNormal=normal, sph=normalize(position-uHC);
  #include <skinbase_vertex>
  #ifdef USE_SKINNING
    mat4 sm=bindMatrixInverse*(skinWeight.x*boneMatX+skinWeight.y*boneMatY+skinWeight.z*boneMatZ+skinWeight.w*boneMatW)*bindMatrix; transformed=(sm*vec4(transformed,1.)).xyz; objectNormal=mat3(sm)*objectNormal; sph=mat3(sm)*sph;
  #endif
  vec4 w=modelMatrix*vec4(transformed,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*objectNormal); vSph=normalize(mat3(modelMatrix)*sph);`;
export function charMaterial(u) { // 柔光二次元：平滑过渡的明暗、发亮的头发、透红的皮肤和一圈逆光
  return new THREE.ShaderMaterial({
    uniforms: Object.assign({}, G, u), vertexShader: VTX + /* glsl */`
void main(){ vP=int(aMat.x*255.+.5); vB=uPal[vP]; vG=uPal[11]; vA=uMA[vP]; vD=uMB[vP]; vK=vec4(aMat.yzw,aEx.x); vE=(aEx.y*255.-128.)/127.; vR=position; vRN=normal; ${SKIN_V} gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */`
varying vec3 vN, vW, vR, vRN, vSph; varying vec4 vK; varying float vE; flat varying int vP; flat varying vec3 vB, vG; flat varying vec4 vA, vD;
uniform vec3 uTip, uTeam2, uTipA, uTipB, uRim, uSun, uSunCol, uHC; uniform sampler2D uFace, uJersey; uniform vec2 uFaceCell; uniform vec4 uFlash, uPat, uJer; uniform float uHS, uFreeze, uShade, uAlpha, uGlowK, uTime, uFaceE, uFill;
${FOG_GLSL}
vec3 sat(vec3 c,float k){ float l=dot(c,vec3(.25,.6,.15)); return max(vec3(0.),mix(vec3(l),c,k)); }
float h21(vec2 p){ p=fract(p*vec2(234.34,435.345)); p+=dot(p,p+34.23); return fract(p.x*p.y); }
float star4(vec2 p,float r){ p=abs(p); return smoothstep(r,r*.55,p.x+p.y+3.2*sqrt(p.x*p.y+1e-5)*.5); }
// 布片花纹：k 1火焰 2星空 3海浪 4雪花蕾丝 5羽毛 6云纹 7竹编 8破布渐暗
vec3 pattern(int k, vec3 b, vec3 tip, vec2 uv){ float u=uv.x, v=uv.y; vec2 fw=fwidth(uv); float fade=1.-smoothstep(.05,.16,max(fw.x,fw.y));
  if(k==1){ float e=u*1.25-.12-.20*abs(fract(v*2.5+.25)-.5)*2.-.07*sin(v*19.+u*4.); vec3 m=mix(b,tip,.5); b=mix(b,m,smoothstep(.40,.48,e)); return mix(b,tip,smoothstep(.68,.76,e)); }
  if(k==2){ vec3 c=mix(b,tip,smoothstep(.15,1.05,u+(v-.5)*.25)*.85); vec2 q=vec2(u*7.,v*5.), i=floor(q), f=fract(q)-.5; float r=h21(i); vec2 o=(vec2(r,h21(i+7.3))-.5)*.5; return c+vec3(1.,.92,.72)*star4(f-o,.10+.30*r*r)*step(.35,r)*fade; }
  if(k==4){ float e=smoothstep(.60,.63,u+.05*abs(sin(v*31.4))); vec3 c=mix(b,tip,e); vec2 q=vec2((u-.44)*9.,fract(v*6.)-.5); float a=atan(q.y,q.x*1.4), l=length(q*vec2(1.4,1.)); float fl=smoothstep(.42,.36,l)*smoothstep(.16,.10,abs(sin(a*3.))*l*1.4); return mix(c,tip,fl*fade); }
  if(k==5){ float w=abs(v-.5)*2., q=u*6.-w*.8, f=fract(q); vec3 c=mix(b,tip,smoothstep(.1,1.,u)*.9); return c*(1.-.16*smoothstep(.80,.95,f)*fade)*(1.-.12*smoothstep(.05,.0,abs(v-.5)-.01)*fade); }
  if(k==6){ vec2 q=vec2(v*3.,u*4.5); q.x+=.5*mod(floor(q.y),2.); vec2 f=fract(q)-.5; float d=length(f*vec2(1.,1.25)), a=atan(f.y,f.x); float sp=abs(fract(d*3.4-a/6.283)-.5); return mix(b,mix(b,tip,.8),smoothstep(.20,.12,sp)*step(d,.42)*fade*smoothstep(.25,.6,u)); }
  if(k==7){ vec2 q=vec2(v*6.,u*8.), i=floor(q), f=fract(q); float c=mod(i.x+i.y,2.); float e=c>.5?abs(f.x-.5):abs(f.y-.5); vec3 w=mix(b,tip,.18+.62*smoothstep(.22,.5,e)); float gap=smoothstep(.08,.0,min(min(f.x,1.-f.x),min(f.y,1.-f.y))); return mix(mix(b,tip,.4),mix(w,tip*.72,gap*.8),fade); }
  if(k==8) return mix(b,tip,smoothstep(.40,1.05,u+.09*sin(v*6.3+u*3.)));
  return mix(b,tip,smoothstep(.35,1.,u)); }
// 暗部颜色：亮暖色偏橙红、白色偏蓝紫、深色只沉一点
vec3 shadeOf(vec3 b){ float mx=max(b.r,max(b.g,b.b)), mn=min(b.r,min(b.g,b.b)), s=(mx-mn)/(mx+1e-4), l=dot(b,vec3(.25,.6,.15)), warm=smoothstep(-.06,.20,b.r-b.b); vec3 k=mix(vec3(.46,.52,.66),vec3(.62,.40,.44),warm); k=mix(k,vec3(.90,.50,.42),warm*smoothstep(.20,.62,l)); k=mix(vec3(.58,.58,.76),k,smoothstep(.10,.42,s)); return sat(b,1.12)*k; }
void main(){ vec3 N=normalize(vN), V=normalize(cameraPosition-vW), L=uSun; bool pan=vP==15||vP==16; if(!gl_FrontFacing&&pan) N=-N; float ao=vK.y, aux=vK.z, top=vK.w; vec3 b=vB; bool face=vP==1, hair=vP==2, skin=vP<=1&&vD.w<.3, metal=vA.z>.5, fur=vD.x>.29&&vD.x<.31; vec4 dec=vec4(0.); float q=vK.x*2.-1.; vec3 S=normalize(vSph);
  if(hair) b=mix(b,uTip,smoothstep(vD.w<0.?.50:.32,1.,aux));
  else if(face){ vec2 uv=vec2(vR.x/uHS+.21,(vR.y-uHC.y)/uHS+.235)/vec2(.42,.38); if(vRN.z>.05&&uv.x>.01&&uv.x<.99&&uv.y>.01&&uv.y<.99) dec=texture2D(uFace,(uv+uFaceCell)/vec2(3.,2.)); }
  else if(vP==3){ vec2 uv=vec2(vR.x*(vRN.z>0.?1.:-1.)*uJer.x+.5,(vR.y-uJer.z)*uJer.y); if(uv.y>.0&&uv.y<1.&&uv.x>0.&&uv.x<1.){ vec4 t=texture2D(uJersey,vec2(uv.x*.5+(vRN.z>0.?0.:.5),uv.y)); float fr=smoothstep(.12,.32,abs(vRN.z)); b=mix(b,uTeam2,t.r*fr*uJer.w); b=mix(b,vec3(.97),t.g*fr); } }
  else if(pan){ bool two=vP==16; b=pattern(int((two?uPat.y:uPat.x)+.5),b,two?uTipB:uTipA,vec2(aux,two?vK.x*4.:vK.x)); float w=two?uPat.w:uPat.z; float e=two?(1.-aux):min(min(vK.x,1.-vK.x)*1.15,(1.-aux)*1.6); if(w>0.&&e<w){ b=vG; metal=true; } }
  // —— 柔光明暗：亮部、过渡、暗部三段平滑相接，暗部换色相；皮肤交界透红 ——
  if(skin&&face) N=normalize(mix(N,normalize(S*vec3(1.,.55,1.)+vec3(0.,.12,0.)),.88)); else if(hair) N=normalize(mix(N,S,.38));
  float oc=smoothstep(.10,.72,ao), h=dot(N,L)*.5+.5, nv=max(0.,dot(N,V)), f=1.-max(0.,dot(normalize(vN),V)); vec3 H=normalize(L+V); float nh=max(0.,dot(N,H));
  h-=(1.-oc)*(face?.12:.24)+(1.-smoothstep(.04,.60,top))*(face?.05:.15); if(face) h+=.07; h=mix(min(h,.36),h,uShade);
  float a=smoothstep(.34,.60,h), a2=smoothstep(.06,.42,h), gr=smoothstep(-.1,1.35,vR.y); vec3 sh=mix(b,shadeOf(b),.84), dk=sh*vec3(.66,.60,.80), lit=b*vec3(1.05,1.02,.985);
  if(vD.w>.58){ sh=b*vec3(.70,.60,.64); dk=sh*vec3(.62,.55,.68); } if(skin){ sh=b*vec3(.95,.70,.665); dk=b*vec3(.84,.50,.50); }
  vec3 c=mix(mix(dk,sh,a2),lit,a); c+=sat(b,1.5)*vec3(.24,.07,.03)*a*(1.-a)*4.*(skin?.42:.14); c*=mix(vec3(.90,.87,1.02),vec3(1.03,1.02,.985),gr); c+=b*vec3(.10,.13,.20)*max(0.,N.y)*(1.-a)*.8;
  // —— 头发：一窄一宽两道柔亮的光环，发缕之间压暗，发梢透色 ——
  if(hair&&vD.w<0.){ vec3 D=normalize(vec3(L.x*.5,1.05,L.z*.5)+V*.66); float an=atan(S.x,S.z), r=dot(S,D)+q*.016+(sin(an*13.+sin(an*7.+aux*3.)*1.6)*.5+sin(an*29.+1.)*.22)*.013; float r1=exp(-(r-.892)*(r-.892)*2500.), r2=exp(-(r-.83)*(r-.83)*330.); vec3 hc=mix(uTip,vec3(1.),.58); c+=hc*(r1*.62+r2*.16)*(.25+.75*a)*smoothstep(.2,.7,ao); c*=1.-.26*smoothstep(.70,.96,abs(q))*smoothstep(.05,.3,aux)*(1.-smoothstep(.10,.34,fwidth(q))); c+=uTip*.10*smoothstep(.45,1.,aux)*a; }
  // —— 质感：金属、宝石、皮革、布料 ——
  if(metal){ vec3 R=reflect(-V,N); float up=R.y*.5+.5, m2=nh*nh; m2*=m2; m2*=m2; m2*=m2; c=mix(b*(vP==12?vec3(.38,.40,.52):vec3(.34,.22,.20)),b*1.06,smoothstep(.15,.80,up*.8+h*.3)); c+=mix(b,vec3(1.),.6)*(smoothstep(.80,1.,up)*.35+m2*m2*1.1); }
  else if(vP==14){ c=mix(b*.62,b*1.25,smoothstep(.2,1.,nv*.6+h*.5)); c+=b*uGlowK*1.4+vec3(1.)*pow(nh,60.)*1.2+b*f*f*f*1.2; }
  else if(vP==10||vP==8||vP==17) c+=mix(b,vec3(1.),.5)*pow(nh,26.)*.34*a; else if(!skin&&!hair) c+=mix(b,vec3(1.),.4)*pow(nh,9.)*.07*a;
  // —— 五官、接缝、逆光边 ——
  if(face){ vec3 dc=dec.rgb*dec.rgb; c=mix(c,dc*mix(vec3(.88,.78,.84),vec3(1.),max(a,.5)),dec.a); if(uFaceE>0.){ float mx=max(dc.r,max(dc.g,dc.b)); c+=dc*uFaceE*smoothstep(.42,.85,mx)*smoothstep(.10,.38,mx-min(dc.r,min(dc.g,dc.b))*.6)*dec.a; } }
  c*=mix(vec3(.70,.60,.78),vec3(1.),smoothstep(.0,.62,ao)); float cav=clamp(-vE*2.-.08,0.,1.); if(!face) c=mix(c,sh*vec3(.55,.45,.55),smoothstep(.25,.8,cav)*.5);
  vec3 n0=normalize(vN); float nr=mix(1.,.55,smoothstep(9.,17.,length(cameraPosition-vW))); float rim=nr*f*f*f*smoothstep(-.35,.55,dot(n0,normalize(vec3(.75,.45,-.55)))); c+=mix(b*.8+.2,vec3(.72,.86,1.),.55)*rim*(skin?.50:.86)*mix(.3,1.,ao)*mix(.4,1.,uShade); c+=vec3(1.,.86,.62)*f*f*f*smoothstep(0.,.8,dot(n0,normalize(vec3(-.8,.5,-.2))))*.38*uShade*nr; c+=b*uFill*.10*(1.-a);
  if(uFreeze>0.){ float i=smoothstep(.2,.9,f); vec3 ic=mix(vec3(.38,.72,.98),vec3(.90,.98,1.),i+smoothstep(.55,.9,N.y)*.5); c=mix(c,ic,uFreeze*.78); }
  c=mix(c,uFlash.rgb,uFlash.a*(.35+.65*smoothstep(.1,.9,f))); gl_FragColor=vec4(fogged(c,vW,cameraPosition),uAlpha); }`,
  });
}
// 勾线：外扩一层背面，颜色取自底色的深色，线宽按屏幕像素算
export function outlineMaterial(u, w = .66) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: Object.assign({ uW: { value: w } }, G, u), vertexShader: VTX + /* glsl */`
uniform float uW; uniform vec2 uRes; uniform vec3 uTip, uTipA, uTipB;
void main(){ vP=int(aMat.x*255.+.5); vB=uPal[vP]; vK=vec4(aMat.yzw,aEx.x); if(vP==2) vB=mix(vB,uTip,smoothstep(.4,1.,vK.z)); else if(vP==15) vB=mix(vB,uTipA,smoothstep(.35,1.,vK.z)*.8); else if(vP==16) vB=mix(vB,uTipB,smoothstep(.35,1.,vK.z)*.8); vR=position; ${SKIN_V}
  vec4 p=projectionMatrix*viewMatrix*w; vec2 n=normalize((mat3(projectionMatrix)*mat3(viewMatrix)*vN).xy+1e-5); float px=clamp(uRes.y*.040/max(p.w,.5),1.,uRes.y*.0042)*uW; if(vP==1) px*=.85; if(vP==14||vP==11) px*=.75; if(vP==2) px*=mix(1.,.55,smoothstep(.5,1.,vK.z)); px=max(px,min(1.25,uRes.y*.0016)); p.xy+=n*px*2./uRes*p.w; p.z+=.0009*p.w; gl_Position=p; }`,
    fragmentShader: /* glsl */`
varying vec3 vN, vW, vR, vRN, vSph; varying vec4 vK; varying float vE; flat varying int vP; flat varying vec3 vB, vG; flat varying vec4 vA, vD; uniform vec3 uSun; uniform vec4 uFlash; uniform float uAlpha,uFreeze;
${FOG_GLSL}
void main(){ vec3 b=vB; float l=dot(b,vec3(.3,.6,.1)), warm=smoothstep(-.05,.18,b.r-b.b); vec3 c=max(vec3(0.),mix(vec3(l),b,1.5))*mix(vec3(.060,.060,.115),vec3(.155,.050,.045),warm)+vec3(.008,.005,.010); c=mix(c*2.1,b*.30,.5); c=mix(c,vec3(.12,.30,.55),uFreeze*.7); c=mix(c,uFlash.rgb*.7,uFlash.a*.6); gl_FragColor=vec4(fogged(c,vW,cameraPosition),uAlpha); }`,
  });
}
const mkGeo = (pos, nor, mat, ex, si, sw, ix) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4, true)); g.setAttribute('aEx', new THREE.BufferAttribute(ex, 4, true)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .8, 0), 2.2); return g; };
const topOf = (m, p) => { let t = 0; for (let i = 1; i < p.length; i += 3) if (p[i] > t) t = p[i]; m.top = t; }; // 模型实高，给名牌和镜头用
// 角色包解析
export async function loadPack(url) {
  const buf = url instanceof ArrayBuffer ? url : await (await fetch(url)).arrayBuffer(); const n = new DataView(buf).getUint32(0, true), metas = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n; const out = {};
  for (const m of metas) {
    if (m.z) { // 压缩格式
      const nv = m.nv, [T, X] = unpack(buf, base + m.off, nv, m.nt, 19), pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), mat = new Uint8Array(nv * 4), ex = new Uint8Array(nv * 4), si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4);
      for (let i = 0; i < nv; i++) { const k = i * 19, a = X[k + 3], b = X[k + 4], c = X[k + 5], l = 127 / (Math.hypot(a, b, c) || 1); for (let j = 0; j < 3; j++) pos[i * 3 + j] = X[k + j] / m.q; nor[i * 4] = a * l; nor[i * 4 + 1] = b * l; nor[i * 4 + 2] = c * l; mat[i * 4] = X[k + 6]; mat[i * 4 + 1] = Math.min(255, X[k + 7] * 4); mat[i * 4 + 2] = Math.min(255, X[k + 8] * 8); mat[i * 4 + 3] = Math.min(255, X[k + 9] * 4); ex[i * 4] = Math.min(255, X[k + 17] * 8); ex[i * 4 + 1] = Math.min(255, X[k + 18] * 8); let r = 255; for (let j = 0; j < 4; j++) si[i * 4 + j] = X[k + 10 + j]; for (let j = 1; j < 4; j++) r -= sw[i * 4 + j] = X[k + 13 + j] * 17; sw[i * 4] = r; }
      m.geo = mkGeo(pos, nor, mat, ex, si, sw, T); topOf(m, pos); out[m.key] = m; continue;
    }
    const o = base + m.off, S = 24, nv = m.nv, dv = new DataView(buf, o), u8 = new Uint8Array(buf, o, nv * S), i8 = new Int8Array(buf, o, nv * S); const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), mat = new Uint8Array(nv * 4), ex = new Uint8Array(nv * 4), si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4);
    for (let i = 0; i < nv; i++) { const k = i * S; for (let j = 0; j < 3; j++) { pos[i * 3 + j] = dv.getInt16(k + j * 2, true) / m.q; nor[i * 4 + j] = i8[k + 8 + j]; } mat[i * 4] = u8[k + 6]; mat[i * 4 + 1] = u8[k + 7]; mat[i * 4 + 2] = u8[k + 11]; mat[i * 4 + 3] = u8[k + 20]; ex[i * 4] = u8[k + 21]; ex[i * 4 + 1] = u8[k + 22]; for (let j = 0; j < 4; j++) { si[i * 4 + j] = u8[k + 12 + j]; sw[i * 4 + j] = u8[k + 16 + j]; } }
    m.geo = mkGeo(pos, nor, mat, ex, si, sw, new Uint16Array(buf.slice(o + nv * S, o + nv * S + m.nt * 6))); topOf(m, pos); out[m.key] = m;
  }
  return out;
}

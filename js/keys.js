// 按键布局：每个键存“离右边、离底边、直径”三个数，单位是屏幕点。各家手机一个点的实际大小几乎一样，
// 所以手机不管大小，按键摸起来都一样大。玩家可以自己拖动和缩放，存在自己的手机里
import { $, el, store } from './dom.js'; import { I } from './icons.js'; import { HEROES } from './roster.js';
const cl = (v, a, b) => v < a ? a : v > b ? b : v;
// 加速大键在右下角，技能、射门（铲球）、传球（要球）沿弧线围着它；j 是摇杆，从左边量
const DEF = { s: [112, 70, 84], 1: [238, 58, 62], 2: [194, 142, 62], 3: [112, 192, 62], j: [148, 118, 128] };
const NAME = { s: '加速', 1: '技能', 2: '射门 / 铲球', 3: '传球 / 要球', j: '摇杆' };
export function button(k, icon, label, hint) { const d = el('div', 'sk s' + k); d.dataset.sk = k; d.innerHTML = I[icon]; const cd = el('i', 'cd'), t = el('span', 't'), l = el('span', 'l', label); d.prepend(cd); d.append(t, l); if (hint) d.append(el('span', 'k', hint)); return { d, cd, t, l, svg: icon }; }
export class Keys {
  constructor(app) { this.app = app; const v = store.get('keys', null); this.v = { p: {}, a: 100, fix: 0, ...(v && typeof v.p == 'object' ? v : {}) }; this.probe = el('div', 'kprobe'); app.el.append(this.probe); }
  safe() { const c = getComputedStyle(this.probe), n = s => parseFloat(s) || 0; return { l: n(c.paddingLeft), r: n(c.paddingRight), t: n(c.paddingTop), b: n(c.paddingBottom) }; }
  at(k) { // 圆心与直径；横着特别矮的屏幕（不到 290 点）才整体缩小
    const [x, y, d] = this.v.p[k] || DEF[k], s = this.safe(), H = this.app.h - s.t - s.b, f = Math.min(1, H / 290), r = d * f / 2 + 4, e = k == 'j' ? s.l : s.r; return { x: cl(x * f, e + r, this.app.w - r), y: cl(y * f, s.b + r, this.app.h - s.t - r), d: d * f };
  }
  place(e, k) { const p = this.at(k), S = e.style; S.width = S.height = p.d + 'px'; S.right = p.x - p.d / 2 + 'px'; S.bottom = p.y - p.d / 2 + 'px'; S.fontSize = p.d * .205 + 'px'; }
  apply(sk) { this.sk = sk || this.sk; if (this.sk) for (const k in this.sk) this.place(this.sk[k].d, k); $('#skills').style.opacity = this.v.a / 100; this.joy(); }
  joy() { const p = this.at('j'), e = $('#joy'); e.style.fontSize = p.d / 8.4 + 'px'; return { x: p.x, y: this.app.h - p.y, r: p.d * .45, fix: this.v.fix }; }
  // —— 调整界面：点一下选中，拖动换位置，加减号改大小 ——
  edit(pt, hero, done) {
    const old = JSON.stringify(this.v), box = el('div', 'ui-hit'), bar = el('div', 'kbar'), E = {}; box.id = 'kedit'; let cur = null, drag = null; $('#ui').append(box); document.body.classList.add('kediting');
    const mk = (t, f, c = '') => { const b = el('button', c); b.append(el('span', '', t)); b.onclick = f; return b; }, num = el('b', 'num'), op = el('b', 'num'), nm = el('strong'), tip = el('p');
    for (const k of ['1', '2', '3', 's']) { E[k] = button(k, { 1: 'k' + hero, 2: 'shoot', 3: 'pass', s: 'sprint' }[k], { 1: '技能', 2: '射门', 3: '传球', s: '加速' }[k]).d; box.append(E[k]); } box.style.setProperty('--c', HEROES[hero].color); box.style.setProperty('--c2', HEROES[hero].tip); const J = E.j = el('div', 'kj'); J.append(el('i')); box.append(J);
    const draw = () => { for (const k in E) { if (k == 'j') { const p = this.at(k), S = J.style; S.width = S.height = p.d + 'px'; S.left = p.x - p.d / 2 + 'px'; S.bottom = p.y - p.d / 2 + 'px'; } else { this.place(E[k], k); E[k].style.opacity = this.v.a / 100; } E[k].classList.toggle('sel', k == cur); }
      const K = ['1', '2', '3', 's'].map(k => [k, this.at(k)]); let bad = 0; for (const [k] of K) E[k].classList.remove('bad'); for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) { const a = K[i][1], b = K[j][1]; if (Math.hypot(a.x - b.x, a.y - b.y) < (a.d + b.d) / 2 + 2) { bad = 1; E[K[i][0]].classList.add('bad'); E[K[j][0]].classList.add('bad'); } }
      nm.textContent = cur ? NAME[cur] : '全部按键'; num.textContent = Math.round((cur ? this.at(cur).d / DEF[cur][2] : this.at('s').d / DEF.s[2]) * 100) + '%'; op.textContent = this.v.a + '%'; tip.textContent = bad ? '红色的键叠在一起了，拖开一点更好按' : cur ? '拖动可以换位置，点空白处取消选中' : '点一个按键来调整，也可以直接拖'; tip.className = bad ? 'warn' : ''; [...seg.children].forEach((b, i) => b.classList.toggle('on', i == this.v.fix)); };
    const set = (k, x, y, d) => { this.v.p[k] = [Math.round(x), Math.round(y), Math.round(d)]; }, size = s => { for (const k of cur ? [cur] : Object.keys(DEF)) { const p = this.at(k), q = cl(p.d / DEF[k][2] + s, .6, 1.7); set(k, p.x, p.y, DEF[k][2] * q); } draw(); }, seg = el('span', 'seg'); seg.append(mk('摇杆跟手', () => { this.v.fix = 0; draw(); }), mk('摇杆固定', () => { this.v.fix = 1; draw(); }));
    const end = ok => { if (ok) store.set('keys', this.v); else this.v = JSON.parse(old); box.remove(); document.body.classList.remove('kediting'); this.apply(); done?.(); }; const row = (...n) => { const r = el('div', 'krow'); r.append(...n); return r; };
    bar.append(row(nm, el('span', '', '大小'), mk('−', () => size(-.1), 'pm'), num, mk('＋', () => size(.1), 'pm'), el('span', '', '透明度'), mk('−', () => { this.v.a = Math.max(30, this.v.a - 10); draw(); }, 'pm'), op, mk('＋', () => { this.v.a = Math.min(100, this.v.a + 10); draw(); }, 'pm')), row(seg, mk('恢复默认', () => { this.v = { p: {}, a: 100, fix: 0 }; cur = null; draw(); }, 'btn sm ghost'), mk('取消', () => end(0), 'btn sm ghost'), mk('保存', () => end(1), 'btn sm red')), tip); box.append(bar);
    const find = t => Object.keys(E).find(k => E[k].contains(t)); box.onpointerdown = e => { if (bar.contains(e.target)) return; e.preventDefault(); const k = find(e.target); cur = k || null; if (k) { const p = pt(e), q = this.at(k); drag = { id: e.pointerId, k, x: p.x, y: p.y, q }; box.setPointerCapture?.(e.pointerId); box.classList.add('drag'); } draw(); };
    box.onpointermove = e => { if (!drag || drag.id != e.pointerId) return; const p = pt(e), s = drag.k == 'j' ? 1 : -1, W = this.app.w, H = this.app.h, r = drag.q.d / 2 + 4; set(drag.k, cl(drag.q.x + (p.x - drag.x) * s, r, W - r), cl(drag.q.y - (p.y - drag.y), r, H - r), drag.q.d); draw(); }; box.onpointerup = box.onpointercancel = () => { drag = null; box.classList.remove('drag'); }; draw(); return { box, E, end, size, bar };
  }
}

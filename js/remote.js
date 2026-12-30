// 客机：快照缓冲插值 + 自己角色的本地预测与平滑纠正
import { mix } from './world.js'; import { ST, PH, stepMove, wrap } from './sim.js';
const cl = (v, a, b) => v < a ? a : v > b ? b : v, hyp = Math.hypot;
export class Remote {
  constructor(me, hero) { this.me = me; this.hero = hero; this.B = []; this.off = null; this.jit = .02; this.delay = .12; this.H = new Map(); this.p = null; this.rtt = 0; this.sent = new Map(); this.opt = null; }
  push(w, now) {
    const l = this.B[this.B.length - 1]; if (l && ((w.tick - l.tick) <= 0 && l.tick - w.tick < 600)) return; if (l && Math.abs(w.tick - l.tick) > 600) { this.B = []; this.off = null; } this.B.push(w); if (this.B.length > 40) this.B.shift(); const o = w.tick / 60 - now; if (this.off === null) this.off = o; else this.off += (o - this.off) * (o > this.off ? .3 : .02); this.jit = Math.max(this.jit * .985, this.off - o); this.delay += (cl(.062 + this.jit * 1.15, .075, .32) - this.delay) * .06; this.last = now;
    if (this.me < 0) return; const s = w.p[this.me], h = this.H.get(s.ack), t = this.sent.get(s.ack); if (t !== undefined && s.ack !== this.la) { this.rtt += ((now - t) * 1000 - this.rtt) * (this.rtt ? .15 : 1); this.la = s.ack; } if (this.p && h && s.st == ST.RUN) { let ex = s.x - h.x, ez = s.z - h.z; const e = hyp(ex, ez), k = e > 2.2 ? 1 : e < .04 ? 0 : .22; ex *= k; ez *= k; this.p.x += ex; this.p.z += ez; for (const q of this.H.values()) { q.x += ex; q.z += ez; } }
  }
  mark(seq, now) { this.sent.set(seq, now); if (this.p) this.H.set(seq, { x: this.p.x, z: this.p.z }); const old = (seq - 90) & 255; this.sent.delete(old); this.H.delete(old); }
  sample(now) { const B = this.B, n = B.length; if (!n) return null; const T = (now + this.off - this.delay) * 60; if (T >= B[n - 1].tick) { const w = B[n - 1], d = cl((T - w.tick) / 60, 0, .15); if (d < .001) return w; const mv = o => ({ ...o, x: o.x + o.vx * d * .8, z: o.z + o.vz * d * .8, t: o.t + d }); return { ...w, tick: w.tick + d * 60, pt: w.pt + d, p: w.p.map(mv), k: w.k.map(mv), b: w.b.own >= 0 ? w.b : { ...w.b, x: w.b.x + w.b.vx * d, z: w.b.z + w.b.vz * d } }; } let i = n - 1; while (i > 0 && B[i - 1].tick > T) i--; if (!i) return B[0]; const a = B[i - 1], b = B[i]; return mix(a, b, cl((T - a.tick) / (b.tick - a.tick), 0, 1)); }
  press(k, now, has) { if (k == 2 || (k == 3 && has)) this.opt = { st: k == 2 ? (has ? ST.KICK : ST.TACKLE) : ST.PASS, t0: now, dur: k == 2 ? (has ? .4 : .62) : .28, seen: 0 }; }
  // 用本地输入推进自己，返回修正后的世界
  predict(w, I, dt, now) {
    if (this.me < 0) return w; const s = w.p[this.me], L = this.B[this.B.length - 1].p[this.me]; if (!this.p || w.ph != PH.PLAY) { this.p = { x: s.x, z: s.z, vx: 0, vz: 0, face: s.face, hero: this.hero }; this.H.clear(); return w; } const p = this.p; Object.assign(p, { has: w.b.own == this.me, slow: L.slow ? 1 : 0, haste: L.haste ? 1 : 0, stam: L.stam, charging: L.chg }); const free = L.st == ST.RUN && (s.st == ST.RUN || s.st == L.st);
    if (free) { const n = Math.max(1, Math.ceil(dt / .02)); for (let i = 0; i < n; i++) stepMove(p, I.mx, I.mz, I.sprint, dt / n); if (hyp(p.x - s.x, p.z - s.z) > 3.4) { p.x = s.x; p.z = s.z; this.H.clear(); } } else { const k = 1 - Math.exp(-dt * 14); p.x += (s.x - p.x) * k; p.z += (s.z - p.z) * k; p.vx = s.vx; p.vz = s.vz; p.face += wrap(s.face - p.face) * k; this.H.clear(); }
    const o = { ...s, x: p.x, z: p.z, vx: p.vx, vz: p.vz, face: p.face }; if (this.opt) { const t = now - this.opt.t0; if (s.st == this.opt.st) this.opt.seen = 1; if (t > Math.min(.42, this.opt.dur) || (this.opt.seen && s.st != this.opt.st)) this.opt = null; else if (s.st == ST.RUN) { o.st = this.opt.st; o.t = t; o.dur = this.opt.dur; if (o.st == ST.TACKLE && L.tcd > 0 && L.st == ST.RUN && t > .3) this.opt = null; } }
    const W = { ...w, p: w.p.map((q, i) => i == this.me ? o : q) }; if (w.b.own == this.me) W.b = { ...w.b, x: w.b.x + p.x - s.x, z: w.b.z + p.z - s.z }; return W;
  }
}

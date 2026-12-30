// 比赛模拟：纯逻辑，不碰画面。房主以 60Hz 运行；所有随机来自内部种子
import { HEROES } from './roster.js';
export const DT = 1 / 60, TCD = 5, GRD = .85; // 铲球冷却；刚拿到球的护球时间，这段时间铲不掉
export const F = { L: 38, W: 22.6, HX: 19, HZ: 11.3, R: 3.6, GW: 2.9, GH: 2.55, GD: 1.9, BR: .27, PR: .46, AREA: 5.2, AREAZ: 5.6 };
export const ST = { RUN: 0, KICK: 1, PASS: 2, TACKLE: 3, DASH: 4, STOMP: 5, CAST: 6, HIT: 7, DOWN: 8, STUN: 9, FROZEN: 10, CHEER: 11, SAD: 12, ULT: 13, BLINK: 14, HOLD: 15, DIVE: 16, THROW: 17, READY: 18, POSE: 19 };
export const PH = { INTRO: 0, READY: 1, PLAY: 2, GOAL: 3, REPLAY: 4, END: 5 };
export const EV = { KICK: 1, PASS: 2, TACKLE: 3, STEAL: 4, HIT: 5, TRAP: 6, BOUNCE: 7, POST: 8, SAVE: 9, GOAL: 10, WHISTLE: 11, SKILL: 12, STUN: 13, WALLHIT: 14, ULT: 15, CATCH: 16, THROW: 17, HOOKHIT: 18, CALL: 19, END: 20, BREAK: 21, BLOCK: 22, SHOCK: 23, KO: 24, ASSIST: 25, DECOY: 26, NEARMISS: 27, GUARD: 28 };
export const OB = { WALL: 1, FIRE: 2, HOOK: 3, STAR: 4, DECOY: 5, SHOCK: 6 };
export const BM = { NONE: 0, FLAME: 1, CURVE: 2, METEOR: 3, WHIRL: 4, FISH: 5, MIRROR: 6 };
// 英雄数值：speed 移速, pow 射门, tk 铲球距离, st 体力, cd 技能冷却
export const KIT = [
  { speed: 5.25, pow: 1.04, tk: 3.1, st: 100, cd: 12.5, sk: '烈羽突袭', sd: '向前突进并留下火线。带球时能冲开对手，无球时撞到持球人会把球断下。', ult: '凤凰抽射', ud: '火鸟护球直线轰门，沿途撞飞所有人。' },
  { speed: 5.45, pow: 1.04, tk: 3.8, st: 115, cd: 9, sk: '冰晶壁', sd: '在前方升起弧形冰墙，挡住对手和对方踢来的球，队友可以穿过。', ult: '极光弧线', ud: '大弧度绕过人墙，碰到球的门将会被冻住。' },
  { speed: 4.85, pow: 1.10, tk: 3.9, st: 115, cd: 11, sk: '震岳踏', sd: '跃起重踏，震晕周围对手并把球震离脚下。', ult: '陨星重炮', ud: '高吊砸向球门，落地冲击波震开门将。' },
  { speed: 5.6, pow: .96, tk: 3.1, st: 110, cd: 9, sk: '瞬风步', sd: '带球瞬移一段距离，之后短暂加速。', ult: '回旋风弹', ud: '蛇形旋风球，靠近的对手会被卷开。' },
  { speed: 5.3, pow: 1.0, tk: 3.4, st: 105, cd: 11, sk: '甩竿钓球', sd: '甩出鱼钩，钩到球直接拉回，钩到持球人连球一起抢走。', ult: '飞鱼跃门', ud: '球化作飞鱼贴地弹跳，高低难测。' },
  { speed: 5.3, pow: 1.03, tk: 3.3, st: 105, cd: 8.8, sk: '魂火弹', sd: '掷出一颗魂火骷髅头，吓晕命中的第一个对手。', ult: '三魂夺门', ud: '一球化三，两个是幽灵，只有一个是真的。' },
];
const cl = (v, a, b) => v < a ? a : v > b ? b : v, hyp = Math.hypot, lerp = (a, b, t) => a + (b - a) * t;
export const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
export const newInput = () => ({ mx: 0, mz: 0, sprint: 0, ax: 0, az: 0, chg: 0, hold: 0, c1: 0, c2: 0, c3: 0, c4: 0, seq: 0 });
// 移动规则单独导出，客户端预测用同一份
export function moveSpeed(p, sprinting) { const k = KIT[p.hero]; let v = k.speed * (p.has ? .87 : .94); if (sprinting) v *= p.has ? 1.36 : 1.40; if (p.slow > 0) v *= .55; if (p.haste > 0) v *= 1.28; if (p.charging) v *= .72; return v; }
export function stepMove(p, mx, mz, sprint, dt) {
  const m = Math.min(1, hyp(mx, mz)), sp = sprint && m > .2 && p.stam > 0, v = moveSpeed(p, sp) * m, a = m > .05 ? 1 - Math.exp(-dt * (p.has ? 9 : 12)) : 1 - Math.exp(-dt * 11); const l = m > .05 ? 1 / hyp(mx, mz) : 0;
  p.vx += (mx * l * v - p.vx) * a; p.vz += (mz * l * v - p.vz) * a; if (m > .05) { const d = wrap(Math.atan2(mx, mz) - p.face); p.face = wrap(p.face + d * (1 - Math.exp(-dt * (p.has ? 11 : 15)))); } p.x += p.vx * dt; p.z += p.vz * dt; confine(p, F.PR); return sp;
}
// 圆角矩形边界。球门口留缺口（只对球）
export function confine(o, r, ball) {
  const hx = F.HX - r, hz = F.HZ - r; if (ball && Math.abs(o.z) < F.GW - r * .3 && o.y < F.GH - r * .3 && Math.abs(o.x) > hx - .6) return 0; let nx = 0, nz = 0, R = F.R, cx = F.HX - R, cz = F.HZ - R, ax = Math.abs(o.x), az = Math.abs(o.z), sx = Math.sign(o.x) || 1, sz = Math.sign(o.z) || 1;
  if (ax > cx && az > cz) { const dx = ax - cx, dz = az - cz, d = hyp(dx, dz); if (d > R - r) { nx = dx / d; nz = dz / d; o.x = sx * (cx + nx * (R - r)); o.z = sz * (cz + nz * (R - r)); nx *= sx; nz *= sz; } } else { if (ax > hx) { o.x = sx * hx; nx = sx; } if (az > hz) { o.z = sz * hz; nz = sz; } }
  if (!nx && !nz) return 0; const vn = o.vx * nx + o.vz * nz; if (vn > 0) { const e = ball ? 1.72 : 1; o.vx -= vn * nx * e; o.vz -= vn * nz * e; } return ball ? Math.max(vn, .01) : 1;
}
export class Sim {
  constructor(slots, opt = {}) { // slots: 6 个 {hero,name,bot,lvl}，0-2 蓝 3-5 红
    this.seed = opt.seed ?? 12345; this.goalCap = opt.goals ?? 4; this.len = (opt.minutes ?? 6) * 60; this.tick = 0; this.phase = PH.INTRO; this.pt = 0; this.clock = this.len; this.score = [0, 0]; this.ev = []; this.eid = 0; this.obj = []; this.oid = 0; this.over = 0; this.golden = 0; this.kickTeam = this.rnd() < .5 ? 0 : 1; this.skip = {};
    this.P = slots.map((s, i) => ({ id: i, team: i < 3 ? 0 : 1, hero: s.hero, name: s.name, bot: !!s.bot, lvl: s.lvl ?? 1, x: 0, z: 0, vx: 0, vz: 0, face: 0, st: ST.RUN, t: 0, dur: 0, stam: 100, sdelay: 0, cd: 0, tcd: 0, en: 0, slow: 0, haste: 0, inv: 0, grd: 0, has: false, charging: 0, spr: 0, in: newInput(), pv: newInput(), ai: {}, stat: { g: 0, a: 0, sh: 0, on: 0, ps: 0, pc: 0, tk: 0, sk: 0, dist: 0 }, act: null }));
    this.K = [0, 1].map(t => ({ id: 6 + t, team: t, x: 0, z: 0, vx: 0, vz: 0, y: 0, face: 0, st: ST.READY, t: 0, dur: 0, dz: 0, dy: 0, react: 0, plan: null, frozen: 0, stat: { sv: 0 } })); this.B = { x: 0, y: F.BR, z: 0, vx: 0, vy: 0, vz: 0, own: -1, last: -1, prev: -1, touchT: 0, mode: 0, mt: 0, sx: 0, spin: 0, to: -1, shot: 0, seed: 0 }; this.place(); this.emit(EV.WHISTLE, 9);
  }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  rr(a, b) { return a + (b - a) * this.rnd(); }
  emit(t, a = 0, b = 0, x = this.B?.x || 0, z = this.B?.z || 0) { this.ev.push({ id: this.eid = (this.eid + 1) & 0xffff, tk: this.tick, t, a, b, x, z }); if (this.ev.length > 24) this.ev.shift(); }
  dir(t) { return t ? -1 : 1; } // 进攻方向
  ent(i) { return i < 6 ? this.P[i] : this.K[i - 6]; }
  place() { // 开球站位
    const B = this.B, kt = this.kickTeam; Object.assign(B, { x: 0, y: F.BR, z: 0, vx: 0, vy: 0, vz: 0, own: -1, last: -1, prev: -1, mode: 0, mt: 0, to: -1, shot: 0 }); this.obj = [];
    const kp = [[1.15, 0], [5.6, -5.2], [6.4, 5.0]], df = [[5.2, 0], [7.4, -4.4], [8.2, 4.6]];
    this.P.forEach((p, i) => { const k = p.team == kt ? kp[i % 3] : df[i % 3], d = this.dir(p.team); Object.assign(p, { x: -d * k[0], z: k[1] * d, vx: 0, vz: 0, face: Math.PI / 2 * d, st: ST.READY, t: 0, has: false, act: null, charging: 0, stam: 100, slow: 0, haste: 0, inv: 0, grd: 0, tcd: 0 }); p.pv = { ...p.in }; p.ai = {}; });
    this.K.forEach(k => { const d = this.dir(k.team); Object.assign(k, { x: -d * (F.HX - .9), z: 0, y: 0, vx: 0, vz: 0, face: Math.PI / 2 * d, st: ST.READY, t: 0, plan: null, frozen: 0 }); });
  }
  setPhase(p) { this.phase = p; this.pt = 0; this.skip = {}; }
  // ---------- 主循环 ----------
  step() {
    this.tick++; this.pt += DT; const ph = this.phase;
    if (ph == PH.INTRO) { if (this.pt > 5.2 || this.allSkip()) { this.place(); this.setPhase(PH.READY); this.emit(EV.WHISTLE, 3); } return; }
    if (ph == PH.READY) { this.P.forEach(p => p.pv = { ...p.in, hold: 0 }); if (this.pt > 2.4) { this.setPhase(PH.PLAY); this.P.forEach(p => { p.st = ST.RUN; }); this.emit(EV.WHISTLE, 1); } return; }
    if (ph == PH.GOAL) { this.P.forEach(p => { p.t += DT; p.vx *= .9; p.vz *= .9; p.x += p.vx * DT; p.z += p.vz * DT; confine(p, F.PR); }); this.K.forEach(k => { k.t += DT; }); this.ballFly(); if (this.pt > 2.9) { if (this.score[0] >= this.goalCap || this.score[1] >= this.goalCap || this.golden) this.finish(); else this.setPhase(PH.REPLAY); } return; }
    if (ph == PH.REPLAY) { if (this.pt > 5.2 || (this.pt > .4 && this.allSkip())) { this.kickTeam = 1 - this.lastTeam; this.place(); this.setPhase(PH.READY); this.emit(EV.WHISTLE, 3); } return; }
    if (ph == PH.END) { this.P.forEach(p => p.t += DT); this.K.forEach(k => k.t += DT); return; }
    this.clock = Math.max(0, this.clock - DT);
    for (const p of this.P) this.stepPlayer(p); this.collide(); for (const k of this.K) this.stepKeeper(k); this.stepObj(); this.stepBall();
    if (this.clock <= 0 && !(this.B.shot && this.B.own < 0 && this.B.touchT < 1.6)) this.finish(); // 射门在空中时等球落定
  }
  allSkip() { const h = this.P.filter(p => !p.bot); return h.length > 0 && h.every(p => p.in.c2 != p.pv.c2 || this.skip[p.id]) || (h.forEach(p => { if (p.in.c2 != p.pv.c2) this.skip[p.id] = 1; }), false); }
  finish() { if (this.phase == PH.END) return; this.setPhase(PH.END); const [a, b] = this.score, w = a == b ? -1 : a > b ? 0 : 1; this.win = w; this.P.forEach(p => { p.st = w < 0 ? ST.READY : p.team == w ? ST.CHEER : ST.SAD; p.t = 0; p.has = false; p.vx = p.vz = 0; }); this.K.forEach(k => { k.st = w < 0 ? ST.READY : k.team == w ? ST.CHEER : ST.SAD; k.t = 0; }); this.B.own = -1; this.emit(EV.END, w + 1); }
  // 房主掉线时，从最后一份快照接管比赛
  restore(w) {
    Object.assign(this, { tick: w.tick, phase: w.ph, pt: w.pt, clock: w.clock, score: [...w.score], lastTeam: w.lt, scorer: w.sc, assist: w.as, own: w.own, win: w.win }); const cut = [ST.KICK, ST.PASS, ST.CAST, ST.ULT, ST.BLINK, ST.STOMP, ST.DASH, ST.TACKLE];
    w.p.forEach((q, i) => { const p = this.P[i]; Object.assign(p, { x: q.x, z: q.z, vx: q.vx, vz: q.vz, face: q.face, st: cut.includes(q.st) ? ST.RUN : q.st, t: q.t, dur: q.dur, stam: q.stam, cd: q.cd, tcd: q.tcd, en: q.en, act: null }); p.pv = { ...p.in }; }); w.k.forEach((q, i) => Object.assign(this.K[i], q)); Object.assign(this.B, w.b, { prev: -1, touchT: 1, spin: 0, mode: 0 }); if (this.B.own >= 0 && this.B.own < 6) this.P[this.B.own].has = true; this.eid = w.ev.length ? w.ev[w.ev.length - 1].id : 0; this.ev = [...w.ev];
  }
  // ---------- 球员 ----------
  set(p, st, dur) { p.st = st; p.t = 0; p.dur = dur; if (st != ST.RUN) p.charging = 0; }
  stepPlayer(p) {
    const I = p.in, V = p.pv, B = this.B, k = KIT[p.hero]; p.t += DT; p.has = B.own == p.id; for (const q of ['cd', 'tcd', 'slow', 'haste', 'inv', 'grd']) if (p[q] > 0) p[q] = Math.max(0, p[q] - DT); p.en = Math.min(100, p.en + DT * .52);
    const e1 = I.c1 != V.c1, e2 = I.c2 != V.c2, e3 = I.c3 != V.c3, e4 = I.c4 != V.c4; V.c1 = I.c1; V.c2 = I.c2; V.c3 = I.c3; V.c4 = I.c4;
    if (e1) p.buf = [1, .22]; else if (e2) p.buf = [2, .22, I.chg]; else if (e3) p.buf = [3, .18]; else if (e4) p.buf = [4, .3]; else if (p.buf && (p.buf[1] -= DT) <= 0) p.buf = null; // 输入缓冲：动作后摇中按下也会接上
    const free = p.st == ST.RUN, al = hyp(I.ax, I.az), ax = al > .2 ? I.ax / al : Math.sin(p.face), az = al > .2 ? I.az / al : Math.cos(p.face);
    if (free) {
      p.charging = I.hold && p.has ? Math.min(1, p.charging + DT / .8) : 0; const x0 = p.x, z0 = p.z, sp = stepMove(p, I.mx, I.mz, I.sprint, DT); p.stat.dist += hyp(p.x - x0, p.z - z0); p.spr = sp ? 1 : 0; if (sp) { p.stam = Math.max(0, p.stam - DT * 26 * 100 / k.st); p.sdelay = .5; } else if ((p.sdelay -= DT) <= 0) p.stam = Math.min(100, p.stam + DT * 17);
      if (p.buf) { const b = p.buf[0], cg = p.buf[2]; p.buf = null; const au = p.bot ? null : this.auto(p, b, ax, az, al > .2), ux = au ? au[0] : ax, uz = au ? au[1] : az; if (b == 1 && p.cd <= 0) this.skill(p, ux, uz); else if (b == 2) { if (p.has) this.startKick(p, ax, az, cg, al > .2); else if (p.tcd <= 0) this.tackle(p, ux, uz); } else if (b == 3) { if (p.has) this.startPass(p, ax, az, al > .2); else { this.emit(EV.CALL, p.id, 0, p.x, p.z); p.call = this.tick; } } else if (b == 4 && p.en >= 100 && p.has) this.ult(p, ax, az); }
      return;
    }
    p.spr = 0; const A = p.act;
    switch (p.st) {
      case ST.KICK: case ST.ULT: p.vx *= .92; p.vz *= .92; this.adv(p); if (A && p.t >= A.at) { p.act = null; this.shoot(p, A); } if (p.t >= p.dur) this.set(p, ST.RUN); break;
      case ST.PASS: p.vx *= .95; p.vz *= .95; this.adv(p); if (A && p.t >= A.at) { p.act = null; this.doPass(p, A); } if (p.t >= p.dur) this.set(p, ST.RUN); break;
      case ST.TACKLE: { const u = p.t / .62, v = k.tk / .34 * (u < .6 ? 1 : u < .72 ? .35 : .08); p.vx = Math.sin(p.face) * v; p.vz = Math.cos(p.face) * v; this.adv(p); if (u < .62) this.dashHit(p, .58, 0); else if (A && !A.won && !A.late) { A.late = 1; p.dur = .92; } if (p.t >= p.dur) this.set(p, ST.RUN); break; }
      case ST.DASH: { const u = p.t / p.dur, v = 15.5 * (u < .8 ? 1 : .5); p.vx = Math.sin(p.face) * v; p.vz = Math.cos(p.face) * v; this.adv(p); this.dashHit(p, .92, 1); if (p.t >= p.dur) { p.vx *= .4; p.vz *= .4; this.set(p, ST.RUN); } break; }
      case ST.STOMP: if (p.t < .34) { p.vx = Math.sin(p.face) * A.v; p.vz = Math.cos(p.face) * A.v; this.adv(p); } else { p.vx = p.vz = 0; if (A && !A.done) { A.done = 1; this.stomp(p); } } if (p.t >= p.dur) { p.act = null; this.set(p, ST.RUN); } break;
      case ST.CAST: p.vx *= .88; p.vz *= .88; this.adv(p); if (A && p.t >= A.at) { p.act = null; A.fn(); } if (p.t >= p.dur) this.set(p, ST.RUN); break;
      case ST.BLINK: if (A && p.t >= A.at) { p.x = A.x; p.z = A.z; confine(p, F.PR); if (p.has) { B.x = p.x + Math.sin(p.face) * .6; B.z = p.z + Math.cos(p.face) * .6; } p.act = null; p.haste = 1.3; this.emit(EV.SKILL, p.id, 9, p.x, p.z); } if (p.t >= p.dur) this.set(p, ST.RUN); break;
      default: { const f = Math.exp(-DT * (p.st == ST.HIT ? 6 : 4.5)); p.vx *= f; p.vz *= f; this.adv(p); if (p.t >= p.dur) { this.set(p, ST.RUN); p.inv = Math.max(p.inv, .35); } }
    }
  }
  adv(p) { p.x += p.vx * DT; p.z += p.vz * DT; confine(p, F.PR); }
  loose(p, vx, vz, vy = 2.2) { const B = this.B; if (B.own != p.id) return; this.free(p.id); B.vx = vx; B.vz = vz; B.vy = vy; }
  free(by) { const B = this.B; B.own = -1; B.prev = B.last; B.last = by; B.touchT = 0; B.mode = 0; B.mt = 0; B.spin = 0; B.to = -1; B.shot = 0; this.P.forEach(p => p.has = false); }
  hurt(q, st, dur, nx, nz, push, by) { // 对球员施加控制；返回是否生效
    if (q.inv > 0 || q.st == ST.DOWN) return false; if (this.B.own == q.id) this.loose(q, nx * 3 + this.rr(-1.5, 1.5), nz * 3 + this.rr(-1.5, 1.5), 3); this.set(q, st, dur); q.act = null; q.vx = nx * push; q.vz = nz * push; this.emit(st == ST.STUN ? EV.STUN : EV.HIT, q.id, by, q.x, q.z); return true;
  }
  // 真人点按时的辅助瞄准：铲球朝持球人或散球，技能朝持球人或身前最近的对手
  auto(p, b, ax, az, aimed) {
    const B = this.B, C = B.own >= 0 && B.own < 6 && this.P[B.own].team != p.team ? this.P[B.own] : null, L = B.own < 0 && !B.mode && B.y < 1.4 ? B : null, to = (o, t, R, cone) => { const dx = o.x + o.vx * t - p.x, dz = o.z + o.vz * t - p.z, l = hyp(dx, dz); return l < .3 || l > R || (ax * dx + az * dz) / l < cone ? null : [dx / l, dz / l]; }, k = KIT[p.hero].tk;
    if (b == 2) return p.has ? null : C ? to(C, .15, k + 1.6, aimed ? .50 : -.3) : L ? to(L, .13, k + 1.2, aimed ? .50 : -.3) : null; if (b != 1 || aimed) return null;
    let N = C; if (!N) { let d = 11; for (const q of this.P) if (q.team != p.team && q.inv <= 0) { const e = hyp(q.x - p.x, q.z - p.z); if (e < d && (ax * (q.x - p.x) + az * (q.z - p.z)) / (e || 1) > .1) { d = e; N = q; } } } const D = N ? hyp(N.x - p.x, N.z - p.z) : 9;
    switch (p.hero) { case 0: return p.has ? null : C ? to(C, D / 15, 8, -.2) : L ? to(L, .2, 7, .2) : null; case 1: return N && (C || !p.has || D < 5) ? to(N, .3, 9, p.has ? .1 : -.3) : null; case 2: return p.has ? null : C || L ? to(C || L, .3, 7, -.3) : null; case 4: return C ? to(C, .16 + D / 23, 11, -.2) : L ? to(L, .16 + hyp(L.x - p.x, L.z - p.z) / 23, 11, -.2) : null; case 5: return N ? to(N, .15 + D / 14.5, 12.5, C ? -.3 : .1) : null; } return null;
  }
  gain(p, n) { if (p) p.en = Math.min(100, p.en + n); }
  dashHit(p, r, fire) {
    const B = this.B, fx = Math.sin(p.face), fz = Math.cos(p.face), hx = p.x + fx * .45, hz = p.z + fz * .45; p.act ||= { hit: {} };
    if (B.own < 0 && B.y < 1.1 && hyp(B.x - hx, B.z - hz) < (fire ? r : .80) && B.mode == 0) { p.act.won = 1; this.take(p); return; }
    for (const q of this.P) { if (q.team == p.team || p.act.hit[q.id]) continue; const dx = q.x - hx, dz = q.z - hz, d = hyp(dx, dz); if (d > r + .12) continue; p.act.hit[q.id] = 1; const had = B.own == q.id; if (q.inv > 0 || (had && q.st == ST.DASH)) continue; if (had && !fire && q.grd > 0) { this.emit(EV.GUARD, q.id, p.id, q.x, q.z); continue; } p.act.won = 1; const nx = d ? dx / d : fx, nz = d ? dz / d : fz; if (had) { this.free(q.id); this.take(p); this.emit(EV.STEAL, p.id, q.id, q.x, q.z); p.stat.tk++; this.gain(p, 6); } this.set(q, had || fire ? ST.DOWN : ST.HIT, had || fire ? .95 : .5); q.act = null; q.vx = nx * 5.5 + fx * 2; q.vz = nz * 5.5 + fz * 2; this.emit(EV.HIT, q.id, p.id, q.x, q.z); }
  }
  tackle(p, ax, az) { p.face = Math.atan2(ax, az); p.act = { hit: {} }; p.tcd = TCD; this.set(p, ST.TACKLE, .62); this.emit(EV.TACKLE, p.id, 0, p.x, p.z); }
  take(p) { const B = this.B; B.own = p.id; B.prev = B.last; B.last = p.id; B.touchT = 0; B.mode = 0; B.shot = 0; B.vy = 0; p.has = true; p.ai.hold = 0; p.inv = Math.max(p.inv, .28); p.grd = GRD; }
  // ---------- 射门 / 传球 ----------
  startKick(p, ax, az, chg, aimed) {
    const d = this.dir(p.team), gx = d * F.HX; let tx = ax, tz = az; const toG = hyp(gx - p.x, p.z);
    if (!aimed) { const k = this.K[1 - p.team], a = Math.atan2(ax, az), g = Math.atan2(gx - p.x, -p.z); if (Math.abs(wrap(a - g)) < 1.15 && toG < 24) { const side = k.z > .25 ? -1 : k.z < -.25 ? 1 : Math.sign(p.z || .1) * -1, z = side * (F.GW - .55); const L = hyp(gx - p.x, z - p.z); tx = (gx - p.x) / L; tz = (z - p.z) / L; } }
    else { const L = hyp(tx, tz); tx /= L; tz /= L; if (tx * d > .2) { const z = p.z + tz / tx * (gx - p.x); if (Math.abs(z) < F.GW + 1.3 && Math.abs(z) > F.GW - .45) { const zz = Math.sign(z) * (F.GW - .45), l = hyp(gx - p.x, zz - p.z); tx = (gx - p.x) / l; tz = (zz - p.z) / l; } } }
    p.face = Math.atan2(tx, tz); p.act = { at: .13, tx, tz, chg: cl(chg || 0, 0, 1) }; this.set(p, ST.KICK, .40);
  }
  shoot(p, A) {
    const B = this.B; if (B.own != p.id) return; const k = KIT[p.hero], d = this.dir(p.team), c = A.chg, v = (16.5 + 8.5 * c) * k.pow, dist = Math.max(3, (d * F.HX - p.x) / Math.max(.25, A.tx * d)); this.free(p.id); B.x = p.x + A.tx * .7; B.z = p.z + A.tz * .7; confine(B, F.BR, 1); B.y = .35;
    const er = (1 - c * .3) * .022; const a = Math.atan2(A.tx, A.tz) + this.rr(-er, er); B.vx = Math.sin(a) * v; B.vz = Math.cos(a) * v; const T = dist / v; B.vy = cl((lerp(.6, 1.75, this.rnd()) + c * .25 - .35) / T + 9 * T, 1.5, 7.2); B.shot = 1; B.touchT = 0; p.stat.sh++; p.lastShot = this.tick; this.emit(EV.KICK, p.id, Math.round(c * 100)); this.gain(p, 3);
    if (A.ult) this.launchUlt(p, A);
  }
  target(p, ax, az, aimed) { // 选接球人
    let best = null, bs = -9; for (const q of this.P) { if (q.team != p.team || q == p || q.st == ST.DOWN || q.st == ST.STUN || q.st == ST.FROZEN) continue; const dx = q.x - p.x, dz = q.z - p.z, L = hyp(dx, dz) || 1, c = (dx * ax + dz * az) / L; let lane = 0; for (const o of this.P) if (o.team != p.team) { const t = cl(((o.x - p.x) * dx + (o.z - p.z) * dz) / (L * L), 0, 1), dd = hyp(p.x + dx * t - o.x, p.z + dz * t - o.z); if (t > .1 && dd < 1.5) lane -= .5; } const s = c * (aimed ? 2.6 : 1.2) - Math.abs(L - 9) * .035 + lane * .5 + (q.call && this.tick - q.call < 120 ? 1.1 : 0) + (q.bot ? 0 : .12); if (s > bs) { bs = s; best = q; } } return best;
  }
  startPass(p, ax, az, aimed) { const q = this.target(p, ax, az, aimed); p.act = { at: .09, q: q ? q.id : -1, ax, az }; if (q) p.face = Math.atan2(q.x + q.vx * .3 - p.x, q.z + q.vz * .3 - p.z); else p.face = Math.atan2(ax, az); this.set(p, ST.PASS, .28); }
  doPass(p, A) {
    const B = this.B; if (B.own != p.id) return; let tx = p.x + A.ax * 9, tz = p.z + A.az * 9; const q = A.q >= 0 ? this.P[A.q] : null; let v = 14.5; if (q) { let T = hyp(q.x - p.x, q.z - p.z) / v; for (let i = 0; i < 3; i++) { tx = q.x + q.vx * T * .85; tz = q.z + q.vz * T * .85; T = hyp(tx - p.x, tz - p.z) / v; } tx = cl(tx, -F.HX + 1, F.HX - 1); tz = cl(tz, -F.HZ + 1, F.HZ - 1); }
    const dx = tx - p.x, dz = tz - p.z, L = hyp(dx, dz) || 1; v = cl(10.5 + L * .45, 11.5, 18); this.free(p.id); B.to = q ? q.id : -1; B.x = p.x + dx / L * .65; B.z = p.z + dz / L * .65; confine(B, F.BR, 1); B.y = .3; B.vx = dx / L * v; B.vz = dz / L * v; B.vy = 0; if (q && L > 6) { for (const o of this.P) if (o.team != p.team) { const t = ((o.x - p.x) * dx + (o.z - p.z) * dz) / (L * L); if (t > .12 && t < .8 && hyp(p.x + dx * t - o.x, p.z + dz * t - o.z) < 1.1) { B.vy = 5.4; break; } } } p.stat.ps++; this.emit(EV.PASS, p.id, q ? q.id : 15);
  }
  // ---------- 技能 ----------
  skill(p, ax, az) {
    const B = this.B, f = Math.atan2(ax, az); p.cd = KIT[p.hero].cd; p.stat.sk++; p.face = f; this.emit(EV.SKILL, p.id, 0, p.x, p.z); const spot = d => [p.x + ax * d, p.z + az * d];
    switch (p.hero) {
      case 0: p.act = { hit: {} }; this.set(p, ST.DASH, .37); p.inv = .37; for (let i = 0; i < 3; i++) this.add(OB.FIRE, p, p.x + ax * (1.1 + i * 1.75), p.z + az * (1.1 + i * 1.75), f, 2.4, { delay: .06 + i * .1 }); break;
      case 1: this.cast(p, .16, .42, () => { const [x, z] = spot(3.1); this.add(OB.WALL, p, x, z, f, 3.5); }); break;
      case 2: { const dx = p.has ? 0 : 2.4; p.act = { v: dx / .34 }; this.set(p, ST.STOMP, .72); p.inv = .34; break; }
      case 3: p.act = { at: .10, x: cl(p.x + ax * 5, -F.HX + .5, F.HX - .5), z: cl(p.z + az * 5, -F.HZ + .5, F.HZ - .5) }; this.set(p, ST.BLINK, .22); p.inv = .4; break;
      case 4: this.cast(p, .16, .55, () => this.add(OB.HOOK, p, p.x + ax * .6, p.z + az * .6, f, .9, { vx: ax * 23, vz: az * 23, back: 0 })); break;
      case 5: this.cast(p, .15, .40, () => this.add(OB.STAR, p, p.x + ax * .8, p.z + az * .8, f, .85, { vx: ax * 14.5, vz: az * 14.5 })); break;
    }
  }
  cast(p, at, dur, fn) { p.act = { at, fn }; this.set(p, ST.CAST, dur); }
  add(t, p, x, z, a, life, o = {}) { const ob = { t, id: this.oid = (this.oid + 1) & 255, by: p.id, team: p.team, x, z, a, life, age: 0, ...o }; this.obj.push(ob); return ob; }
  stomp(p) {
    this.emit(EV.SHOCK, p.id, 0, p.x, p.z); const B = this.B; for (const q of this.P) if (q.team != p.team) { const dx = q.x - p.x, dz = q.z - p.z, d = hyp(dx, dz) || 1; if (d < 3.5) { const had = B.own == q.id; if (this.hurt(q, ST.STUN, 1.05, dx / d, dz / d, 3, p.id) && had) this.gain(p, 8); } }
    if (B.own < 0 && !B.mode && hyp(B.x - p.x, B.z - p.z) < 3.5 && B.y < 1.2) { const dx = p.x - B.x, dz = p.z - B.z; B.vx = dx * 1.8; B.vz = dz * 1.8; B.vy = 4.5; B.last = p.id; B.touchT = 0; B.shot = 0; }
  }
  stepObj() {
    const B = this.B; for (const o of this.obj) {
      o.age += DT; if (o.delay > 0) { o.delay -= DT; o.age = 0; continue; }
      if (o.t == OB.FIRE) { for (const q of this.P) if (q.team != o.team && hyp(q.x - o.x, q.z - o.z) < 1.15 && q.inv <= 0) { q.slow = Math.max(q.slow, .5); if (B.own == q.id && !(o.h ||= {})[q.id]) { o.h[q.id] = 1; const s = q.vx * q.vx + q.vz * q.vz > 1; if (s) this.hurt(q, ST.HIT, .45, -Math.sin(q.face), -Math.cos(q.face), 2.5, o.by); } } }
      else if (o.t == OB.WALL) { if (o.age < .12) continue; for (const q of this.P) if (q.team != o.team) this.wallPush(o, q, F.PR); if (B.own < 0 && (B.last < 0 || this.ent(B.last).team != o.team)) { const s = this.wallPush(o, B, F.BR, B.y < 2.1); if (s > 2) { this.emit(EV.WALLHIT, 0, 0, B.x, B.z); if (B.mode) { o.age = o.life; this.emit(EV.BREAK, o.id, 0, o.x, o.z); } else B.touchT = 0; } } }
      else if (o.t == OB.STAR) { o.x += o.vx * DT; o.z += o.vz * DT; for (const q of this.P) if (q.team != o.team && hyp(q.x - o.x, q.z - o.z) < .85 && q.inv <= 0) { const had = B.own == q.id; this.hurt(q, ST.STUN, 1.25, Math.sin(o.a), Math.cos(o.a), 2, o.by); if (had) this.gain(this.P[o.by], 8); o.age = o.life; break; } if (Math.abs(o.x) > F.HX || Math.abs(o.z) > F.HZ) o.age = o.life; for (const w of this.obj) if (w.t == OB.WALL && w.team != o.team && this.wallPush(w, { x: o.x, z: o.z, vx: 0, vz: 0 }, .2)) o.age = o.life; }
      else if (o.t == OB.HOOK) this.stepHook(o);
      else if (o.t == OB.DECOY) { o.x += o.vx * DT; o.z += o.vz * DT; o.y = Math.max(.27, o.y + o.vy * DT); o.vy -= 9.8 * DT; if (Math.abs(o.x) > F.HX - .4 || Math.abs(o.z) > F.HZ) { o.age = o.life; this.emit(EV.DECOY, o.id, 0, o.x, o.z); } }
    }
    this.obj = this.obj.filter(o => o.age < o.life);
  }
  // 弧形冰墙：沿局部横向 5 米，弧高 .7
  wallPush(o, q, r, ok = true) {
    if (!ok) return 0; const s = Math.sin(o.a), c = Math.cos(o.a), dx = q.x - o.x, dz = q.z - o.z, u = dx * c - dz * s; if (Math.abs(u) > 2.6 + r) return 0; const v = dx * s + dz * c, cv = -.11 * u * u, d = v - cv, th = .32 + r; if (Math.abs(d) >= th) return 0; const sg = d >= 0 ? 1 : -1; let nx = (s + .22 * u * c) * sg, nz = (c - .22 * u * s) * sg; const l = hyp(nx, nz); nx /= l; nz /= l; q.x += nx * (th - Math.abs(d)); q.z += nz * (th - Math.abs(d)); const vn = q.vx * nx + q.vz * nz; if (vn < 0) { const e = r == F.BR ? 1.6 : 1; q.vx -= vn * nx * e; q.vz -= vn * nz * e; } return Math.max(.01, -vn);
  }
  stepHook(o) {
    const B = this.B, p = this.P[o.by]; if (o.back == 0) {
      o.x += o.vx * DT; o.z += o.vz * DT; let hit = 0; if (B.own < 0 && !B.mode && B.y < 1.8 && hyp(B.x - o.x, B.z - o.z) < 1.15) hit = 1; else for (const q of this.P) if (q.team != o.team && q.inv <= 0 && hyp(q.x - o.x, q.z - o.z) < .95) { if (B.own == q.id) { this.free(q.id); this.set(q, ST.HIT, .55); q.vx = -Math.sin(o.a) * 4; q.vz = -Math.cos(o.a) * 4; q.slow = 1.2; hit = 1; p.stat.tk++; this.gain(p, 8); this.emit(EV.STEAL, p.id, q.id, q.x, q.z); } else { this.hurt(q, ST.HIT, .45, -Math.sin(o.a), -Math.cos(o.a), 5, p.id); hit = 2; } break; }
      const K = this.K[1 - o.team]; if (!hit && B.own == K.id && hyp(K.x - o.x, K.z - o.z) < .9) hit = 2; if (hit || o.age > .44 || Math.abs(o.x) > F.HX || Math.abs(o.z) > F.HZ) { o.back = hit == 1 ? 2 : 1; if (hit == 1) { B.last = p.id; B.touchT = 0; B.shot = 0; this.emit(EV.HOOKHIT, p.id, 0, o.x, o.z); } o.life = o.age + .6; }
    } else { const dx = p.x - o.x, dz = p.z - o.z, L = hyp(dx, dz) || 1, v = 21; o.x += dx / L * v * DT; o.z += dz / L * v * DT; if (o.back == 2) { if (B.own >= 0) o.back = 1; else { B.x = o.x; B.z = o.z; B.y = .4 + Math.sin(Math.min(1, L / 8) * 3.1) * .8; B.vx = B.vz = B.vy = 0; B.touchT = 0; if (L < 1.1) { if (p.st == ST.CAST) this.set(p, ST.RUN); if (p.st == ST.RUN) { this.take(p); this.emit(EV.TRAP, p.id); } o.age = o.life; } } } else if (L < .8) o.age = o.life; }
  }
  // ---------- 必杀 ----------
  ult(p, ax, az) { const d = this.dir(p.team), gx = d * F.HX, k = this.K[1 - p.team]; let z = (k.z > 0 ? -1 : 1) * (F.GW - .8); const L = hyp(gx - p.x, z - p.z), g = [(gx - p.x) / L, (z - p.z) / L], fw = ax * g[0] + az * g[1]; let tx = g[0], tz = g[1]; if (fw < .55) { tx = ax; tz = az; } p.en = 0; p.face = Math.atan2(tx, tz); p.act = { at: .52, tx, tz, chg: 1, ult: 1 }; this.set(p, ST.ULT, .92); p.inv = .9; this.emit(EV.ULT, p.id, p.hero, p.x, p.z); }
  launchUlt(p, A) {
    const B = this.B, d = this.dir(p.team), dist = Math.max(3, Math.abs(d * F.HX - p.x) / Math.max(.3, Math.abs(A.tx))); B.mode = p.hero + 1; B.mt = 0; B.seed = this.rnd(); B.ox = A.tx; B.oz = A.tz; const sp = (v, vy) => { B.vx = A.tx * v; B.vz = A.tz * v; B.vy = vy; };
    switch (p.hero) {
      case 0: sp(25, 0); B.y = .8; break;
      case 1: { const s = B.z > 0 ? 1 : -1; B.sx = s * (this.rnd() < .5 ? 1 : -1); const a = Math.atan2(A.tx, A.tz) + B.sx * .42 * d; const v = 20; B.vx = Math.sin(a) * v; B.vz = Math.cos(a) * v; B.vy = cl(1.2 / (dist / v) + 4.4 * dist / v, 1, 7); B.spin = -B.sx * d * .84 / (dist / v) * 1.0; break; }
      case 2: { const T = cl(dist / 15, .8, 1.7); const v = (dist + .3) / T; sp(v, 0); B.vy = (1.1 - B.y) / T + .5 * 13 * T; B.gT = T; break; }
      case 3: sp(18.5, 0); B.y = .7; B.sx = this.rnd() < .5 ? 1 : -1; break;
      case 4: sp(19.5, 0); B.y = .3; break;
      case 5: { sp(20, cl(1.0 / (dist / 20) + 4.9 * dist / 20, 1, 6.5)); const real = Math.floor(this.rnd() * 3) - 1; const rot = (vx, vz, a) => [vx * Math.cos(a) + vz * Math.sin(a), vz * Math.cos(a) - vx * Math.sin(a)]; const sp3 = .15; const base = [B.vx, B.vz]; for (let i = -1; i <= 1; i++) { const [x, z] = rot(...base, i * sp3); if (i == real) { B.vx = x; B.vz = z; } else this.add(OB.DECOY, p, B.x, B.z, 0, 2.2, { vx: x, vz: z, y: B.y, vy: B.vy }); } break; }
    }
  }
  // ---------- 球 ----------
  stepBall() {
    const B = this.B; B.touchT += DT; if (B.own >= 0) {
      const p = this.ent(B.own); if (B.own < 6) { p.has = true; const sp = hyp(p.vx, p.vz), ph = this.tick * DT * (2.2 + sp * .5), lead = .66 + Math.min(1, sp / 7) * (.16 + .12 * Math.sin(ph * 6.28)); let tx = p.x + Math.sin(p.face) * lead, tz = p.z + Math.cos(p.face) * lead; const k = 1 - Math.exp(-DT * 22); const ox = B.x, oz = B.z; B.x += (tx - B.x) * k + p.vx * DT * (1 - k); B.z += (tz - B.z) * k + p.vz * DT * (1 - k); B.y += (F.BR - B.y) * k; confine(B, F.BR); B.vx = (B.x - ox) / DT; B.vz = (B.z - oz) / DT; B.vy = 0; } return;
    }
    if (this.obj.some(o => o.t == OB.HOOK && o.back == 2)) return; B.mt += DT; this.ballFly(); if (this.phase != PH.PLAY) return; this.touch();
  }
  ballFly() {
    const B = this.B, sub = 2, h = DT / sub; if (B.own >= 0) return; for (let i = 0; i < sub; i++) {
      const inGoal = Math.abs(B.x) > F.HX + .05 && Math.abs(B.z) < F.GW + .1; let g = 17;
      switch (B.mode) {
        case BM.FLAME: g = 0; B.y += ((.95 + .12 * Math.sin(B.mt * 20)) - B.y) * h * 6; B.vy = 0; break;
        case BM.CURVE: { g = 9; const a = B.spin * h; const x = B.vx * Math.cos(a) + B.vz * Math.sin(a); B.vz = B.vz * Math.cos(a) - B.vx * Math.sin(a); B.vx = x; break; }
        case BM.METEOR: g = 13; break;
        case BM.WHIRL: { g = 0; const w = Math.cos(B.mt * 11) * 11.5 * B.sx * Math.min(1, B.mt * 4); B.vx = B.ox * 18.5 - B.oz * w; B.vz = B.oz * 18.5 + B.ox * w; B.y = .75 + .35 * Math.sin(B.mt * 15); B.vy = 0; break; }
        case BM.FISH: { g = 0; const ph = B.mt * 3.1 + B.seed * .6; B.y = .3 + Math.abs(Math.sin(ph * 3.1416)) * 1.75; B.vy = 0; break; }
        case BM.MIRROR: g = 9.8; break; default: if (B.shot && B.touchT < 1.2) g = 18;
      }
      B.vy -= g * h; const ox = B.x; B.x += B.vx * h; B.z += B.vz * h; B.y += B.vy * h;
      if (B.y < F.BR) { B.y = F.BR; if (B.vy < -1.2) { if (B.vy < -3 && i == 0) this.emit(EV.BOUNCE, Math.round(-B.vy)); if (B.mode == BM.METEOR) this.meteor(); B.vy *= -.52; B.vx *= .9; B.vz *= .9; } else B.vy = 0; }
      const fr = B.mode ? 0 : B.y <= F.BR + .01 ? .85 : .10; const k = Math.exp(-fr * h), s0 = hyp(B.vx, B.vz); B.vx *= k; B.vz *= k; if (B.y <= F.BR + .01 && s0 < 1.2 && !B.mode) { const s = Math.max(0, s0 - 1.1 * h) / (s0 || 1); B.vx *= s; B.vz *= s; }
      if (inGoal) { const sx = Math.sign(B.x), bx = F.HX + F.GD - .3; if (Math.abs(B.x) > bx) { B.x = sx * bx; B.vx *= -.08; B.vz *= .5; B.mode = 0; } if (Math.abs(B.z) > F.GW - .28) { B.z = Math.sign(B.z) * (F.GW - .28); B.vz *= -.1; } if (B.y > F.GH - .3) { B.y = F.GH - .3; B.vy = Math.min(0, B.vy) * .2; } B.vx *= 1 - 2.2 * h; B.vz *= 1 - 2.2 * h; } else {
        this.posts(ox); const v = confine(B, F.BR, 1); if (v > 3) { this.emit(EV.WALLHIT, Math.round(v)); if (B.mode && B.mode != BM.WHIRL) { B.mode = 0; B.shot = 0; } else if (B.mode == BM.WHIRL) { B.mode = 0; } if (v > 6 && B.shot && Math.abs(Math.abs(B.x) - F.HX) < 1 && Math.abs(B.z) < F.GW + 2.2) this.emit(EV.NEARMISS); B.shot = 0; }
      }
    }
    if (this.phase == PH.PLAY && Math.abs(B.x) > F.HX + F.BR * .7 && Math.abs(B.z) < F.GW && B.y < F.GH) this.goal(B.x > 0 ? 0 : 1);
  }
  posts() { const B = this.B, r = F.BR + .09; if (Math.abs(Math.abs(B.x) - F.HX) > r) return; const px = Math.sign(B.x) * F.HX; for (const s of [-1, 1]) { const dx = B.x - px, dz = B.z - s * F.GW, d = hyp(dx, dz); if (d < r && B.y < F.GH + .1) { this.bnc(dx / d, 0, dz / d, r - d); return; } } if (Math.abs(B.z) < F.GW) { const dx = B.x - px, dy = B.y - F.GH, d = hyp(dx, dy); if (d < r) this.bnc(dx / d, dy / d, 0, r - d); } }
  bnc(nx, ny, nz, pen) { const B = this.B, v = B.vx * nx + B.vy * ny + B.vz * nz; B.x += nx * pen; B.y += ny * pen; B.z += nz * pen; if (v < 0) { B.vx -= 1.65 * v * nx; B.vy -= 1.65 * v * ny; B.vz -= 1.65 * v * nz; if (-v > 2) { this.emit(EV.POST, Math.round(-v)); B.mode = 0; } } }
  meteor() { const B = this.B; B.mode = 0; this.emit(EV.SHOCK, B.last, 1, B.x, B.z); for (const k of this.K) if (hyp(k.x - B.x, k.z - B.z) < 3.4) { k.st = ST.STUN; k.t = 0; k.dur = 1.1; k.plan = null; } for (const q of this.P) if (q.team != this.P[B.last]?.team) { const dx = q.x - B.x, dz = q.z - B.z, d = hyp(dx, dz) || 1; if (d < 3) this.hurt(q, ST.DOWN, .9, dx / d, dz / d, 7, B.last); } B.vx *= 1.05; }
  touch() {
    const B = this.B; if (B.own >= 0) return; const v = hyp(B.vx, B.vy, B.vz); let best = null, bd = 9;
    for (const p of this.P) {
      if ((p.id == B.last && B.touchT < .30) || p.st == ST.DOWN || p.st == ST.STUN || p.st == ST.FROZEN || (p.st == ST.HIT)) continue; const d = hyp(p.x - B.x, p.z - B.z); if (B.mode) { if (p.team != this.P[B.last]?.team && d < 1.05 && B.y < 1.7 && p.inv <= 0) { const nx = (p.x - B.x) / (d || 1), nz = (p.z - B.z) / (d || 1); this.hurt(p, B.mode == BM.CURVE ? ST.FROZEN : ST.DOWN, B.mode == BM.CURVE ? 1.0 : .95, nx, nz, B.mode == BM.CURVE ? 0 : 8, B.last); this.emit(EV.KO, p.id, B.last, p.x, p.z); } continue; }
      const mine = B.to == p.id, R = mine ? 1.15 : .82; if (d < R && B.y < 1.35 && d < bd) { bd = d; best = p; }
    }
    if (!best) return; const mine = B.to == best.id, same = B.last >= 0 && B.last < 6 && this.P[B.last].team == best.team; const lim = mine ? 30 : same ? 17.5 : 15.2;
    if (v > lim) { const nx = B.x - best.x, nz = B.z - best.z, l = hyp(nx, nz) || 1, vn = B.vx * nx / l + B.vz * nz / l; if (vn < 0) { B.vx = (B.vx - 1.5 * vn * nx / l) * .42; B.vz = (B.vz - 1.5 * vn * nz / l) * .42; B.vy = 3.4; B.shot = 0; B.prev = B.last; B.last = best.id; B.touchT = .1; this.emit(EV.BLOCK, best.id); if (v > 20) { this.set(best, ST.HIT, .35); best.vx = -nx / l * 3; best.vz = -nz / l * 3; } } return; }
    const from = B.last, pass = B.to >= 0 || (from >= 0 && from < 6 && this.P[from].team == best.team && from != best.id); this.take(best); if (pass && from >= 0 && from < 6 && this.P[from].team == best.team && from != best.id) { this.P[from].stat.pc++; this.gain(this.P[from], 3); best.recv = { from, tk: this.tick }; } this.emit(EV.TRAP, best.id); B.to = -1;
  }
  goal(team) {
    const B = this.B; this.score[team]++; this.lastTeam = team; let sc = B.last, own = 0; if (sc >= 6 || sc < 0 || this.P[sc].team != team) { own = sc >= 0 && sc < 6 && this.P[sc].team != team ? 1 : 0; const c = B.prev; if (c >= 0 && c < 6 && this.P[c].team == team) { sc = c; own = 0; } } this.scorer = sc; this.own = own; this.assist = -1;
    if (sc >= 0 && sc < 6 && !own) { const p = this.P[sc]; p.stat.g++; p.stat.on++; this.gain(p, 10); if (p.recv && this.tick - p.recv.tk < 420 && p.recv.from != sc) { this.assist = p.recv.from; this.P[this.assist].stat.a++; this.gain(this.P[this.assist], 10); } }
    this.P.forEach(p => { this.set(p, p.team == team ? ST.CHEER : ST.SAD, 9); p.act = null; }); this.K.forEach(k => { k.st = k.team == team ? ST.CHEER : ST.SAD; k.t = 0; }); this.emit(EV.GOAL, team, (sc < 0 ? 15 : sc) | (own << 4) | ((this.assist < 0 ? 7 : this.assist) << 5)); this.setPhase(PH.GOAL);
  }
  collide() { const P = this.P; for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) { const a = P[i], b = P[j]; if (a.st == ST.DOWN || b.st == ST.DOWN || a.st == ST.DASH || b.st == ST.DASH || a.st == ST.BLINK || b.st == ST.BLINK) continue; const dx = b.x - a.x, dz = b.z - a.z, d = hyp(dx, dz), m = F.PR * 2; if (d < m && d > 1e-4) { const wa = (a.hero == 2 ? .3 : .5), wb = (b.hero == 2 ? .3 : .5), s = (m - d) / d / (wa + wb) * .7; a.x -= dx * s * wa; a.z -= dz * s * wa; b.x += dx * s * wb; b.z += dz * s * wb; } } }
  // ---------- 门将 ----------
  stepKeeper(k) {
    const B = this.B, d = this.dir(k.team), gx = -d * F.HX; k.t += DT; const rel = (B.x - gx) * d;
    const mv = (tx, tz, v) => { const dx = tx - k.x, dz = tz - k.z, L = hyp(dx, dz), a = 1 - Math.exp(-DT * 11), s = Math.min(v, L * 7); k.vx += (L > .02 ? dx / L * s - k.vx : -k.vx) * a; k.vz += (L > .02 ? dz / L * s - k.vz : -k.vz) * a; k.x += k.vx * DT; k.z += k.vz * DT; };
    if (k.st == ST.STUN || k.st == ST.FROZEN) { if (k.t >= k.dur) { k.st = ST.READY; k.t = 0; } return; }
    if (k.st == ST.HOLD) { const low = k.dur > 1.2, h = low ? cl((k.t - .30) / .45, 0, 1) : 1, e = h * h * (3 - 2 * h); if (h < 1) { k.vx = k.vz = 0; } else mv(gx + d * 1.6, k.z * .9, 2.5); B.x = k.x + d * lerp(.40, .50, e); B.z = k.z + Math.sign(k.dz || 1) * .42 * (1 - e); B.y = lerp(.36, .82, e); B.vx = B.vz = B.vy = 0; k.face = Math.PI / 2 * d; if (k.t > k.dur) { k.st = ST.THROW; k.t = 0; } return; }
    if (k.st == ST.THROW) { if (k.t > .22 && B.own == k.id) { let best = null, bs = -99; for (const p of this.P) if (p.team == k.team) { let o = 9; for (const q of this.P) if (q.team != k.team) o = Math.min(o, hyp(q.x - p.x, q.z - p.z)); const L = hyp(p.x - k.x, p.z - k.z); const s = o * 1.1 - Math.abs(L - 9) * .22 + (p.call && this.tick - p.call < 150 ? 3 : 0); if (s > bs) { bs = s; best = p; } } const T = hyp(best.x - B.x, best.z - B.z) / 14, tx = best.x + best.vx * T * .7, tz = best.z + best.vz * T * .7, L = hyp(tx - B.x, tz - B.z) || 1; this.free(k.id); B.to = best.id; B.y = 1.3; B.vx = (tx - B.x) / L * 14; B.vz = (tz - B.z) / L * 14; B.vy = cl(L / 14 * 7.2, 2, 7.5); this.emit(EV.THROW, k.id, best.id); } if (k.t > .55) { k.st = ST.READY; k.t = 0; } return; }
    if (k.st == ST.DIVE) { const v = k.t < .36 ? k.dz / .36 : 0; k.z += v * DT; k.z = cl(k.z, -F.GW + .1, F.GW - .1); if (k.t < .54) this.keeperSave(k, 1); if (k.t >= k.dur) { k.st = ST.READY; k.t = 0; k.plan = null; } return; }
    // 站位：球与球门连线上，离门线 0.8-2.2 米
    const ang = Math.atan2(B.z, Math.max(1.2, rel)), out = cl(.75 + (14 - Math.min(14, rel)) * .06, .75, 1.7); let tz = cl(Math.sin(ang) * (out + 1.35), -F.GW + .55, F.GW - .55), tx = gx + d * out * (.55 + .45 * Math.cos(ang)); k.face = Math.atan2(B.x - k.x, B.z - k.z);
    const inc = -B.vx * d; let danger = B.own < 0 && inc > 7 && rel > 0 && rel < 26;
    if (danger) {
      const T = (B.x - (k.x + d * .2)) / -B.vx * 1; if (T > 0 && T < 1.4) {
        if (!k.plan || k.plan.touch != B.last + B.shot * 10) { const near = this.rr(.08, .18) + (B.mode ? .12 : 0); k.plan = { touch: B.last + B.shot * 10, wait: near, err: this.rr(-.34, .34) * (B.mode ? 1.6 : 1) + (!B.mode && hyp(B.vx, B.vz) > 18.5 && this.rnd() < .15 ? (this.rnd() < .5 ? -1 : 1) * this.rr(.9, 1.8) : 0) + (B.mode == BM.MIRROR && this.rnd() < .5 ? this.rr(-1.6, 1.6) : 0) }; } k.plan.wait -= DT;
        if (k.plan.wait <= 0) { let zc = B.z + B.vz * T + k.plan.err; if (B.mode == BM.CURVE) { let x = B.x, z = B.z, vx = B.vx, vz = B.vz, a = B.spin / 60; for (let i = 0; i < 90 && (x - k.x) * d > 0; i++) { const q = vx * Math.cos(a) + vz * Math.sin(a); vz = vz * Math.cos(a) - vx * Math.sin(a); vx = q; x += vx / 60; z += vz / 60; } zc = z + k.plan.err * 1.5; } if (Math.abs(zc) < F.GW + .5) { const dz = zc - k.z; if (Math.abs(dz) > .55 && T < .50) { k.st = ST.DIVE; k.t = 0; k.dur = 1.0; k.dz = cl(dz, -2.15, 2.15) * .90; k.dy = cl(B.y + (B.vy - 8.5 * T) * T, .2, 2.2); this.keeperSave(k, 0); return; } tz = cl(zc, -F.GW + .4, F.GW - .4); mv(tx, tz, 5.6); this.keeperSave(k, 0); return; } }
      }
    } else if (B.own >= 0) k.plan = null;
    // 出击：无主球滚进小禁区
    if (B.own < 0 && !B.mode && rel < 4.2 && Math.abs(B.z) < 4.2 && hyp(B.vx, B.vz) < 7) { let o = 9; for (const q of this.P) if (q.team != k.team) o = Math.min(o, hyp(q.x - B.x, q.z - B.z)); if (hyp(k.x - B.x, k.z - B.z) < o + .6) { mv(B.x, B.z, 5.2); this.keeperSave(k, 0); return; } }
    mv(tx, tz, B.own >= 0 && rel < 12 ? 4.1 : 3.2); this.keeperSave(k, 0);
  }
  keeperSave(k, dive) {
    const B = this.B; if (B.own >= 0 || (B.last == k.id && B.touchT < .5)) return; let dx = B.x - k.x, dz = B.z - k.z, r = .62, ok; if (dive) { const s = Math.sign(k.dz), u = Math.min(1, k.t / .26), reach = 1.05 * u; const t = cl(dz * s, 0, reach); dz -= s * t; const hy = .5 + k.dy * .55; ok = Math.abs(B.y - hy) < 1.0; r = .50; } else ok = B.y < 1.95; if (!ok || hyp(dx, dz) > r + F.BR * .6) return; const v = hyp(B.vx, B.vz), sh = B.shot; const d = this.dir(k.team);
    if (B.mode) { // 必杀：多数能破门，少数被挡
      const m = B.mode; if (m == BM.CURVE) { k.st = ST.FROZEN; k.t = 0; k.dur = 1.2; if (this.rnd() < .50) { B.touchT = 0; return; } } else if (this.rnd() < (m == BM.FLAME ? .58 : .42)) { k.st = ST.STUN; k.t = 0; k.dur = .8; B.last = B.last; this.emit(EV.KO, k.id, B.last, k.x, k.z); k.x -= d * .1; B.touchT = 0; k.vx = 0; return; } B.mode = 0; }
    k.stat.sv += sh ? 1 : 0; if (sh && B.last >= 0 && B.last < 6) this.P[B.last].stat.on++; if (v > 20.5 || (dive && v > 16 && this.rnd() < .6) || (sh && this.rnd() < .18)) { B.prev = B.last; B.last = k.id; B.vx = d * this.rr(4, 9); B.vz = (Math.sign(B.z - k.z) || 1) * this.rr(3, 8); B.vy = this.rr(3, 6); B.touchT = 0; B.shot = 0; B.to = -1; this.emit(EV.SAVE, k.id, 1); if (!dive) { k.st = ST.DIVE; k.t = .36; k.dur = .86; k.dz = 0; k.dy = 1; } }
    else { this.free(k.id); B.own = k.id; k.st = ST.HOLD; k.t = 0; k.dur = dive ? 1.5 : 1.0; k.plan = null; this.emit(sh ? EV.SAVE : EV.CATCH, k.id, 0); }
  }
}

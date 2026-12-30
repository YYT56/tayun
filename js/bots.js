// AI 球员：持球决策（射/传/带/技能）、无球跑位、逼抢与盯人。难度影响反应、失误和技能使用
import { F, ST, PH, OB, KIT, wrap } from './sim.js';
const cl = (v, a, b) => v < a ? a : v > b ? b : v, hyp = Math.hypot;
const LV = [{ re: .42, er: .30, sk: .35, tk: .45, sp: .55, dg: .18 }, { re: .24, er: .14, sk: .75, tk: .8, sp: .85, dg: .45 }, { re: .13, er: .06, sk: 1, tk: 1, sp: 1, dg: .62 }];
const press = (p, k, ax = 0, az = 0, chg = 0) => { const i = p.in; i.ax = ax; i.az = az; i.chg = chg; i['c' + k] = (i['c' + k] + 1) & 255; };
const lane = (s, p, tx, tz, r) => { let m = 9; const dx = tx - p.x, dz = tz - p.z, L2 = dx * dx + dz * dz || 1; for (const q of s.P) if (q.team != p.team && q.st != ST.DOWN && q.st != ST.STUN) { const t = ((q.x - p.x) * dx + (q.z - p.z) * dz) / L2; if (t > .05 && t < 1.05) m = Math.min(m, hyp(p.x + dx * t - q.x, p.z + dz * t - q.z)); } return m; };
const near = (s, x, z, team) => { let b = null, bd = 99; for (const q of s.P) if (q.team == team && q.st != ST.DOWN && q.st != ST.STUN && q.st != ST.FROZEN) { const d = hyp(q.x - x, q.z - z); if (d < bd) { bd = d; b = q; } } return [b, bd]; };
export function think(s, p) {
  const A = p.ai, I = p.in, L = LV[p.lvl], B = s.B, d = s.dir(p.team); I.hold = 0; if (s.phase != PH.PLAY) { I.mx = I.mz = 0; I.sprint = 0; return; } A.t = (A.t ?? s.rnd() * L.re) - 1 / 60; if (A.shoot) return doShoot(s, p, A, I);
  if (p.st != ST.RUN) { return; }
  const own = B.own, has = own == p.id; if (has != A.had) { A.had = has; if (has) A.t = L.re * .6; A.hold = 0; } if (has) A.hold += 1 / 60;
  // 看见对手起脚铲球：按难度概率横拉躲开
  if (has) for (const q of s.P) if (q.team != p.team && q.st == ST.TACKLE && q.t < .05 && A.seen != q.id * 1e5 + (s.tick >> 5) && hyp(q.x - p.x, q.z - p.z) < 3.8) { A.seen = q.id * 1e5 + (s.tick >> 5); if (s.rnd() < L.dg) { const fx = Math.sin(q.face), fz = Math.cos(q.face), sd = Math.sign((p.x - q.x) * fz - (p.z - q.z) * fx) || (s.rnd() < .5 ? 1 : -1); A.dodge = { x: fz * sd + d * .25, z: -fx * sd, t: .36 }; } }
  if (A.dodge) { const D = A.dodge, l = hyp(D.x, D.z) || 1; if (!has || (D.t -= 1 / 60) <= 0) A.dodge = null; else { I.mx = D.x / l; I.mz = D.z / l; I.sprint = 1; A.sx = I.mx; A.sz = I.mz; return; } }
  if (A.t <= 0) { A.t = L.re * s.rr(.7, 1.2); if (has) carrier(s, p, A, I, L, d); else offball(s, p, A, I, L, d); }
  steer(s, p, A, I, L, has);
}
function doShoot(s, p, A, I) { const S = A.shoot; if (s.B.own != p.id || p.st != ST.RUN) { A.shoot = null; return; } I.hold = 1; I.mx = S.x * .7; I.mz = S.z * .7; I.sprint = 0; S.t -= 1 / 60; const [, od] = near(s, p.x, p.z, 1 - p.team); if (S.t <= 0 || od < 1.3) { const c = cl(1 - S.t / S.t0, .1, 1) * S.c; press(p, 2, S.x, S.z, c); A.shoot = null; } }
function carrier(s, p, A, I, L, d) {
  const gx = d * F.HX, dist = hyp(gx - p.x, p.z), K = s.K[1 - p.team], [op, od] = near(s, p.x, p.z, 1 - p.team); A.want = null;
  // 射门评估：选远离门将的一侧
  const zs = [F.GW - .5, -F.GW + .5].map(z => { const cv = Math.abs(z - K.z), ln = lane(s, p, gx, z); return { z, v: cv * .5 + Math.min(ln, 1.6) * .9 - Math.max(0, dist - 7) * .13 - Math.abs(p.z) * .06 * (dist < 6 ? 2 : 1) }; }).sort((a, b) => b.v - a.v)[0]; const rng = 5.2 + KIT[p.hero].pow * 6.2; const stuck = K.st == ST.STUN || K.st == ST.FROZEN || K.st == ST.DIVE;
  if (p.en >= 100 && dist < 17 && (gx - p.x) * d > 2.5 && s.rnd() < L.sk) { press(p, 4, (gx - p.x) / dist, (zs.z - p.z) / dist); return; }
  if (dist < rng + (stuck ? 6 : 0) && (gx - p.x) * d > .8 && zs.v + (stuck ? 1 : 0) + (dist < 9 ? .55 : 0) + s.rr(-.35, .40) > 2.08) { const z = zs.z + s.rr(-1, 1) * L.er * 3.2, l = hyp(gx - p.x, z - p.z), c = cl((dist - 3) / 13, .15, 1); A.shoot = { x: (gx - p.x) / l, z: (z - p.z) / l, c, t: c * .55, t0: c * .55 }; return; }
  const fx = Math.sin(p.face), fz = Math.cos(p.face), front = op && ((op.x - p.x) * d) > -.4; const press_ = od < 2.1 && front;
  // 技能过人
  if (p.cd <= 0 && s.rnd() < L.sk) { const gdx = (gx - p.x) / dist, gdz = -p.z / dist; if (p.hero == 0 && od < 3.4 && front && dist > 5) { press(p, 1, gdx, gdz); return; } if (p.hero == 3 && od < 3 && front) { const sd = Math.sign((op.z - p.z) || s.rr(-1, 1)) * -1; const a = [gdx * .85, gdz * .85 + sd * .5], l = hyp(...a); press(p, 1, a[0] / l, a[1] / l); return; } if (p.hero == 2 && od < 2.9) { press(p, 1); return; } if (p.hero == 5 && od < 6 && front) { press(p, 1, (op.x - p.x) / od, (op.z - p.z) / od); return; } if (p.hero == 1 && od < 2.6 && (op.x - p.x) * d < 0) { press(p, 1, (op.x - p.x) / od, (op.z - p.z) / od); return; } }
  // 传球评估
  let best = null, bs = -9; for (const q of s.P) if (q.team == p.team && q != p && q.st == ST.RUN) { const D = hyp(q.x - p.x, q.z - p.z); if (D < 2.5 || D > 21) continue; const [, qo] = near(s, q.x, q.z, 1 - p.team), ln = lane(s, p, q.x + q.vx * .4, q.z + q.vz * .4), adv = (q.x - p.x) * d; const v = Math.min(qo, 4) * .42 + Math.min(ln, 2) * .75 + adv * .085 - Math.abs(D - 9) * .03 + (q.call && s.tick - q.call < 150 ? 1.6 : 0) + (q.bot ? 0 : .35) + (hyp(gx - q.x, q.z) < 9 ? .5 : 0); if (v > bs) { bs = v; best = q; } }
  const need = A.hold < .7 && od > 1.5 ? 4.3 : press_ ? 2.35 : A.hold > 3.4 ? 2.6 : 3.45; if (best && bs + s.rr(-.5, .5) > need) { const D = hyp(best.x - p.x, best.z - p.z); press(p, 3, (best.x - p.x) / D, (best.z - p.z) / D); return; }
  // 盘带方向
  let bx = d, bz = 0, bv = -99; const tz = Math.abs(p.z) > 5 ? -Math.sign(p.z) * .35 : 0; for (let i = -4; i <= 4; i++) { const a = Math.atan2(gx - p.x, -p.z * .9 + tz) + i * .36, dx = Math.sin(a), dz = Math.cos(a), x = p.x + dx * 3, z = p.z + dz * 3; let v = -Math.abs(i) * .10; for (const q of s.P) if (q.team != p.team && q.st != ST.DOWN && q.st != ST.STUN) { const e = hyp(x - q.x - q.vx * .3, z - q.z - q.vz * .3); v -= Math.max(0, 3.4 - e) * .42; } for (const o of s.obj) if ((o.t == OB.WALL || o.t == OB.FIRE) && o.team != p.team && hyp(x - o.x, z - o.z) < 2.6) v -= 1.2; if (Math.abs(z) > F.HZ - 1.2 || Math.abs(x) > F.HX - 1) v -= 1.3; if (fx * dx + fz * dz < -.3) v -= .35; if (v > bv) { bv = v; bx = dx; bz = dz; } } A.gx = p.x + bx * 5; A.gz = p.z + bz * 5; A.run = od > 1.6 && p.stam > 22 && s.rnd() < L.sp;
}
function offball(s, p, A, I, L, d) {
  const B = s.B, own = B.own, mine = own >= 0 && s.ent(own).team == p.team, opp = own >= 0 && !mine, hx = -d * F.HX; A.run = false; const T = s.P.filter(q => q.team == p.team), O = s.P.filter(q => q.team != p.team);
  const eta = q => hyp(B.x + B.vx * .45 - q.x, B.z + B.vz * .45 - q.z) + (q.st == ST.RUN ? 0 : 3) - (B.to == q.id ? 6 : 0) + (q.bot ? 0 : .6); const rank = T.slice().sort((a, b) => eta(a) - eta(b)), first = rank[0] == p || (rank[1] == p && !rank[0].bot && eta(rank[0]) > 3.2 && own < 0);
  if (own < 0) {
    if (first) { let t = 0; const v = 6.4; for (let i = 0; i < 4; i++) { const f = (1 - Math.exp(-.85 * t)) / .85; t = hyp(B.x + B.vx * f - p.x, B.z + B.vz * f - p.z) / v; t = Math.min(t, 1.6); } const f = (1 - Math.exp(-.85 * t)) / .85; A.gx = cl(B.x + B.vx * f, -F.HX + .6, F.HX - .6); A.gz = cl(B.z + B.vz * f, -F.HZ + .6, F.HZ - .6); const D = hyp(B.x - p.x, B.z - p.z); A.run = p.stam > 8; const [, oo] = near(s, B.x, B.z, 1 - p.team);
      if (p.hero == 4 && p.cd <= 0 && D > 3 && D < 8.3 && !B.mode && B.y < 1.5 && oo < D && s.rnd() < L.sk) { const t2 = D / 23, x = B.x + B.vx * t2 - p.x, z = B.z + B.vz * t2 - p.z, l = hyp(x, z); press(p, 1, x / l, z / l); } else if (p.hero == 3 && p.cd <= 0 && D > 4 && D < 7 && oo < D && s.rnd() < L.sk * .6) press(p, 1, (A.gx - p.x) / D, (A.gz - p.z) / D); else if (p.tcd <= 0 && D < 2.9 && D > 1.1 && oo < D + .3 && B.y < 1 && s.rnd() < L.tk * .5) press(p, 2, (B.x - p.x) / D, (B.z - p.z) / D); return; }
    return shape(s, p, A, d, T, O, hyp(B.x - hx, B.z) < 14 || (B.last >= 0 && B.last < 6 && s.P[B.last].team != p.team));
  }
  if (mine) return shape(s, p, A, d, T, O, false);
  // 对方控球
  const C = s.ent(own), D = hyp(C.x - p.x, C.z - p.z); if (own >= 6) return shape(s, p, A, d, T, O, true); const pr = T.slice().sort((a, b) => hyp(C.x - a.x, C.z - a.z) + (a.bot ? 0 : .8) - hyp(C.x - b.x, C.z - b.z) - (b.bot ? 0 : .8)); const gd = hyp(C.x - hx, C.z);
  if (pr[0] == p || (pr[1] == p && gd < 11 && D < 5)) {
    const lead = cl(D * .09, 0, .5), tx = C.x + C.vx * lead, tz = C.z + C.vz * lead, k = pr[0] == p ? .16 : .42; A.gx = tx + (hx - tx) * k * Math.min(1, D / 6); A.gz = tz + (0 - tz) * k * Math.min(1, D / 6); A.run = D > 2.4 && p.stam > 12 && s.rnd() < L.sp;
    if (p.cd <= 0 && s.rnd() < L.sk * (gd < 9 ? .30 : .13)) { const t = p.hero == 4 ? D / 23 + .16 : D / 14.5 + .15, x = C.x + C.vx * t - p.x, z = C.z + C.vz * t - p.z, l = hyp(x, z) || 1; if (p.hero == 4 && D > 2.6 && l < 8.6) { press(p, 1, x / l, z / l); return; } if (p.hero == 5 && D > 1.8 && l < 9.5 && lane(s, { x: C.x, z: C.z, team: 1 - p.team }, p.x, p.z) > .7) { press(p, 1, x / l, z / l); return; } if (p.hero == 0 && D < 5 && D > 1.6) { press(p, 1, x / l, z / l); return; } if (p.hero == 2 && D < 4.6) { press(p, 1, x / l, z / l); return; } if (p.hero == 1 && gd < 24 && D > 2.2 && D < 6.8 && (C.x - p.x) * d > 0) { press(p, 1, (C.x - p.x) / D, (C.z - p.z) / D); return; } if (p.hero == 3 && D > 4 && D < 6.5) { press(p, 1, x / l, z / l); return; } }
    if (p.tcd <= 0 && D < KIT[p.hero].tk * .78 && C.inv <= 0 && !(C.grd > .12) && s.rnd() < L.tk * (C.charging || gd < 8 ? .42 : .15)) { const x = C.x + C.vx * .16 - p.x, z = C.z + C.vz * .16 - p.z, l = hyp(x, z) || 1, a = s.rr(-1, 1) * L.er * 2.6; const nx = x / l, nz = z / l; press(p, 2, nx * Math.cos(a) + nz * Math.sin(a), nz * Math.cos(a) - nx * Math.sin(a)); } return;
  }
  shape(s, p, A, d, T, O, true);
}
function shape(s, p, A, d, T, O, defend) { // 站位：进攻拉开接应，防守收缩盯人
  const B = s.B, hx = -d * F.HX, others = T.filter(q => q != p && q.id != B.own); let tx, tz; if (defend) {
    const threats = O.filter(q => q.id != B.own).sort((a, b) => hyp(a.x - hx, a.z) - hyp(b.x - hx, b.z)); const mates = T.filter(q => q != p); const deep = mates.every(q => (q.x - p.x) * d >= -.01); const m = threats[deep ? 0 : 1] || threats[0]; if (deep) { tx = hx + (B.x - hx) * .42; tz = B.z * .42; if (m && hyp(m.x - hx, m.z) < 13) { tx = tx * .45 + (m.x + (hx - m.x) * .18) * .55; tz = tz * .45 + (m.z * .82) * .55; } } else { tx = m.x + (hx - m.x) * .16 + (B.x - m.x) * .10; tz = m.z + (0 - m.z) * .10 + (B.z - m.z) * .10; } A.run = hyp(tx - p.x, tz - p.z) > 4 && p.stam > 30;
  } else {
    const o = others.find(q => q != p), ahead = !o || (p.x - o.x) * d > 0 || (p.x == o.x && p.id < o.id); const sd = ahead ? -(Math.sign(B.z) || 1) : (Math.sign(B.z) || 1); const bx = cl(B.x + d * (ahead ? 8.5 : -3.5), -F.HX + 3, F.HX - 3.2), bz = cl(ahead ? sd * 5.2 : B.z * .3 + sd * -3.4, -F.HZ + 2, F.HZ - 2); let bv = -99; tx = bx; tz = bz; for (let i = 0; i < 7; i++) { const a = i * 1.047, r = i ? 2.6 : 0, x = cl(bx + Math.cos(a) * r, -F.HX + 2, F.HX - 2.5), z = cl(bz + Math.sin(a) * r, -F.HZ + 1.5, F.HZ - 1.5); const [, od] = near(s, x, z, 1 - p.team); const v = Math.min(od, 4) * .5 + Math.min(lane(s, { x: B.x, z: B.z, team: p.team }, x, z), 2) * .5 - r * .05; if (v > bv) { bv = v; tx = x; tz = z; } } A.run = hyp(tx - p.x, tz - p.z) > 5 && p.stam > 35;
  } A.gx = tx; A.gz = tz;
}
function steer(s, p, A, I, L, has) {
  if (A.gx === undefined) { I.mx = I.mz = 0; return; } let dx = A.gx - p.x, dz = A.gz - p.z, l = hyp(dx, dz); if (l < .35 && !has) { I.mx = I.mz = 0; I.sprint = 0; return; } dx /= l || 1; dz /= l || 1;
  if (!has) for (const q of s.P) if (q.team == p.team && q != p) { const x = p.x - q.x, z = p.z - q.z, e = hyp(x, z); if (e < 1.7 && e > .01) { dx += x / e * (1.7 - e) * .7; dz += z / e * (1.7 - e) * .7; } } for (const o of s.obj) if (o.t == OB.WALL) { const x = p.x - o.x, z = p.z - o.z, e = hyp(x, z); if (e < 3.2 && dx * x + dz * z < 0) { const cx = Math.cos(o.a), cz = -Math.sin(o.a), k = Math.sign(dx * cx + dz * cz) || 1; dx = cx * k; dz = cz * k; } }
  const sm = .22; A.sx = (A.sx || 0) + (dx - (A.sx || 0)) * sm; A.sz = (A.sz || 0) + (dz - (A.sz || 0)) * sm; const m = has ? 1 : cl(l / .9, .35, 1), q = hyp(A.sx, A.sz) || 1; I.mx = A.sx / q * m; I.mz = A.sz / q * m; I.sprint = A.run && l > 1.2 ? 1 : 0;
}

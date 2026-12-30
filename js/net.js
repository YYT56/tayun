// 联机：同一套“每人一份状态，大家都能看到”的接口，三种通道
//  room  : Claude 页面自带的实时房间（发布为 artifact 时用）
//  peer  : PeerJS / WebRTC 点对点（独立网页版用，房主做中转）
//  local : BroadcastChannel，同一浏览器两个标签页互测
export const mkCode = () => String(1000 + Math.floor(Math.random() * 9000));
class Base { constructor() { this.st = {}; this.P = new Map(); this.cb = []; this.up = true; } on(f) { this.cb.push(f); } fire() { for (const f of this.cb) f(this); } peers() { return [...this.P.entries()].map(([id, st]) => ({ id, st, me: id == this.me })); } get(id) { return this.P.get(id); } }
// 两种房间：平台给独立房间就用独立的；不给（join 被拒）就所有人共用页面大厅，各自状态里带房号 c 来区分
export class RoomNet extends Base {
  constructor(r, code, flat) {
    super(); Object.assign(this, { kind: 'room', r, flat }); const err = e => { this.up = false; this.dead = e.code; this.fire(); };
    const take = L => { this.P.clear(); for (const p of L) { if (p.kind != 'viewer') continue; if (p.sameTab) this.me = p.peer; const s = p.presence || {}; if (!flat || s.c === code || p.sameTab) this.P.set(p.peer, s); } }; if (flat) r.presence({ c: code }).catch(() => { }); take(r.peers());
    this.un = [r.onPeers(c => { take(c.peers); this.fire(); }, err), r.onConnection(v => { this.up = v; this.fire(); }, err)];
  }
  async seat() { for (let i = 0; i < 60 && !this.me; i++) await new Promise(r => setTimeout(r, 100)); if (!this.me) { this.leave(); throw new Error('timeout'); } return this; } // 等平台告诉我“我是谁”
  set(p) { Object.assign(this.st, p); this.r.presence(JSON.parse(JSON.stringify(p))).catch(e => { this.bad = e; }); }
  leave() { this.un.forEach(f => f()); if (this.flat) { const z = { c: null }; for (const k in this.st) z[k] = null; this.r.presence(z).catch(() => { }); } else this.r.leave?.().catch(() => { }); }
}
export class LocalNet extends Base {
  constructor(code) { super(); this.kind = 'local'; this.me = Math.random().toString(36).slice(2, 9); this.c = new BroadcastChannel('tayun-' + code); this.seen = {}; this.P.set(this.me, this.st); this.c.onmessage = e => { const { id, st, bye, hi } = e.data; if (bye) this.P.delete(id); else if (st) { this.P.set(id, st); this.seen[id] = Date.now(); } if (hi) this.push(); this.fire(); }; this.c.postMessage({ id: this.me, st: this.st, hi: 1 }); this.tm = setInterval(() => { this.push(); for (const id in this.seen) if (Date.now() - this.seen[id] > 4000 && this.P.has(id)) { this.P.delete(id); this.fire(); } }, 900); addEventListener('pagehide', () => this.leave()); }
  push() { this.c.postMessage({ id: this.me, st: this.st }); } set(p) { Object.assign(this.st, p); this.q ||= setTimeout(() => { this.q = 0; this.push(); }, 12); } leave() { clearInterval(this.tm); this.c.postMessage({ id: this.me, bye: 1 }); }
}
// 备用线路：两部手机之间打不通直连时，经公共 MQTT 服务器转一手（只有昵称、选人和操作）。[地址, 最短发送间隔毫秒]
const MQ = [['wss://broker.hivemq.com:8884/mqtt', 50], ['wss://broker.emqx.io:8084/mqtt', 125]], enc = new TextEncoder(), dec = new TextDecoder(), wait = t => new Promise(r => setTimeout(r, t));
const mstr = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; }, mpkt = (h, b) => { const L = []; let n = b.length; do { const d = n & 127; n >>= 7; L.push(n ? d | 128 : d); } while (n); const o = new Uint8Array(1 + L.length + b.length); o[0] = h; o.set(L, 1); o.set(b, 1 + L.length); return o; };
class Relay {
  constructor([url, gap], code, host, bye, on) {
    const T = 'tayuncup/1/' + code, sub = T + (host ? '/c' : '/h'); Object.assign(this, { gap, bye, last: 0, out: T + (host ? '/h' : '/c') });
    this.ready = new Promise((ok, no) => {
      const w = this.w = new WebSocket(url, 'mqtt'), bad = () => { clearTimeout(t); clearInterval(this.hb); no(new Error('relay')); this.end?.(); }, t = setTimeout(() => { w.close(); bad(); }, 7000); let buf = new Uint8Array(0); w.binaryType = 'arraybuffer'; w.onerror = w.onclose = bad;
      w.onopen = () => w.send(mpkt(0x10, [...mstr('MQTT'), 4, 6, 0, 30, ...mstr('ty' + Math.random().toString(36).slice(2, 14)), ...mstr(this.out), ...mstr(JSON.stringify(bye))])); // 带遗言：突然断线时服务器替我说再见
      w.onmessage = e => {
        const a = new Uint8Array(e.data), b = new Uint8Array(buf.length + a.length); b.set(buf); b.set(a, buf.length); buf = b;
        for (; ;) { // 一次可能收到半个或好几个包
          let i = 1, n = 0, m = 1, d = 128; while (d & 128) { if (i >= buf.length) return; d = buf[i++]; n += (d & 127) * m; m *= 128; } if (buf.length < i + n) return; const h = buf[0] >> 4, k = buf.subarray(i, i + n); buf = buf.slice(i + n);
          if (h == 2) { if (k[1]) return w.close(); w.send(mpkt(0x82, [0, 1, ...mstr(sub), 0])); } else if (h == 9) { clearTimeout(t); this.hb = setInterval(() => w.readyState == 1 && w.send(new Uint8Array([0xC0, 0])), 15000); ok(this); } else if (h == 3) try { on(JSON.parse(dec.decode(k.subarray(2 + (k[0] << 8 | k[1])))), this); } catch { }
        }
      };
    });
  }
  put(o) { if (this.w.readyState == 1 && this.w.bufferedAmount < 40000) this.w.send(mpkt(0x30, [...mstr(this.out), ...enc.encode(JSON.stringify(o))])); }
  send(f) { const n = performance.now(), d = this.last + this.gap - n; if (d > 0) { this.q ||= setTimeout(() => { this.q = 0; this.send(f); }, d); return; } this.last = n; this.put(f()); }
  close() { this.end = null; clearTimeout(this.q); this.put(this.bye); clearInterval(this.hb); try { this.w.send(new Uint8Array([0xE0, 0])); } catch { } this.w.close(); }
}
// 点对点：先试直连，3.5 秒还没通就同时试备用线路，谁先通用谁；直连中途断了也会自动换过去
export class PeerNet extends Base {
  constructor(code, host, opt) {
    super(); Object.assign(this, { kind: 'peer', host, code, hid: 'tayun-cup-' + code, cs: new Map(), rc: new Map(), rl: [], up: false }); this.me = host ? this.hid : 'ty' + Math.random().toString(36).slice(2, 12); this.P.set(this.me, this.st); this.mq = window.RELAY || MQ;
    this.ready = (host ? this.open(opt) : this.join(opt)).then(() => { this.up = true; this.push(); return this; }); this.tm = setInterval(() => this.tick(), 1000); addEventListener('pagehide', () => this.leave(1));
  }
  peer(opt, no) { const P = this.p = new window.Peer(this.me, opt); P.on('error', e => no(e)); P.on('disconnected', () => { if (!this.gone) setTimeout(() => { if (!this.gone && !P.destroyed) P.reconnect(); }, 1500); }); return P; }
  async open(opt) { // 房主：直连和备用线路都开着门
    let taken; const a = new Promise((ok, no) => { const P = this.peer(opt, e => { if (e.type == 'unavailable-id') taken = e; no(e); }); P.on('open', ok); P.on('connection', c => { const x = () => { if (this.cs.get(c.peer) !== c) return; this.cs.delete(c.peer); setTimeout(() => this.drop(c.peer), c.bye ? 0 : 7000); }; c.on('open', () => { c.t = performance.now(); this.cs.set(c.peer, c); if (!this.P.has(c.peer)) this.P.set(c.peer, {}); this.push(); this.fire(); }); c.on('data', d => { c.t = performance.now(); if (d.bye) { c.bye = 1; x(); } else if (d.st) { this.P.set(c.peer, d.st); this.fire(); this.push(); } }); c.on('close', x); c.on('error', x); }); });
    const b = this.mq.map(m => { const go = () => { const r = new Relay(m, this.code, true, { bye: 1 }, (d, r) => this.heard(d, r)); return r.ready.then(() => { if (this.gone) return r.close(); this.rl.push(r); r.end = () => { this.rl = this.rl.filter(q => q !== r); if (!this.gone) setTimeout(() => this.gone || go().catch(() => { }), 3000); }; }); }; return go(); }); b.forEach(q => q.catch(() => { }));
    try { await Promise.race([a, wait(9000).then(() => { throw new Error('timeout'); })]); } catch (e) { if (taken) throw taken; await Promise.any(b).catch(() => { throw e; }); }
  }
  heard(d, r) { const id = d.id; if (!id || id == this.me) return; if (d.bye) { this.rc.delete(id); return this.drop(id); } const nw = !this.rc.has(id); this.rc.set(id, { r, t: performance.now() }); if (d.st) this.P.set(id, d.st); this.fire(); if (nw) this.push(); }
  drop(id) { if (this.cs.has(id) || this.rc.has(id) || !this.P.has(id)) return; this.P.delete(id); this.push(); this.fire(); }
  async join(opt) {
    let miss, won = 0; const a = new Promise((ok, no) => { const P = this.peer(opt, e => { if (e.type == 'peer-unavailable') miss = e; no(e); }); P.on('open', () => { if (this.h) return; const c = this.h = P.connect(this.hid, { reliable: false, serialization: 'json' }); c.on('open', () => { if (won == 2) return; won = 1; this.seen = performance.now(); this.up = true; this.push(); ok(); }); c.on('data', d => { if (d.bye) { won = 0; this.dead = 'closed'; this.fire(); } else { this.seen = performance.now(); this.all(d); } }); c.on('close', () => { if (won == 1 && !this.gone) { won = 0; this.h = null; this.up = false; this.detour(6000).catch(() => { if (this.gone) return; this.dead = 'closed'; this.fire(); }); } }); }); });
    const b = Promise.race([a.catch(() => { }), wait(3500)]).then(() => won ? a : this.detour(11000, n => won == 1 ? 1 : miss && n > 3 ? 2 : 0)).then(() => { if (!won) { won = 2; this.p?.destroy(); } }); a.catch(() => { }); b.catch(() => { });
    try { await Promise.any([a, b]); } catch { throw miss || new Error('nohost'); }
  }
  async detour(ms, stop = () => 0) { // 朋友：挨个试备用服务器，房主回话才算通
    const end = performance.now() + ms; for (const m of this.mq) {
      let r, ok; const ans = new Promise(q => ok = q); try { r = await new Relay(m, this.code, false, { id: this.me, bye: 1 }, d => { if (this.rl[0] === r && d.bye) { this.dead = 'closed'; this.fire(); } else if (d.all && d.all[this.me]) { this.seen = performance.now(); ok(1); if (this.rl[0] === r) this.all(d); } }).ready; } catch { continue; }
      const lim = Math.min(end, performance.now() + 5000); let n = 0; while (!this.gone && !stop(n) && performance.now() < lim) { n++; r.put({ id: this.me, st: this.st }); if (await Promise.race([ans, wait(450)])) { this.rl = [r]; this.up = true; r.end = () => { this.rl = []; if (!this.gone) { this.dead = 'closed'; this.fire(); } }; return; } } r.close(); if (this.gone || stop(n) == 1) return; if (stop(n) || performance.now() > end) break;
    } throw new Error('nohost');
  }
  all(d) { if (!d.all) return; const me = this.P.get(this.me); this.P.clear(); for (const k in d.all) this.P.set(k, k == this.me ? me : d.all[k]); if (!this.P.has(this.me)) this.P.set(this.me, me); this.fire(); }
  tick() { // 每秒报一次平安；15 秒没音讯才算掉线，切出去回个消息不会马上被换成电脑
    const n = performance.now(), old = 15000; if (this.host) { for (const [id, o] of this.rc) if (n - o.t > old) { this.rc.delete(id); this.drop(id); } for (const [id, c] of this.cs) if (n - c.t > old) { this.cs.delete(id); c.close(); this.drop(id); } if (this.rc.size || this.cs.size) this.push(); }
    else if (this.up) { this.push(); if (n - this.seen > old && !this.dead) { this.seen = n; if (this.rl.length) { this.dead = 'closed'; this.fire(); } else this.h?.close(); } }
  }
  push() { if (this.host) { const f = () => ({ all: Object.fromEntries(this.P) }); if (this.cs.size) { const o = f(); for (const c of this.cs.values()) if (c.open && (c.dataChannel?.bufferedAmount || 0) < 60000) c.send(o); } for (const r of new Set([...this.rc.values()].map(o => o.r))) r.send(f); } else if (this.rl.length) this.rl[0].send(() => ({ id: this.me, st: this.st })); else if (this.h?.open) this.h.send({ st: this.st }); }
  set(p) { Object.assign(this.st, p); this.q ||= setTimeout(() => { this.q = 0; this.push(); }, 10); }
  leave(now) { if (this.gone) return; this.gone = 1; clearInterval(this.tm); for (const c of this.h ? [this.h] : this.cs.values()) if (c.open) try { c.send({ bye: 1 }); } catch { } this.rl.forEach(r => r.close()); const P = this.p; if (now) P?.destroy(); else setTimeout(() => P?.destroy(), 60); }
}
// 大厅：告诉大家哪些房间在等人（仅 room 通道有）
export class Hub {
  async init() {
    try { const c = window.claude; if (c?.use) await Promise.race([c.use('room').then(l => this.enter(l), () => { }), new Promise(r => setTimeout(r, 9000))]); } catch { } // 平台答得慢也没关系，晚到了照样能用
    if (!window.claude && !window.Peer && window.RTCPeerConnection && !/net=local/.test(location.search)) await new Promise(r => { const e = document.createElement('script'); e.src = 'vendor/peerjs.min.js'; e.onload = e.onerror = r; document.head.append(e); });
    if (!this.lobby) this.kind = new URLSearchParams(location.search).get('net') == 'local' ? 'local' : window.Peer && window.RTCPeerConnection ? 'peer' : 'none'; return this.kind;
  }
  enter(l) {
    if (!l || this.lobby) return; this.lobby = l; this.kind = 'room'; this.rooms = []; l.onPeers(c => { this.n = c.peers.filter(p => p.kind == 'viewer').length; const m = {}; for (const p of c.peers) { const o = p.presence?.open; if (o && /^\d{4}$/.test(o.c) && !p.sameTab) m[o.c] = { code: o.c, n: String(o.n || '').slice(0, 12), k: o.k | 0, g: !!o.g, m: o.m | 0 }; } this.rooms = Object.values(m); this.onRooms?.(this.rooms); }, () => { this.lobby = null; this.kind = 'none'; this.onRooms?.([]); });
  }
  advertise(o) { this.lobby?.presence({ open: o }).catch(() => { }); }
  async open(code, host) { if (this.kind == 'room') {
      const L = this.lobby, own = async () => new RoomNet(await L.join('tayun-' + code), code).seat(); if (host) { if (!this.flat) try { return await own(); } catch (e) { if (/not_granted|revoked/.test(e.code)) throw e; this.flat = 1; } return new RoomNet(L, code, 1).seat(); }
      let o; for (let i = 0; i < 40 && !(o = this.rooms.find(r => r.code == code)); i++) await new Promise(r => setTimeout(r, 100)); if (!o) throw new Error('nohost'); return o.m ? new RoomNet(L, code, 1).seat() : own();
    } if (this.kind == 'local') return new LocalNet(code); if (this.kind == 'peer') { const n = new PeerNet(code, host, window.PEER_OPT || {}); try { await n.ready; } catch (e) { n.leave(); throw e; } return n; } throw new Error('none'); }
}

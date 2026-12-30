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
export class PeerNet extends Base {
  constructor(code, host, opt) { super(); this.kind = 'peer'; this.host = host; this.cs = new Map(); this.up = false; const id = 'tayun-cup-' + code; this.ready = new Promise((ok, no) => { const P = this.p = host ? new window.Peer(id, opt) : new window.Peer(opt); const T = setTimeout(() => no(new Error('timeout')), 15000); P.on('error', e => { clearTimeout(T); if (!this.up) no(e); else if (e.type == 'disconnected' || e.type == 'network') P.reconnect?.(); }); P.on('disconnected', () => { if (!this.gone) setTimeout(() => P.reconnect?.(), 1200); }); P.on('open', me => { this.me = me; this.P.set(me, this.st); if (host) { clearTimeout(T); this.up = true; ok(this); } else { const c = this.h = P.connect(id, { reliable: false, serialization: 'json' }); c.on('open', () => { clearTimeout(T); this.up = true; this.push(); ok(this); }); c.on('data', d => { if (d.all) { const me = this.P.get(this.me); this.P.clear(); for (const k in d.all) this.P.set(k, k == this.me ? me : d.all[k]); this.fire(); } }); c.on('close', () => { this.up = false; this.dead = 'closed'; this.fire(); }); } }); if (host) P.on('connection', c => { c.on('open', () => { this.cs.set(c.peer, c); this.P.set(c.peer, {}); this.push(); this.fire(); }); c.on('data', d => { if (d.st) { this.P.set(c.peer, d.st); this.fire(); if (!d.q) this.push(); } }); const x = () => { this.cs.delete(c.peer); this.P.delete(c.peer); this.push(); this.fire(); }; c.on('close', x); c.on('error', x); }); }); addEventListener('pagehide', () => this.leave()); }
  push() { if (this.host) { const all = Object.fromEntries(this.P); for (const c of this.cs.values()) if (c.open && (c.dataChannel?.bufferedAmount || 0) < 60000) c.send({ all }); } else if (this.h?.open) this.h.send({ st: this.st }); } set(p) { Object.assign(this.st, p); this.q ||= setTimeout(() => { this.q = 0; this.push(); }, 10); } leave() { this.gone = 1; this.p?.destroy(); }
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

// 解码 tools/pack.py 的网格流：索引用“距最新顶点的距离”，属性用平行四边形/平均预测
export function unpack(buf, o, nv, nt, K) {
  const u = new Uint8Array(buf, o), T = new Uint16Array(nt * 3), X = new Int32Array(nv * K); let p = 0; const pl = (n, wide) => { const a = p; p += n; const b = wide ? p : -1; if (wide) p += n; return [a, b]; }; const C = [0, 1, 2].map(() => pl(nt, true)), R = Array.from({ length: K }, (_, k) => pl(nv, k < 3)); const rd = (q, i) => q[1] < 0 ? u[q[0] + i] : u[q[0] + i] | u[q[1] + i] << 8, un = z => z & 1 ? -(z + 1 >> 1) : z >> 1; let h = 0, pa = -1, pb = -1, pc = -1;
  const put = (v, k, x) => { X[v * K + k] = k > 5 ? x & 255 : k > 2 ? (x << 24 >> 24) : x; };
  for (let i = 0; i < nt; i++) {
    const c = h - un(rd(C[0], i)), a = c - rd(C[1], i), b = c - rd(C[2], i); for (const v of a < b ? [a, b] : [b, a]) if (v >= h) { for (let k = 0; k < K; k++) put(v, k, (v ? X[(v - 1) * K + k] : 0) + un(rd(R[k], v))); h = v + 1; }
    if (c >= h) { let q = -1; if ((a == pa || a == pb || a == pc) && (b == pa || b == pb || b == pc)) q = pa + pb + pc - a - b; for (let k = 0; k < K; k++) { const s = X[a * K + k] + X[b * K + k]; put(c, k, (q >= 0 && k < 3 ? s - X[q * K + k] : s >> 1) + un(rd(R[k], c))); } h = c + 1; }
    T[i * 3] = a; T[i * 3 + 1] = b; T[i * 3 + 2] = c; pa = a; pb = b; pc = c;
  } return [T, X, p];
}
// 文本模块 -> 二进制
export async function inflate(t) { const i = t.indexOf('"') + 1, b = atob(t.slice(i, t.indexOf('"', i))), u = new Uint8Array(b.length); for (let k = 0; k < b.length; k++) u[k] = b.charCodeAt(k); return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer(); }
export const loadAsset = async url => inflate(await (await fetch(url)).text());

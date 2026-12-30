// 小工具：取元素、建元素、存在本机的设置
export const $ = s => document.querySelector(s);
export const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
export const store = { get(k, d) { try { const v = localStorage.getItem('tayun.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('tayun.' + k, JSON.stringify(v)); } catch { } } };

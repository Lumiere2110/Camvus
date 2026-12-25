// ページのデータの形。保存・読み込みと、外から来たファイルの検査をここにまとめる
export const COLORS = {
  red: '#e5484d', orange: '#f2803a', yellow: '#f6c945', lime: '#a4cf4a', green: '#46a758', cyan: '#3fc1c9', blue: '#3b82d6',
  navy: '#1f2a44', purple: '#8e5bd0', pink: '#f08bb4', brown: '#8d5a3b', white: '#ffffff', gray: '#9aa3ad', black: '#23262d', gold: '#d9a520', skin: '#f5c9a5',
  赤: '#e5484d', 橙: '#f2803a', オレンジ: '#f2803a', 黄: '#f6c945', 黄緑: '#a4cf4a', 緑: '#46a758', 水色: '#3fc1c9', 青: '#3b82d6',
  紺: '#1f2a44', 紫: '#8e5bd0', 桃: '#f08bb4', ピンク: '#f08bb4', 茶: '#8d5a3b', 白: '#ffffff', 灰: '#9aa3ad', 黒: '#23262d', 金: '#d9a520',
};
export const PALETTE = ['#ffffff', '#cfd6dd', '#9aa3ad', '#5b6470', '#23262d', '#1f2a44',
  '#e5484d', '#f08bb4', '#f2803a', '#f6c945', '#fbeeb4', '#a4cf4a', '#46a758', '#246b45',
  '#bfe5ee', '#3fc1c9', '#3b82d6', '#274a9c', '#8e5bd0', '#d9b8f0', '#f5c9a5', '#c98f5e', '#8d5a3b', '#d9a520'];
export const TYPES = ['deco', 'canvas', 'text', 'program', 'portal', 'stroke'];
export const PAPERS = { ruled: '横けい', grid: '方眼', dots: 'ドット', plain: '無地', board: '黒板' };
export const ANIMS = { none: 'なし', spin: 'まわる', float: 'うかぶ', swing: 'ゆれる', pulse: 'のびちぢみ', hop: 'はねる' };
export const isColor = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
export const toColor = (c, d = '#3b82d6') => isColor(c) ? c : (Object.hasOwn(COLORS, c) ? COLORS[c] : d);
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
export const cellKey = (x, y, z) => x + ',' + y + ',' + z;

const isId = v => typeof v === 'string' && /^[a-z0-9]{1,30}$/i.test(v);
const num = (v, d, lo = -1e5, hi = 1e5) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
const str = (v, d = '', n = 200) => typeof v === 'string' ? v.slice(0, n) : d;
const vec = (v, d, lo, hi) => [0, 1, 2].map(i => num(Array.isArray(v) ? v[i] : NaN, d[i], lo, hi));
const img = v => typeof v === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]*$/.test(v) && v.length < 12e6 ? v : null;

/** 物のデータを正しい形に直す。直せなければ null */
export function cleanObj(o) {
  if (!o || typeof o !== 'object' || !TYPES.includes(o.type)) return null;
  const r = {
    id: isId(o.id) ? o.id : uid(), type: o.type, name: str(o.name, '', 60),
    p: vec(o.p, [0, 0, 0]), r: vec(o.r, [0, 0, 0]), s: vec(o.s, [1, 1, 1], 0.05, 50),
    color: toColor(o.color), anim: Object.hasOwn(ANIMS, o.anim) ? o.anim : 'none', solid: !!o.solid,
  };
  if (isId(o.by)) r.by = o.by;   // プログラムが作った物なら、そのプログラムの番号
  if (o.type === 'deco') r.shape = str(o.shape, 'box', 30);
  if (o.type === 'canvas') { r.w = num(o.w, 2, 0.25, 32); r.h = num(o.h, 2, 0.25, 32); r.img = img(o.img); r.frame = o.frame !== false; r.bg = o.bg === 'none' ? 'none' : toColor(o.bg, '#ffffff'); }
  if (o.type === 'text') { r.text = str(o.text, '', 2000); r.style = ['sign', 'note', 'solid', 'plain'].includes(o.style) ? o.style : 'sign'; r.bg = toColor(o.bg, '#ffffff'); r.font = ['gothic', 'mincho', 'maru', 'kyokasho'].includes(o.font) ? o.font : 'gothic'; r.size = num(o.size, 0.5, 0.05, 20); }
  if (o.type === 'program') { r.code = str(o.code, '', 100000); r.auto = !!o.auto; }
  if (o.type === 'portal') r.page = str(o.page, '', 40);
  if (o.type === 'stroke') {
    if (!Array.isArray(o.pts)) return null;
    r.pts = o.pts.slice(0, 6000).map(v => num(v, 0, -1000, 1000)); r.pts.length -= r.pts.length % 3; r.width = num(o.width, 0.05, 0.005, 2);
    if (r.pts.length < 3) return null;
  }
  return r;
}

/** ページ全体を検査する */
export function cleanPage(d) {
  if (!d || typeof d !== 'object') throw new Error('Camvus のページではありません');
  const tex = {};
  for (const [k, v] of Object.entries(d.tex || {}).slice(0, 500)) if (/^[a-z0-9]{1,30}$/i.test(k) && img(v?.img)) tex[k] = { name: str(v.name, 'もよう', 40), img: v.img };
  const defs = (Array.isArray(d.defs) ? d.defs : []).slice(0, 65000).map(b => ({ t: str(b?.t, 'plain', 40), c: toColor(b?.c, '#ffffff') }));
  const chunks = {};
  for (const [k, v] of Object.entries(d.chunks || {})) if (/^-?\d{1,5},\d{1,2},-?\d{1,5}$/.test(k) && typeof v === 'string') chunks[k] = v;
  const pl = d.player || {};
  return {
    v: 1, id: isId(d.id) ? d.id : uid(), title: str(d.title, 'ページ', 60), paper: Object.hasOwn(PAPERS, d.paper) ? d.paper : 'ruled',
    time: num(d.time, 10, 0, 24), flow: !!d.flow, defs, chunks, tex,
    objs: (Array.isArray(d.objs) ? d.objs : []).slice(0, 20000).map(cleanObj).filter(Boolean),
    player: { p: vec(pl.p, [0, 0, 10]), yaw: num(pl.yaw, 0), pitch: num(pl.pitch, 0, -1.6, 1.6), fly: !!pl.fly },
  };
}
export const newPage = (title, extra = {}) => cleanPage({ title, ...extra });

// ブロックの並びを短い文字列にする（同じものが続く数, 種類 の組 → base64）
export function encodeChunk(a) {
  const out = [];
  for (let i = 0; i < a.length;) { let j = i; while (j < a.length && a[j] === a[i]) j++; out.push(j - i, a[i]); i = j; }
  const b = new Uint8Array(new Uint16Array(out).buffer); let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s);
}
export function decodeChunk(s, maxId = 65535) {
  const a = new Uint16Array(4096);
  try {
    const raw = atob(s), b = new Uint8Array(raw.length & ~3); for (let i = 0; i < b.length; i++) b[i] = raw.charCodeAt(i);
    const u = new Uint16Array(b.buffer); let p = 0;
    for (let i = 0; i < u.length && p < 4096; i += 2) { a.fill(u[i + 1] <= maxId ? u[i + 1] : 0, p, p + u[i]); p += u[i]; }
  } catch { /* 壊れたデータは空にする */ }
  return a;
}

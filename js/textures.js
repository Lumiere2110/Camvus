// ブロックのもよう。画像ファイルは使わず、16×16 のドット絵をここで描いている
import * as THREE from '../vendor/three.module.js';

const N = 16;
function rng(seed) { let s = seed >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 >>> 0) / 4294967296); }
const g = v => { v = Math.max(0, Math.min(255, Math.round(v))); return [v, v, v]; };
// それぞれ (x, y, 乱数) → [赤, 緑, 青, 不透明度]。白っぽく描いておき、ブロックの色を掛け算する
export const PATTERNS = {
  plain: ['むじ', (x, y) => g(x === 0 || y === 0 ? 255 : x === 15 || y === 15 ? 236 : 248)],
  note: ['ノート', (x, y) => y % 5 === 4 ? [168, 200, 235] : x === 2 ? [240, 170, 175] : g(252)],
  wood: ['木の板', (x, y, r) => g(y % 4 === 3 ? 165 : (x === ((y >> 2) % 2 ? 4 : 11)) ? 185 : 222 + r() * 28 - (Math.sin(x * .7 + (y >> 2) * 5) > .75 ? 20 : 0))],
  log: ['丸太', (x, y, r) => g((x % 4 === 0 ? 160 : 208) + r() * 30)],
  brick: ['レンガ', (x, y, r) => { const row = y >> 2; return g(y % 4 === 3 || (x + (row % 2) * 4) % 8 === 7 ? 252 : 190 + r() * 22); }],
  stone: ['石', (x, y, r) => g(205 + r() * 38 - (Math.sin(x * 1.3 + y * 2.1) > .9 ? 30 : 0))],
  cobble: ['石だたみ', (x, y, r) => { const cx = x % 8 - 3.5, cy = (y + (x >> 3) * 4) % 8 - 3.5; return g(Math.abs(cx) > 3 || Math.abs(cy) > 3 ? 150 : 232 - Math.hypot(cx, cy) * 7 + r() * 8); }],
  grass: ['草', (x, y, r) => g(196 + r() * 58)],
  leaf: ['葉', (x, y, r) => g(r() < .2 ? 150 : 200 + r() * 55)],
  sand: ['砂', (x, y, r) => g(232 + r() * 22)],
  tile: ['タイル', (x, y) => g(x % 8 === 7 || y % 8 === 7 ? 190 : x % 8 === 0 || y % 8 === 0 ? 255 : 240)],
  knit: ['毛糸', (x, y) => g(((x % 4) - 1.5) * ((x % 4) < 2 ? 1 : -1) + y & 1 ? 250 : 212)],
  check: ['市松', (x, y) => g(((x >> 2) + (y >> 2)) % 2 ? 252 : 196)],
  stripe: ['しま', x => g((x >> 1) % 2 ? 252 : 200)],
  dot: ['水玉', (x, y) => g(Math.hypot(x % 8 - 3.5, y % 8 - 3.5) < 2.4 ? 255 : 198)],
  marble: ['大理石', (x, y, r) => g(250 - Math.max(0, Math.sin((x + y) * .5 + Math.sin(y * .8) * 2) - .8) * 260 - r() * 5)],
  metal: ['金属', (x, y) => g((x === 0 || y === 0 ? 255 : x === 15 || y === 15 ? 170 : 222) - ((x === 2 || x === 13) && (y === 2 || y === 13) ? 60 : 0))],
  crystal: ['結晶', (x, y) => g(200 + 55 * Math.abs(((x + y) % 11) / 5.5 - 1) - ((x - y + 32) % 9 === 0 ? 30 : 0))],
  glass: ['ガラス', (x, y) => x === 0 || y === 0 || x === 15 || y === 15 ? [255, 255, 255, 230] : (x + y === 8 || x + y === 9 || x + y === 21) ? [255, 255, 255, 170] : [255, 255, 255, 50]],
  water: ['水', (x, y) => [...g(Math.sin(x * .8 + Math.sin(y * .8) * 2) > .7 ? 255 : 215), 160]],
  light: ['あかり', (x, y) => g(255 - Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)) * 5)],
};
export const TRANSPARENT = new Set(['glass', 'water']);
const mats = new Map(), canvases = new Map();

function setup(tex) {
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestMipmapLinearFilter; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}
export function patternCanvas(name) {
  if (canvases.has(name)) return canvases.get(name);
  const c = document.createElement('canvas'); c.width = c.height = N;
  const x2 = c.getContext('2d'), im = x2.createImageData(N, N), fn = (PATTERNS[name] || PATTERNS.plain)[1];
  const r = rng([...name].reduce((a, ch) => a * 31 + ch.charCodeAt(0) | 0, 7));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const p = fn(x, y, r); im.data.set([p[0], p[1], p[2], p[3] ?? 255], (y * N + x) * 4); }
  x2.putImageData(im, 0, 0); canvases.set(name, c); return c;
}
/** もようの名前から材質を得る。'u:xxx' は自分で描いたもよう */
export function blockMaterial(name) {
  let m = mats.get(name); if (m) return m;
  const own = name.startsWith('u:'), opt = { vertexColors: true };
  opt.map = setup(own ? new THREE.CanvasTexture(ownCanvas(name.slice(2))) : new THREE.CanvasTexture(patternCanvas(name)));
  if (TRANSPARENT.has(name)) { opt.transparent = true; opt.depthWrite = false; }
  if (own) opt.alphaTest = .5;
  m = name === 'light' ? new THREE.MeshBasicMaterial(opt) : new THREE.MeshLambertMaterial(opt);
  mats.set(name, m); return m;
}
export function ownCanvas(id) {
  const k = 'u:' + id; if (canvases.has(k)) return canvases.get(k);
  const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, N, N);
  canvases.set(k, c); return c;
}
/** 自分で描いたもようを登録する */
export function setOwnTexture(id, dataURL) {
  const c = ownCanvas(id), im = new Image();
  return new Promise(ok => {
    im.onload = () => { const x = c.getContext('2d'); x.clearRect(0, 0, N, N); x.imageSmoothingEnabled = false; x.drawImage(im, 0, 0, N, N); const m = mats.get('u:' + id); if (m) m.map.needsUpdate = true; ok(c); };
    im.onerror = () => ok(c); im.src = dataURL;
  });
}
/** 持ち物の絵（色を掛けたもよう）を描く */
export function blockIcon(t, color, size = 44) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  const src = t.startsWith('u:') ? ownCanvas(t.slice(2)) : patternCanvas(t), h = size / 2, q = size / 4;
  // 上・左・右の3面を平行四辺形で描いて立方体に見せる
  for (const [a, b, cc, d, e, f, shade] of [[h, q, -h, q, h, 0, 0], [h, q, 0, h, 0, q, .16], [h, -q, 0, h, h, h, .3]]) {
    x.setTransform(a / N, b / N, cc / N, d / N, e, f); x.drawImage(src, 0, 0);
    if (!t.startsWith('u:')) { x.globalCompositeOperation = 'multiply'; x.fillStyle = color; x.fillRect(0, 0, N, N); x.globalCompositeOperation = 'source-over'; }
    x.fillStyle = `rgba(20,30,60,${shade})`; x.fillRect(0, 0, N, N);
  }
  return c;
}

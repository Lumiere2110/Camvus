// ブロック以外の「物」（かざり・キャンバス・文字・プログラム・とびら・ペンの線）の見た目と動き
import * as THREE from '../vendor/three.module.js';
import { makeShape, Effect, EFFECTS, LIGHT_SHAPES } from './shapes.js';
import { cleanObj, uid } from './schema.js';

const RAD = Math.PI / 180;
export const FONTS = {
  gothic: '"BIZ UDPGothic","Yu Gothic UI","Hiragino Sans","Noto Sans JP",sans-serif', mincho: '"BIZ UDPMincho","Yu Mincho","Hiragino Mincho ProN","Noto Serif JP",serif',
  maru: '"HGMaruGothicMPRO","Hiragino Maru Gothic ProN","Meiryo",sans-serif', kyokasho: '"UD Digi Kyokasho NP-R","YuKyokasho","Klee",serif',
};
export const canvasTexture = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// 文字を並べたときの大きさを測る
const ruler = document.createElement('canvas').getContext('2d');
function layout(o, px) {
  const lines = (o.text || ' ').split('\n').slice(0, 60); ruler.font = `bold ${px}px ${FONTS[o.font]}`;
  return { lines, w: Math.max(px * .5, ...lines.map(l => ruler.measureText(l).width)), h: lines.length * px * 1.3 };
}
function drawText(o, px, pad, bg) {
  const { lines, w, h } = layout(o, px), c = document.createElement('canvas'); c.width = Math.ceil(w + pad * 2); c.height = Math.ceil(h + pad * 2);
  const x = c.getContext('2d'); if (bg) bg(x, c.width, c.height);
  x.font = `bold ${px}px ${FONTS[o.font]}`; x.fillStyle = o.color; x.textBaseline = 'middle'; x.textAlign = o.style === 'note' ? 'left' : 'center';
  lines.forEach((l, i) => x.fillText(l, o.style === 'note' ? pad : c.width / 2, pad + (i + .53) * px * 1.3));
  return c;
}
/** 文字を小さな四角の集まりとして読み取り、厚みを付けて立体にする */
function solidText(o) {
  const n = Math.min(84, Math.max(20, Math.floor(1000 / Math.max(1, ...o.text.split('\n').map(l => l.length))))), c = drawText({ ...o, color: '#000' }, n, 2), W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data;
  const on = new Uint8Array(W * H); for (let i = 0; i < on.length; i++) on[i] = d[i * 4 + 3] > 120 ? 1 : 0;
  const at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && on[y * W + x], u = o.size / n, dep = o.size * .22, pos = [], nor = [];
  const quad = (a, b, cc, e, nn) => { pos.push(...a, ...b, ...cc, ...a, ...cc, ...e); for (let i = 0; i < 6; i++) nor.push(...nn); };
  const X = x => (x - W / 2) * u, Y = y => (H / 2 - y) * u, z = dep / 2;
  // 表と裏は横に続く分を1枚に、側面は端だけに面を張る
  const used = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (on[y * W + x] && !used[y * W + x]) {
    let x2 = x; while (at(x2, y) && !used[y * W + x2]) x2++;
    let y2 = y + 1; for (; y2 < H; y2++) { let ok = true; for (let q = x; q < x2; q++) if (!at(q, y2) || used[y2 * W + q]) { ok = false; break; } if (!ok) break; }
    for (let a = y; a < y2; a++) for (let q = x; q < x2; q++) used[a * W + q] = 1;
    const l = X(x), r = X(x2), t = Y(y), b = Y(y2);
    quad([l, b, z], [r, b, z], [r, t, z], [l, t, z], [0, 0, 1]); quad([r, b, -z], [l, b, -z], [l, t, -z], [r, t, -z], [0, 0, -1]);
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (at(x, y)) {
    const l = X(x), r = X(x + 1), t = Y(y), b = Y(y + 1);
    if (!at(x + 1, y)) quad([r, b, z], [r, b, -z], [r, t, -z], [r, t, z], [1, 0, 0]); if (!at(x - 1, y)) quad([l, b, -z], [l, b, z], [l, t, z], [l, t, -z], [-1, 0, 0]);
    if (!at(x, y - 1)) quad([l, t, z], [r, t, z], [r, t, -z], [l, t, -z], [0, 1, 0]); if (!at(x, y + 1)) quad([l, b, -z], [r, b, -z], [r, b, z], [l, b, z], [0, -1, 0]);
  }
  if (!pos.length) return new THREE.BoxGeometry(o.size * .4, o.size, dep);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
}
/** 点の列を太さのある線にする */
export function strokeGeometry(pts, width) {
  const v = []; for (let i = 0; i < pts.length; i += 3) { const p = new THREE.Vector3(pts[i], pts[i + 1], pts[i + 2]); if (!v.length || v[v.length - 1].distanceToSquared(p) > 1e-8) v.push(p); }
  if (v.length < 2) return new THREE.SphereGeometry(width / 2, 8, 6).translate(v[0].x, v[0].y, v[0].z);
  const S = 6, pos = [], nor = [], idx = [], up = new THREE.Vector3(), t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), prev = new THREE.Vector3();
  v.forEach((p, i) => {
    t.subVectors(v[Math.min(i + 1, v.length - 1)], v[Math.max(i - 1, 0)]); if (t.lengthSq() < 1e-10) t.set(0, 0, 1); t.normalize();
    if (!i) { up.set(0, 1, 0); if (Math.abs(t.y) > .9) up.set(1, 0, 0); a.crossVectors(t, up).normalize(); } else { a.copy(prev).addScaledVector(t, -prev.dot(t)); if (a.lengthSq() < 1e-6) a.set(t.y, -t.x, .01); a.normalize(); }
    prev.copy(a); b.crossVectors(t, a);
    for (let k = 0; k < S; k++) { const q = k / S * Math.PI * 2, c = Math.cos(q), s = Math.sin(q), x = a.x * c + b.x * s, y = a.y * c + b.y * s, z = a.z * c + b.z * s; nor.push(x, y, z); pos.push(p.x + x * width / 2, p.y + y * width / 2, p.z + z * width / 2); }
    if (i) for (let k = 0; k < S; k++) { const j = (i - 1) * S + k, l = (i - 1) * S + (k + 1) % S; idx.push(j, l, j + S, l, l + S, j + S); }
  });
  for (const [i, s] of [[0, -1], [v.length - 1, 1]]) { const o = pos.length / 3, p = v[i]; pos.push(p.x, p.y, p.z); nor.push(0, 1, 0); for (let k = 0; k < S; k++) { const q = i * S + k, r = i * S + (k + 1) % S; s > 0 ? idx.push(o, q, r) : idx.push(o, r, q); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

export class Objects {
  constructor(scene) { this.group = new THREE.Group(); scene.add(this.group); this.map = new Map(); this.pageTitle = () => ''; this.ray = new THREE.Raycaster(); this.onChange = () => {}; }
  get(id) { return this.map.get(id)?.o; }
  rec(id) { return this.map.get(id); }
  find(name) { for (const r of this.map.values()) if (r.o.id === name || r.o.name === name) return r; return null; }
  clear() { for (const id of [...this.map.keys()]) this.remove(id); }
  add(data) {
    const o = cleanObj({ ...data, id: data.id || uid() }); if (!o) return null;
    if (this.map.has(o.id)) this.remove(o.id);
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body); root.userData.oid = o.id; root.rotation.order = 'YXZ';
    const r = { o, root, body, own: [], box: new THREE.Box3(), phase: Math.random() * 6 }; this.map.set(o.id, r);
    this.build(r); this.group.add(root); this.place(r); this.onChange(); return o;
  }
  remove(id) {
    const r = this.map.get(id); if (!r) return null;
    this.group.remove(r.root); this.disposeBody(r); this.map.delete(id); this.onChange(); return r.o;
  }
  disposeBody(r) { r.own.forEach(x => x.dispose()); r.own = []; r.body.clear(); r.effect = null; }
  /** 位置・向き・大きさを反映する */
  place(r) {
    const { o, root } = r; root.position.set(...o.p); root.rotation.set(o.r[0] * RAD, o.r[1] * RAD, o.r[2] * RAD); root.scale.set(...o.s);
    r.body.position.set(0, 0, 0); r.body.rotation.set(0, 0, 0); r.body.scale.set(1, 1, 1); root.updateMatrixWorld(true); r.box.setFromObject(root); this.onChange();
  }
  refresh(id) { const r = this.map.get(id); if (!r) return; this.disposeBody(r); this.build(r); this.place(r); }
  /** データを書きかえて見た目を作り直す */
  patch(id, ch) {
    const r = this.map.get(id); if (!r) return;
    const o = cleanObj({ ...r.o, ...ch, id, type: r.o.type }); if (!o) return;
    const move = Object.keys(ch).every(k => ['p', 'r', 's', 'name', 'anim', 'solid', 'auto', 'code'].includes(k)) && !(r.o.type === 'program' && 'name' in ch);
    r.o = o; if (move) this.place(r); else this.refresh(id);
  }
  build(r) {
    const { o, body, own } = r, keep = x => { own.push(x); return x; };
    const lam = (opt) => keep(new THREE.MeshLambertMaterial(opt));
    const mesh = (g, m, shadow = true) => { const x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = shadow; body.add(x); return x; };
    r.lightY = undefined;
    if (o.type === 'deco') {
      if (EFFECTS[o.shape]) { r.effect = keep(new Effect(o.shape, o.color)); body.add(r.effect.group); } else body.add(makeShape(o.shape, o.color));
      r.lightY = LIGHT_SHAPES[o.shape];
    } else if (o.type === 'canvas') {
      const k = Math.min(128, 1024 / Math.max(o.w, o.h)), c = r.canvas = document.createElement('canvas'); c.width = Math.max(16, Math.round(o.w * k)); c.height = Math.max(16, Math.round(o.h * k));
      const x = r.ctx = c.getContext('2d'); r.fill = () => { x.clearRect(0, 0, c.width, c.height); if (o.bg !== 'none') { x.fillStyle = o.bg; x.fillRect(0, 0, c.width, c.height); } }; r.fill();
      const tex = r.tex = keep(canvasTexture(c)); r.ready = !o.img; r.inkDirty = false;
      if (o.img) { const im = new Image(); im.onload = () => { if (r.canvas !== c) return; x.clearRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); tex.needsUpdate = true; r.ready = true; }; im.onerror = () => { r.ready = true; }; im.src = o.img; }
      const clear = o.bg === 'none', f = mesh(keep(new THREE.PlaneGeometry(o.w, o.h)), lam({ map: tex, side: clear ? THREE.DoubleSide : THREE.FrontSide, alphaTest: clear ? .4 : 0 })); f.position.z = .032; f.userData.paint = true;
      if (!clear) { const b = mesh(keep(new THREE.BoxGeometry(o.w, o.h, .05)), lam({ color: '#e9e4d8' })); b.position.z = 0; }
      if (o.frame) { const m = lam({ color: o.color }); for (const [w, h, X, Y] of [[o.w + .2, .1, 0, o.h / 2 + .05], [o.w + .2, .1, 0, -o.h / 2 - .05], [.1, o.h, o.w / 2 + .05, 0], [.1, o.h, -o.w / 2 - .05, 0]]) mesh(keep(new THREE.BoxGeometry(w, h, .1)), m).position.set(X, Y, .01); }
    } else if (o.type === 'text') {
      if (o.style === 'solid') { const g = keep(solidText(o)); g.computeBoundingBox(); r.half = Math.max(.02, g.boundingBox.max.y); mesh(g, lam({ color: o.color })); }
      else {
        const px = Math.max(20, Math.min(96, Math.floor(1800 / Math.max(4, ...o.text.split('\n').map(l => l.length))))), pad = o.style === 'plain' ? 4 : px * .55;
        const c = drawText(o, px, pad, o.style === 'plain' ? null : (x, w, h) => {
          x.fillStyle = o.bg; x.fillRect(0, 0, w, h);
          if (o.style === 'note') { const q = x.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(0,0,0,.10)'); q.addColorStop(.12, 'rgba(0,0,0,0)'); q.addColorStop(.85, 'rgba(255,255,255,.12)'); x.fillStyle = q; x.fillRect(0, 0, w, h); }
          else { x.strokeStyle = o.color; x.lineWidth = px * .07; x.strokeRect(px * .16, px * .16, w - px * .32, h - px * .32); }
        });
        const u = o.size / px, w = c.width * u, h = c.height * u, t = keep(canvasTexture(c)); r.half = h / 2;
        if (o.style === 'sign') { const b = mesh(keep(new THREE.BoxGeometry(w, h, .06)), lam({ color: o.bg })); b.position.z = -.01; }
        const m = mesh(keep(new THREE.PlaneGeometry(w, h)), lam({ map: t, side: THREE.DoubleSide, alphaTest: o.style === 'plain' ? .35 : 0 })); m.position.z = .022;
        if (o.style === 'note') m.rotation.x = -.03;
      }
    } else if (o.type === 'program') {
      const c = r.canvas = document.createElement('canvas'); c.width = c.height = 128; r.tex = keep(canvasTexture(c));
      mesh(keep(new THREE.BoxGeometry(.94, .94, .94)), lam({ map: r.tex })); r.state = r.state || 'stop'; this.drawProgram(r);
    } else if (o.type === 'portal') {
      const m = lam({ color: o.color }); for (const X of [-.62, .62]) mesh(keep(new THREE.BoxGeometry(.16, 2.2, .3)), m).position.set(X, 1.1, 0); mesh(keep(new THREE.BoxGeometry(1.4, .16, .3)), m).position.set(0, 2.24, 0);
      const c = document.createElement('canvas'); c.width = 256; c.height = 480; const x = c.getContext('2d'); x.fillStyle = '#fbfcfd'; x.fillRect(0, 0, 256, 480); x.fillStyle = '#a8c8eb'; for (let i = 60; i < 480; i += 28) x.fillRect(0, i, 256, 2); x.fillStyle = '#ee9aa2'; x.fillRect(34, 0, 2, 480);
      x.fillStyle = '#1f2a44'; x.font = `bold 30px ${FONTS.gothic}`; const s = this.pageTitle(o.page) || '行き先なし'; for (let i = 0; i < 4; i++) x.fillText(s.slice(i * 6, i * 6 + 6), 50, 110 + i * 44); x.font = `22px ${FONTS.gothic}`; x.fillText('ここから移動 →', 50, 420);
      mesh(keep(new THREE.PlaneGeometry(1.1, 2.16)), keep(new THREE.MeshBasicMaterial({ map: keep(canvasTexture(c)), side: THREE.DoubleSide })), false).position.y = 1.08;
    } else if (o.type === 'stroke') mesh(keep(strokeGeometry(o.pts, o.width)), lam({ color: o.color, side: THREE.DoubleSide }));
  }
  drawProgram(r) {
    const x = r.canvas.getContext('2d'), st = r.state, c = { run: '#2f9e5a', error: '#d8434a', stop: '#1f2a44' }[st]; x.fillStyle = c; x.fillRect(0, 0, 128, 128); x.fillStyle = '#0f1830'; x.fillRect(10, 10, 108, 80);
    x.font = 'bold 34px Consolas,monospace'; x.textAlign = 'center'; x.fillStyle = { run: '#7df0a6', error: '#ff9aa0', stop: '#a9c7ff' }[st]; x.fillText({ run: '▶', error: '!', stop: '{ }' }[st], 64, 62);
    x.font = `bold 17px ${FONTS.gothic}`; x.fillStyle = '#fff'; x.fillText((r.o.name || 'プログラム').slice(0, 7), 64, 110); r.tex.needsUpdate = true;
  }
  setState(id, st) { const r = this.map.get(id); if (r?.o.type === 'program' && r.state !== st) { r.state = st; this.drawProgram(r); } }
  /** キャンバスに描いた内容をデータに書き戻す */
  flush(r) { if (r.inkDirty) { r.o.img = r.canvas.toDataURL('image/png'); r.inkDirty = false; } }
  snapshot(id) { const r = this.map.get(id); if (!r) return null; this.flush(r); return structuredClone(r.o); }
  all() { return [...this.map.keys()].map(id => this.snapshot(id)); }
  update(t) {
    for (const r of this.map.values()) {
      r.effect?.update(t + r.phase);
      const a = r.o.anim, b = r.body; if (a === 'none') continue; const q = t + r.phase;
      if (a === 'spin') b.rotation.y = q; else if (a === 'float') b.position.y = Math.sin(q * 1.6) * .18 + .18; else if (a === 'swing') b.rotation.z = Math.sin(q * 2) * .22;
      else if (a === 'pulse') b.scale.setScalar(1 + Math.sin(q * 3) * .1); else if (a === 'hop') b.position.y = Math.abs(Math.sin(q * 3)) * .5;
    }
  }
  raycast(o, d, max, skip) {
    this.ray.set(o, d); this.ray.far = max; const hits = [];
    for (const r of this.map.values()) if (r.o.id !== skip && (this.ray.ray.intersectsBox(r.box) || r.o.anim !== 'none' || r.effect || r.box.containsPoint(o))) this.ray.intersectObject(r.root, true, hits);
    hits.sort((a, b) => a.distance - b.distance); const h = hits[0]; if (!h) return null;
    let g = h.object; while (g.userData.oid === undefined) g = g.parent;
    const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new THREE.Vector3(0, 1, 0); if (n.dot(d) > 0) n.negate();
    return { id: g.userData.oid, dist: h.distance, point: h.point, normal: n.toArray(), uv: h.object.userData.paint ? h.uv : null };
  }
}

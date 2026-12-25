// ブロックの世界。16×16×16 の「チャンク」に分けて覚え、見える面だけを立体にする
import * as THREE from '../vendor/three.module.js';
import { blockMaterial, TRANSPARENT } from './textures.js';
import { encodeChunk, decodeChunk } from './schema.js';

export const HEIGHT = 256, LIMIT = 4096;
// それぞれの面： 向き, 4つの角（左下・右下・右上・左上の順）
const FACES = [
  [[1, 0, 0], [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]]], [[-1, 0, 0], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]],
  [[0, 1, 0], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]], [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
  [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]], [[0, 0, -1], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]],
];
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]], AO = [.62, .77, .9, 1];

export class Voxels {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group);
    this.reset([], {});
  }
  reset(defs, chunks) {
    for (const c of this.chunks?.values() || []) this.dropMesh(c);
    this.chunks = new Map(); this.dirty = new Set(); this.lights = new Map(); this.changed = new Set();
    this.defs = [null]; this.ids = new Map(); this.rgb = [null]; this.clear = [true]; this.last = null; this.lastKey = null;
    for (const d of defs) this.addDef(d.t, d.c, true);
    for (const [k, s] of Object.entries(chunks)) {
      const [cx, cy, cz] = k.split(',').map(Number);
      if (cy < 0 || cy >= HEIGHT / 16) continue;
      const c = this.make(k, cx, cy, cz); c.data = decodeChunk(s, this.defs.length - 1); c.text = s;
      for (let i = 0; i < 4096; i++) if (c.data[i]) { c.count++; if (this.defs[c.data[i]].t === 'light') this.light(cx * 16 + (i & 15), cy * 16 + (i >> 8), cz * 16 + (i >> 4 & 15), c.data[i]); }
      this.dirty.add(k);
    }
  }
  /** もよう＋色 → 番号（無ければ登録） */
  addDef(t, c, force) {
    c = c.toLowerCase(); const k = t + c;
    if (!force && this.ids.has(k)) return this.ids.get(k);
    if (this.defs.length >= 65000) return 1;
    const id = this.defs.push({ t, c }) - 1; if (!this.ids.has(k)) this.ids.set(k, id);
    const q = new THREE.Color(t.startsWith('u:') ? '#ffffff' : c); this.rgb[id] = [q.r, q.g, q.b]; this.clear[id] = TRANSPARENT.has(t) || t.startsWith('u:');
    return id;
  }
  make(k, cx, cy, cz) { const c = { k, cx, cy, cz, data: new Uint16Array(4096), count: 0, meshes: [], text: null }; this.chunks.set(k, c); this.lastKey = null; return c; }
  chunkAt(cx, cy, cz) {
    if (this.lastKey && this.lx === cx && this.ly === cy && this.lz === cz) return this.last;
    this.lx = cx; this.ly = cy; this.lz = cz; this.lastKey = true;
    return this.last = this.chunks.get(cx + ',' + cy + ',' + cz);
  }
  get(x, y, z) {
    if (y < 0 || y >= HEIGHT) return 0;
    const c = this.chunkAt(x >> 4, y >> 4, z >> 4);
    return c ? c.data[(y & 15) << 8 | (z & 15) << 4 | (x & 15)] : 0;
  }
  /** ブロックを置く／消す(0)。前の番号を返す。置けない所なら -1 */
  set(x, y, z, id) {
    if (y < 0 || y >= HEIGHT || Math.abs(x) > LIMIT || Math.abs(z) > LIMIT) return -1;
    const cx = x >> 4, cy = y >> 4, cz = z >> 4; let c = this.chunkAt(cx, cy, cz);
    if (!c) { if (!id) return 0; c = this.make(cx + ',' + cy + ',' + cz, cx, cy, cz); }
    const i = (y & 15) << 8 | (z & 15) << 4 | (x & 15), old = c.data[i];
    if (old === id) return old;
    c.data[i] = id; c.count += (id ? 1 : 0) - (old ? 1 : 0); c.text = null; this.dirty.add(c.k); this.changed.add(c.k);
    if (old && this.defs[old].t === 'light') this.lights.delete(x + ',' + y + ',' + z);
    if (id && this.defs[id].t === 'light') this.light(x, y, z, id);
    // 角のかげが隣のチャンクにも出るので、境目なら隣も作り直す
    const near = v => (v & 15) === 0 ? [0, -1] : (v & 15) === 15 ? [0, 1] : [0];
    for (const a of near(x)) for (const b of near(y)) for (const d of near(z)) if (a || b || d) { const k = (cx + a) + ',' + (cy + b) + ',' + (cz + d); if (this.chunks.has(k)) this.dirty.add(k); }
    return old;
  }
  light(x, y, z, id) { this.lights.set(x + ',' + y + ',' + z, { x: x + .5, y: y + .5, z: z + .5, c: this.defs[id].c }); }
  dropMesh(c) { for (const m of c.meshes) { this.group.remove(m); m.geometry.dispose(); } c.meshes = []; }
  /** 変わったチャンクを作り直す（1コマに使う時間を ms までにおさえる） */
  update(px, py, pz, ms = 7) {
    if (!this.dirty.size) return;
    const t0 = performance.now();
    const keys = [...this.dirty]; if (keys.length > 6) { const d = k => { const c = this.chunks.get(k); return c ? Math.hypot(c.cx * 16 + 8 - px, c.cy * 16 + 8 - py, c.cz * 16 + 8 - pz) : 0; }; const m = new Map(keys.map(k => [k, d(k)])); keys.sort((a, b) => m.get(a) - m.get(b)); }
    for (const k of keys) { this.dirty.delete(k); const c = this.chunks.get(k); if (c) this.build(c); if (performance.now() - t0 > ms) break; }
  }
  build(c) {
    this.dropMesh(c); if (!c.count) return;
    const parts = new Map(), ox = c.cx * 16, oy = c.cy * 16, oz = c.cz * 16;
    const solid = (x, y, z) => { if (y < 0) return true; const id = this.get(x, y, z); return id !== 0 && !this.clear[id]; };
    for (let i = 0; i < 4096; i++) {
      const id = c.data[i]; if (!id) continue;
      const x = ox + (i & 15), y = oy + (i >> 8), z = oz + (i >> 4 & 15), rgb = this.rgb[id], name = this.defs[id].t;
      for (const [n, cs] of FACES) {
        const ax = x + n[0], ay = y + n[1], az = z + n[2];
        if (ay < 0) continue; const o = this.get(ax, ay, az);
        if (o && (!this.clear[o] || o === id && TRANSPARENT.has(name))) continue;
        let p = parts.get(name); if (!p) parts.set(name, p = { pos: [], nor: [], col: [], uv: [], idx: [] });
        const base = p.pos.length / 3, ao = [];
        for (let q = 0; q < 4; q++) {
          const k = cs[q], s = [k[0] * 2 - 1, k[1] * 2 - 1, k[2] * 2 - 1];
          const a = n[0] ? [0, s[1], 0] : [s[0], 0, 0], b = n[2] ? [0, s[1], 0] : [0, 0, s[2]];
          const s1 = solid(ax + a[0], ay + a[1], az + a[2]), s2 = solid(ax + b[0], ay + b[1], az + b[2]);
          const l = s1 && s2 ? 0 : 3 - s1 - s2 - solid(ax + a[0] + b[0], ay + a[1] + b[1], az + a[2] + b[2]);
          ao.push(l); const w = name === 'light' ? 1 : AO[l];
          p.pos.push(x + k[0] - ox, y + k[1] - oy, z + k[2] - oz); p.nor.push(...n); p.col.push(rgb[0] * w, rgb[1] * w, rgb[2] * w); p.uv.push(...UV[q]);
        }
        if (ao[0] + ao[2] >= ao[1] + ao[3]) p.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); else p.idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
      }
    }
    for (const [name, p] of parts) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2)); geo.setIndex(p.idx);
      const m = new THREE.Mesh(geo, blockMaterial(name)); m.position.set(ox, oy, oz); m.castShadow = !TRANSPARENT.has(name) && name !== 'light'; m.receiveShadow = name !== 'light';
      m.matrixAutoUpdate = false; m.updateMatrix(); this.group.add(m); c.meshes.push(m);
    }
  }
  /** 視線の先のブロックか地面を探す */
  raycast(o, d, max) {
    let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z), t = 0; const n = [0, 0, 0];
    const sx = Math.sign(d.x), sy = Math.sign(d.y), sz = Math.sign(d.z);
    const dx = sx ? Math.abs(1 / d.x) : Infinity, dy = sy ? Math.abs(1 / d.y) : Infinity, dz = sz ? Math.abs(1 / d.z) : Infinity;
    let tx = sx ? (sx > 0 ? x + 1 - o.x : o.x - x) * dx : Infinity, ty = sy ? (sy > 0 ? y + 1 - o.y : o.y - y) * dy : Infinity, tz = sz ? (sz > 0 ? z + 1 - o.z : o.z - z) * dz : Infinity;
    while (t <= max) {
      if (y < 0) return { ground: true, dist: t, cell: [x, y, z], normal: [0, 1, 0] };
      const id = this.get(x, y, z); if (id && t > 0) return { id, dist: t, cell: [x, y, z], normal: [...n] };
      n[0] = n[1] = n[2] = 0;
      if (tx < ty && tx < tz) { x += sx; t = tx; tx += dx; n[0] = -sx; } else if (ty < tz) { y += sy; t = ty; ty += dy; n[1] = -sy; } else { z += sz; t = tz; tz += dz; n[2] = -sz; }
    }
    return null;
  }
  save() {
    const chunks = {};
    for (const c of this.chunks.values()) if (c.count) chunks[c.k] = c.text ??= encodeChunk(c.data);
    return { defs: this.defs.slice(1).map(d => ({ ...d })), chunks };
  }
}

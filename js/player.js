// 自分（一人称）の動き。キーボード・マウス・タッチの入力と、ぶつかり判定
import * as THREE from '../vendor/three.module.js';
const HALF = .3, TALL = 1.75, EYE = 1.6;

export class Player {
  constructor(camera, voxels, objects) {
    this.cam = camera; this.vox = voxels; this.objs = objects; camera.rotation.order = 'YXZ';
    this.p = new THREE.Vector3(0, 0, 10); this.v = new THREE.Vector3(); this.yaw = 0; this.pitch = 0; this.fly = false; this.ground = false; this.keys = new Set(); this.stick = { x: 0, y: 0 }; this.lastSpace = 0;
  }
  look(dx, dy, k = .0023) { this.yaw -= dx * k; this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch - dy * k)); }
  /** スペースキー：ジャンプ。すばやく2回で飛ぶ／おりる */
  space() { const t = performance.now(); if (t - this.lastSpace < 300) { this.fly = !this.fly; this.v.y = 0; this.lastSpace = 0; return true; } this.lastSpace = t; return false; }
  dir() { return new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ')); }
  eye() { return new THREE.Vector3(this.p.x, this.p.y + EYE, this.p.z); }
  hits(x, y, z) {
    if (y < 0) return true;
    for (let i = Math.floor(x - HALF); i <= Math.floor(x + HALF); i++) for (let j = Math.floor(y); j <= Math.floor(y + TALL); j++) for (let k = Math.floor(z - HALF); k <= Math.floor(z + HALF); k++) { const id = this.vox.get(i, j, k); if (id && this.vox.defs[id].t !== 'water') return true; }
    for (const r of this.solids) if (x + HALF > r.min.x && x - HALF < r.max.x && y + TALL > r.min.y && y < r.max.y && z + HALF > r.min.z && z - HALF < r.max.z) return true;
    return false;
  }
  cacheSolids() { this.solids = []; for (const r of this.objs.map.values()) if (r.o.solid && r.box.distanceToPoint(this.p) < 6) this.solids.push(r.box); }
  update(dt) {
    const k = this.keys, f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - this.stick.y, s = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + this.stick.x;
    const shift = k.has('ShiftLeft') || k.has('ShiftRight'), sp = this.fly ? 11 : shift ? 8 : 4.8, len = Math.max(1, Math.hypot(f, s)), sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wx = (-sin * f + cos * s) / len * sp, wz = (-cos * f - sin * s) / len * sp, ease = 1 - Math.exp(-dt * (this.ground || this.fly ? 14 : 5));
    this.v.x += (wx - this.v.x) * ease; this.v.z += (wz - this.v.z) * ease;
    if (this.fly) { const u = (k.has('Space') ? 1 : 0) - (shift ? 1 : 0); this.v.y += (u * 9 - this.v.y) * ease; } else { this.v.y = Math.max(-45, this.v.y - 26 * dt); if (k.has('Space') && this.ground) { this.v.y = 8.6; } }
    this.cacheSolids(); this.ground = false;
    // 何かに埋まってしまったら、上へ押し出す
    if (this.hits(this.p.x, this.p.y, this.p.z)) { this.p.y = Math.max(0, this.p.y + 6 * dt); this.v.y = 0; if (this.hits(this.p.x, this.p.y, this.p.z)) return this.apply(); }
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(this.v.x), Math.abs(this.v.y), Math.abs(this.v.z)) * dt / .25)), h = dt / n;
    for (let i = 0; i < n; i++) {
      const p = this.p;
      if (!this.hits(p.x + this.v.x * h, p.y, p.z)) p.x += this.v.x * h; else if (!this.step(p, this.v.x * h, 0)) this.v.x = 0;
      if (!this.hits(p.x, p.y, p.z + this.v.z * h)) p.z += this.v.z * h; else if (!this.step(p, 0, this.v.z * h)) this.v.z = 0;
      const y = p.y + this.v.y * h;
      if (!this.hits(p.x, y, p.z)) p.y = y;
      else { if (this.v.y < 0) { this.ground = true; if (this.fly) this.fly = false; let lo = y, hi = p.y; for (let q = 0; q < 10; q++) { const m = (lo + hi) / 2; if (this.hits(p.x, m, p.z)) lo = m; else hi = m; } p.y = hi < .002 ? 0 : hi; } this.v.y = 0; }
    }
    this.p.x = Math.max(-4000, Math.min(4000, this.p.x)); this.p.z = Math.max(-4000, Math.min(4000, this.p.z)); this.p.y = Math.min(400, this.p.y);
    this.apply();
  }
  // 低い段差（階段など）は歩いて上がれる
  step(p, dx, dz) { if (this.v.y > .1 || this.fly) return false; for (const u of [.15, .3, .55]) if (!this.hits(p.x + dx, p.y + u, p.z + dz) && !this.hits(p.x, p.y + u, p.z)) { p.x += dx; p.z += dz; p.y += u; return true; } return false; }
  apply() { this.cam.position.set(this.p.x, this.p.y + EYE, this.p.z); this.cam.rotation.set(this.pitch, this.yaw, 0); }
  /** 自分の体と重なるマスか（自分を埋めないため） */
  inside(x, y, z) { const p = this.p; return x + 1 > p.x - HALF && x < p.x + HALF && y + 1 > p.y + .01 && y < p.y + TALL && z + 1 > p.z - HALF && z < p.z + HALF; }
}

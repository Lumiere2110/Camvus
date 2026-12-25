// 手に持った道具で「置く・消す・描く」処理と、もどす／やり直し
import * as THREE from '../vendor/three.module.js';
import { uid } from './schema.js';
const REACH = 9, DEG = 180 / Math.PI;

export class History {
  constructor(g) { this.g = g; this.done = []; this.undone = []; this.cur = null; }
  begin() { this.cur ??= { blocks: new Map(), objs: new Map() }; return this; }
  block(x, y, z, id) { const old = this.g.voxels.set(x, y, z, id); if (old < 0 || old === id) return false; const k = x + ',' + y + ',' + z, e = this.cur.blocks.get(k); this.cur.blocks.set(k, [e ? e[0] : old, id]); return true; }
  /** 物を変える前に呼んで、前の状態を覚える */
  watch(id, before = this.g.objects.snapshot(id)) { if (!this.cur.objs.has(id)) this.cur.objs.set(id, [before, null]); }
  end() {
    const c = this.cur; this.cur = null; if (!c) return;
    for (const [id, e] of c.objs) { e[1] = this.g.objects.snapshot(id); if (JSON.stringify(e[0]) === JSON.stringify(e[1])) c.objs.delete(id); }
    if (!c.blocks.size && !c.objs.size) return; this.done.push(c); if (this.done.length > 200) this.done.shift(); this.undone = []; this.g.touched();
  }
  apply(from, to, side) {
    const c = from.pop(); if (!c) return false; to.push(c);
    for (const [k, e] of c.blocks) this.g.voxels.set(...k.split(',').map(Number), e[side]);
    for (const [id, e] of c.objs) { if (e[side]) this.g.objects.add(structuredClone(e[side])); else { this.g.runner.stop(id); this.g.objects.remove(id); } } this.g.touched(); return true;
  }
  undo() { this.end(); return this.apply(this.done, this.undone, 0); }
  redo() { return this.apply(this.undone, this.done, 1); }
  clear() { this.done = []; this.undone = []; this.cur = null; }
}

export class Tools {
  constructor(g) {
    this.g = g; this.rot = 0; this.lie = false; this.air = false; this.a = null; this.b = null; this.clip = null; this.grabbed = null; this.drawing = null; this.hold = { left: false, right: false }; this.next = 0;
    this.outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: '#1f2a44' })); this.outline.visible = false;
    this.objBox = new THREE.Box3Helper(new THREE.Box3(), '#e5484d'); this.objBox.visible = false;
    this.rangeBox = new THREE.Group(); const geo = new THREE.BoxGeometry(1, 1, 1); this.rangeBox.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#f6c945', transparent: true, opacity: .16, depthWrite: false })), new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: '#d98d00' }))); this.rangeBox.visible = false;
    g.scene.add(this.outline, this.objBox, this.rangeBox);
  }
  get item() { return this.g.hotbar[this.g.slot]; }
  /** 視線の先にあるもの（ブロック・地面・物のうち一番近いもの） */
  aim(reach = REACH, skip) {
    const o = this.g.player.eye(), d = this.g.player.dir(), v = this.g.voxels.raycast(o, d, reach), q = this.g.objects.raycast(o, d, v ? v.dist : reach, skip);
    if (q) return { ...q, point: q.point, obj: this.g.objects.rec(q.id) };
    if (v) { v.point = o.addScaledVector(d, v.dist); if (v.ground) v.point.y = 0; return v; } return null;
  }
  placeCell(h) { if (!h) return null; if (h.obj) { const n = h.normal; return [h.point.x + n[0] * .05, h.point.y + n[1] * .05, h.point.z + n[2] * .05].map(Math.floor); } return h.ground ? [h.cell[0], 0, h.cell[2]] : h.cell.map((v, i) => v + h.normal[i]); }
  /** 置く位置と向きを決める。half は中心から下端までの高さ */
  pose(h, type, half) {
    const n = h.normal, yaw = Math.round(this.g.player.yaw * DEG / 15) * 15 + this.rot, hang = type === 'canvas' || type === 'text', p = h.point;
    if (n[1] > .7) return this.lie && hang ? { p: [p.x, p.y + .04, p.z], r: [-90, yaw, 0] } : { p: [p.x, p.y + half, p.z], r: [0, yaw, 0] };
    if (n[1] < -.7) return { p: [p.x, p.y - (hang ? half : 1), p.z], r: [0, yaw, 0] };
    const k = hang ? .04 : .5; return { p: [p.x + n[0] * k, p.y, p.z + n[2] * k], r: [0, Math.atan2(n[0], n[2]) * DEG + (hang ? 0 : this.rot), 0] };
  }
  addObj(data, half = 0) {
    const h = this.aim(); if (!h) { this.g.ui.toast('地面かブロックに向けて置いてください'); return null; }
    const H = this.g.history; H.begin(); const o = this.g.objects.add({ ...data, id: uid(), ...this.pose(h, data.type, half) }), r = this.g.objects.rec(o.id);
    if (data.type === 'text') { Object.assign(r.o, this.pose(h, 'text', r.half)); this.g.objects.place(r); }
    H.watch(o.id, null); H.end(); return o;
  }
  useItem() {
    const g = this.g, it = this.item, h = this.aim(); if (!it) return;
    if (it.k === 'block') { const c = this.placeCell(h); if (!c || g.voxels.get(...c) || (g.player.inside(...c) && !g.player.fly)) return; if (it.t.startsWith('u:')) g.useOwnTexture(it.t.slice(2)); g.history.begin().block(...c, g.voxels.addDef(it.t, it.c)); g.history.end(); return; }
    if (it.k === 'range') return this.useRange(h);
    if (it.k === 'pen') return;
    if (!h) return g.ui.toast('地面かブロックに向けて置いてください');
    if (it.k === 'deco') this.addObj({ type: 'deco', shape: it.shape, color: it.c });
    if (it.k === 'canvas') { this.addObj({ type: 'canvas', w: it.w, h: it.h, color: it.c, bg: it.bg, frame: it.frame }, it.h / 2 + (it.frame ? .1 : 0)); g.ui.toast('右クリックでお絵かき。ペンで直接描くこともできます'); }
    if (it.k === 'text') g.ui.textDialog({ ...it, color: it.c, text: '' }, t => { this.addObj({ type: 'text', ...t }, .3); });
    if (it.k === 'portal') g.ui.portalDialog('', page => this.addObj({ type: 'portal', page, color: '#3b82d6' }));
    if (it.k === 'program') {
      const c = this.placeCell(h), H = g.history.begin(), o = g.objects.add({ type: 'program', id: uid(), p: c.map(v => v + .5), r: [0, Math.round(g.player.yaw * DEG / 90) * 90, 0], solid: true, code: '' }); H.watch(o.id, null); H.end(); g.ui.program(o.id);
    }
  }
  /** 右クリック：物を使う。なければ持っているものを置く */
  use(first) {
    const g = this.g; if (this.grabbed) return first && this.drop(); const h = this.aim(), o = h?.obj?.o;
    if (first && o && !g.player.keys.has('ShiftLeft')) {
      if (this.item?.k === 'pen' && o.type === 'stroke') return this.removeObj(o.id);
      if (o.type === 'canvas') return g.paintCanvas(o.id); if (o.type === 'text') return g.editText(o.id); if (o.type === 'program') return g.runner.click(o.id); if (o.type === 'portal') return g.travel(o.page);
    }
    if (!first && this.item?.k !== 'block') return; this.useItem();
  }
  removeObj(id) { const H = this.g.history.begin(); H.watch(id); this.g.runner.stop(id); this.g.objects.remove(id); H.end(); }
  /** 左クリック：消す（ペンのときは描く） */
  hit(first) {
    if (this.grabbed) return first && this.drop(); if (this.item?.k === 'pen') return; if (this.item?.k === 'range' && first && (this.a || this.clip)) { this.a = this.b = this.clip = null; return this.g.ui.toast('範囲をとりけしました'); }
    const h = this.aim(); if (!h || h.ground) return; if (h.obj) { if (first) this.removeObj(h.id); return; }
    this.g.history.begin().block(...h.cell, 0); this.g.history.end();
  }
  pick() {
    const h = this.aim(); if (!h || h.ground) return; let it; if (h.obj) { const o = h.obj.o; it = o.type === 'deco' ? { k: 'deco', shape: o.shape, c: o.color } : o.type === 'canvas' ? { k: 'canvas', w: o.w, h: o.h, c: o.color, bg: o.bg, frame: o.frame } : o.type === 'text' ? { k: 'text', style: o.style, c: o.color, bg: o.bg, font: o.font, size: o.size } : o.type === 'stroke' ? { k: 'pen', c: o.color, w: o.width } : { k: o.type }; }
    else { const d = this.g.voxels.defs[h.id]; it = { k: 'block', t: d.t, c: d.c }; }
    const same = this.g.hotbar.findIndex(x => JSON.stringify(x) === JSON.stringify(it)); if (same >= 0) this.g.setSlot(same); else this.g.setItem(it);
  }
  // ---- つかんで動かす ----
  grab(id) { const h = id ? { obj: this.g.objects.rec(id), id } : this.aim(); if (this.grabbed) return this.drop(); if (!h?.obj) return this.g.ui.toast('動かしたい物に向けて G を押してください'); this.g.history.begin().watch(h.id); const o = h.obj.o; delete o.by; this.grabbed = { id: h.id, yaw: o.r[1] - this.g.player.yaw * DEG, half: o.type === 'canvas' ? o.h / 2 * o.s[1] + .1 : o.type === 'text' ? (h.obj.half || .3) * o.s[1] : 0, dist: 5 }; this.g.ui.toast('ホイール：回す　＋／−：大きさ　クリック：置く'); }
  drop() { if (!this.grabbed) return; const r = this.g.objects.rec(this.grabbed.id); if (r) this.g.objects.place(r); this.grabbed = null; this.g.history.end(); }
  carry() {
    const c = this.grabbed, r = this.g.objects.rec(c.id); if (!r) { this.grabbed = null; return this.g.history.end(); } const o = r.o, h = this.aim(REACH, c.id), yaw = Math.round((this.g.player.yaw * DEG + c.yaw) / 5) * 5;
    if (o.type === 'program') { const q = this.placeCell(h); if (q) o.p = q.map(v => v + .5); }
    else if (h && o.type !== 'stroke') { const q = this.pose(h, o.type, c.half); o.p = q.p; o.r = Math.abs(h.normal[1]) > .7 ? [o.r[0], yaw, o.r[2]] : q.r; } else { const e = this.g.player.eye().addScaledVector(this.g.player.dir(), c.dist); o.p = e.toArray(); o.r[1] = yaw; }
    this.g.objects.place(r);
  }
  scaleGrabbed(k) { const r = this.g.objects.rec(this.grabbed.id); r.o.s = r.o.s.map(v => Math.min(50, Math.max(.05, v * k))); this.grabbed.half *= k; }
  // ---- ペン ----
  drawFrame() {
    const g = this.g, it = this.item, o = g.player.eye(), d = g.player.dir(), cur = this.drawing, h = this.air ? null : this.aim(12, cur?.id);
    if (h?.uv && h.obj.o.type === 'canvas' && h.obj.ready) {
      const r = h.obj, x = h.uv.x * r.canvas.width, y = (1 - h.uv.y) * r.canvas.height; if (cur?.canvas !== h.id) { this.endDraw(); g.history.begin().watch(h.id); this.drawing = { canvas: h.id, x, y }; }
      const c = this.drawing, q = r.ctx; q.strokeStyle = it.c; q.lineCap = 'round'; q.lineWidth = Math.max(1.5, it.w * r.canvas.width / r.o.w); q.beginPath(); q.moveTo(c.x, c.y); q.lineTo(x + .01, y); q.stroke(); c.x = x; c.y = y; r.inkDirty = true; r.tex.needsUpdate = true; return;
    }
    if (cur?.canvas) this.endDraw();
    const p = h ? h.point.clone().add(new THREE.Vector3(...h.normal).multiplyScalar(it.w * .3)) : o.addScaledVector(d, 3.5), c = this.drawing;
    if (!c) { g.history.begin(); const n = g.objects.add({ id: uid(), type: 'stroke', p: p.toArray(), pts: [0, 0, 0], color: it.c, width: it.w }); g.history.watch(n.id, null); this.drawing = { id: n.id, last: p }; return; }
    if (c.last.distanceTo(p) < Math.max(.03, it.w * .4)) return; const r = g.objects.rec(c.id); if (!r) { this.drawing = null; return; }
    r.o.pts.push(p.x - r.o.p[0], p.y - r.o.p[1], p.z - r.o.p[2]); c.last = p; g.objects.refresh(c.id);
    if (r.o.pts.length > 1200) { const n = g.objects.add({ id: uid(), type: 'stroke', p: p.toArray(), pts: [0, 0, 0], color: it.c, width: it.w }); g.history.watch(n.id, null); this.drawing = { id: n.id, last: p }; }
  }
  endDraw() { if (this.drawing) { this.drawing = null; this.g.history.end(); } }
  // ---- 範囲 ----
  bounds() { const a = this.a, b = this.b || this.a; return a && [a.map((v, i) => Math.min(v, b[i])), a.map((v, i) => Math.max(v, b[i]))]; }
  useRange(h) {
    const c = h && !h.obj && !h.ground && !this.clip ? h.cell : this.placeCell(h); if (!c) return; if (this.clip) return this.paste(c);
    if (!this.a || this.b) { this.a = c; this.b = null; this.g.ui.toast('もう1つの角を右クリックしてください'); } else { this.b = c; this.g.ui.rangeDialog(); }
  }
  size() { const [l, u] = this.bounds(); return l.map((v, i) => u[i] - v + 1); }
  rangeDo(mode, item) {
    const [l, u] = this.bounds(), V = this.g.voxels, n = this.size().reduce((a, b) => a * b, 1); if (n > 400000) return this.g.ui.toast('範囲が大きすぎます（40万マスまで）');
    if (mode === 'copy') { this.clip = { size: this.size(), cells: [] }; for (let y = l[1]; y <= u[1]; y++) for (let z = l[2]; z <= u[2]; z++) for (let x = l[0]; x <= u[0]; x++) { const id = V.get(x, y, z); if (id) this.clip.cells.push([x - l[0], y - l[1], z - l[2], id]); } this.a = this.b = null; return this.g.ui.toast('コピーしました。右クリックで貼り付け、R で回す、左クリックで終わり'); }
    const H = this.g.history.begin(); if (item?.t.startsWith('u:')) this.g.useOwnTexture(item.t.slice(2)); const id = item ? V.addDef(item.t, item.c) : 0;
    for (let y = l[1]; y <= u[1]; y++) for (let z = l[2]; z <= u[2]; z++) for (let x = l[0]; x <= u[0]; x++) {
      const side = x === l[0] || x === u[0] || z === l[2] || z === u[2], shell = side || y === l[1] || y === u[1];
      if (mode === 'fill' || mode === 'clear' || (mode === 'walls' && side) || (mode === 'shell' && shell)) H.block(x, y, z, mode === 'clear' ? 0 : id); else if (mode === 'swap' && V.get(x, y, z)) H.block(x, y, z, id);
    } H.end(); this.a = this.b = null;
  }
  paste(c) { const H = this.g.history.begin(), [w, , d] = this.clip.size, ox = c[0] - (w >> 1), oz = c[2] - (d >> 1); for (const [x, y, z, id] of this.clip.cells) H.block(ox + x, c[1] + y, oz + z, id); H.end(); }
  rotate() { if (this.clip) { const c = this.clip, [w, h, d] = c.size; c.cells = c.cells.map(([x, y, z, id]) => [d - 1 - z, y, x, id]); c.size = [d, h, w]; } else { this.rot = (this.rot + 45) % 360; this.g.ui.toast(`置く向き：${this.rot}°`); } }
  reset() { this.a = this.b = null; this.grabbed = null; this.drawing = null; this.hold.left = this.hold.right = false; }

  update(t, active) {
    if (this.grabbed) this.carry();
    if (active) {
      if (this.item?.k === 'pen' && this.hold.left && !this.grabbed) this.drawFrame(); else this.endDraw();
      if (t > this.next) { if (this.hold.left && this.item?.k !== 'pen') { this.next = t + .16; this.hit(false); } else if (this.hold.right) { this.next = t + .16; this.use(false); } }
    } else this.endDraw();
    const h = this.aim(), it = this.item; this.target = h; this.outline.visible = this.objBox.visible = false;
    if (h && !this.grabbed) { if (h.obj) { this.objBox.box.copy(h.obj.box); this.objBox.visible = true; } else if (!h.ground || it?.k === 'block' || it?.k === 'range' || it?.k === 'program') { const c = h.ground ? [h.cell[0], 0, h.cell[2]] : h.cell; this.outline.position.set(c[0] + .5, h.ground ? -.49 : c[1] + .5, c[2] + .5); this.outline.visible = true; } }
    let lo, hi; if (it?.k === 'range') { if (this.clip) { const c = this.placeCell(h); if (c) { const [w, q, d] = this.clip.size; lo = [c[0] - (w >> 1), c[1], c[2] - (d >> 1)]; hi = [lo[0] + w - 1, c[1] + q - 1, lo[2] + d - 1]; } } else if (this.a) { const e = this.b || (h && !h.obj && !h.ground ? h.cell : this.placeCell(h)) || this.a; lo = this.a.map((v, i) => Math.min(v, e[i])); hi = this.a.map((v, i) => Math.max(v, e[i])); } }
    this.rangeBox.visible = !!lo; if (lo) { this.rangeBox.scale.set(...lo.map((v, i) => hi[i] - v + 1.02)); this.rangeBox.position.set(...lo.map((v, i) => (v + hi[i] + 1) / 2)); }
  }
}

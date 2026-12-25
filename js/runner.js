// プログラムブロックを動かす係。世界を変える命令はすべてここに書いてある
import * as THREE from '../vendor/three.module.js';
import { Interp, LangError, TICK, show } from './lang.js';
import { COLORS, toColor, cellKey } from './schema.js';
import { PATTERNS } from './textures.js';
import { SHAPES, EFFECTS } from './shapes.js';

const RAD = Math.PI / 180, STEPS = 30000, MAX_THREADS = 64, MAX_MADE = 3000, MAX_FILL = 60000;
const need = (v, what) => { if (typeof v !== 'number' || !Number.isFinite(v)) throw new LangError(`${what}には数を入れてください（${show(v)} でした）`); return v; };
const opt = (v, d) => v === null || v === undefined ? d : need(v, '引数');
const shapeName = k => Object.hasOwn(SHAPES, k) || Object.hasOwn(EFFECTS, k) ? k : [...Object.entries(SHAPES), ...Object.entries(EFFECTS)].find(([, v]) => v[0] === k)?.[0];

let audio;
export function playNote(pitch, sec = .3, vol = .12) {
  try {
    audio ??= new AudioContext(); if (audio.state === 'suspended') audio.resume();
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime; o.type = 'triangle'; o.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + sec); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + sec);
  } catch { /* 音が出せない環境では何もしない */ }
}

class Program {
  constructor(runner, o) {
    this.r = runner; this.w = runner.world; this.id = o.id; this.o = o; this.threads = []; this.on = { click: [], frame: [], near: [], key: [], msg: [] }; this.logs = []; this.made = new Set(); this.t = 0; this.wasNear = false;
    this.cell = o.p.map(Math.floor); this.undoBlocks = new Map(); this.undoObjs = new Map();
    this.tt = { p: new THREE.Vector3(0, 0, 1), q: new THREE.Quaternion(), down: true, color: '#1f2a44', width: .06, id: null, speed: 20 };
    this.in = new Interp(o.code, this.api()); this.start(this.in.main());
  }
  start(gen, tag) { if (this.threads.length >= MAX_THREADS) return; this.threads.push({ gen, wake: 0, depth: 0, tag }); }
  fire(list, ...args) { for (const f of list) this.start(this.in.call(f, args), f); }
  log(s) { this.logs.push(s); if (this.logs.length > 200) this.logs.shift(); this.r.onLog(this.id, s); }
  get idle() { return !this.threads.length && !Object.values(this.on).some(l => l.length); }

  step(dt, deadline) {
    this.t += dt;
    for (const f of this.on.frame) if (!this.threads.some(t => t.tag === f)) this.start(this.in.call(f, [dt]), f);
    if (this.on.near.length) { const p = this.w.playerPos(), n = Math.hypot(...p.map((v, i) => v - this.cell[i] - .5)) < 3; if (n && !this.wasNear) this.fire(this.on.near); this.wasNear = n; }
    let steps = STEPS;
    for (const th of [...this.threads]) {
      if (th.wake > this.t) continue;
      const each = Math.max(500, Math.floor(STEPS / this.threads.length));
      while (steps > 0) {
        this.in.budget = Math.min(500, each); this.in.depth = th.depth; steps -= 500;
        const r = th.gen.next(); th.depth = this.in.depth;
        if (r.done) { this.threads.splice(this.threads.indexOf(th), 1); break; }
        if (r.value !== TICK) { th.wake = r.value.frame ? this.t + 1e-6 : Math.max(this.t, (this.t - th.wake < .1 ? th.wake : this.t) + r.value.wait); if (th.wake > this.t) break; }
        if (performance.now() > deadline) return;
      }
    }
  }
  obj(name) { const r = this.w.objects.find(typeof name === 'string' ? name : ''); if (!r) throw new LangError(`「${show(name)}」という物が見つかりません`); if (!this.undoObjs.has(r.o.id) && !this.made.has(r.o.id)) this.undoObjs.set(r.o.id, this.w.objects.snapshot(r.o.id)); return r; }
  put(o) { if (this.made.size >= MAX_MADE) throw new LangError(`1つのプログラムで作れる物は ${MAX_MADE} 個までです`); const n = this.w.objects.add({ ...o, by: this.id }); this.made.add(n.id); return n.id; }
  at(x, y, z) { return [this.cell[0] + .5 + need(x, 'x'), this.cell[1] + need(y, 'y'), this.cell[2] + .5 + need(z, 'z')]; }
  block(x, y, z, id) {
    const c = [this.cell[0] + Math.round(need(x, 'x')), this.cell[1] + Math.round(need(y, 'y')), this.cell[2] + Math.round(need(z, 'z'))];
    if (id && c.every((v, i) => v === this.cell[i])) return;
    const old = this.w.voxels.set(...c, id); if (old >= 0 && old !== id) { const k = cellKey(...c); if (!this.undoBlocks.has(k)) this.undoBlocks.set(k, old); }
  }
  def(color, tex) { let t = 'plain'; if (tex) { t = Object.hasOwn(PATTERNS, tex) ? tex : Object.entries(PATTERNS).find(([, v]) => v[0] === tex)?.[0]; if (!t) throw new LangError(`「${show(tex)}」というもようはありません`); } return this.w.voxels.addDef(t, this.color(color, '#ffffff')); }
  color(c, d) { if (c === null || c === undefined) return d; const r = toColor(c, null); if (!r) throw new LangError(`「${show(c)}」という色はありません（例: "red" "青" "#ff8800"）`); return r; }
  /** 物をなめらかに動かす */
  *glide(name, sec, get, set) {
    const r = this.obj(name), a = get(r.o), T = opt(sec, 0); let s = 0;
    while (s < T) { const t0 = this.t; yield { frame: true }; s += this.t - t0; if (!this.w.objects.rec(r.o.id)) return; const q = this.w.objects.rec(r.o.id); set(q, a, Math.min(1, s / T)); this.w.objects.place(q); }
    if (T <= 0) { set(r, a, 1); this.w.objects.place(r); }
  }
  *turtleMove(n) {
    const t = this.tt, d = new THREE.Vector3(0, 0, -1).applyQuaternion(t.q), from = t.p.clone(); t.p.addScaledVector(d, need(n, '長さ'));
    if (t.down) {
      const O = this.w.objects, r = t.id && O.rec(t.id), rel = v => [v.x, v.y, v.z];
      if (r && r.o.pts.length < 450) { r.o.pts.push(...rel(t.p)); r.stale = true; this.r.stale.add(t.id); }
      else t.id = this.put({ type: 'stroke', p: [this.cell[0] + .5, this.cell[1] + .1, this.cell[2] + .5], pts: [...rel(from), ...rel(t.p)], color: t.color, width: t.width });
    }
    if (t.speed > 0) yield { wait: Math.abs(n) / t.speed };
  }
  api() {
    const P = this, W = this.w, O = W.objects, t = this.tt;
    const turn = (x, y, z, s) => a => { t.q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x, y, z), need(a, '角度') * RAD * s)); };
    const handler = (k, f) => { if (!f?.isFn) throw new LangError('function() … end を渡してください'); P.on[k].push(f); };
    const canvas = n => { const r = P.obj(n); if (r.o.type !== 'canvas') throw new LangError(`「${show(n)}」はキャンバスではありません`); return r; };
    const ink = r => { r.inkDirty = true; r.tex.needsUpdate = true; };
    const list = l => { if (!Array.isArray(l)) throw new LangError('リストが必要です'); return l; };
    const api = {
      print: (...a) => P.log(a.map(x => show(x)).join(' ')), say: (...a) => W.say(P.id, a.map(x => show(x)).join(' ').slice(0, 200)),
      *wait(s) { yield { wait: Math.max(0, opt(s, 0)) || 1e-6 }; },
      // ブロック（プログラムブロックの位置が 0,0,0）
      block: (x, y, z, c, tex) => P.block(x, y, z, P.def(c, tex)), erase: (x, y, z) => P.block(x, y, z, 0),
      fill: (x1, y1, z1, x2, y2, z2, c, tex) => {
        const a = [x1, y1, z1].map(v => Math.round(need(v, '座標'))), b = [x2, y2, z2].map(v => Math.round(need(v, '座標'))), lo = a.map((v, i) => Math.min(v, b[i])), hi = a.map((v, i) => Math.max(v, b[i]));
        if (lo.reduce((n, v, i) => n * (hi[i] - v + 1), 1) > MAX_FILL) throw new LangError(`一度に置けるのは ${MAX_FILL} 個までです`);
        const id = c === null || c === undefined ? 0 : P.def(c, tex); for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) for (let x = lo[0]; x <= hi[0]; x++) P.block(x, y, z, id);
      },
      getBlock: (x, y, z) => { const id = W.voxels.get(P.cell[0] + Math.round(need(x, 'x')), P.cell[1] + Math.round(need(y, 'y')), P.cell[2] + Math.round(need(z, 'z'))); return id ? W.voxels.defs[id].c : null; },
      // 物
      spawn: (kind, x, y, z, c, size) => { const s = shapeName(kind); if (!s) throw new LangError(`「${show(kind)}」というかざりはありません`); const k = opt(size, 1); return P.put({ type: 'deco', shape: s, p: P.at(x, y, z), color: P.color(c, '#3b82d6'), s: [k, k, k] }); },
      write: (s, x, y, z, c, size) => P.put({ type: 'text', style: 'solid', text: show(s), p: P.at(x, y, z), color: P.color(c, '#1f2a44'), size: opt(size, .6) }),
      line: (x1, y1, z1, x2, y2, z2, c, w) => { const a = P.at(x1, y1, z1), b = P.at(x2, y2, z2); return P.put({ type: 'stroke', p: a, pts: [0, 0, 0, b[0] - a[0], b[1] - a[1], b[2] - a[2]], color: P.color(c, '#1f2a44'), width: opt(w, .06) }); },
      canvas: (x, y, z, w, h, c) => P.put({ type: 'canvas', p: P.at(x, y, z), w: opt(w, 2), h: opt(h, 2), bg: P.color(c, '#ffffff'), color: '#8d5a3b' }),
      delete: n => { const r = P.obj(n); if (r.o.id === P.id) throw new LangError('自分自身は消せません'); P.made.delete(r.o.id); O.remove(r.o.id); },
      exists: n => !!O.find(show(n)), me: P.id,
      move: (n, x, y, z, sec) => P.glide(n, sec, o => [...o.p], (r, a, k) => { r.o.p = [a[0] + need(x, 'x') * k, a[1] + need(y, 'y') * k, a[2] + need(z, 'z') * k]; }),
      moveTo: (n, x, y, z, sec) => { const b = P.at(x, y, z); return P.glide(n, sec, o => [...o.p], (r, a, k) => { r.o.p = a.map((v, i) => v + (b[i] - v) * k); }); },
      turn: (n, deg, sec) => P.glide(n, sec, o => o.r[1], (r, a, k) => { r.o.r[1] = (a + need(deg, '角度') * k) % 360; }),
      rotate: (n, x, y, z) => { const r = P.obj(n); r.o.r = [need(x, 'x'), need(y, 'y'), need(z, 'z')]; O.place(r); },
      size: (n, s) => { const r = P.obj(n); r.o.s = [s, s, s].map(v => Math.min(50, Math.max(.05, need(v, '大きさ')))); O.place(r); },
      color: (n, c) => { const r = P.obj(n); O.patch(r.o.id, { color: P.color(c) }); }, setText: (n, s) => { const r = P.obj(n); if (r.o.type === 'text' && r.o.text !== show(s)) O.patch(r.o.id, { text: show(s) }); },
      name: (n, s) => O.patch(P.obj(n).o.id, { name: show(s) }), anim: (n, a) => O.patch(P.obj(n).o.id, { anim: show(a) }),
      pos: n => { const r = O.find(show(n)); return r && new Map([['x', r.o.p[0] - P.cell[0] - .5], ['y', r.o.p[1] - P.cell[1]], ['z', r.o.p[2] - P.cell[2] - .5]]); },
      // かめ（立体のおえかき）
      forward: n => P.turtleMove(n), back: n => P.turtleMove(-need(n, '長さ')), right: turn(0, 1, 0, -1), left: turn(0, 1, 0, 1), up: turn(1, 0, 0, 1), down: turn(1, 0, 0, -1), roll: turn(0, 0, 1, 1),
      penUp: () => { t.down = false; t.id = null; }, penDown: () => { t.down = true; t.id = null; }, penColor: c => { t.color = P.color(c); t.id = null; }, penWidth: w => { t.width = need(w, '太さ'); t.id = null; }, speed: s => { t.speed = need(s, '速さ'); },
      jump: (x, y, z) => { t.p.set(need(x, 'x'), need(y, 'y'), need(z, 'z')); t.id = null; }, face: () => { t.q.identity(); },
      // キャンバス（左上が 0,0・右下が 100,100）
      dot: (n, x, y, c, w) => { const r = canvas(n); if (!r.ready) return; const k = r.canvas.width / 100, g = r.ctx; g.fillStyle = P.color(c, '#1f2a44'); g.beginPath(); g.arc(need(x, 'x') * k, need(y, 'y') * r.canvas.height / 100, Math.max(.1, opt(w, 3)) * k / 2, 0, 7); g.fill(); ink(r); },
      drawLine: (n, x1, y1, x2, y2, c, w) => { const r = canvas(n); if (!r.ready) return; const k = r.canvas.width / 100, q = r.canvas.height / 100, g = r.ctx; g.strokeStyle = P.color(c, '#1f2a44'); g.lineWidth = opt(w, 1) * k; g.lineCap = 'round'; g.beginPath(); g.moveTo(need(x1, 'x1') * k, need(y1, 'y1') * q); g.lineTo(need(x2, 'x2') * k, need(y2, 'y2') * q); g.stroke(); ink(r); },
      drawText: (n, s, x, y, c, w) => { const r = canvas(n); if (!r.ready) return; const k = r.canvas.width / 100, g = r.ctx; g.fillStyle = P.color(c, '#1f2a44'); g.font = `bold ${opt(w, 10) * k}px sans-serif`; g.textBaseline = 'top'; g.fillText(show(s), need(x, 'x') * k, need(y, 'y') * r.canvas.height / 100); ink(r); },
      wipe: (n, c) => { const r = canvas(n); if (!r.ready) return; r.ctx.clearRect(0, 0, r.canvas.width, r.canvas.height); r.ctx.fillStyle = P.color(c, '#ffffff'); r.ctx.fillRect(0, 0, r.canvas.width, r.canvas.height); ink(r); },
      // きっかけ
      onClick: f => handler('click', f), onNear: f => handler('near', f), onFrame: f => handler('frame', f), onKey: (k, f) => { handler('key', f); f.key = show(k).toLowerCase(); }, onMessage: (k, f) => { handler('msg', f); f.key = show(k); },
      send: (k, v) => W.runner.send(show(k), v ?? null), start: f => { if (!f?.isFn) throw new LangError('関数を渡してください'); P.start(P.in.call(f, [])); }, stop: () => P.r.stopSoon(P.id),
      // 世界
      player: () => { const p = W.playerPos(); return new Map([['x', p[0] - P.cell[0] - .5], ['y', p[1] - P.cell[1]], ['z', p[2] - P.cell[2] - .5]]); }, warp: (x, y, z) => W.warp(P.at(x, y, z)),
      note: (n, s) => { playNote(need(n, '音の高さ'), Math.min(5, Math.max(.05, opt(s, .3)))); }, setTime: h => W.setTime(((need(h, '時刻') % 24) + 24) % 24), clock: () => { const d = new Date(); return new Map([['hour', d.getHours()], ['min', d.getMinutes()], ['sec', d.getSeconds()]]); }, time: () => P.t,
      // 計算
      random: (a, b) => a === undefined ? Math.random() : b === undefined ? 1 + Math.floor(Math.random() * need(a, '数')) : a + Math.floor(Math.random() * (need(b, '数') - need(a, '数') + 1)),
      floor: x => Math.floor(need(x, '数')), ceil: x => Math.ceil(need(x, '数')), round: x => Math.round(need(x, '数')), abs: x => Math.abs(need(x, '数')), sqrt: x => Math.sqrt(Math.max(0, need(x, '数'))), min: (...a) => Math.min(...a.map(x => need(x, '数'))), max: (...a) => Math.max(...a.map(x => need(x, '数'))),
      sin: d => Math.sin(need(d, '角度') * RAD), cos: d => Math.cos(need(d, '角度') * RAD), atan2: (y, x) => Math.atan2(need(y, 'y'), need(x, 'x')) / RAD, pi: Math.PI,
      hsv: (h, s = 1, v = 1) => { const f = n => { const k = (n + (((need(h, '色相') % 360) + 360) % 360) / 60) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))); }; return '#' + [f(5), f(3), f(1)].map(x => Math.min(255, Math.max(0, x)).toString(16).padStart(2, '0')).join(''); },
      len: v => v instanceof Map ? v.size : typeof v === 'string' ? [...v].length : list(v).length, push: (l, v) => { if (list(l).length >= 100000) throw new LangError('リストが長すぎます'); l.push(v); }, pop: l => list(l).pop() ?? null, pick: l => list(l)[Math.floor(Math.random() * l.length)] ?? null,
      join: (l, s = '') => { const r = list(l).map(x => show(x)).join(s); if (r.length > 100000) throw new LangError('文字列が長すぎます'); return r; }, split: (s, d = '') => show(s).split(d), str: v => show(v), num: v => { const n = Number(v); return Number.isFinite(n) && v !== null && v !== '' ? n : null; },
    };
    return api;
  }
}

export class Runner {
  constructor(world) { this.world = world; this.live = new Map(); this.past = new Map(); this.stale = new Set(); this.onLog = () => {}; this.onState = () => {}; this.queue = []; }
  run(id) {
    this.stop(id); const o = this.world.objects.get(id); if (o?.type !== 'program') return null;
    const old = this.past.get(id);
    this.sweep(id);
    try { const p = new Program(this, o); if (old) this.inherit(p, old); this.live.set(id, p); this.past.set(id, p); this.state(id, 'run'); return p; }
    catch (e) { this.fail(id, e); return null; }
  }
  // もう一度実行しても「元に戻す」が最初の状態まで戻れるようにする
  inherit(p, old) { for (const [k, v] of old.undoBlocks) if (!p.undoBlocks.has(k)) p.undoBlocks.set(k, v); for (const [k, v] of old.undoObjs) if (!p.undoObjs.has(k)) p.undoObjs.set(k, v); }
  // 前回このプログラムが作った物を片付ける（人が手直しした物は by が消えるので残る）
  sweep(id) { for (const r of [...this.world.objects.map.values()]) if (r.o.by === id) this.world.objects.remove(r.o.id); }
  state(id, s) { this.world.objects.setState(id, s); this.onState(id, s); }
  fail(id, e) { const m = e instanceof LangError ? e.message : `エラー: ${e.message}`; this.live.delete(id); this.state(id, 'error'); this.onLog(id, m, true, e.line); this.world.say(id, '⚠ ' + m); }
  stop(id) { if (this.live.delete(id)) this.state(id, 'stop'); }
  stopSoon(id) { this.queue.push(id); }
  stopAll() { for (const id of [...this.live.keys()]) this.stop(id); }
  reset() { this.live.clear(); this.past.clear(); this.stale.clear(); this.queue = []; }
  /** プログラムがしたことを元に戻す */
  revert(id) {
    this.stop(id); const p = this.past.get(id), W = this.world; this.sweep(id); if (!p) return; this.past.delete(id);
    for (const [k, v] of p.undoBlocks) W.voxels.set(...k.split(',').map(Number), v); for (const [k, o] of p.undoObjs) if (k !== id) W.objects.add(o);
  }
  running(id) { return this.live.has(id); }
  click(id) { const p = this.live.get(id); if (p) { if (p.on.click.length) p.fire(p.on.click); else this.stop(id); } else this.run(id); }
  key(k) { for (const p of this.live.values()) for (const f of p.on.key) if (f.key === k) p.fire([f]); }
  send(k, v) { for (const p of this.live.values()) for (const f of p.on.msg) if (f.key === k) p.fire([f], v); }
  update(dt) {
    const end = performance.now() + 8;
    for (const [id, p] of [...this.live]) {
      try { p.step(dt, end); } catch (e) { this.fail(id, e); continue; }
      if (p.idle) { this.live.delete(id); this.state(id, 'stop'); }
    }
    for (const id of this.queue.splice(0)) this.stop(id);
    for (const id of this.stale) this.world.objects.refresh(id); this.stale.clear();
    if (this.live.size) this.world.touched();
  }
}

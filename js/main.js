// Camvus の中心。ページを開き、毎コマの動きと入力をまとめる
import * as THREE from '../vendor/three.module.js';
import { Voxels } from './voxels.js';
import { Objects } from './objects.js';
import { Player } from './player.js';
import { Sky } from './sky.js';
import { Tools, History } from './tools.js';
import { Runner } from './runner.js';
import { UI } from './ui.js';
import { openPaint } from './paint.js';
import { setOwnTexture, ownCanvas } from './textures.js';
import { newPage, uid } from './schema.js';
import * as store from './store.js';
import { buildWelcome } from './samples.js';

const $ = s => document.querySelector(s);
const HOTBAR = [{ k: 'block', t: 'wood', c: '#c98f5e' }, { k: 'block', t: 'brick', c: '#e5484d' }, { k: 'block', t: 'plain', c: '#3b82d6' }, { k: 'block', t: 'light', c: '#fff3c9' }, { k: 'deco', shape: 'tree', c: '#46a758' }, { k: 'text', style: 'solid', c: '#1f2a44', bg: '#ffffff', font: 'gothic', size: .8 }, { k: 'canvas', w: 3, h: 2.25, c: '#8d5a3b', bg: '#ffffff', frame: true }, { k: 'pen', c: '#e5484d', w: .06 }, { k: 'program' }];

class Game {
  constructor() {
    this.renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance' }); this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(70, 1, .05, 900); this.voxels = new Voxels(this.scene); this.objects = new Objects(this.scene); this.objects.pageTitle = id => this.index.find(p => p.id === id)?.title;
    this.player = new Player(this.camera, this.voxels, this.objects); this.sky = new Sky(this.scene, this.renderer); this.runner = new Runner(this); this.history = new History(this); this.hotbar = structuredClone(HOTBAR); this.slot = 0; this.tools = new Tools(this); this.ui = new UI(this);
    this.index = []; this.library = {}; this.settings = { sens: 1, fov: 70, quality: Math.min(devicePixelRatio || 1, 2), shadow: true }; this.locked = false; this.drag = false; this.started = false; this.touch = false; this.t = 0; this.dirty = false; this.changedAt = 0; this.savedAt = 0; this.portalReady = false; this.loading = false;
  }
  // ---- 始まり ----
  async init() {
    Object.assign(this.settings, await store.getMeta('settings', {})); this.index = await store.getMeta('index', []); this.library = await store.getMeta('library', {}); for (const [k, v] of Object.entries(this.library)) setOwnTexture(k, v.img);
    const hb = await store.getMeta('hotbar', null); if (Array.isArray(hb) && hb.length === 9) this.hotbar = hb; this.applySettings(); this.resize();
    let p = null; const last = await store.getMeta('last', null); for (const id of [last, ...this.index.map(q => q.id)]) if (id && (p = await store.loadPage(id))) break;
    if (p) this.show(p); else { p = newPage('はじめのページ', { player: { p: [0, 0, 7], yaw: 0, pitch: .08 } }); this.index = [{ id: p.id, title: p.title }]; this.show(p); buildWelcome(this); this.touched(); await this.save(true); }
    this.ui.drawHotbar(); this.bind(); $('#loading').remove(); $('#start').hidden = false; $('#start button').onclick = e => { this.touch = e.pointerType === 'touch' || matchMedia('(pointer:coarse)').matches; this.begin(); }; if (!store.persistent) this.ui.toast('このブラウザの設定では保存できません。書き出しを使ってください');
    this.last = performance.now(); requestAnimationFrame(t => this.loop(t));
  }
  begin() { $('#start').hidden = true; this.started = true; document.body.classList.add('playing'); document.body.classList.toggle('touch', this.touch); this.captureMouse(); }
  // ---- ページ ----
  show(p) {
    this.tools.reset(); this.tools.clip = null; this.history.clear(); this.runner.reset(); this.page = p; this.objects.clear(); for (const [k, v] of Object.entries(p.tex)) { setOwnTexture(k, v.img); this.library[k] ??= v; }
    this.voxels.reset(p.defs, p.chunks); for (const o of p.objs) this.objects.add(o); this.sky.setPaper(p.paper); this.sky.time = p.time; const P = this.player; P.p.set(...p.player.p); P.yaw = p.player.yaw; P.pitch = p.player.pitch; P.fly = p.player.fly; P.v.set(0, 0, 0); this.portalReady = false; this.dirty = false; document.title = `${p.title} - Camvus`;
    for (const o of p.objs) if (o.type === 'program' && o.auto) this.runner.run(o.id);
  }
  collect() { const P = this.player, p = this.page; Object.assign(p, this.voxels.save(), { time: this.sky.time, objs: this.objects.all(), player: { p: P.p.toArray(), yaw: P.yaw, pitch: P.pitch, fly: P.fly } }); return p; }
  thumb() { const q = this.player; q.apply(); this.camera.updateMatrixWorld(); this.voxels.update(q.p.x, q.p.y, q.p.z, 60); this.sky.update(0, q.p, this.voxels, this.objects); this.tools.outline.visible = this.tools.objBox.visible = false; this.renderer.render(this.scene, this.camera); const c = document.createElement('canvas'); c.width = 320; c.height = 180; const v = this.renderer.domElement, k = Math.max(320 / v.width, 180 / v.height); c.getContext('2d').drawImage(v, (320 - v.width * k) / 2, (180 - v.height * k) / 2, v.width * k, v.height * k); return c.toDataURL('image/jpeg', .7); }
  touched() { this.dirty = true; this.changedAt = performance.now(); }
  async save(shot) {
    const p = this.collect(), i = this.index.find(q => q.id === p.id); this.dirty = false; this.savedAt = performance.now(); if (i) { i.title = p.title; if (shot) i.thumb = this.thumb(); }
    try { await store.savePage(structuredClone(p)); await store.setMeta('index', this.index); await store.setMeta('last', p.id); await store.setMeta('hotbar', this.hotbar); } catch (e) { console.error(e); this.dirty = true; this.ui.toast('保存できませんでした。空き容量を確かめるか、書き出してください'); }
  }
  async travel(id) {
    if (this.loading) return; if (id === this.page.id) return; if (!this.index.some(p => p.id === id)) return this.ui.toast('行き先のページがありません（Fキーでえらべます）');
    this.loading = true; try { await this.save(true); const p = await store.loadPage(id); if (p) { this.show(p); this.ui.toast(p.title); await store.setMeta('last', id); } else this.ui.toast('ページを開けませんでした'); } finally { this.loading = false; }
  }
  async addPage() { const p = newPage(`ページ ${this.index.length + 1}`); this.index.push({ id: p.id, title: p.title }); await store.savePage(p); await this.travel(p.id); this.ui.toast(`${p.title}：題名と紙の種類はメニューで変えられます`); }
  async duplicatePage(id) { await this.save(true); const p = await store.loadPage(id); if (!p) return; p.id = uid(); p.title = `${p.title} のコピー`.slice(0, 60); await store.savePage(p); const i = this.index.findIndex(q => q.id === id); this.index.splice(i + 1, 0, { id: p.id, title: p.title, thumb: this.index[i].thumb }); await store.setMeta('index', this.index); }
  async removePage(id) { if (this.index.length < 2) return; if (this.page.id === id) { await this.travel(this.index.find(p => p.id !== id).id); if (this.page.id === id) return; } this.index = this.index.filter(p => p.id !== id); await store.deletePage(id); await store.setMeta('index', this.index); }
  renamePage(t) { this.page.title = t; const i = this.index.find(p => p.id === this.page.id); if (i) i.title = t; document.title = `${t} - Camvus`; this.touched(); }
  async exportPages(ids, name) { await this.save(true); const l = []; for (const id of ids) { const p = await store.loadPage(id); if (p) l.push(p); } store.download(`${name.replace(/[\\/:*?"<>|]/g, '_')}.camvus.json`, store.makeFile(l)); }
  async importFile(f) { try { const l = store.parseFile(await f.text()); for (const p of l) { await store.savePage(p); this.index.push({ id: p.id, title: p.title }); } await store.setMeta('index', this.index); this.ui.toast(`${l.length} ページを読みこみました`); return true; } catch (e) { this.ui.toast(e.message); return false; } }
  // ---- プログラムから使う窓口 ----
  playerPos() { return this.player.p.toArray(); }
  warp(p) { this.player.p.set(...p); this.player.v.set(0, 0, 0); }
  setTime(h) { this.sky.time = h; this.touched(); }
  say(id, s) { this.ui.say(id, s); }
  // ---- 手持ち ----
  setSlot(i) { this.tools.endDraw(); this.slot = (i + 9) % 9; this.ui.drawHotbar(); }
  setItem(it) { this.hotbar[this.slot] = it; this.ui.drawHotbar(); this.dirty = true; }
  useOwnTexture(id) { if (this.library[id]) this.page.tex[id] = this.library[id]; }
  async paintBlock(id) { const n = id || uid(), img = await this.paint({ w: 16, h: 16, pixel: true, bg: id ? null : '#ffffff', src: id ? ownCanvas(id) : null, title: 'ブロックのもよう' }); if (!img) return; this.library[n] = { name: this.library[n]?.name || `もよう${Object.keys(this.library).length + 1}`, img }; if (this.page.tex[n]) this.page.tex[n] = this.library[n]; await setOwnTexture(n, img); await store.setMeta('library', this.library); this.ui.close(); this.setItem({ k: 'block', t: 'u:' + n, c: '#ffffff' }); this.touched(); this.ui.toast('自分のブロックができました'); }
  async paint(o) { this.releaseMouse(); this.painting = true; try { return await openPaint(o, $('#panels')); } finally { this.painting = false; if (!this.ui.busy) this.captureMouse(); } }
  async paintCanvas(id) { const r = this.objects.rec(id); if (!r?.ready) return; const img = await this.paint({ w: r.canvas.width, h: r.canvas.height, src: r.canvas, bg: r.o.bg, title: r.o.name || 'お絵かき' }); if (!img || !this.objects.rec(id)) return; this.history.begin().watch(id); this.objects.rec(id).inkDirty = false; this.objects.patch(id, { img }); this.history.end(); }
  editText(id) { const o = this.objects.get(id); this.ui.textDialog(o, t => { if (!this.objects.rec(id)) return; this.history.begin().watch(id); this.objects.patch(id, t); this.history.end(); }); }
  photo() { this.tools.outline.visible = this.tools.objBox.visible = this.tools.rangeBox.visible = false; this.renderer.render(this.scene, this.camera); this.renderer.domElement.toBlob(b => { store.download(`Camvus-${Date.now()}.png`, b); this.ui.toast('写真を保存しました'); }); }
  applySettings() { const s = this.settings; this.camera.fov = s.fov; this.renderer.setPixelRatio(s.quality); if (this.renderer.shadowMap.enabled !== s.shadow) { this.renderer.shadowMap.enabled = s.shadow; this.sky.sun.castShadow = s.shadow; this.scene.traverse(o => { for (const m of [o.material].flat()) if (m) m.needsUpdate = true; }); } this.resize(); store.setMeta('settings', s); }
  resize() { this.renderer.setSize(innerWidth, innerHeight, false); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }
  // ---- 入力 ----
  get active() { return this.started && !this.ui.busy && !this.painting && !this.loading; }
  releaseMouse() { this.player.keys.clear(); this.tools.hold.left = this.tools.hold.right = false; this.player.stick = { x: 0, y: 0 }; this.tools.endDraw(); if (document.pointerLockElement) { this.ownExit = true; document.exitPointerLock(); } }
  async captureMouse() { if (!this.active || this.touch || this.drag) return; try { await $('#view').requestPointerLock(); this.lockFail = 0; } catch { // Esc の直後はブラウザが少しの間だけ断るので、その分は数えない
    if (performance.now() - (this.exitAt || -9999) > 1600) this.lockFail = (this.lockFail || 0) + 1; if (this.lockFail > 2) { this.drag = true; this.ui.toast('マウスを固定できないので、ドラッグで見まわします'); } } this.resumeHint(); }
  resumeHint() { $('#resume').hidden = !(this.active && !this.touch && !this.drag && !document.pointerLockElement); }
  bind() {
    const v = $('#view'), T = this.tools, P = this.player; addEventListener('resize', () => this.resize());
    document.addEventListener('pointerlockchange', () => { this.locked = !!document.pointerLockElement; if (!this.locked) { this.exitAt = performance.now(); this.player.keys.clear(); T.hold.left = T.hold.right = false; if (!this.ownExit && this.active) this.ui.menu(); this.ownExit = false; } this.resumeHint(); });
    const press = b => { if (b === 0) { T.hold.left = true; T.next = this.t + .3; T.hit(true); } else if (b === 2) { T.hold.right = true; T.next = this.t + .3; T.use(true); } else if (b === 1) T.pick(); }, lift = b => { if (b === 0) T.hold.left = false; if (b === 2) T.hold.right = false; };
    let from = null; v.addEventListener('mousedown', e => { if (!this.active || this.touch) return; e.preventDefault(); if (this.locked) press(e.button); else if (this.drag) from = { x: e.clientX, y: e.clientY, b: e.button, m: 0 }; else this.captureMouse(); });
    addEventListener('mouseup', e => { if (from) { if (from.m < 5 && this.active) { press(from.b); lift(from.b); } from = null; } else lift(e.button); });
    addEventListener('mousemove', e => { if (this.locked && this.active) { if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) P.look(e.movementX, e.movementY, .0023 * this.settings.sens); } else if (from) { from.m += Math.abs(e.movementX) + Math.abs(e.movementY); P.look(-e.movementX, -e.movementY, .004); } });
    addEventListener('contextmenu', e => { if (e.target === v || this.locked) e.preventDefault(); });
    addEventListener('wheel', e => { if (!this.active) return; if (T.grabbed) T.grabbed.yaw += Math.sign(e.deltaY) * 15; else this.setSlot(this.slot + Math.sign(e.deltaY)); }, { passive: true });
    addEventListener('keydown', e => {
      const typing = e.target.closest?.('input,textarea,select'); if (this.painting) return; if (this.ui.busy) { if (e.key === 'Escape' || (e.code === 'KeyE' && !typing && !e.isComposing)) { e.preventDefault(); this.ui.close(); } return; }
      if (!this.active || typing || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.code; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'Quote', 'Slash'].includes(k)) e.preventDefault(); P.keys.add(k); if (e.repeat) return; this.runner.key(e.key.toLowerCase());
      if (k === 'Space' && P.space()) this.ui.toast(P.fly ? '飛んでいます（スペース 上へ・Shift 下へ）' : 'おります'); if (/^Digit[1-9]$/.test(k)) this.setSlot(+k[5] - 1);
      const f = { KeyE: () => this.ui.inventory(), KeyF: () => { const t = T.aim(); if (t?.obj) this.ui.props(t.id); else this.ui.toast('設定したい物に向けて F を押してください'); }, KeyG: () => T.grab(), KeyR: () => T.rotate(), KeyX: () => { if (T.item?.k === 'pen') { T.air = !T.air; this.ui.toast(T.air ? '空中にかきます' : '面にかきます'); } else { T.lie = !T.lie; this.ui.toast(T.lie ? '床に寝かせて置きます' : '立てて置きます'); } }, KeyZ: () => this.ui.toast(this.history.undo() ? 'もどしました' : 'これ以上もどせません'), KeyY: () => this.ui.toast(this.history.redo() ? 'やり直しました' : 'やり直すものがありません'), KeyP: () => this.photo(), Escape: () => this.ui.menu(), Equal: () => T.grabbed && T.scaleGrabbed(1.1), Semicolon: () => T.grabbed && T.scaleGrabbed(1.1), NumpadAdd: () => T.grabbed && T.scaleGrabbed(1.1), Minus: () => T.grabbed && T.scaleGrabbed(1 / 1.1), NumpadSubtract: () => T.grabbed && T.scaleGrabbed(1 / 1.1) }[k]; if (f) { e.preventDefault(); f(); }
    });
    addEventListener('keyup', e => P.keys.delete(e.code)); addEventListener('blur', () => { P.keys.clear(); T.hold.left = T.hold.right = false; });
    addEventListener('visibilitychange', () => { if (document.hidden && this.dirty) this.save(true); }); addEventListener('pagehide', () => { if (this.dirty) this.save(); });
    addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', async e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (!f || this.painting) return; if (f.type.startsWith('image/')) this.dropImage(f); else if (await this.importFile(f)) { this.ui.closeAll(); this.ui.menu(); } });
    addEventListener('paste', e => { const f = [...e.clipboardData.files][0]; if (f?.type.startsWith('image/') && this.active) this.dropImage(f); });
    // タッチ操作：左半分で歩き、右半分で見まわす
    const stick = $('#stick'), knob = stick.firstElementChild, fingers = new Map(); v.addEventListener('touchstart', e => { if (!this.active) return; e.preventDefault(); this.touch = true; document.body.classList.add('touch'); for (const t of e.changedTouches) fingers.set(t.identifier, { x: t.clientX, y: t.clientY, walk: t.clientX < innerWidth * .42 && ![...fingers.values()].some(f => f.walk), sx: t.clientX, sy: t.clientY }); }, { passive: false });
    v.addEventListener('touchmove', e => { e.preventDefault(); for (const t of e.changedTouches) { const f = fingers.get(t.identifier); if (!f) continue; if (f.walk) { const x = (t.clientX - f.sx) / 50, y = (t.clientY - f.sy) / 50, l = Math.max(1, Math.hypot(x, y)); P.stick = { x: x / l, y: y / l }; knob.style.transform = `translate(${x / l * 34}px,${y / l * 34}px)`; } else P.look(t.clientX - f.x, t.clientY - f.y, .005 * this.settings.sens); f.x = t.clientX; f.y = t.clientY; } }, { passive: false });
    const up = e => { for (const t of e.changedTouches) { if (fingers.get(t.identifier)?.walk) { P.stick = { x: 0, y: 0 }; knob.style.transform = ''; } fingers.delete(t.identifier); } }; v.addEventListener('touchend', up); v.addEventListener('touchcancel', up);
    for (const [id, dn, end] of [['#t-put', () => press(2), () => lift(2)], ['#t-del', () => press(0), () => lift(0)], ['#t-jump', () => { P.space(); P.keys.add('Space'); }, () => P.keys.delete('Space')], ['#t-down', () => P.keys.add('ShiftLeft'), () => P.keys.delete('ShiftLeft')]]) { const b = $(id); b.onpointerdown = e => { e.preventDefault(); if (this.active) { b.setPointerCapture(e.pointerId); dn(); } }; b.onpointerup = b.onpointercancel = end; }
    $('#t-edit').onclick = () => { const t = T.aim(); if (t?.obj) this.ui.props(t.id); else this.ui.toast('設定したい物に向けて押してください'); }; $('#t-undo').onclick = () => this.history.undo(); $('#b-bag').onclick = () => this.active && this.ui.inventory(); $('#b-menu').onclick = () => this.active && this.ui.menu();
  }
  dropImage(f) { const im = new Image(), u = URL.createObjectURL(f); im.onload = () => { const k = Math.min(1, 1024 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.max(1, im.width * k); c.height = Math.max(1, im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); const big = Math.max(im.width, im.height), w = Math.max(.25, im.width / big * 3), H = Math.max(.25, im.height / big * 3); this.tools.addObj({ type: 'canvas', w, h: H, color: '#8d5a3b', bg: 'none', frame: false, img: c.toDataURL('image/png') }, H / 2); }; im.onerror = () => URL.revokeObjectURL(u); im.src = u; }
  portals() { const p = this.player.p; let near = null; for (const r of this.objects.map.values()) if (r.o.type === 'portal' && Math.hypot(r.o.p[0] - p.x, r.o.p[2] - p.z) < .55 && Math.abs(r.o.p[1] - p.y) < 1.5) near = r.o; if (!near) this.portalReady = true; else if (this.portalReady && !this.tools.grabbed) { this.portalReady = false; this.travel(near.page); } }
  loop(now) { requestAnimationFrame(t => this.loop(t)); this.frame(Math.min(.05, (now - this.last) / 1000)); this.last = now; }
  frame(dt) {
    this.t += dt; if (this.active) { this.player.update(dt); this.portals(); } else this.player.apply(); if (this.started && !this.loading) this.runner.update(dt); if (this.page.flow && this.started) this.sky.time = (this.sky.time + dt / 50) % 24;
    this.objects.update(this.t); this.tools.update(this.t, this.active); this.voxels.update(this.player.p.x, this.player.p.y, this.player.p.z); this.sky.update(dt, this.player.p, this.voxels, this.objects); this.camera.updateMatrixWorld(); this.ui.hint(); this.ui.updateBubbles(this.camera);
    const n = performance.now(); if (this.dirty && !this.loading && this.started && (n - this.changedAt > 1500 || n - this.savedAt > 15000)) this.save(); this.renderer.render(this.scene, this.camera);
  }
}
const game = new Game(); window.camvus = game;
game.init().catch(e => { console.error(e); const l = $('#loading'); if (l) l.textContent = `始められませんでした：${e.message}`; });

// 画面の部品（ふでばこ・設定・プログラム編集・メニュー など）
import * as THREE from '../vendor/three.module.js';
import { h, icon } from './dom.js';
import { PALETTE, PAPERS, ANIMS } from './schema.js';
import { PATTERNS, blockIcon } from './textures.js';
import { SHAPES, EFFECTS, makeShape } from './shapes.js';
import { SAMPLES } from './samples.js';
import { REFERENCE, KEYS } from './help.js';

const $ = s => document.querySelector(s);
const TEXTS = [['solid', '立体の文字'], ['sign', '看板'], ['note', 'ふせん'], ['plain', '文字だけ']], FONT = [['gothic', 'ゴシック'], ['mincho', '明朝'], ['maru', '丸ゴシック'], ['kyokasho', '教科書']];
const STAMPS = [...'😀😆😍🤔😴😭😡👍👏🎉❤⭐🌈🔥💡🎵🌸🍀🍎🍰🐱🐶🐧🐟🚀🚗🏠⚽🎮📌✅❓❗➡'].filter(c => c.trim());
export const CANVASES = [[1, 1, '小さい正方形'], [2, 2, '正方形'], [3, 2.25, '横長'], [2.25, 3, '縦長'], [6, 3.375, '大きなスクリーン'], [8, 8, '巨大']];

// かざりの見本の絵は、小さな別の画面で一度だけ撮る
const shots = new Map(); let studio;
function shapeIcon(shape, color) {
  const k = shape + color; if (shots.has(k)) return shots.get(k);
  if (!studio) { const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(96, 96); const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(30, 1, .1, 60), l = new THREE.DirectionalLight('#fff', 2.4); l.position.set(2, 4, 3); s.add(l, new THREE.HemisphereLight('#fff', '#ccd', 1.6)); studio = { r, s, c }; }
  const { r, s, c } = studio, m = makeShape(shape, color); s.add(m); const b = new THREE.Box3().setFromObject(m).getBoundingSphere(new THREE.Sphere()); c.position.copy(b.center).add(new THREE.Vector3(.55, .4, 1).normalize().multiplyScalar(b.radius * 4)); c.lookAt(b.center); r.render(s, c); s.remove(m);
  const u = r.domElement.toDataURL(); shots.set(k, u); return u;
}
const FX = { sparkle: '✨', fire: '🔥', petals: '🌸', snow: '❄', bubble: '🫧', fountain: '⛲' };
export function itemIcon(it) {
  if (!it) return h('span'); if (it.k === 'block') return blockIcon(it.t, it.c); if (it.k === 'deco') return EFFECTS[it.shape] ? h('span', { class: 'emoji' }, FX[it.shape]) : h('img', { src: shapeIcon(it.shape, it.c), alt: '' });
  const s = h('span', { class: 'glyph', style: `--c:${it.k === 'pen' || it.k === 'text' ? it.c : '#1f2a44'}` }, icon(it.k === 'text' ? { solid: 'solid', note: 'note', sign: 'text', plain: 'plain' }[it.style] : it.k)); return s;
}
export function itemName(it) { if (!it) return 'から'; return it.k === 'block' ? (it.t.startsWith('u:') ? '自分のもよう' : PATTERNS[it.t]?.[0]) + 'ブロック' : it.k === 'deco' ? (SHAPES[it.shape] || EFFECTS[it.shape] || ['かざり'])[0] : it.k === 'canvas' ? `キャンバス ${it.w}×${it.h}` : it.k === 'text' ? TEXTS.find(t => t[0] === it.style)[1] : { program: 'プログラム', portal: 'ページのとびら', pen: 'ペン', range: 'はんい' }[it.k]; }

export class UI {
  constructor(g) { this.g = g; this.root = $('#panels'); this.stack = []; this.tab = 'block'; this.color = '#3b82d6'; this.blockColor = '#c98f5e'; this.penW = .06; this.bubbles = new Map(); }
  get busy() { return this.stack.length > 0; }
  open(el, onClose) { this.g.releaseMouse(); this.stack.push({ el, onClose }); this.root.append(el); document.body.classList.add('paneled'); el.querySelector('[data-focus]')?.focus(); return el; }
  close(el = this.stack.at(-1)?.el) { const i = this.stack.findIndex(s => s.el === el); if (i < 0) return; const [s] = this.stack.splice(i, 1); s.el.remove(); s.onClose?.(); if (!this.busy) { document.body.classList.remove('paneled'); this.g.captureMouse(); } }
  closeAll() { while (this.busy) { const s = this.stack.pop(); s.el.remove(); s.onClose?.(); } document.body.classList.remove('paneled'); }
  sheet(title, cls, ...kids) { const el = h('section', { class: 'sheet ' + cls, role: 'dialog', 'aria-label': title }, h('header', {}, h('h2', {}, title), h('button', { class: 'plain', onclick: () => this.close(el) }, 'とじる')), ...kids); return el; }
  toast(s) { const t = $('#toast'); t.textContent = s; t.classList.add('show'); clearTimeout(this.tt); this.tt = setTimeout(() => t.classList.remove('show'), 2800); }
  swatches(cur, on) { const pick = h('input', { type: 'color', value: cur, title: '好きな色', oninput: () => set(pick.value) }), b = PALETTE.map(p => h('button', { class: 'swatch', style: `background:${p}`, 'data-c': p, title: p, onclick: () => set(p) })), mark = c => b.forEach(x => x.classList.toggle('on', x.dataset.c === c)); const set = c => { pick.value = c; mark(c); on(c); }; mark(cur); return h('div', { class: 'swatches' }, b, pick); }
  select(list, cur, on) { const s = h('select', { onchange: () => on(s.value) }, list.map(([v, n]) => h('option', { value: v }, n))); s.value = cur; return s; }

  // ---- 手持ちの列 ----
  drawHotbar() { const g = this.g; $('#hotbar').replaceChildren(...g.hotbar.map((it, i) => h('button', { class: 'slot' + (i === g.slot ? ' on' : ''), title: itemName(it), 'aria-label': `${i + 1}番 ${itemName(it)}`, onclick: () => g.setSlot(i) }, h('i', {}, i + 1), itemIcon(it)))); $('#item-name').textContent = itemName(g.hotbar[g.slot]); }
  hint() {
    const g = this.g, t = g.tools, h0 = t.target, o = h0?.obj?.o, k = t.item?.k; let s = '';
    if (t.grabbed) s = 'クリック 置く　ホイール 回す　＋／− 大きさ'; else if (o) s = ({ canvas: '右クリック お絵かき', text: '右クリック 書きなおす', program: g.runner.running(o.id) ? '右クリック 反応させる・止める' : '右クリック 実行', portal: '右クリック 移動', deco: '', stroke: k === 'pen' ? '右クリック 線を消す' : '' }[o.type] + `　F 設定　G つかむ${k === 'pen' ? '' : '　左クリック 消す'}`).trim();
    else if (k === 'pen') s = `左ボタンを押したまま かく　X ${t.air ? '面にかく' : '空中にかく'}`; else if (k === 'range') s = t.clip ? '右クリック 貼り付け　R 回す　左クリック 終わり' : '右クリック 角を2つえらぶ'; else if (h0 && k) s = `右クリック 置く${h0.ground ? '' : '　左クリック 消す'}`;
    if (g.touch) s = s.replaceAll('右クリック', '「置く」').replaceAll('左クリック', '「消す」').replaceAll('左ボタンを押したまま', '「消す」を押したまま'); const e = $('#hint'); if (e.textContent !== s) e.textContent = s;
  }

  // ---- ふでばこ ----
  inventory() {
    const g = this.g, body = h('div', { class: 'inv-body' }), tabs = [['block', 'ブロック'], ['deco', 'かざり'], ['text', '文字'], ['canvas', '絵'], ['pen', 'ペン'], ['tool', 'しくみ']], give = it => { g.setItem(it); };
    const btns = tabs.map(([k, n]) => h('button', { class: 'tab', 'data-k': k, onclick: () => show(k) }, n)), cell = (it, name = itemName(it)) => h('button', { class: 'cell', onclick: () => give(it) }, itemIcon(it), h('span', {}, name));
    const show = k => {
      this.tab = k; btns.forEach(b => b.classList.toggle('on', b.dataset.k === k)); const grid = h('div', { class: 'grid' });
      if (k === 'block') {
        const fill = () => grid.replaceChildren(...Object.entries(PATTERNS).map(([t, [n]]) => cell({ k: 'block', t, c: this.blockColor }, n)), ...Object.entries(g.library).map(([id, v]) => { const c = cell({ k: 'block', t: 'u:' + id, c: '#ffffff' }, v.name); c.ondblclick = () => g.paintBlock(id); c.title = 'ダブルクリックで描きなおす'; return c; }), h('button', { class: 'cell new', onclick: () => g.paintBlock() }, h('b', {}, '＋'), h('span', {}, 'もようを描く')));
        fill(); body.replaceChildren(this.swatches(this.blockColor, c => { this.blockColor = c; fill(); const it = g.hotbar[g.slot]; if (it?.k === 'block' && !it.t.startsWith('u:')) give({ ...it, c }); }), grid);
      } else if (k === 'deco') {
        const own = { tree: '#46a758', pine: '#2f7d55', grass: '#46a758', cloud: '#ffffff', rock: '#9aa3ad', lamp: '#ffd98a', candle: '#ffffff', fire: '#ff8a2a', petals: '#f7b6cd', snow: '#ffffff', bubble: '#a8dcf0', fountain: '#6db8ea', sparkle: '#f6c945', table: '#c98f5e', bookshelf: '#8d5a3b', fence: '#c98f5e', cat: '#f2a35e' };
        const fill = c => grid.replaceChildren(...[...Object.entries(SHAPES), ...Object.entries(EFFECTS)].map(([s, [n]]) => cell({ k: 'deco', shape: s, c: c || own[s] || this.color }, n))); fill(); body.replaceChildren(this.swatches(this.color, c => { this.color = c; fill(c); const it = g.hotbar[g.slot]; if (it?.k === 'deco') give({ ...it, c }); }), grid);
      } else if (k === 'text') {
        const c = this.textColor || '#1f2a44', def = { solid: { size: .8 }, sign: { size: .35, bg: '#ffffff' }, note: { size: .2, bg: '#fbeeb4' }, plain: { size: .5 } }, fill = q => grid.replaceChildren(...TEXTS.map(([s, n]) => cell({ k: 'text', style: s, c: q, bg: '#ffffff', font: 'gothic', ...def[s] }, n))); fill(c);
        body.replaceChildren(this.swatches(c, q => { this.textColor = q; fill(q); }), grid, h('h3', {}, 'スタンプ'), h('p', { class: 'note' }, '押すと、向いている所に貼り付けます。'), h('div', { class: 'stamps' }, STAMPS.map(s => h('button', { onclick: () => { this.close(); g.tools.addObj({ type: 'text', style: 'plain', text: s, size: 1, color: '#1f2a44' }, .5); } }, s))));
      } else if (k === 'canvas') body.replaceChildren(h('p', { class: 'note' }, '置いたあと、右クリックで絵をかいたり、写真を入れたりできます。'), Object.assign(grid, { className: 'grid wide' })), grid.append(...CANVASES.map(([w, H, n]) => cell({ k: 'canvas', w, h: H, c: '#8d5a3b', bg: '#ffffff', frame: true }, n)), cell({ k: 'canvas', w: 2, h: 2, c: '#8d5a3b', bg: 'none', frame: false }, 'とうめい（切りぬき）'), cell({ k: 'canvas', w: 4, h: 3, c: '#8d5a3b', bg: '#2f5248', frame: true }, '黒板'));
      else if (k === 'pen') { const it = g.hotbar[g.slot]?.k === 'pen' ? g.hotbar[g.slot] : null, st = { c: it?.c || '#e5484d', w: it?.w || this.penW }, up = () => { this.penW = st.w; give({ k: 'pen', ...st }); }, r = h('input', { type: 'range', min: .01, max: .5, step: .01, value: st.w, oninput: () => { st.w = +r.value; up(); } }); body.replaceChildren(h('p', { class: 'note' }, '地面・壁・空中・キャンバスのどこにでも線がかけます。'), this.swatches(st.c, c => { st.c = c; up(); }), h('label', { class: 'row' }, '太さ', r), h('div', { class: 'grid' }, [['細い', .03], ['ふつう', .06], ['太い', .15], ['とても太い', .4]].map(([n, w]) => h('button', { class: 'cell', onclick: () => { st.w = w; r.value = w; up(); } }, h('i', { class: 'penline', style: `height:${Math.max(2, w * 60)}px;background:${st.c}` }), h('span', {}, n))))); }
      else body.replaceChildren(h('div', { class: 'grid wide' }, [['program', '世界を動かす命令を書くブロック'], ['portal', 'ほかのページへの入り口'], ['range', 'まとめてうめる・消す・コピーする']].map(([q, d]) => h('button', { class: 'cell tall', onclick: () => give({ k: q }) }, itemIcon({ k: q }), h('span', {}, itemName({ k: q })), h('small', {}, d)))));
    };
    show(this.tab); return this.open(this.sheet('ふでばこ', 'inventory', h('nav', { class: 'tabs' }, btns), body));
  }

  // ---- 文字 ----
  textDialog(t, done) {
    const st = { style: t.style, color: t.color, bg: t.bg || '#ffffff', font: t.font || 'gothic', size: t.size }, ta = h('textarea', { rows: 4, 'data-focus': 1, placeholder: 'ここに文字を書く', maxlength: 2000 }); ta.value = t.text || '';
    const ok = () => { const v = ta.value.trimEnd(); this.close(el); if (v) done({ ...st, text: v }); }; ta.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); ok(); } };
    const size = h('input', { type: 'number', min: .05, max: 20, step: .05, value: st.size, onchange: () => { st.size = +size.value || .5; } });
    const el = this.sheet('文字を書く', 'small', ta, h('div', { class: 'fields' }, h('label', {}, '形', this.select(TEXTS, st.style, v => { st.style = v; })), h('label', {}, '書体', this.select(FONT, st.font, v => { st.font = v; })), h('label', {}, '大きさ', size)), h('h3', {}, '文字の色'), this.swatches(st.color, c => { st.color = c; }), h('h3', {}, '紙の色（看板・ふせん）'), this.swatches(st.bg, c => { st.bg = c; }), h('footer', {}, h('button', { class: 'primary', onclick: ok }, '決定'))); this.open(el);
  }
  portalDialog(cur, done) { const s = this.select(this.g.index.filter(p => p.id !== this.g.page.id).map(p => [p.id, p.title]), cur, () => {}), el = this.sheet('行き先のページ', 'small', this.g.index.length > 1 ? h('label', { class: 'row' }, '行き先', s) : h('p', { class: 'note' }, 'ほかのページがまだありません。メニューの「ページ」で新しいページを作ってください。'), h('footer', {}, h('button', { class: 'primary', disabled: this.g.index.length < 2, onclick: () => { this.close(el); done(s.value); } }, '決定'))); if (!s.value && s.options.length) s.selectedIndex = 0; this.open(el); }
  rangeDialog() {
    const t = this.g.tools, sz = t.size(), first = this.g.hotbar.find(i => i?.k === 'block') || { k: 'block', t: 'plain', c: this.blockColor }; let item = first; const run = m => { this.close(el); t.rangeDo(m, m === 'clear' || m === 'copy' ? null : item); };
    const pick = h('div', { class: 'grid mini' }, this.g.hotbar.filter(i => i?.k === 'block').map(i => { const b = h('button', { class: 'cell' + (i === item ? ' on' : ''), title: itemName(i), onclick: () => { item = i; pick.querySelectorAll('.cell').forEach(c => c.classList.toggle('on', c === b)); } }, itemIcon(i)); return b; }));
    const el = this.sheet('はんい', 'small', h('p', { class: 'note' }, `${sz.join(' × ')} マスをえらびました。`), h('h3', {}, '使うブロック（手持ちから）'), pick, h('div', { class: 'choices' }, [['fill', 'ぜんぶうめる'], ['shell', '中を空けて囲む'], ['walls', 'まわりの壁だけ'], ['swap', '今あるブロックを置きかえる'], ['copy', 'コピーする'], ['clear', 'ブロックを消す']].map(([m, n]) => h('button', { onclick: () => run(m) }, n)))); this.open(el, () => { if (t.b) t.a = t.b = null; });
  }

  // ---- 物の設定 ----
  props(id) {
    const g = this.g, O = g.objects, r = O.rec(id); if (!r) return; if (r.o.type === 'program') return this.program(id); g.history.begin().watch(id); delete r.o.by; const o = () => O.get(id), set = ch => { if (O.rec(id)) { O.flush(O.rec(id)); O.patch(id, ch); } }, D = r.o;
    const n3 = (label, key, step, lo) => h('div', { class: 'row3' }, h('span', {}, label), ['X', 'Y', 'Z'].map((a, i) => { const e = h('input', { type: 'number', step, min: lo, value: +o()[key][i].toFixed(3), 'aria-label': `${label} ${a}`, oninput: () => { if (e.value === '' || !Number.isFinite(+e.value)) return; const v = [...o()[key]]; v[i] = +e.value; set({ [key]: v }); } }); return e; }));
    const name = h('input', { type: 'text', value: D.name, maxlength: 60, placeholder: 'プログラムから呼ぶ名前', oninput: () => set({ name: name.value }) }), big = h('input', { type: 'range', min: -2, max: 3, step: .05, value: Math.log2(D.s[1]), oninput: () => { const k = 2 ** big.value, a = o().s, q = k / a[1]; set({ s: a.map(v => v * q) }); } }), solid = h('input', { type: 'checkbox', checked: D.solid, onchange: () => set({ solid: solid.checked }) }), ex = [];
    if (D.type === 'canvas') { const w = h('input', { type: 'number', min: .25, max: 32, step: .25, value: D.w }), H = h('input', { type: 'number', min: .25, max: 32, step: .25, value: D.h }), f = h('input', { type: 'checkbox', checked: D.frame, onchange: () => set({ frame: f.checked }) }); w.onchange = H.onchange = () => set({ w: +w.value || 1, h: +H.value || 1 }); ex.push(h('div', { class: 'row3' }, h('span', {}, '横・縦'), w, H, h('label', {}, f, '額ぶち')), h('button', { onclick: () => { this.close(el); g.paintCanvas(id); } }, 'お絵かきをひらく')); }
    if (D.type === 'text') ex.push(h('button', { onclick: () => { this.close(el); g.editText(id); } }, '文字を書きなおす')); if (D.type === 'portal') ex.push(h('button', { onclick: () => this.portalDialog(D.page, page => set({ page })) }, '行き先をえらぶ'));
    if (D.type === 'stroke') { const w = h('input', { type: 'range', min: .01, max: .6, step: .01, value: D.width, oninput: () => set({ width: +w.value }) }); ex.push(h('label', { class: 'row' }, '太さ', w)); }
    const el = this.sheet('設定', 'side', h('label', { class: 'row' }, '名前', name), ex, this.swatches(D.color, c => set({ color: c })), h('label', { class: 'row' }, '大きさ', big), n3('位置', 'p', .1), n3('向き', 'r', 15), n3('のびちぢみ', 's', .1, .05), h('label', { class: 'row' }, '動き', this.select(Object.entries(ANIMS), D.anim, v => set({ anim: v }))), h('label', { class: 'check' }, solid, 'ぶつかる・上に乗れる'),
      h('footer', {}, h('button', { onclick: () => { const c = O.snapshot(id); this.close(el); const n = g.objects.add({ ...c, id: undefined }); g.history.begin().watch(n.id, null); g.history.end(); g.tools.grab(n.id); } }, '複製して持つ'), h('button', { onclick: () => { this.close(el); g.tools.grab(id); } }, 'つかむ'), h('button', { class: 'danger', onclick: () => { this.close(el); g.tools.removeObj(id); } }, '消す'))); this.open(el, () => g.history.end());
  }

  // ---- プログラム ----
  program(id) {
    const g = this.g, R = g.runner, r = g.objects.rec(id); if (!r) return; g.history.begin().watch(id); const D = r.o, log = h('div', { class: 'console', role: 'log' }), nums = h('pre', { class: 'nums', 'aria-hidden': 'true' }), hi = h('pre', { class: 'hi', 'aria-hidden': 'true' }), ta = h('textarea', { spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', wrap: 'off', 'data-focus': 1, 'aria-label': 'プログラム', placeholder: '例：\nfor i = 1, 10 do\n  block(i, 0, 0, "red")\nend' }); ta.value = D.code;
    const RE = /(--[^\n]*|#(?![0-9a-fA-F]{6})[^\n]*|\/\/[^\n]*)|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|\b(if|then|elseif|else|end|while|for|in|do|repeat|function|return|break|continue|and|or|not|true|false|nil|local)\b|(\d+(?:\.\d+)?)|([\p{L}_][\p{L}\p{N}_ー]*)(?=\s*\()/gu; let bad = 0;
    const paint = () => { const s = ta.value, out = []; let p = 0; for (const m of s.matchAll(RE)) { out.push(s.slice(p, m.index), h('span', { class: m[1] ? 'c' : m[2] ? 's' : m[3] ? 'k' : m[4] ? 'n' : 'f' }, m[0])); p = m.index + m[0].length; } out.push(s.slice(p) + '\n '); hi.replaceChildren(...out); const n = s.split('\n').length; nums.replaceChildren(...Array.from({ length: n }, (_, i) => h('span', i + 1 === bad ? { class: 'bad' } : {}, i + 1 + '\n'))); sync(); }, sync = () => { hi.scrollTop = nums.scrollTop = ta.scrollTop; hi.scrollLeft = ta.scrollLeft; };
    const store = () => { const q = g.objects.rec(id); if (q) q.o.code = ta.value; g.touched(); }; ta.oninput = () => { bad = 0; paint(); store(); }; ta.onscroll = sync;
    const insert = s => { ta.focus(); if (!document.execCommand('insertText', false, s)) { ta.setRangeText(s, ta.selectionStart, ta.selectionEnd, 'end'); ta.oninput(); } };
    ta.onkeydown = e => { if (e.key === 'Tab') { e.preventDefault(); insert('  '); } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); } else if (e.key === 'Enter' && !e.isComposing) { const l = ta.value.slice(0, ta.selectionStart).split('\n').at(-1), sp = /^\s*/.exec(l)[0]; e.preventDefault(); insert('\n' + sp + (/(\bthen|\bdo|\belse|\bfunction\s*[^\s(]*\([^)]*\))\s*$/.test(l) ? '  ' : '')); } };
    const add = (s, err) => { log.append(h('div', err ? { class: 'err' } : {}, s)); while (log.childElementCount > 200) log.firstChild.remove(); log.scrollTop = 1e9; }, name = h('input', { type: 'text', value: D.name, maxlength: 60, placeholder: '名前', 'aria-label': '名前', oninput: () => { const s = R.running(id); g.objects.patch(id, { name: name.value }); g.objects.setState(id, s ? 'run' : 'stop'); } }), auto = h('input', { type: 'checkbox', checked: D.auto, onchange: () => { g.objects.rec(id).o.auto = auto.checked; g.touched(); } });
    const run = () => { store(); log.replaceChildren(); bad = 0; paint(); R.run(id); }, btn = h('button', { class: 'primary', onclick: () => R.running(id) ? R.stop(id) : run() }), state = () => { btn.textContent = R.running(id) ? '止める' : '実行'; }; state();
    const old = R.past.get(id); old?.logs.forEach(s => add(s)); R.onLog = (i, s, err, line) => { if (i !== id) return; add(s, err); if (err && line) { bad = line; paint(); } }; R.onState = i => { if (i === id) state(); };
    const smp = h('select', { 'aria-label': '見本', onchange: () => { const s = SAMPLES[smp.value]; smp.value = ''; if (!s) return; if (ta.value.trim() && !confirm('今のプログラムを見本に置きかえますか？')) return; ta.value = s[1]; if (!name.value) { name.value = s[0]; name.oninput(); } ta.oninput(); } }, h('option', { value: '' }, '見本をえらぶ'), SAMPLES.map(([n], i) => h('option', { value: i }, n)));
    const ref = h('details', { class: 'ref' }, h('summary', {}, '使える命令'), REFERENCE.map(([t, l]) => h('div', {}, h('h3', {}, t), l.map(([c, d]) => h('button', { onclick: () => insert(c), title: '押すと書きこみます' }, h('code', {}, c), h('span', {}, d))))));
    const el = this.sheet('プログラム', 'code', h('div', { class: 'code-bar' }, name, btn, h('button', { onclick: () => { R.revert(id); log.replaceChildren(); add('プログラムが変えた所を元に戻しました'); } }, 'やったことを戻す'), smp, h('label', { class: 'check' }, auto, 'ページを開いたら実行')), h('div', { class: 'editor' }, nums, h('div', { class: 'code-area' }, hi, ta)), log, ref, h('footer', {}, h('button', { class: 'danger', onclick: () => { this.close(el); g.tools.removeObj(id); } }, 'このブロックを消す')));
    this.open(el, () => { R.onLog = () => {}; R.onState = () => {}; g.history.end(); }); paint();
  }

  // ---- メニュー ----
  menu(tab = 'pages') {
    const g = this.g, body = h('div', { class: 'menu-body' }), tabs = [['pages', 'ページ'], ['page', 'このページ'], ['help', '使い方'], ['set', '設定']], btns = tabs.map(([k, n]) => h('button', { class: 'tab', 'data-k': k, onclick: () => show(k) }, n)), file = h('input', { type: 'file', accept: '.json,.camvus', hidden: true, onchange: async () => { const f = file.files[0]; file.value = ''; if (f && await g.importFile(f)) show('pages'); } });
    const show = k => {
      btns.forEach(b => b.classList.toggle('on', b.dataset.k === k));
      if (k === 'pages') body.replaceChildren(h('div', { class: 'pages' }, g.index.map(p => h('article', { class: p.id === g.page.id ? 'on' : '' }, h('button', { class: 'thumb', 'aria-label': `${p.title}をひらく`, onclick: async () => { this.close(el); await g.travel(p.id); } }, p.thumb ? h('img', { src: p.thumb, alt: '' }) : ''), h('strong', {}, p.title), h('div', {}, h('button', { onclick: async () => { await g.duplicatePage(p.id); show('pages'); } }, '複製'), h('button', { onclick: () => g.exportPages([p.id], p.title) }, '書き出す'), g.index.length > 1 && h('button', { class: 'danger', onclick: async () => { if (confirm(`「${p.title}」を消しますか？ 元には戻せません。`)) { await g.removePage(p.id); show('pages'); } } }, '消す')))), h('button', { class: 'cell new', onclick: async () => { this.close(el); await g.addPage(); } }, h('b', {}, '＋'), h('span', {}, '新しいページ'))), h('footer', {}, h('button', { onclick: () => g.exportPages(g.index.map(p => p.id), 'ノート') }, 'ノート全部を書き出す'), h('button', { onclick: () => file.click() }, 'ファイルから読みこむ'), file));
      if (k === 'page') { const P = g.page, t = h('input', { type: 'text', value: P.title, maxlength: 60, oninput: () => g.renamePage(t.value || 'ページ') }), time = h('input', { type: 'range', min: 0, max: 24, step: .1, value: g.sky.time, oninput: () => g.setTime(+time.value) }), flow = h('input', { type: 'checkbox', checked: P.flow, onchange: () => { P.flow = flow.checked; g.touched(); } }), papers = h('div', { class: 'choices' }, Object.entries(PAPERS).map(([q, n]) => h('button', { class: P.paper === q ? 'on' : '', onclick: e => { P.paper = q; g.sky.setPaper(q); g.touched(); papers.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === e.target)); } }, n))); body.replaceChildren(h('label', { class: 'row' }, '題名', t), h('h3', {}, '紙の種類'), papers, h('label', { class: 'row' }, '時刻', time), h('label', { class: 'check' }, flow, '時間が流れる（20分で1日）'), h('p', { class: 'note' }, `ブロック ${[...g.voxels.chunks.values()].reduce((a, c) => a + c.count, 0).toLocaleString()} 個・物 ${g.objects.map.size} 個`), h('footer', {}, h('button', { onclick: () => { this.close(el); g.player.p.set(0, 0, 10); g.player.v.set(0, 0, 0); } }, '真ん中にもどる'), h('button', { onclick: () => { g.runner.stopAll(); this.toast('プログラムをすべて止めました'); } }, 'プログラムを全部止める'))); }
      if (k === 'help') body.replaceChildren(h('dl', { class: 'keys' }, KEYS.map(([a, b]) => h('div', {}, h('dt', {}, a), h('dd', {}, b)))));
      if (k === 'set') { const S = g.settings, sl = (n, key, a, b, st) => { const e = h('input', { type: 'range', min: a, max: b, step: st, value: S[key], oninput: () => { S[key] = +e.value; g.applySettings(); } }); return h('label', { class: 'row' }, n, e); }, sh = h('input', { type: 'checkbox', checked: S.shadow, onchange: () => { S.shadow = sh.checked; g.applySettings(); } }); body.replaceChildren(sl('マウスの速さ', 'sens', .2, 3, .1), sl('見える広さ', 'fov', 50, 100, 1), sl('画質', 'quality', .5, 2, .25), h('label', { class: 'check' }, sh, '影をつける'), h('p', { class: 'note' }, 'ページは、このブラウザの中に自動で保存されます。ブラウザのデータを消すと一緒に消えるので、大事なページは「書き出す」でファイルに残してください。')); }
    };
    const el = this.sheet('Camvus', 'menu', h('nav', { class: 'tabs' }, btns), body); show(tab); return this.open(el);
  }

  // ---- 吹き出し ----
  say(id, s) { this.bubbles.get(id)?.el.remove(); if (!s) return this.bubbles.delete(id); const el = h('div', { class: 'bubble' }, s); $('#bubbles').append(el); this.bubbles.set(id, { el, until: performance.now() + 2500 + s.length * 60 }); }
  updateBubbles(cam) { const v = new THREE.Vector3(); for (const [id, b] of this.bubbles) { const o = this.g.objects.get(id); if (!o || performance.now() > b.until) { b.el.remove(); this.bubbles.delete(id); continue; } v.set(o.p[0], o.p[1] + .8, o.p[2]).project(cam); const ok = v.z < 1; b.el.hidden = !ok; if (ok) b.el.style.transform = `translate(${(v.x + 1) / 2 * innerWidth}px,${(1 - v.y) / 2 * innerHeight}px) translate(-50%,-100%)`; } }
}

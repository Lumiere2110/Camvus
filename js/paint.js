// お絵かき画面。キャンバスの絵と、ブロックのもよう（16×16）の両方で使う
import { PALETTE } from './schema.js';
import { h, icon } from './dom.js';

const TOOLS = [['pen', 'ペン'], ['marker', 'マーカー'], ['eraser', 'けしゴム'], ['fill', 'ぬりつぶし'], ['line', '直線'], ['rect', '四角'], ['oval', '丸'], ['pick', '色をひろう']];
/** opt: { w, h, src, bg, pixel, title }。保存すると画像(dataURL)、やめると null を返す */
export function openPaint(opt, mount) {
  return new Promise(done => {
    const c = h('canvas', { width: opt.w, height: opt.h, class: 'paint-canvas' + (opt.pixel ? ' pixel' : '') }), x = c.getContext('2d', { willReadFrequently: true }), undo = [], redo = [];
    let tool = 'pen', color = opt.pixel ? '#3b82d6' : '#1f2a44', size = opt.pixel ? 1 : Math.max(4, Math.round(opt.w / 90)), from = null, base = null, last = null;
    if (opt.bg && opt.bg !== 'none') { x.fillStyle = opt.bg; x.fillRect(0, 0, opt.w, opt.h); }
    if (opt.src) { if (!opt.bg || opt.bg === 'none') x.clearRect(0, 0, opt.w, opt.h); x.imageSmoothingEnabled = !opt.pixel; x.drawImage(opt.src, 0, 0, opt.w, opt.h); }
    const grab = () => x.getImageData(0, 0, opt.w, opt.h), push = () => { undo.push(grab()); if (undo.length > 40) undo.shift(); redo.length = 0; }, back = (a, b) => { if (a.length) { b.push(grab()); x.putImageData(a.pop(), 0, 0); } };
    const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * opt.w, (e.clientY - r.top) / r.height * opt.h]; };
    const dotAt = (px, py) => { const s = size, a = Math.floor(px - (s - 1) / 2), b = Math.floor(py - (s - 1) / 2); if (tool === 'eraser' && (!opt.bg || opt.bg === 'none')) x.clearRect(a, b, s, s); else { x.fillStyle = tool === 'eraser' ? opt.bg : color; x.fillRect(a, b, s, s); } };
    const pline = (a, b) => { const n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) * 2) || 1; for (let i = 0; i <= n; i++) dotAt(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); };
    function stroke(a, b) {
      if (opt.pixel) return pline(a, b);
      x.save(); x.lineCap = x.lineJoin = 'round'; x.lineWidth = tool === 'eraser' || tool === 'marker' ? size * 2.5 : size; x.strokeStyle = tool === 'eraser' ? (opt.bg && opt.bg !== 'none' ? opt.bg : '#000') : color;
      if (tool === 'eraser' && (!opt.bg || opt.bg === 'none')) x.globalCompositeOperation = 'destination-out';
      x.beginPath(); x.moveTo(...a); x.lineTo(b[0] + .01, b[1]); x.stroke(); x.restore();
    }
    // マーカーは1筆ぶんをまとめて半透明にするため、別の紙に描いてから重ねる
    const layer = h('canvas', { width: opt.w, height: opt.h }), lx = layer.getContext('2d');
    function mark(a, b) { lx.lineCap = 'round'; lx.lineWidth = size * 3; lx.strokeStyle = color; lx.beginPath(); lx.moveTo(...a); lx.lineTo(b[0] + .01, b[1]); lx.stroke(); x.putImageData(base, 0, 0); x.save(); x.globalAlpha = .4; x.drawImage(layer, 0, 0); x.restore(); }
    function shape(a, b) {
      x.putImageData(base, 0, 0); if (tool === 'line') return stroke(a, b);
      if (opt.pixel) { const [l, r] = [a[0], b[0]].map(Math.floor).sort((p, q) => p - q), [t, d] = [a[1], b[1]].map(Math.floor).sort((p, q) => p - q); for (let i = l; i <= r; i++) for (let j = t; j <= d; j++) if (tool === 'rect' ? i === l || i === r || j === t || j === d : Math.abs(Math.hypot((i - (l + r) / 2) / ((r - l) / 2 || .5), (j - (t + d) / 2) / ((d - t) / 2 || .5)) - .95) < 1.1 / Math.max(2, (r - l + d - t) / 4)) dotAt(i + .5, j + .5); return; }
      x.lineWidth = size; x.lineJoin = 'round'; x.strokeStyle = color; x.beginPath(); if (tool === 'rect') x.rect(a[0], a[1], b[0] - a[0], b[1] - a[1]); else x.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) / 2, Math.abs(b[1] - a[1]) / 2, 0, 0, 7); x.stroke();
    }
    function fill(px, py) {
      const im = grab(), d = new Uint32Array(im.data.buffer), W = opt.w, H = opt.h, s = Math.floor(py) * W + Math.floor(px), t = [...im.data.slice(s * 4, s * 4 + 4)], n = parseInt(color.slice(1), 16), paint = (255 << 24 | (n & 255) << 16 | (n & 0xff00) | n >> 16) >>> 0, seen = new Uint8Array(W * H), st = [s], tol = opt.pixel ? 0 : 60;
      while (st.length) { const i = st.pop(); if (seen[i]) continue; seen[i] = 1; const q = i * 4; if (Math.abs(im.data[q] - t[0]) + Math.abs(im.data[q + 1] - t[1]) + Math.abs(im.data[q + 2] - t[2]) + Math.abs(im.data[q + 3] - t[3]) > tol) continue; d[i] = paint; const X = i % W; if (X) st.push(i - 1); if (X < W - 1) st.push(i + 1); if (i >= W) st.push(i - W); if (i < W * (H - 1)) st.push(i + W); }
      x.putImageData(im, 0, 0);
    }
    c.onpointerdown = e => {
      e.preventDefault(); c.setPointerCapture(e.pointerId); const p = at(e); if (p[0] < 0 || p[1] < 0 || p[0] >= opt.w || p[1] >= opt.h) return;
      if (tool === 'pick') { const q = x.getImageData(Math.floor(p[0]), Math.floor(p[1]), 1, 1).data; if (q[3]) setColor('#' + [q[0], q[1], q[2]].map(v => v.toString(16).padStart(2, '0')).join('')); setTool('pen'); return; }
      push(); if (tool === 'fill') return fill(...p); from = last = p; base = grab(); lx.clearRect(0, 0, opt.w, opt.h); if (tool === 'marker' && !opt.pixel) mark(p, p); else if (['pen', 'eraser', 'marker'].includes(tool)) stroke(p, p);
    };
    c.onpointermove = e => { if (!from) return; for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const p = at(q); if (['line', 'rect', 'oval'].includes(tool)) shape(from, p); else if (tool === 'marker' && !opt.pixel) mark(last, p); else stroke(last, p); last = p; } };
    c.onpointerup = c.onpointercancel = () => { from = null; };
    const tb = TOOLS.filter(t => !(opt.pixel && t[0] === 'marker')).map(([k, n]) => h('button', { class: 'tool', 'data-k': k, onclick: () => setTool(k) }, n)), pick = h('input', { type: 'color', value: color, title: '好きな色', oninput: () => setColor(pick.value) });
    const sw = PALETTE.map(p => h('button', { class: 'swatch', style: `background:${p}`, 'data-c': p, title: p, onclick: () => setColor(p) }));
    const range = h('input', { type: 'range', min: 1, max: opt.pixel ? 6 : Math.round(opt.w / 8), value: size, oninput: () => { size = +range.value; } });
    function setTool(k) { tool = k; tb.forEach(b => b.classList.toggle('on', b.dataset.k === k)); }
    function setColor(v) { color = v; pick.value = v; sw.forEach(b => b.classList.toggle('on', b.dataset.c === v)); if (tool === 'eraser') setTool('pen'); }
    const loadImage = f => { if (!f?.type.startsWith('image/')) return; const im = new Image(), u = URL.createObjectURL(f); im.onload = () => { push(); const k = Math.min(opt.w / im.width, opt.h / im.height), w = im.width * k, H = im.height * k; x.imageSmoothingEnabled = true; x.drawImage(im, (opt.w - w) / 2, (opt.h - H) / 2, w, H); URL.revokeObjectURL(u); }; im.onerror = () => URL.revokeObjectURL(u); im.src = u; };
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => loadImage(file.files[0]) });
    const close = v => { removeEventListener('keydown', key, true); removeEventListener('paste', paste); el.remove(); done(v); };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(c.toDataURL('image/png')); } else if (e.code === 'KeyZ') { e.preventDefault(); e.shiftKey ? back(redo, undo) : back(undo, redo); } else if (e.code === 'KeyY') { e.preventDefault(); back(redo, undo); } e.stopPropagation(); };
    const paste = e => loadImage([...e.clipboardData.files][0]);
    const el = h('div', { class: 'sheet paint' }, h('header', {}, h('h2', {}, opt.title), h('button', { class: 'plain', onclick: () => close(null) }, 'やめる'), h('button', { class: 'primary', onclick: () => close(c.toDataURL('image/png')) }, '完成')),
      h('div', { class: 'paint-tools' }, tb, h('button', { onclick: () => back(undo, redo), title: 'Z' }, icon('undo'), 'もどす'), h('button', { onclick: () => back(redo, undo), title: 'Y' }, icon('redo'), 'やり直す'), h('button', { onclick: () => { push(); x.clearRect(0, 0, opt.w, opt.h); if (opt.bg && opt.bg !== 'none') { x.fillStyle = opt.bg; x.fillRect(0, 0, opt.w, opt.h); } } }, '全部けす'), h('button', { onclick: () => file.click() }, '画像を入れる'), file),
      h('div', { class: 'paint-stage' }, c), h('div', { class: 'paint-colors' }, h('label', { class: 'thick' }, '太さ', range), h('div', { class: 'swatches' }, sw, pick)));
    c.style.aspectRatio = `${opt.w} / ${opt.h}`; c.style.setProperty('--r', opt.w / opt.h); setTool('pen'); setColor(color); addEventListener('keydown', key, true); addEventListener('paste', paste); mount.append(el);
  });
}

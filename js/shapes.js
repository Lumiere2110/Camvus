// かざりの形。基本の立体を組み合わせ、色を焼き込んで1つの形にまとめる
import * as THREE from '../vendor/three.module.js';

const T = THREE;
const box = (x, y, z) => new T.BoxGeometry(x, y, z), sph = (r, d = 16) => new T.SphereGeometry(r, d, Math.max(6, d * .7 | 0));
const cyl = (a, b, h, n = 18) => new T.CylinderGeometry(a, b, h, n), cone = (r, h, n = 18) => new T.ConeGeometry(r, h, n);
const tor = (r, t, a = Math.PI * 2) => new T.TorusGeometry(r, t, 10, 28, a), ico = r => new T.IcosahedronGeometry(r, 0), dode = r => new T.DodecahedronGeometry(r, 0);
function flat(pts, depth, bevel = .03) { const s = new T.Shape(pts.map(p => new T.Vector2(...p))); const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }); return g.translate(0, 0, -depth / 2); }
function heart() {
  const s = new T.Shape(); s.moveTo(0, -.42); s.bezierCurveTo(-.75, .05, -.5, .5, -.24, .45); s.bezierCurveTo(-.08, .43, 0, .3, 0, .2); s.bezierCurveTo(0, .3, .08, .43, .24, .45); s.bezierCurveTo(.5, .5, .75, .05, 0, -.42);
  return new T.ExtrudeGeometry(s, { depth: .16, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 3, curveSegments: 14 }).translate(0, 0, -.08);
}
const starPts = (n, R, r) => Array.from({ length: n * 2 }, (_, i) => { const a = Math.PI * i / n + Math.PI / 2, q = i % 2 ? r : R; return [Math.cos(a) * q, Math.sin(a) * q]; });
const mix = (c, to, t) => '#' + new T.Color(c).lerp(new T.Color(to), t).getHexString();
const dark = (c, t = .3) => mix(c, '#101830', t), pale = (c, t = .45) => mix(c, '#ffffff', t);
// 部品 = [形, 色, 位置, 向き(度), 大きさ, 光るか]
const W = '#a06b42', LEAF = '#4f9d57', INK = '#1f2a44';

export const SHAPES = {
  box: ['はこ', c => [[box(1, 1, 1), c, [0, .5, 0]]]],
  sphere: ['きゅう', c => [[sph(.5, 28), c, [0, .5, 0]]]],
  cylinder: ['えんちゅう', c => [[cyl(.5, .5, 1, 32), c, [0, .5, 0]]]],
  cone: ['えんすい', c => [[cone(.5, 1, 32), c, [0, .5, 0]]]],
  pyramid: ['ピラミッド', c => [[cone(.7, .9, 4), c, [0, .45, 0], [0, 45, 0]]]],
  torus: ['わっか', c => [[tor(.38, .12), c, [0, .5, 0]]]],
  heart: ['ハート', c => [[heart(), c, [0, .52, 0]]]],
  star: ['ほし', c => [[flat(starPts(5, .52, .24), .14), c, [0, .52, 0]]]],
  crystal: ['クリスタル', c => [[ico(.4), pale(c, .2), [0, .7, 0], [0, 0, 0], [.6, 1.6, .6], true], [ico(.2), c, [.3, .25, .1], [0, 0, -25], [.6, 1.6, .6], true], [ico(.18), pale(c), [-.28, .22, .12], [0, 0, 25], [.6, 1.6, .6], true]]],
  tree: ['木', c => [[cyl(.12, .18, 1.3, 9), W, [0, .65, 0]], [ico(.75), c, [0, 1.8, 0]], [ico(.5), pale(c, .15), [.45, 1.45, .2]], [ico(.5), dark(c, .12), [-.42, 1.5, -.15]]]],
  pine: ['もみの木', c => [[cyl(.1, .14, .6, 8), W, [0, .3, 0]], [cone(.75, 1, 9), dark(c, .15), [0, .95, 0]], [cone(.58, .9, 9), c, [0, 1.5, 0]], [cone(.38, .75, 9), pale(c, .15), [0, 2.05, 0]]]],
  flower: ['花', c => [[cyl(.025, .03, .6, 6), LEAF, [0, .3, 0]], [sph(.12, 8), LEAF, [.12, .2, 0], [0, 0, -35], [1.3, .25, .6]], ...[0, 72, 144, 216, 288].map(a => [sph(.13, 10), c, [Math.sin(a * Math.PI / 180) * .15, .68 + Math.cos(a * Math.PI / 180) * .15, 0], [0, 0, 0], [1, 1, .45]]), [sph(.1, 10), '#f6c945', [0, .68, .03]]]],
  grass: ['草むら', c => Array.from({ length: 9 }, (_, i) => [cone(.05, .35 + (i % 3) * .12, 4), i % 2 ? c : dark(c, .15), [Math.sin(i * 2.4) * .06 * i ** .8, .2, Math.cos(i * 2.4) * .06 * i ** .8], [Math.cos(i * 2.4) * 14, 0, -Math.sin(i * 2.4) * 14]])],
  mushroom: ['きのこ', c => [[cyl(.12, .16, .4, 12), '#f6ecd9', [0, .2, 0]], [new T.SphereGeometry(.36, 20, 10, 0, 6.3, 0, 1.6), c, [0, .36, 0]], ...[[.16, .64, .18], [-.2, .6, .12], [0, .71, -.08], [.05, .52, .31]].map(p => [sph(.055, 8), '#ffffff', p])]],
  rock: ['いわ', c => [[dode(.5), c, [0, .3, 0], [20, 30, 0], [1.2, .8, 1]], [dode(.25), dark(c, .1), [.55, .15, .2]]]],
  cloud: ['くも', c => [[sph(.45), c, [0, .5, 0]], [sph(.34), c, [.45, .42, .05]], [sph(.32), c, [-.45, .42, 0]], [sph(.25), c, [.78, .32, 0]], [sph(.22), c, [-.76, .32, .05]]]],
  lamp: ['ランプ', c => [[cyl(.18, .22, .08), INK, [0, .04, 0]], [cyl(.03, .03, 1.5, 8), INK, [0, .8, 0]], [sph(.2, 16), pale(c, .5), [0, 1.65, 0], [0, 0, 0], [1, 1, 1], true], [cone(.3, .16, 16), INK, [0, 1.88, 0]]], 1.65],
  lantern: ['ちょうちん', c => [[sph(.3, 18), pale(c, .15), [0, .45, 0], [0, 0, 0], [1, 1.2, 1], true], [cyl(.14, .14, .07), INK, [0, .82, 0]], [cyl(.14, .14, .07), INK, [0, .08, 0]], [tor(.08, .012), INK, [0, .9, 0]]], .45],
  candle: ['ろうそく', c => [[cyl(.2, .24, .05), '#d9a520', [0, .03, 0]], [cyl(.08, .08, .4), c, [0, .25, 0]], [sph(.05, 10), '#ffc34d', [0, .54, 0], [0, 0, 0], [1, 1.9, 1], true]], .55],
  chair: ['いす', c => [[box(.6, .08, .6), c, [0, .48, 0]], [box(.6, .6, .07), c, [0, .82, -.27]], ...[[-.25, -.25], [.25, -.25], [-.25, .25], [.25, .25]].map(([x, z]) => [box(.07, .46, .07), dark(c), [x, .23, z]])]],
  table: ['つくえ', c => [[box(1.6, .08, .9), c, [0, .78, 0]], ...[[-.72, -.38], [.72, -.38], [-.72, .38], [.72, .38]].map(([x, z]) => [box(.08, .75, .08), dark(c), [x, .375, z]])]],
  sofa: ['ソファ', c => [[box(1.7, .3, .75), c, [0, .28, 0]], [box(1.7, .55, .2), c, [0, .65, -.3]], [box(.2, .45, .75), dark(c, .12), [-.85, .4, 0]], [box(.2, .45, .75), dark(c, .12), [.85, .4, 0]], [box(.72, .12, .55), pale(c, .2), [-.37, .47, .06]], [box(.72, .12, .55), pale(c, .2), [.37, .47, .06]]]],
  bookshelf: ['本だな', c => [[box(1.2, 1.7, .05), dark(c), [0, .85, -.16]], ...[.03, .58, 1.13, 1.67].map(y => [box(1.2, .06, .36), c, [0, y, 0]]), [box(.06, 1.7, .36), c, [-.6, .85, 0]], [box(.06, 1.7, .36), c, [.6, .85, 0]],
    ...Array.from({ length: 21 }, (_, i) => { const h = .32 + (i * 7 % 5) * .025; return [box(.1, h, .22), ['#e5484d', '#3b82d6', '#f6c945', '#46a758', '#8e5bd0', '#f2803a', '#ffffff'][i * 5 % 7], [-.46 + (i % 7) * .145, .06 + (i / 7 | 0) * .55 + h / 2, .02]]; })]],
  bed: ['ベッド', c => [[box(1.1, .25, 2), W, [0, .2, 0]], [box(1.02, .18, 1.9), '#ffffff', [0, .4, 0]], [box(1.08, .2, 1.25), c, [0, .42, .34]], [box(.7, .14, .35), '#ffffff', [0, .54, -.7]], [box(1.1, .8, .08), W, [0, .5, -1]]]],
  fence: ['さく', c => [...[-.4, 0, .4].map(x => [box(.12, .8, .06), c, [x, .4, 0]]), [box(1, .08, .05), dark(c, .1), [0, .28, 0]], [box(1, .08, .05), dark(c, .1), [0, .6, 0]]]],
  door: ['ドア', c => [[box(1, 2, .1), c, [0, 1, 0]], [box(.7, .7, .13), pale(c, .2), [0, 1.45, 0]], [box(.7, .7, .13), pale(c, .2), [0, .55, 0]], [sph(.06, 10), '#d9a520', [.4, 1, .1]]]],
  pencil: ['えんぴつ', c => [[cyl(.13, .13, 1.5, 6), c, [0, 1.05, 0]], [cyl(.13, .03, .28, 6), '#f0d3a7', [0, .16, 0]], [cone(.04, .08, 6), INK, [0, .03, 0], [180, 0, 0]], [cyl(.135, .135, .14), '#c5ccd4', [0, 1.85, 0]], [cyl(.12, .12, .16), '#f08bb4', [0, 2, 0]]]],
  eraser: ['けしゴム', c => [[box(.8, .32, .4), '#ffffff', [.12, .16, 0]], [box(.55, .34, .42), c, [-.05, .17, 0]], [box(.12, .345, .425), '#ffffff', [-.05, .17, 0]]]],
  book: ['本', c => [[box(.62, .04, .82), c, [0, .02, 0]], [box(.57, .13, .77), '#fbfaf5', [.01, .1, 0]], [box(.62, .04, .82), c, [0, .18, 0]], [box(.05, .2, .82), dark(c, .15), [-.3, .1, 0]], [box(.3, .01, .2), '#ffffff', [.03, .205, -.15]]]],
  clip: ['クリップ', c => [[tor(.18, .035, Math.PI), c, [0, .8, 0]], [cyl(.035, .035, .6, 8), c, [-.18, .5, 0]], [cyl(.035, .035, .5, 8), c, [.18, .55, 0]], [tor(.15, .035, Math.PI), c, [.03, .3, 0], [180, 0, 0]], [cyl(.035, .035, .35, 8), c, [-.12, .42, .02]]]],
  flag: ['はた', c => [[cyl(.03, .03, 2, 8), '#c5ccd4', [0, 1, 0]], [sph(.06, 10), '#d9a520', [0, 2.03, 0]], [box(.9, .55, .025), c, [.47, 1.68, 0]]]],
  balloon: ['ふうせん', c => [[sph(.36, 22), c, [0, 1.5, 0], [0, 0, 0], [1, 1.18, 1]], [cone(.06, .1, 8), dark(c, .1), [0, 1.05, 0]], [cyl(.008, .008, 1, 5), '#9aa3ad', [0, .5, 0]]]],
  gift: ['プレゼント', c => [[box(.7, .6, .7), c, [0, .3, 0]], [box(.76, .12, .76), dark(c, .1), [0, .62, 0]], [box(.12, .69, .78), '#fff3c9', [0, .345, 0]], [box(.78, .69, .12), '#fff3c9', [0, .345, 0]], [tor(.12, .035), '#fff3c9', [-.12, .78, 0], [0, 0, 30]], [tor(.12, .035), '#fff3c9', [.12, .78, 0], [0, 0, -30]]]],
  snowman: ['ゆきだるま', c => [[sph(.45, 20), '#ffffff', [0, .42, 0]], [sph(.32, 20), '#ffffff', [0, 1.02, 0]], [tor(.24, .07), c, [0, .8, 0], [90, 0, 0]], [box(.12, .32, .06), c, [.16, .64, .4]], [cone(.05, .24, 8), '#f2803a', [0, 1.02, .4], [90, 0, 0]], [sph(.035, 8), INK, [-.11, 1.12, .29]], [sph(.035, 8), INK, [.11, 1.12, .29]], [cyl(.2, .2, .26), INK, [0, 1.42, 0]], [cyl(.32, .32, .04), INK, [0, 1.3, 0]]]],
  house: ['おうち', c => [[box(1.8, 1.2, 1.5), '#fbf6ea', [0, .6, 0]], [cone(1.5, .9, 4), c, [0, 1.65, 0], [0, 45, 0], [1, 1, .88]], [box(.4, .75, .06), W, [0, .38, .76]], [box(.36, .36, .06), '#bfe5ee', [-.58, .7, .76]], [box(.36, .36, .06), '#bfe5ee', [.58, .7, .76]], [box(.2, .55, .2), dark(c), [.55, 1.85, -.1]]]],
  cat: ['ねこ', c => [[sph(.32, 18), c, [0, .34, -.05], [0, 0, 0], [.85, 1, 1.1]], [sph(.25, 18), c, [0, .78, .1]], [cone(.09, .18, 4), c, [-.14, 1.02, .1]], [cone(.09, .18, 4), c, [.14, 1.02, .1]], [sph(.032, 8), INK, [-.09, .82, .33]], [sph(.032, 8), INK, [.09, .82, .33]], [sph(.025, 8), '#f08bb4', [0, .75, .35]], [sph(.08, 10), pale(c), [-.12, .07, .25]], [sph(.08, 10), pale(c), [.12, .07, .25]], [tor(.2, .05, Math.PI), c, [.2, .25, -.35], [0, 60, 0]]]],
  arrow: ['やじるし', c => [[flat([[-.5, -.12], [.05, -.12], [.05, -.34], [.52, 0], [.05, .34], [.05, .12], [-.5, .12]], .12), c, [0, .4, 0]]]],
  stairs: ['かいだん', c => [0, 1, 2, 3].map(i => [box(1, .25 * (i + 1), .25), i % 2 ? c : pale(c, .1), [0, .125 * (i + 1), .375 - i * .25]])],
};
// つぶが動く効果。[名前, 上下の速さ, 広がり, つぶの大きさ, 重力, 寿命]
export const EFFECTS = {
  sparkle: ['きらめき', { up: .3, wide: 1, size: .12, life: 1.6, high: 1.6 }], fire: ['ほのお', { up: 1.5, wide: .22, size: .28, life: .8, shrink: true, glow: true }],
  petals: ['花びら', { up: -.7, wide: 2.2, size: .13, life: 5, high: 3.6, sway: .5 }], snow: ['雪', { up: -.8, wide: 3, size: .1, life: 5, high: 4, sway: .2 }],
  bubble: ['あわ', { up: .7, wide: .6, size: .17, life: 3, sway: .3 }], fountain: ['ふんすい', { up: 4.4, wide: .1, size: .13, life: 1.15, gravity: 7.5, spread: .9 }],
};
export const LIGHT_SHAPES = { lamp: 1.65, lantern: .45, candle: .6, fire: .5 };

const cache = new Map();
const solidMat = new T.MeshLambertMaterial({ vertexColors: true }), glowMat = new T.MeshBasicMaterial({ vertexColors: true });
function merge(parts) {
  const pos = [], nor = [], col = [], m = new T.Matrix4(), q = new T.Quaternion(), D = Math.PI / 180;
  for (const [geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(m.compose(new T.Vector3(...p), q.setFromEuler(new T.Euler(r[0] * D, r[1] * D, r[2] * D)), new T.Vector3(...s)));
    const c = new T.Color(color), n = g.attributes.position.count;
    for (const v of g.attributes.position.array) pos.push(v); for (const v of g.attributes.normal.array) nor.push(v);
    for (let i = 0; i < n; i++) col.push(c.r, c.g, c.b);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return g;
}
/** かざりを作る。形と色が同じなら立体データを使い回す */
export function makeShape(name, color) {
  const k = name + color;
  if (!cache.has(k)) {
    const parts = (SHAPES[name] || SHAPES.box)[1](color), a = parts.filter(p => !p[5]), b = parts.filter(p => p[5]);
    cache.set(k, [a.length && [merge(a), solidMat], b.length && [merge(b), glowMat]].filter(Boolean));
  }
  const g = new T.Group();
  for (const [geo, mat] of cache.get(k)) { const m = new T.Mesh(geo, mat); m.castShadow = m.receiveShadow = mat === solidMat; g.add(m); }
  return g;
}

let dotTex;
export class Effect {
  constructor(name, color) {
    this.o = EFFECTS[name][1]; this.n = 70; this.group = new T.Group();
    if (!dotTex) { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(.55, '#fff'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); dotTex = new T.CanvasTexture(c); }
    const geo = this.geo = new T.BufferGeometry(); this.pos = new Float32Array(this.n * 3); geo.setAttribute('position', new T.BufferAttribute(this.pos, 3));
    this.mat = new T.PointsMaterial({ color, size: this.o.size, map: dotTex, transparent: true, depthWrite: false, blending: this.o.glow ? T.AdditiveBlending : T.NormalBlending });
    const pts = new T.Points(geo, this.mat); pts.frustumCulled = false; pts.raycast = () => {}; this.group.add(pts);
    // 選べるように、見えない小さな箱を置く
    const hit = new T.Mesh(box(.5, .5, .5).translate(0, .25, 0), new T.MeshBasicMaterial({ visible: false })); this.group.add(hit);
    this.seed = Array.from({ length: this.n }, () => [Math.random(), Math.random() * 6.283, Math.random(), Math.random()]);
  }
  update(t) {
    const { up, wide, life, high = 0, sway = 0, gravity = 0, spread = 0 } = this.o;
    this.seed.forEach(([a, b, c, d], i) => {
      const k = (t / life + a) % 1, s = k * life, R = wide * Math.sqrt(c) * (this.o.shrink ? 1 - k : 1) + spread * s * (.4 + c * .6);
      this.pos[i * 3] = Math.cos(b) * R + Math.sin(t * 1.5 + b) * sway; this.pos[i * 3 + 2] = Math.sin(b) * R + Math.cos(t * 1.2 + b) * sway;
      this.pos[i * 3 + 1] = Math.max(0, (up < 0 ? high : high * d) + up * s * (.75 + d * .25) - gravity * s * s / 2);
    });
    this.geo.attributes.position.needsUpdate = true;
  }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

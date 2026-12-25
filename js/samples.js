// プログラムの見本と、最初に開くページ
import { uid } from './schema.js';

export const SAMPLES = [
  ['らせん階段', `-- プログラムブロックの位置が 0, 0, 0
for i = 0, 40 do
  local a = i * 20
  local x = cos(a) * 4
  local z = sin(a) * 4
  block(x, i / 2, z, hsv(i * 9, 0.5, 1), "wood")
  block(x * 0.75, i / 2, z * 0.75, hsv(i * 9, 0.5, 1), "wood")
  wait(0.05)
end
say("できた！")`],
  ['かめで花をかく', `-- かめが線を引きながら進みます
penWidth(0.08)
speed(40)
jump(0, 2.5, 1)
up(90)
for i = 1, 12 do
  penColor(hsv(i * 30, 0.6, 1))
  repeat 36 do
    forward(0.22)
    right(10)
  end
  right(30)
end`],
  ['クリックで音がなる', `-- 右クリックするたびに、次の音がなります
local ド = [60, 62, 64, 65, 67, 69, 71, 72]
local n = 1
onClick(function()
  note(ド[n], 0.5)
  say(["ド","レ","ミ","ファ","ソ","ラ","シ","ド"][n])
  n += 1
  if n > len(ド) then n = 1 end
end)`],
  ['時計', `-- 今の時刻を表示しつづけます
local t = write("00:00", 0, 2, 0, "red", 1)
function two(n)
  if n < 10 then return "0" + n end
  return str(n)
end
while true do
  local c = clock()
  setText(t, two(c.hour) + ":" + two(c.min) + ":" + two(c.sec))
  wait(0.5)
end`],
  ['近づくと開くとびら', `-- 近づくと、ドアが横にすべって開きます
local d = spawn("door", 2, 0, 0, "blue", 1)
onNear(function()
  move(d, 1.2, 0, 0, 0.5)
  wait(2)
  move(d, -1.2, 0, 0, 0.5)
end)`],
  ['まわる惑星', `local sun = spawn("sphere", 0, 3, 0, "yellow", 1.5)
local 星 = []
for i = 1, 5 do
  push(星, spawn("sphere", i + 1, 3, 0, hsv(i * 70, 0.6, 1), 0.3 + i * 0.05))
end
onFrame(function()
  for i = 1, len(星) do
    local a = time() * 90 / i
    moveTo(星[i], cos(a) * (i + 1), 3.5, sin(a) * (i + 1))
  end
end)`],
  ['キャンバスに模様', `-- キャンバスは左上が 0,0・右下が 100,100
local c = canvas(0, 3, 0, 3, 3, "navy")
wait(0.2)
for i = 0, 720, 4 do
  local r = i / 16
  dot(c, 50 + cos(i) * r, 50 + sin(i) * r, hsv(i, 0.5, 1), 4)
  wait(0.01)
end`],
  ['花畑', `local 色 = ["red", "pink", "yellow", "white", "purple"]
repeat 60 do
  local x = random(-8, 8)
  local z = random(-8, 8)
  local f = spawn("flower", x + random() - 0.5, 0, z + random() - 0.5, pick(色), 0.7 + random())
  turn(f, random(360))
  wait(0.03)
end`],
];

// ページの紹介用の絵を1枚描く
function picture() {
  const c = document.createElement('canvas'); c.width = 384; c.height = 288; const x = c.getContext('2d');
  x.fillStyle = '#cfeaf5'; x.fillRect(0, 0, 384, 288); x.fillStyle = '#f6c945'; x.beginPath(); x.arc(306, 66, 34, 0, 7); x.fill(); x.lineCap = 'round'; x.strokeStyle = '#f2a03a'; x.lineWidth = 6; for (let i = 0; i < 10; i++) { const a = i * .628; x.beginPath(); x.moveTo(306 + Math.cos(a) * 44, 66 + Math.sin(a) * 44); x.lineTo(306 + Math.cos(a) * 58, 66 + Math.sin(a) * 58); x.stroke(); }
  x.fillStyle = '#7fb8a0'; x.beginPath(); x.moveTo(0, 210); x.quadraticCurveTo(90, 110, 200, 200); x.quadraticCurveTo(290, 130, 384, 205); x.lineTo(384, 288); x.lineTo(0, 288); x.fill(); x.fillStyle = '#5fa35f'; x.beginPath(); x.moveTo(0, 236); x.quadraticCurveTo(190, 196, 384, 240); x.lineTo(384, 288); x.lineTo(0, 288); x.fill();
  x.fillStyle = '#fbf6ea'; x.fillRect(96, 172, 76, 62); x.fillStyle = '#e5484d'; x.beginPath(); x.moveTo(84, 174); x.lineTo(134, 132); x.lineTo(184, 174); x.fill(); x.fillStyle = '#8d5a3b'; x.fillRect(124, 200, 20, 34); for (let i = 0; i < 16; i++) { x.fillStyle = ['#e5484d', '#f08bb4', '#ffffff', '#f6c945'][i % 4]; x.beginPath(); x.arc(20 + i * 23.5, 258 + Math.sin(i * 2.3) * 14, 6, 0, 7); x.fill(); }
  return c.toDataURL('image/png');
}
/** はじめてのページを組み立てる */
export function buildWelcome(g) {
  const V = g.voxels, O = g.objects, B = (t, c) => V.addDef(t, c), box = (a, b, c, d, e, f, id) => { for (let y = b; y <= e; y++) for (let z = c; z <= f; z++) for (let x = a; x <= d; x++) V.set(x, y, z, id); };
  const deco = (shape, color, p, s = 1, yaw = 0, ex = {}) => O.add({ type: 'deco', id: uid(), shape, color, p, s: [s, s, s], r: [0, yaw, 0], ...ex }), text = (t, p, ex) => O.add({ type: 'text', id: uid(), text: t, p, ...ex });
  text('Camvus', [0, 5.5, -10], { style: 'solid', color: '#1f2a44', size: 2.6, font: 'maru', name: 'タイトル' }); text('3Dのノートに、なんでもかこう', [0, 3.5, -10], { style: 'plain', color: '#3b82d6', size: .62 });
  const wave = []; for (let i = 0; i <= 60; i++) wave.push(-5 + i / 6, Math.sin(i * .5) * .1, 0); O.add({ type: 'stroke', id: uid(), p: [0, 2.95, -10], pts: wave, color: '#e5484d', width: .1 });
  // おうち
  const wall = B('plain', '#fbeeb4'), wood = B('wood', '#c98f5e'), log = B('log', '#8d5a3b'), roof = B('brick', '#e5484d'), glass = B('glass', '#bfe5ee'), lamp = B('light', '#fff3c9');
  box(-15, 0, -8, -8, 0, -2, wood); for (let y = 1; y <= 4; y++) for (let x = -15; x <= -8; x++) for (let z = -8; z <= -2; z++) if (x === -15 || x === -8 || z === -8 || z === -2) V.set(x, y, z, (x === -15 || x === -8) && (z === -8 || z === -2) ? log : wall);
  box(-12, 1, -2, -11, 3, -2, 0); box(-8, 2, -6, -8, 3, -4, glass); box(-13, 2, -8, -10, 3, -8, glass); V.set(-14, 2, -2, glass); V.set(-9, 2, -2, glass);
  for (let i = 0; i < 5; i++) box(-16 + i, 5 + i, -9, -7 - i, 5 + i, -1, roof); box(-13, 5, -7, -10, 6, -3, 0); V.set(-12, 6, -5, lamp); box(-12, 0, -1, -11, 0, -1, wood);
  deco('table', '#c98f5e', [-10.4, 1, -5.6], 1, 90); deco('chair', '#3b82d6', [-11.8, 1, -5.6], 1, 90); deco('bookshelf', '#8d5a3b', [-13.8, 1, -5.2], 1, 90); deco('cat', '#f2a35e', [-10.4, 1.82, -5.4], .7, -40); deco('candle', '#ffffff', [-10.4, 1.82, -6.1]);
  // 絵とメモ
  O.add({ type: 'canvas', id: uid(), name: 'はじめての絵', p: [-4.3, 1.28, -4.6], r: [0, 18, 0], w: 3, h: 2.25, color: '#8d5a3b', bg: '#ffffff', img: picture() });
  const tip = (t, p, bg, yaw = 0) => text(t, p, { style: 'note', bg, color: '#1f2a44', size: .17, r: [0, yaw, 0] }); tip('← この絵は\n右クリックで\nかき足せます', [-1.5, .62, -3.9], '#fbeeb4', 5); tip('Eキー：ふでばこ\nブロック・文字・絵・\nかざりを えらぶ', [.9, .62, -3.9], '#bfe5ee', -4); tip('Fキー：設定\nGキー：つかむ\nZキー：もどす', [3.1, .62, -3.7], '#f9cfe0', -12);
  // プログラム
  const prog = (name, i, p, auto = false) => O.add({ type: 'program', id: uid(), name, p, code: SAMPLES[i][1], solid: true, auto }); prog('らせん階段', 0, [14.5, .5, -9.5]); prog('音', 2, [8.5, .5, -3.5]); prog('花をかく', 1, [20.5, .5, -4.5]); tip('右クリックすると\nプログラムが動きます\nFキーで中身を見る', [10.3, .55, -3.4], '#d6efc0', -12);
  // 文房具と木
  deco('pencil', '#f6c945', [7.4, .4, -10], 2.4, 0, { r: [0, 0, -14] }); deco('eraser', '#3b82d6', [-6.3, 0, 2.4], 1.6, 35); deco('clip', '#e5484d', [5.6, 0, 1.2], 1.2, 30); for (const [x, z, s, c] of [[-19, -4, 1.5, '#46a758'], [-18, 2, 1.1, '#78b84a'], [-5.6, -12, 1.4, '#46a758'], [5.5, -17, 1.7, '#78b84a']]) deco('tree', c, [x, 0, z], s, x * 40);
  for (let i = 0; i < 16; i++) deco(i % 3 ? 'flower' : 'grass', i % 3 ? ['#f08bb4', '#e5484d', '#ffffff', '#f6c945'][i % 4] : '#46a758', [-15.6 + i * .55 + (i > 5 ? 2.6 : 0), 0, -.6 + Math.sin(i * 9) * .35 - (i > 5 && i < 7 ? 0 : 0)], .8 + (i % 4) * .1, i * 50); deco('petals', '#f7b6cd', [-5.6, 1, -11]); deco('balloon', '#e5484d', [3.4, 0, -8], 1.2, 0, { anim: 'swing' }); deco('heart', '#f08bb4', [6.2, 5.6, -10], 1.1, 0, { anim: 'float' }); deco('lamp', '#ffd98a', [-6.4, 0, -1.4], 1.3); deco('star', '#f6c945', [-6.2, 5.6, -10], 1.1, 0, { anim: 'spin' });
}

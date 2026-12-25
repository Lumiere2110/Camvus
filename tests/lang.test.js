import test from 'node:test';
import assert from 'node:assert/strict';
import { Interp, show, TICK, LangError } from '../js/lang.js';
import { cleanPage, cleanObj, encodeChunk, decodeChunk } from '../js/schema.js';

function run(src, host = {}, max = 1e5) {
  const out = [], it = new Interp(src, { print: (...a) => { out.push(a.map(x => show(x)).join(' ')); }, *wait(s) { yield { wait: s }; }, ...host }), g = it.main();
  for (let i = 0; i < max; i++) { it.budget = 1000; const r = g.next(); if (r.done) return out; }
  out.push('まだ動いている'); return out;
}
test('計算の順番', () => assert.deepEqual(run('print(1 + 2 * 3 ^ 2, (1+2)*3, -2^2, 7 % 3, -1 % 5, 10 / 4)'), ['19 9 -4 1 4 2.5']));
test('文字列', () => assert.deepEqual(run('print("あ" .. 1 .. "い", "a" + 2)'), ['あ1い a2']));
test('if / elseif / else', () => assert.deepEqual(run('for i=1,3 do if i==1 then print("a") elseif i==2 then print("b") else print("c") end end'), ['a', 'b', 'c']));
test('くり返しと break / continue', () => assert.deepEqual(run('local s=0\nfor i=1,10 do if i%2==0 then continue end if i>7 then break end s+=i end print(s)\nrepeat 3 do s-=1 end print(s) while s>10 do s-=1 end print(s)'), ['16', '13', '10']));
test('for の逆順と小数', () => assert.deepEqual(run('for i=3,1,-1 do print(i) end local n=0 for x=0,1,0.1 do n+=1 end print(n)'), ['3', '2', '1', '11']));
test('関数・再帰・クロージャ', () => assert.deepEqual(run('function f(n) if n<2 then return n end return f(n-1)+f(n-2) end print(f(12))\nfunction c() local n=0 return function() n+=1 return n end end local a=c() a() print(a(), c()())'), ['144', '2 1']));
test('リストとデータ', () => assert.deepEqual(run('local l=[1,2,3] l[4]=9 l[1]+=5 local d={x=1, y={z=2}} d.y.z=7 d["名"]="花" print(l, d.y.z, d.名, l[99]) for k in d do print(k) end'), ['[6, 2, 3, 9] 7 花 nil', 'x', 'y', '名']));
test('日本語の名前', () => assert.deepEqual(run('高さ = 3 print(高さ * 2)'), ['6']));
test('コメント', () => assert.deepEqual(run('-- あ\n# い\n// う\nprint(1) -- え'), ['1']));
test('終わらないループでも止まらず、合図を返す', () => { const it = new Interp('while true do end'); const g = it.main(); it.budget = 100; assert.equal(g.next().value, TICK); });
test('エラーに行番号が付く', () => {
  assert.throws(() => run('print(1)\nprint(1 + nil)'), /2行目/); assert.throws(() => run('\n\nfoo()'), /3行目.*foo/); assert.throws(() => run('if true then'), /end/); assert.throws(() => run('x = "abc'), /閉じ/);
  assert.throws(() => run('function f() return f() end f()'), /深すぎ/); assert.throws(() => run('print(1/0)'), /0 で割る/); assert.throws(() => run('('.repeat(5000)), LangError);
});
test('JavaScript の中身には触れない', () => assert.deepEqual(run('local d={} print(d.constructor, d.__proto__, constructor, window) d.__proto__=1 print(d.__proto__)'), ['nil nil nil nil', '1']));
test('and / or は途中で止まる', () => assert.deepEqual(run('print(nil and foo(), 1 or foo(), not nil)'), ['nil 1 true']));
test('ブロックの圧縮と復元', () => { const a = new Uint16Array(4096); a[0] = 1; a[77] = 300; a.fill(5, 4000); assert.deepEqual(decodeChunk(encodeChunk(a)), a); assert.equal(decodeChunk('こわれた').length, 4096); });
test('外から来たページを検査する', () => {
  const p = cleanPage({ title: 'x', objs: [{ type: 'deco', p: [1, NaN, '3'], color: 'javascript:' }, { type: 'evil' }, { type: 'canvas', img: 'https://example.com/a.png' }, null], chunks: { '0,0,0': 'AA', 'x': 'y' }, paper: 'constructor' });
  assert.equal(p.objs.length, 2); assert.deepEqual(p.objs[0].p, [1, 0, 0]); assert.equal(p.objs[1].img, null); assert.deepEqual(Object.keys(p.chunks), ['0,0,0']); assert.equal(p.paper, 'ruled');
  assert.throws(() => cleanPage(null)); assert.equal(cleanObj({ type: 'stroke' }), null);
});
test('番号のないページや物には新しい番号を付ける', () => { const p = cleanPage({ objs: [{ type: 'deco' }] }); assert.match(p.id, /^[a-z0-9]{8,}$/); assert.match(p.objs[0].id, /^[a-z0-9]{8,}$/); assert.ok(!('by' in p.objs[0])); });

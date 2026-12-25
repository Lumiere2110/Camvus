import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../js/lang.js';
import { SAMPLES } from '../js/samples.js';
import { REFERENCE } from '../js/help.js';
for (const [n, code] of SAMPLES) test(`見本「${n}」が読める`, () => assert.ok(parse(code).length));
test('命令の一覧の例がすべて読める', () => { for (const [, l] of REFERENCE) for (const [c] of l) { try { parse(c); } catch { parse('x = ' + c); } } });

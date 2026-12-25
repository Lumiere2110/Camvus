// ことばの処理（Camvus Script）
// Lua に似た小さなプログラミング言語です。文字列 → 部品（トークン）→ 木（AST）→ 実行、の順に進みます。
// 本物の JavaScript は実行しないので、もらったページを開いても安全です。

export class LangError extends Error {
  constructor(msg, line) { super(line ? `${line}行目: ${msg}` : msg); this.line = line; }
}

const KEYWORDS = new Set(['if', 'then', 'elseif', 'else', 'end', 'while', 'for', 'in', 'do', 'repeat',
  'function', 'return', 'break', 'continue', 'and', 'or', 'not', 'true', 'false', 'nil', 'local']);
const SYMBOLS = ['+=', '-=', '*=', '/=', '==', '~=', '!=', '<=', '>=', '..',
  '+', '-', '*', '/', '%', '^', '<', '>', '=', '(', ')', '[', ']', '{', '}', ',', '.', ';', ':'];
const MAX_LIST = 100000, MAX_STR = 100000, MAX_DEPTH = 150;

// ---- 1. 部品に分ける ----
export function lex(src) {
  const out = []; let i = 0, line = 1;
  while (i < src.length) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '#' || src.startsWith('--', i) || src.startsWith('//', i)) {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      let j = i;
      while (/[0-9]/.test(src[j] || '')) j++;
      if (src[j] === '.' && src[j + 1] !== '.') { j++; while (/[0-9]/.test(src[j] || '')) j++; }
      out.push({ t: 'num', v: Number(src.slice(i, j)), line }); i = j; continue;
    }
    if (c === '"' || c === "'") {
      let s = '', j = i + 1;
      while (src[j] !== c) {
        if (j >= src.length || src[j] === '\n') throw new LangError('文字列が閉じられていません', line);
        if (src[j] === '\\') { j++; s += src[j] === 'n' ? '\n' : (src[j] ?? ''); } else s += src[j];
        j++;
      }
      out.push({ t: 'str', v: s, line }); i = j + 1; continue;
    }
    const m = /^[\p{L}_][\p{L}\p{N}_ー]*/u.exec(src.slice(i, i + 80));
    if (m) { out.push({ t: KEYWORDS.has(m[0]) ? 'kw' : 'name', v: m[0], line }); i += m[0].length; continue; }
    const sym = SYMBOLS.find(s => src.startsWith(s, i));
    if (!sym) throw new LangError(`使えない文字です「${c}」`, line);
    out.push({ t: 'sym', v: sym, line }); i += sym.length;
  }
  out.push({ t: 'eof', v: '（おわり）', line });
  return out;
}

// ---- 2. 木を作る ----
const PREC = { or: 1, and: 2, '==': 3, '~=': 3, '!=': 3, '<': 4, '>': 4, '<=': 4, '>=': 4, '..': 5, '+': 6, '-': 6, '*': 7, '/': 7, '%': 7, '^': 9 };

export function parse(src) {
  const toks = lex(src); let p = 0, depth = 0;
  const peek = () => toks[p], next = () => toks[p++];
  const is = v => (toks[p].t === 'sym' || toks[p].t === 'kw') && toks[p].v === v;
  const accept = v => is(v) && !!next();
  const expect = (v, why) => { if (!is(v)) throw new LangError(`「${v}」が必要です${why ? `（${why}）` : ''}。「${peek().v}」がありました`, peek().line); return next(); };
  const name = () => { if (peek().t !== 'name') throw new LangError(`名前が必要です。「${peek().v}」がありました`, peek().line); return next().v; };
  // c: 中に関数呼び出しがあるか（ない式は速い方法で計算できる）
  const N = (k, line, o, ...kids) => ({ k, line, ...o, c: kids.some(x => x && x.c) });

  function block(...ends) {
    if (++depth > 100) throw new LangError('入れ子が深すぎます', peek().line);
    const list = [];
    while (true) {
      while (accept(';'));
      if (ends.some(is)) break;
      if (peek().t === 'eof') { if (ends.length) throw new LangError(`「${ends[ends.length - 1]}」が足りません`, peek().line); break; }
      list.push(statement());
    }
    depth--; return list;
  }
  function funcBody(line) {
    expect('('); const params = [];
    if (!is(')')) do params.push(name()); while (accept(','));
    expect(')'); const body = block('end'); expect('end');
    return { k: 'func', line, params, body, c: false };
  }
  function statement() {
    const { line } = peek();
    if (accept('if')) {
      const arms = []; let other = null;
      const cond = expr(); expect('then', 'if の条件のあと'); arms.push([cond, block('elseif', 'else', 'end')]);
      while (accept('elseif')) { const c = expr(); expect('then'); arms.push([c, block('elseif', 'else', 'end')]); }
      if (accept('else')) other = block('end');
      expect('end'); return { k: 'if', line, arms, other };
    }
    if (accept('while')) { const cond = expr(); expect('do', 'while の条件のあと'); const body = block('end'); expect('end'); return { k: 'while', line, cond, body }; }
    if (accept('repeat')) { const n = expr(); expect('do', 'repeat の回数のあと'); const body = block('end'); expect('end'); return { k: 'repeat', line, n, body }; }
    if (accept('for')) {
      const v = name();
      if (accept('in')) { const list = expr(); expect('do'); const body = block('end'); expect('end'); return { k: 'forin', line, v, list, body }; }
      expect('='); const a = expr(); expect(','); const b = expr(); const s = accept(',') ? expr() : null;
      expect('do'); const body = block('end'); expect('end'); return { k: 'for', line, v, a, b, s, body };
    }
    if (is('function') && toks[p + 1].t === 'name') { next(); const n = name(); return { k: 'local', line, name: n, value: { ...funcBody(line), name: n }, fn: true }; }
    if (accept('local')) {
      if (accept('function')) { const n = name(); return { k: 'local', line, name: n, value: { ...funcBody(line), name: n } }; }
      const n = name(); return { k: 'local', line, name: n, value: accept('=') ? expr() : { k: 'const', v: null, line } };
    }
    if (accept('return')) return { k: 'return', line, value: ['end', 'else', 'elseif'].some(is) || peek().t === 'eof' ? null : expr() };
    if (accept('break')) return { k: 'break', line };
    if (accept('continue')) return { k: 'continue', line };
    const target = postfix();
    for (const op of ['=', '+=', '-=', '*=', '/=']) if (accept(op)) {
      if (target.k !== 'var' && target.k !== 'index') throw new LangError('ここには代入できません', line);
      const rhs = expr();
      return { k: 'assign', line, target, value: op === '=' ? rhs : N('bin', line, { op: op[0], a: target, b: rhs }, target, rhs) };
    }
    if (target.k !== 'call') throw new LangError('文が途中です。命令には ( ) を付けてください', line);
    return { k: 'expr', line, value: target };
  }
  function expr(min = 0) {
    if (++depth > 100) throw new LangError('式が複雑すぎます', peek().line);
    const { line } = peek(); let left;
    if (accept('not')) { const a = expr(8); left = N('un', line, { op: 'not', a }, a); }
    else if (accept('-')) { const a = expr(8); left = N('un', line, { op: '-', a }, a); }
    else left = postfix();
    while (true) {
      const t = peek(), pr = (t.t === 'sym' || t.t === 'kw') ? PREC[t.v] : undefined;
      if (!pr || pr <= min) break;
      next(); const right = expr(t.v === '^' ? pr - 1 : pr);
      left = N('bin', t.line, { op: t.v, a: left, b: right }, left, right);
    }
    depth--; return left;
  }
  function postfix() {
    let e = primary();
    while (true) {
      const { line } = peek();
      if (accept('(')) {
        const args = [];
        if (!is(')')) do args.push(expr()); while (accept(','));
        expect(')'); e = { k: 'call', line, fn: e, args, c: true };
      } else if (accept('[')) { const i = expr(); expect(']'); e = N('index', line, { o: e, i }, e, i); }
      else if (accept('.')) { const i = { k: 'const', v: name(), line }; e = N('index', line, { o: e, i }, e); }
      else return e;
    }
  }
  function primary() {
    const t = next(), { line } = t;
    if (t.t === 'num' || t.t === 'str') return { k: 'const', v: t.v, line, c: false };
    if (t.t === 'name') return { k: 'var', name: t.v, line, c: false };
    if (t.t === 'kw') {
      if (t.v === 'true' || t.v === 'false') return { k: 'const', v: t.v === 'true', line, c: false };
      if (t.v === 'nil') return { k: 'const', v: null, line, c: false };
      if (t.v === 'function') return funcBody(line);
    }
    if (t.v === '(' && t.t === 'sym') { const e = expr(); expect(')'); return e; }
    if (t.v === '[' && t.t === 'sym') {
      const items = [];
      while (!is(']')) { items.push(expr()); if (!accept(',')) break; }
      expect(']'); return N('list', line, { items }, ...items);
    }
    if (t.v === '{' && t.t === 'sym') {
      const keys = [], vals = [];
      while (!is('}')) {
        const key = peek().t === 'str' ? next().v : name();
        if (!accept('=')) expect(':'); keys.push(key); vals.push(expr()); if (!accept(',')) break;
      }
      expect('}'); return N('dict', line, { keys, vals }, ...vals);
    }
    throw new LangError(`「${t.v}」の使い方が正しくありません`, line);
  }
  return block();
}

// ---- 3. 実行する ----
class Env {
  constructor(parent) { this.vars = new Map(); this.parent = parent; }
  find(n) { for (let e = this; e; e = e.parent) if (e.vars.has(n)) return e; return null; }
}
export const TICK = { tick: true };           // 「続きは次のコマで」という合図
const BREAK = { b: 1 }, CONTINUE = { c: 1 };
const truthy = v => v !== false && v !== null && v !== undefined;

export function show(v, d = 0) {
  if (v === null || v === undefined) return 'nil';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(+v.toFixed(6));
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return String(v);
  if (d > 3) return '…';
  if (Array.isArray(v)) return '[' + v.slice(0, 50).map(x => show(x, d + 1)).join(', ') + (v.length > 50 ? ', …' : '') + ']';
  if (v instanceof Map) return '{' + [...v].slice(0, 50).map(([k, x]) => `${k} = ${show(x, d + 1)}`).join(', ') + '}';
  return '（関数）';
}

export class Interp {
  /** host: 使える命令の一覧 { 名前: 関数 }。関数がジェネレーターなら途中で待てる */
  constructor(src, host = {}) {
    this.ast = parse(src); this.budget = 1000; this.depth = 0;
    this.root = new Env(null);
    for (const k of Object.keys(host)) this.root.vars.set(k, host[k]);
    this.globals = new Env(this.root);
  }
  /** プログラム全体を実行するジェネレーター */
  *main() { yield* this.run(this.ast, this.globals); }

  *run(list, env) {
    for (const s of list) {
      if (--this.budget <= 0) yield TICK;
      const r = yield* this.exec(s, env);
      if (r) return r;
    }
  }
  *ev(n, env) { return n.c ? yield* this.evalGen(n, env) : this.evalPure(n, env); }

  *exec(s, env) {
    switch (s.k) {
      case 'expr': yield* this.evalGen(s.value, env); return;
      case 'local': {
        if (s.value.k === 'func' && !s.fn) env.vars.set(s.name, null);   // 自分自身を呼べるように先に名前を作る
        env.vars.set(s.name, yield* this.ev(s.value, env)); return;
      }
      case 'assign': {
        const t = s.target;
        if (t.k === 'var') {
          const v = yield* this.ev(s.value, env);
          let e = env.find(t.name); if (!e || e === this.root) e = this.globals;
          e.vars.set(t.name, v);
        } else {
          const o = yield* this.ev(t.o, env), i = yield* this.ev(t.i, env), v = yield* this.ev(s.value, env);
          if (Array.isArray(o)) {
            if (!Number.isInteger(i) || i < 1 || i > o.length + 1) throw new LangError(`リストの番号 ${show(i)} は使えません（1〜${o.length + 1}）`, s.line);
            if (i > MAX_LIST) throw new LangError('リストが長すぎます', s.line);
            o[i - 1] = v;
          } else if (o instanceof Map) {
            if (o.size > MAX_LIST) throw new LangError('データが多すぎます', s.line);
            o.set(String(i), v);
          } else throw new LangError(`${show(o)} には [ ] で代入できません`, s.line);
        }
        return;
      }
      case 'if':
        for (const [c, body] of s.arms) if (truthy(yield* this.ev(c, env))) return yield* this.run(body, new Env(env));
        if (s.other) return yield* this.run(s.other, new Env(env));
        return;
      case 'while':
        while (truthy(yield* this.ev(s.cond, env))) {
          if (--this.budget <= 0) yield TICK;
          const r = yield* this.run(s.body, new Env(env));
          if (r === BREAK) break; if (r && r !== CONTINUE) return r;
        }
        return;
      case 'repeat': {
        const n = this.num(yield* this.ev(s.n, env), s.line);
        for (let i = 0; i < n; i++) {
          if (--this.budget <= 0) yield TICK;
          const r = yield* this.run(s.body, new Env(env));
          if (r === BREAK) break; if (r && r !== CONTINUE) return r;
        }
        return;
      }
      case 'for': {
        const a = this.num(yield* this.ev(s.a, env), s.line), b = this.num(yield* this.ev(s.b, env), s.line);
        const st = s.s ? this.num(yield* this.ev(s.s, env), s.line) : 1;
        if (st === 0) throw new LangError('for の増え方に 0 は使えません', s.line);
        const count = Math.floor((b - a) / st + 1e-9);
        for (let i = 0; i <= count; i++) {
          if (--this.budget <= 0) yield TICK;
          const e = new Env(env); e.vars.set(s.v, a + i * st);
          const r = yield* this.run(s.body, e);
          if (r === BREAK) break; if (r && r !== CONTINUE) return r;
        }
        return;
      }
      case 'forin': {
        let l = yield* this.ev(s.list, env);
        if (l instanceof Map) l = [...l.keys()]; else if (typeof l === 'string') l = [...l];
        if (!Array.isArray(l)) throw new LangError('for … in にはリストが必要です', s.line);
        for (const v of l.slice()) {
          if (--this.budget <= 0) yield TICK;
          const e = new Env(env); e.vars.set(s.v, v);
          const r = yield* this.run(s.body, e);
          if (r === BREAK) break; if (r && r !== CONTINUE) return r;
        }
        return;
      }
      case 'return': return { ret: s.value ? yield* this.ev(s.value, env) : null };
      case 'break': return BREAK;
      case 'continue': return CONTINUE;
    }
  }

  *evalGen(n, env) {
    if (!n.c) return this.evalPure(n, env);
    switch (n.k) {
      case 'call': {
        const f = yield* this.evalGen(n.fn, env), args = [];
        for (const a of n.args) args.push(yield* this.ev(a, env));
        if (typeof f !== 'function' && !(f && f.isFn)) throw new LangError(`「${n.fn.name || show(f)}」という命令はありません`, n.line);
        try { return yield* this.call(f, args); }
        catch (e) { if (e instanceof LangError && e.line) throw e; throw new LangError(e instanceof LangError ? e.message : `命令の実行に失敗しました（${e.message}）`, n.line); }
      }
      case 'bin': {
        const a = yield* this.ev(n.a, env);
        if (n.op === 'and') return truthy(a) ? yield* this.ev(n.b, env) : a;
        if (n.op === 'or') return truthy(a) ? a : yield* this.ev(n.b, env);
        return this.binop(n.op, a, yield* this.ev(n.b, env), n.line);
      }
      case 'un': return this.unop(n.op, yield* this.ev(n.a, env), n.line);
      case 'index': return this.index(yield* this.ev(n.o, env), yield* this.ev(n.i, env), n.line);
      case 'list': { const l = []; for (const x of n.items) l.push(yield* this.ev(x, env)); return l; }
      case 'dict': { const m = new Map(); for (let i = 0; i < n.keys.length; i++) m.set(n.keys[i], yield* this.ev(n.vals[i], env)); return m; }
    }
  }
  evalPure(n, env) {
    switch (n.k) {
      case 'const': return n.v;
      case 'var': { const e = env.find(n.name); return e ? e.vars.get(n.name) : null; }
      case 'bin': {
        const a = this.evalPure(n.a, env);
        if (n.op === 'and') return truthy(a) ? this.evalPure(n.b, env) : a;
        if (n.op === 'or') return truthy(a) ? a : this.evalPure(n.b, env);
        return this.binop(n.op, a, this.evalPure(n.b, env), n.line);
      }
      case 'un': return this.unop(n.op, this.evalPure(n.a, env), n.line);
      case 'index': return this.index(this.evalPure(n.o, env), this.evalPure(n.i, env), n.line);
      case 'func': return { isFn: true, params: n.params, body: n.body, env, name: n.name };
      case 'list': return n.items.map(x => this.evalPure(x, env));
      case 'dict': return new Map(n.keys.map((k, i) => [k, this.evalPure(n.vals[i], env)]));
    }
  }
  /** 関数を呼ぶ（プログラムの関数でも、用意された命令でも） */
  *call(f, args) {
    if (typeof f === 'function') {
      const r = f(...args);
      return (r && typeof r.next === 'function' && !(r instanceof Map)) ? (yield* r) ?? null : r ?? null;
    }
    if (this.budget-- <= 0) yield TICK;
    const e = new Env(f.env);
    f.params.forEach((p, i) => e.vars.set(p, args[i] ?? null));
    if (++this.depth > MAX_DEPTH) { this.depth = 0; throw new LangError('関数の呼び出しが深すぎます（終わらない再帰かもしれません）'); }
    const saved = this.depth;
    try { const r = yield* this.run(f.body, e); return r && 'ret' in r ? r.ret : null; }
    finally { this.depth = saved - 1; }
  }
  num(v, line) { if (typeof v !== 'number') throw new LangError(`数が必要ですが、${show(v)} でした`, line); return v; }
  unop(op, a, line) { return op === 'not' ? !truthy(a) : -this.num(a, line); }
  binop(op, a, b, line) {
    if (op === '==') return a === b;
    if (op === '~=' || op === '!=') return a !== b;
    if (op === '..' || (op === '+' && (typeof a === 'string' || typeof b === 'string'))) {
      const s = show(a) + show(b);
      if (s.length > MAX_STR) throw new LangError('文字列が長すぎます', line);
      return s;
    }
    if (typeof a === 'string' && typeof b === 'string') {
      if (op === '<') return a < b; if (op === '>') return a > b; if (op === '<=') return a <= b; if (op === '>=') return a >= b;
    }
    if (typeof a !== 'number' || typeof b !== 'number') throw new LangError(`「${op}」の計算に使えない値です（${show(a)} と ${show(b)}）`, line);
    switch (op) {
      case '+': return a + b; case '-': return a - b; case '*': return a * b;
      case '/': if (b === 0) throw new LangError('0 で割ることはできません', line); return a / b;
      case '%': if (b === 0) throw new LangError('0 で割ることはできません', line); return a - Math.floor(a / b) * b;
      case '^': return a ** b;
      case '<': return a < b; case '>': return a > b; case '<=': return a <= b; case '>=': return a >= b;
    }
  }
  index(o, i, line) {
    if (Array.isArray(o)) return o[i - 1] ?? null;
    if (o instanceof Map) return o.get(String(i)) ?? null;
    if (typeof o === 'string') return [...o][i - 1] ?? null;
    throw new LangError(`${show(o)} には中身がありません`, line);
  }
}

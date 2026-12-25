// ノート（ページの集まり）の保存。このブラウザの IndexedDB に入れる
import { cleanPage, uid } from './schema.js';
let db; const memory = { pages: new Map(), meta: new Map() }; export let persistent = true;
const open = () => db ??= new Promise(ok => {
  let q; try { q = indexedDB.open('camvus', 1); } catch { persistent = false; return ok(null); }
  q.onupgradeneeded = () => { q.result.createObjectStore('pages', { keyPath: 'id' }); q.result.createObjectStore('meta'); }; q.onsuccess = () => ok(q.result); q.onerror = () => { persistent = false; ok(null); };
});
async function tx(store, mode, fn) { const d = await open(); return new Promise((ok, ng) => { const t = d.transaction(store, mode), r = fn(t.objectStore(store)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => ng(t.error); }); }
/** 一覧に使う情報（題名・見本の絵・並び順）は meta の 'index' にまとめておく */
export const getMeta = async (k, d) => { if (!await open()) return memory.meta.get(k) ?? d; return (await tx('meta', 'readonly', s => s.get(k))) ?? d; };
export const setMeta = async (k, v) => { if (!await open()) return memory.meta.set(k, v); return tx('meta', 'readwrite', s => s.put(v, k)); };
export const loadPage = async id => { const p = await open() ? await tx('pages', 'readonly', s => s.get(id)) : memory.pages.get(id); return p ? cleanPage(p) : null; };
export const savePage = async p => { if (!await open()) return memory.pages.set(p.id, p); return tx('pages', 'readwrite', s => s.put(p)); };
export const deletePage = async id => { if (!await open()) return memory.pages.delete(id); return tx('pages', 'readwrite', s => s.delete(id)); };

export function download(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
/** 読み込んだファイル → 新しい番号を付けたページの配列（とびらの行き先も付けかえる） */
export function parseFile(text) {
  let d; try { d = JSON.parse(text); } catch { throw new Error('ファイルの中身を読み取れませんでした'); }
  if (d?.app !== 'camvus' || !Array.isArray(d.pages) || !d.pages.length) throw new Error('Camvus のファイルではありません');
  const pages = d.pages.slice(0, 200).map(cleanPage), ids = new Map(pages.map(p => [p.id, uid()]));
  for (const p of pages) { p.id = ids.get(p.id); for (const o of p.objs) if (o.type === 'portal') o.page = ids.get(o.page) || ''; }
  return pages;
}
export const makeFile = pages => new Blob([JSON.stringify({ app: 'camvus', version: 1, pages })], { type: 'application/json' });

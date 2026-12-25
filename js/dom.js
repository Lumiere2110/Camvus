// 画面の部品を作る小さな道具
export function h(tag, at = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(at)) if (k.startsWith('on')) e[k] = v; else if (k === 'value' || k === 'checked' || k === 'hidden' || k === 'disabled') e[k] = v; else if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v);
  e.append(...kids.flat(9).filter(k => k !== null && k !== undefined && k !== false)); return e;
}
const P = {
  undo: 'M9 6 4 11l5 5M4 11h10a6 6 0 0 1 0 12h-3', redo: 'm15 6 5 5-5 5M20 11H10a6 6 0 0 0 0 12h3', pen: 'm4 20 1-5L16 4l4 4L9 19l-5 1Zm10-14 4 4', canvas: 'M4 4h16v12H4zM8 16l-2 5M16 16l2 5M7 13l3-4 3 3 2-2 2 3', text: 'M5 6V4h14v2M12 4v16M9 20h6', solid: 'm4 9 8-5 8 5v7l-8 5-8-5zM4 9l8 5 8-5M12 14v7',
  note: 'M4 4h16v11l-5 5H4zM15 20v-5h5M8 9h8M8 13h4', program: 'm8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16', portal: 'M6 21V6a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v15M3 21h18M10 12h5m-2-2 2 2-2 2', range: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M9 12h6M12 9v6', menu: 'M4 7h16M4 12h16M4 17h16', bag: 'M4 8h16v12H4zM8 8V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M4 13h16', gear: 'M12 8v8M8 12h8M4 12a8 8 0 1 0 16 0 8 8 0 0 0-16 0', stamp: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8 14c1.5 3 6.500 3 8 0M9 9.500v.1M15 9.500v.1', plain: 'M4 19 10 5l6 14M6 14h8M17 19h4',
};
export function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'icon'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', P[name] || P.gear); s.append(p); return s;
}

// 紙の地面・空・太陽の光。ノートの種類と時刻で見た目が変わる
import * as THREE from '../vendor/three.module.js';
const SIZE = 720, TILE = 8;
// 時刻ごとの色 [時, 上の空, 地平線, 光の色, 光の強さ, まわりの明るさ]
const KEYS = [[0, '#0d1433', '#232c55', '#8fa6e8', .45, .55], [4.6, '#1b2450', '#4a4a7c', '#8fa6e8', .45, .6], [6, '#6b8fd0', '#ffc9a3', '#ffc08a', 1.5, 1.1], [8, '#6fb1ea', '#e6f1f8', '#fff1dc', 2.3, 1.55], [15.5, '#6fb1ea', '#e6f1f8', '#fff1dc', 2.3, 1.55], [17.6, '#5f7fc4', '#ffb38a', '#ff9d62', 1.7, 1.1], [19.2, '#1f2a5c', '#5d4f80', '#8fa6e8', .5, .65], [24, '#0d1433', '#232c55', '#8fa6e8', .45, .55]];

function paper(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d'), u = 1024 / TILE; const board = kind === 'board';
  x.fillStyle = board ? '#2f5248' : '#f7f8f8'; x.fillRect(0, 0, 1024, 1024);
  // 紙のせんい・黒板のこすれ
  for (let i = 0; i < 1500; i++) { x.fillStyle = board ? `rgba(255,255,255,${Math.random() * .03})` : `rgba(90,110,140,${Math.random() * .05})`; x.fillRect(Math.random() * 1024, Math.random() * 1024, board ? 30 + Math.random() * 60 : 1 + Math.random() * 4, 1 + Math.random() * 2); }
  if (kind === 'ruled') { x.fillStyle = '#a3c6ea'; for (let i = 0; i < TILE; i++) x.fillRect(0, i * u, 1024, 4); }
  if (kind === 'grid' || board) { x.fillStyle = board ? 'rgba(255,255,255,.13)' : '#bcd6ef'; for (let i = 0; i < TILE; i++) { x.fillRect(0, i * u, 1024, 3); x.fillRect(i * u, 0, 3, 1024); } }
  if (kind === 'dots') { x.fillStyle = '#93b3d6'; for (let i = 0; i < TILE; i++) for (let j = 0; j < TILE; j++) { x.beginPath(); x.arc(i * u + 8, j * u + 8, 6, 0, 7); x.fill(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(SIZE / TILE, SIZE / TILE); t.anisotropy = 16; return t;
}
function doodle(seed) { // 手描きふうの雲
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); let s = seed * 97 + 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  // 丸を並べた輪かくを1本の線でつなぐ
  const bumps = [[95, 172, 44], [165, 128, 58], [255, 104, 70], [345, 134, 56], [415, 174, 42]].map(([a, b, q]) => [a, b + r() * 14, q * (.92 + r() * .16)]);
  const path = () => { x.beginPath(); for (const [a, b, q] of bumps) { x.moveTo(a + q, b); x.arc(a, b, q, 0, 7); } x.rect(95, 165, 320, 50); };
  path(); x.lineWidth = 10; x.lineJoin = 'round'; x.strokeStyle = '#8fabd0'; x.stroke(); path(); x.fillStyle = '#fff'; x.fill();
  x.lineWidth = 3; x.globalAlpha = .5; for (let i = 0; i < 3; i++) { const a = 140 + i * 80; x.beginPath(); x.moveTo(a, 172 - r() * 20); x.quadraticCurveTo(a + 25, 182, a + 50, 168 - r() * 14); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export class Sky {
  constructor(scene, renderer) {
    this.scene = scene; this.papers = {}; this.time = 10; scene.fog = new THREE.Fog('#e6f1f8', 70, 330);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#fff' })); this.ground.receiveShadow = true; scene.add(this.ground);
    this.margin = new THREE.Mesh(new THREE.PlaneGeometry(.05, SIZE).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#ee8d97', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); this.margin.position.set(-12, .004, 0); scene.add(this.margin);
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: 'uniform vec3 a; uniform vec3 b; varying vec3 d; void main(){ float h = normalize(d).y; gl_FragColor = vec4(mix(b, a, smoothstep(.0,.55,h)),1.); \n#include <colorspace_fragment>\n }' })); this.dome.renderOrder = -10; scene.add(this.dome);
    const sp = []; for (let i = 0; i < 500; i++) { const a = Math.random() * 6.28, h = Math.random() * .95 + .05, r = Math.sqrt(1 - h * h); sp.push(Math.cos(a) * r * 400, h * 400, Math.sin(a) * r * 400); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#fff', size: 2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false })); this.stars.renderOrder = -9; scene.add(this.stars);
    this.clouds = new THREE.Group(); const tx = [1, 2, 3].map(doodle); for (let i = 0; i < 14; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx[i % 3], fog: false, transparent: true, depthWrite: false })); const k = 46 + (i * 37 % 40), a = i / 14 * 6.283; m.scale.set(k, k / 2, 1); m.position.set(Math.cos(a) * (190 + i % 4 * 28), 62 + (i * 53 % 60), Math.sin(a) * (190 + i % 4 * 28)); m.renderOrder = -8; this.clouds.add(m); } scene.add(this.clouds);
    this.sun = new THREE.DirectionalLight('#fff', 2); this.sun.castShadow = true; const s = this.sun.shadow; s.mapSize.set(2048, 2048); s.camera.left = s.camera.bottom = -38; s.camera.right = s.camera.top = 38; s.camera.near = 1; s.camera.far = 200; s.bias = -.0006; s.normalBias = .04; scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight('#fff', '#d6d9e2', 1.4); scene.add(this.hemi);
    // 近くのあかりだけを本物の光にする（数を固定して重くならないようにする）
    this.lamps = Array.from({ length: 6 }, () => { const l = new THREE.PointLight('#fff', 0, 14, 1.6); scene.add(l); return l; }); this.lampT = 0;
    this.setPaper('ruled');
  }
  setPaper(k) { this.kind = k; this.ground.material.map = this.papers[k] ??= paper(k); this.ground.material.needsUpdate = true; this.margin.visible = k === 'ruled'; }
  update(dt, pos, voxels, objects) {
    const h = this.time, i = KEYS.findIndex(k => k[0] > h), B = KEYS[i < 0 ? KEYS.length - 1 : i], A = KEYS[(i < 0 ? KEYS.length : i) - 1], q = Math.min(1, (h - A[0]) / (B[0] - A[0])), lerp = (a, b) => a + (b - a) * q, C = n => new THREE.Color(A[n]).lerp(new THREE.Color(B[n]), q);
    this.dome.material.uniforms.a.value.copy(C(1)); const hz = C(2); this.dome.material.uniforms.b.value.copy(hz); this.scene.fog.color.copy(hz); this.sun.color.copy(C(3)); this.sun.intensity = lerp(A[4], B[4]); this.hemi.intensity = lerp(A[5], B[5]); this.hemi.color.copy(hz).lerp(new THREE.Color('#fff'), .6);
    const night = Math.max(0, Math.min(1, h < 12 ? (6 - h) / 1.4 : (h - 18) / 1.4)); this.stars.material.opacity = night; this.stars.visible = night > 0;
    for (const c of this.clouds.children) { c.material.opacity = 1 - night * .8; c.material.color.setScalar(1 - night * .6); } this.clouds.rotation.y += dt * .004;
    const day = h > 5.3 && h < 18.7, a = day ? (h - 5) / 14 * Math.PI : 1.1, d = new THREE.Vector3(Math.cos(a), Math.max(.28, Math.sin(a)), .45).normalize();
    // かげがちらつかないように、光の位置は少しずつ飛ばして動かす
    const sx = Math.round(pos.x / 4) * 4, sy = Math.round(pos.y / 4) * 4, sz = Math.round(pos.z / 4) * 4; this.sun.target.position.set(sx, sy, sz); this.sun.position.set(sx, sy, sz).addScaledVector(d, 90);
    this.ground.position.set(Math.round(pos.x / TILE) * TILE, 0, Math.round(pos.z / TILE) * TILE); this.margin.position.z = this.ground.position.z; for (const o of [this.dome, this.stars, this.clouds]) o.position.set(pos.x, o === this.dome ? 0 : pos.y * .5, pos.z);
    if ((this.lampT -= dt) < 0) {
      this.lampT = .3; const L = []; const near = (x, y, z, c) => { const e = (x - pos.x) ** 2 + (y - pos.y) ** 2 + (z - pos.z) ** 2; if (e < 2500) L.push([e, x, y, z, c]); };
      for (const l of voxels.lights.values()) near(l.x, l.y, l.z, l.c); for (const r of objects.map.values()) if (r.lightY !== undefined) near(r.o.p[0], r.o.p[1] + r.lightY * r.o.s[1], r.o.p[2], r.o.color);
      L.sort((a, b) => a[0] - b[0]); this.lamps.forEach((l, n) => { const e = L[n]; if (e) { l.position.set(e[1], e[2], e[3]); l.color.set(e[4]).lerp(new THREE.Color('#ffe9c4'), .5); l.intensity = 3 + night * 9; } else l.intensity = 0; });
    }
  }
}

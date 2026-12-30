/** 動く仕掛けの見た目: 荷箱・はね橋・枯れ木・振り子の丸太・取っ手・鐘と綱・野営地の灯。位置は物理(sim)から写すだけ。 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BELL, BRIDGE, CRATE, SWINGS, TREE, Y } from '../level.js';
import { blob, bx, cyl, facet, hash, paint, sign } from './mountain.js';

const C = (h) => new THREE.Color(h), grain = (c, k = 0.3) => (p, q) => q.set(c).multiplyScalar(1 - k / 2 + k * hash(Math.round(p.x * 6), Math.round(p.y * 3), Math.round(p.z * 6))), box = (w, h, d, x, y, z, c) => paint(bx(w, h, d).toNonIndexed().translate(x, y, z), grain(c));
const lambert = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
const solid = (parts) => { const m = new THREE.Mesh(mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g))), lambert); m.castShadow = m.receiveShadow = true; return m; };
/** 二点を結ぶ綱。 */
class Rope {
  constructor(parent, color, r = 0.035) { this.m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 6), new THREE.MeshLambertMaterial({ color })); this.m.castShadow = true; parent.add(this.m); this.a = new THREE.Vector3(); this.b = new THREE.Vector3(); }
  set(a, b) { this.a.set(...a); this.b.set(...b); this.m.position.copy(this.a).add(this.b).multiplyScalar(0.5); const d = this.b.sub(this.a), l = d.length(); this.m.scale.set(1, l, 1); this.m.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, d.divideScalar(l || 1)); }
}
const glow = () => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff6d8ff'); r.addColorStop(0.25, '#ffd27a99'); r.addColorStop(1, '#ff9a3c00'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };

export class Gadgets {
  constructor(scene, lamps, sim) {
    this.sim = sim; const g = (this.group = new THREE.Group()); scene.add(g); this.swingT = 0;
    // 荷箱: 板と、赤い帯
    const [x, y, z] = CRATE.h, e = [box(x * 1.9, y * 1.9, z * 1.9, 0, 0, 0, 0xc98d4e)];
    for (const a of [-1, 1]) for (const b of [-1, 1]) e.push(box(0.17, y * 2, 0.17, a * (x - 0.085), 0, b * (z - 0.085), 0x8a5632), box(x * 2, 0.16, 0.16, 0, a * (y - 0.08), b * (z - 0.08), 0x9a6238), box(0.16, 0.16, z * 2, a * (x - 0.08), b * (y - 0.08), 0, 0x9a6238));
    for (const a of [-1, 1]) e.push(box(0.14, y * 2.03, 0.05, a * 0.36, 0, z, 0xd8483a), box(0.14, y * 2.03, 0.05, a * 0.36, 0, -z, 0xd8483a), box(0.14, 0.05, z * 2.03, a * 0.36, y, 0, 0xd8483a));
    this.crate = solid(e); g.add(this.crate);
    // はね橋
    const [w, , l] = BRIDGE.h, n = 15, pl = []; for (let i = 0; i < n; i++) pl.push(box(w * 2 - 0.1 * hash(i, 1, 1), 0.12, (l * 2) / n - 0.05, 0.05 * (hash(i, 2, 2) - 0.5), 0.05, -l + ((i + 0.5) * l * 2) / n, i % 3 ? 0xb07a48 : 0x9a6a40)); for (const s of [-1, 1]) pl.push(box(0.16, 0.2, l * 2, s * (w - 0.12), -0.04, 0, 0x74493a), box(0.12, 0.16, 0.3, s * (w - 0.05), 0.16, l - 0.3, 0xd8483a));
    this.bridge = solid(pl); g.add(this.bridge); this.chains = [-1, 1].map((s) => [s, new Rope(g, 0xe8c58a, 0.04)]);
    // 枯れ木
    const h = TREE.h[1], t = [paint(facet(new THREE.CylinderGeometry(0.27, 0.42, h * 2, 9, 7)), (p, q) => q.set(0x8d7568).lerp(C(0x5d4a50), 0.5 + 0.5 * Math.sin(p.y * 2.3 + Math.atan2(p.x, p.z) * 3))), paint(facet(blob(0.62, 2, 0.4)).scale(1, 0.45, 1).translate(0, -h + 0.1, 0), 0x5d4a50)];
    for (const [yy, a, len, up] of [[1.4, 0.4, 1.5, 0.7], [2.3, 2.6, 1.3, 0.9], [2.9, 4.4, 1.2, 0.6], [3.6, 1.4, 0.9, 1]]) t.push(paint(facet(cyl(0.03, 0.12, len, 5).rotateZ(-(Math.PI / 2 - up)).rotateY(a).translate(0, yy, 0)), 0x7d6660)); for (let i = 0; i < 3; i++) t.push(paint(new THREE.TorusGeometry(0.385 - i * 0.004, 0.045, 5, 14).rotateX(Math.PI / 2).translate(0, -h + 0.85 + i * 0.3, 0), 0xd8483a));
    this.tree = solid(t); g.add(this.tree);
    // 振り子
    this.swings = SWINGS.map((s) => { const m = solid([paint(facet(new THREE.CylinderGeometry(s.r, s.r * 0.95, 1.5, 12, 3).rotateX(Math.PI / 2)), (p, q) => q.set(Math.abs(p.z) > 0.74 ? (Math.hypot(p.x, p.y) < s.r * 0.6 ? 0xffe0a8 : 0xd9a765) : 0x8a5a44)), paint(new THREE.TorusGeometry(s.r + 0.02, 0.05, 5, 18).translate(0, 0, 0.34), 0xf0b93a), paint(new THREE.TorusGeometry(s.r + 0.02, 0.05, 5, 18).translate(0, 0, -0.34), 0xf0b93a)]); g.add(m); return { m, ropes: [new Rope(g, 0xe8c58a, 0.05), new Rope(g, 0xe8c58a, 0.05)] }; });
    // 取っ手: 太い綱の輪と、つりさげる綱
    this.pulls = ['h0', 'h1'].map((id) => { const m = solid([paint(new THREE.TorusGeometry(0.17, 0.05, 7, 16), 0xf0b93a), paint(cyl(0.05, 0.05, 0.3, 7).translate(0, 0.17, 0), 0xd8483a)]); g.add(m); return { id, m, rope: new Rope(g, 0xe8c58a), y: 0 }; });
    // 鐘
    const pts = [[0, 1.35], [0.22, 1.33], [0.5, 1.2], [0.66, 0.95], [0.74, 0.5], [0.84, 0.15], [1.02, -0.05], [1.05, -0.12], [0.95, -0.14], [0.8, 0]].map(([a, b]) => new THREE.Vector2(a, b)); this.bell = new THREE.Group(); const metal = new THREE.MeshPhongMaterial({ color: 0xe0a043, specular: 0xffe9b8, shininess: 60, emissive: 0x3a2008, side: THREE.DoubleSide }); const bm = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), metal); bm.castShadow = true; bm.position.y = -1.35;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.045, 6, 28).rotateX(Math.PI / 2), metal), clap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), metal); band.position.y = -0.92; clap.position.y = -1.45; this.bell.add(bm, band, clap); this.bell.position.set(BELL.at[0], BELL.at[1] + 1.7, BELL.at[2]); g.add(this.bell);
    this.lines = BELL.ropes.map(([a, b], i) => { const c = [0xd8483a, 0x3f8f8a, 0xf0b93a, 0x4c6fae][i], m = solid([paint(cyl(0.075, 0.075, 1.05, 8), 0xfff1da), paint(blob(0.13, i).translate(0, -0.05, 0), c), paint(cyl(0.02, 0.13, 0.3, 8).translate(0, -0.36, 0), c)]); g.add(m); return { a, b, m, rope: new Rope(g, 0xe8c58a), y: 0 }; }); this.shake = 0; this.ring = 0; this.ringV = 0;
    // 灯
    const tex = glow(); this.lamps = lamps.map((p) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8).scale(1, 1.2, 1), new THREE.MeshBasicMaterial({ color: 0x54506a })), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, fog: false })); m.position.set(...p.at); s.position.copy(m.position); s.scale.setScalar(2.6); g.add(m, s); return { i: p.i, m, s, on: 0 }; });
    // 荷箱の置き場所の目印
    const spot = document.createElement('canvas'); spot.width = 192; spot.height = 156; { const c = spot.getContext('2d'); c.strokeStyle = '#fff4e0'; c.lineWidth = 9; c.setLineDash([22, 14]); c.strokeRect(8, 8, 176, 140); c.setLineDash([]); c.lineCap = c.lineJoin = 'round'; c.lineWidth = 11; for (const y of [62, 98]) { c.beginPath(); c.moveTo(70, y + 14); c.lineTo(96, y - 10); c.lineTo(122, y + 14); c.stroke(); } }
    const st = new THREE.CanvasTexture(spot); st.colorSpace = THREE.SRGBColorSpace; this.spot = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 1.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); this.spot.position.set(CRATE.goal[0], Y.crate + 0.06, CRATE.goal[2]); g.add(this.spot);
    // 絵の看板
    const man = (c, px, py, col, arms = 0) => { c.fillStyle = col; c.beginPath(); c.ellipse(px, py, 17, 24, 0, 0, 7); c.fill(); c.strokeStyle = col; c.lineWidth = 9; c.beginPath(); c.moveTo(px - 8, py + 20); c.lineTo(px - 9, py + 36); c.moveTo(px + 8, py + 20); c.lineTo(px + 9, py + 36); if (arms) { c.moveTo(px + 6, py - 4); c.lineTo(px + 34 * Math.cos(arms), py - 4 - 34 * Math.sin(arms)); } c.stroke(); c.fillStyle = '#ffd9b0'; c.beginPath(); c.ellipse(px + 5, py - 9, 8, 7, 0, 0, 7); c.fill(); }, arrow = (c, a, b, d, e2) => { c.strokeStyle = '#c8402f'; c.lineWidth = 10; const t2 = Math.atan2(e2 - b, d - a); c.beginPath(); c.moveTo(a, b); c.lineTo(d, e2); c.moveTo(d - 18 * Math.cos(t2 - 0.6), e2 - 18 * Math.sin(t2 - 0.6)); c.lineTo(d, e2); c.lineTo(d - 18 * Math.cos(t2 + 0.6), e2 - 18 * Math.sin(t2 + 0.6)); c.stroke(); };
    const board = (pos, ry, draw) => { const q = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.12, 0.08), [0, 1, 2, 3, 5].reduce((a, i) => { a[i] = new THREE.MeshLambertMaterial({ color: 0x8a5a34 }); return a; }, [])); m.material[4] = new THREE.MeshLambertMaterial({ map: sign(draw) }); m.position.y = 1.35; m.castShadow = true; q.add(m, solid([box(0.12, 1.4, 0.1, -0.5, 0.45, -0.08, 0x74493a), box(0.12, 1.4, 0.1, 0.5, 0.45, -0.08, 0x74493a)])); q.position.set(...pos); q.rotation.y = ry; g.add(q); };
    board([-2.6, Y.step, -8.2], 0.25, (c) => { c.fillStyle = '#6b5a78'; c.fillRect(150, 70, 94, 110); man(c, 118, 120, '#3f74b5', 0.9); arrow(c, 172, 58, 215, 24); });
    board([5.6, Y.crate, -13.2], -0.5, (c) => { c.fillStyle = '#c98d4e'; c.fillRect(130, 92, 72, 72); c.strokeStyle = '#7a4a2a'; c.lineWidth = 6; c.strokeRect(130, 92, 72, 72); man(c, 46, 126, '#d8483a', 0.05); man(c, 92, 126, '#3f74b5', 0.05); arrow(c, 140, 50, 216, 50); });
    board([1.7, Y.bridge, -33.7], -0.15, (c) => { man(c, 54, 126, '#d8483a', 0.75); c.strokeStyle = '#d9a94e'; c.lineWidth = 8; c.beginPath(); c.moveTo(82, 30); c.lineTo(82, 96); c.stroke(); c.strokeStyle = '#8a5a34'; c.lineWidth = 12; c.beginPath(); c.moveTo(124, 162); c.lineTo(236, 162); c.stroke(); man(c, 178, 118, '#3f74b5'); arrow(c, 206, 60, 206, 104); });
    board([5.1, Y.far, -51.6], -0.6, (c) => { c.fillStyle = '#9fdbe8'; c.fillRect(172, 40, 72, 146); man(c, 112, 134, '#d8483a', 1.4); man(c, 128, 70, '#3f74b5', 0.8); arrow(c, 56, 120, 56, 44); });
    board([17.4, Y.tree, -45.3], -Math.PI / 2 + 0.35, (c) => { c.strokeStyle = '#7d6660'; c.lineWidth = 18; c.beginPath(); c.moveTo(130, 170); c.lineTo(196, 40); c.stroke(); man(c, 54, 128, '#d8483a', 0.1); man(c, 96, 128, '#3f74b5', 0.1); arrow(c, 214, 60, 232, 124); });
    board([27.8, Y.wall, -73.6], 0.3, (c) => { c.fillStyle = '#6b5a78'; c.fillRect(160, 10, 90, 172); man(c, 132, 110, '#3f74b5', 0.9); arrow(c, 60, 128, 60, 44); c.fillStyle = '#c8402f'; for (const [a, b] of [[180, 60], [206, 100], [180, 140]]) { c.beginPath(); c.arc(a, b, 9, 0, 7); c.fill(); } });
  }
  /** 鐘が鳴った。 */
  strike() { this.ringV = 5.2; }
  update(dt, goal, clock) {
    const s = this.sim, t = s.things[0].box; this.crate.position.set(...t.c); this.crate.quaternion.set(...t.q); const need = s.things[0]; this.spot.visible = !need.set; if (this.spot.visible) this.spot.material.opacity = 0.6 + Math.sin(clock * 3) * 0.25; if (need.count && !need.enough && !need.set) this.crate.position.x += Math.sin(clock * 38) * 0.012; // 人数が足りないと、びくともせず少しゆれる
    this.bridge.position.set(...s.bridge.c); this.bridge.quaternion.set(...s.bridge.q); for (const [k, r] of this.chains) { const p = new THREE.Vector3(k * 0.95, 0.1, BRIDGE.h[2] * 0.82).applyQuaternion(this.bridge.quaternion).add(this.bridge.position); r.set([k * 1.35, Y.far + 2.5, -41.35], [p.x, p.y, p.z]); }
    this.tree.position.set(...s.tree.c); this.tree.quaternion.set(...s.tree.q); if (goal.pushing && !goal.has('t')) this.tree.rotateZ(Math.sin(clock * 21) * 0.006);
    s.swings.forEach((w, i) => { const q = this.swings[i]; q.m.position.set(...w.c); q.m.rotation.z = w.a; [-0.5, 0.5].forEach((z, k) => q.ropes[k].set([w.s.pivot[0], w.s.pivot[1], w.s.pivot[2] + z * 0.7], [w.c[0] - Math.sin(w.a) * 0.5, w.c[1] + Math.cos(w.a) * 0.5, w.c[2] + z])); });
    for (const p of this.pulls) { const h = s.handle(p.id), on = goal.crew.some((c) => c.hold === h.job); p.y += ((on ? -0.16 : 0) - p.y) * Math.min(1, dt * 7); p.m.position.set(h.a[0], h.a[1] + 0.2 + p.y, h.a[2]); p.rope.set([h.a[0], h.a[1] + 1.0, h.a[2]], [h.a[0], h.a[1] + 0.6 + p.y, h.a[2]]); }
    this.shake += ((goal.ringing ?? 0) / Math.max(1, goal.crew.length) - this.shake) * Math.min(1, dt * 4); this.ringV += (-this.ring * 26 - this.ringV * 0.42) * dt; this.ring += this.ringV * dt; this.bell.rotation.x = this.ring * 0.42 + Math.sin(clock * 9) * 0.03 * this.shake; this.bell.rotation.z = Math.cos(clock * 7) * 0.02 * this.shake;
    this.lines.forEach((l, i) => { const h = s.handle(`h${3 + i}`), on = l.held; l.y += ((on ? -0.2 : 0) - l.y) * Math.min(1, dt * 6); const sway = Math.sin(clock * 1.3 + i) * 0.03; l.m.position.set(h.a[0] + sway, h.a[1] + l.y, h.a[2]); l.rope.set([BELL.at[0] + l.a * 0.32, BELL.at[1] + 0.55, BELL.at[2] + l.b * 0.32], [h.a[0] + sway, h.b[1] + 0.05 + l.y, h.a[2]]); });
    for (const l of this.lamps) { const on = goal.lit >= l.i ? 1 : 0; l.on += (on - l.on) * Math.min(1, dt * 3); l.m.material.color.setHex(0x54506a).lerp(C(0xffd68a), l.on); l.s.material.opacity = l.on * (0.75 + 0.12 * Math.sin(clock * 7 + l.i * 2)); }
  }
}

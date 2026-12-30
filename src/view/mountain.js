/** 山の見た目。箱でできた足場を、削れた岩・苔・雪・氷に見えるように形を作り、動かないものは一つにまとめて描く。 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BELL, BOXES, CAMPS, HANDLES, SWINGS, Y } from '../level.js';

/** いつも同じ並びの乱数。 */
export function dice(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }, C = (h) => new THREE.Color(h), clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
export const paint = (g, color) => { const n = g.attributes.position.count, a = new Float32Array(n * 3), c = new THREE.Color(), p = new THREE.Vector3(); for (let i = 0; i < n; i++) { p.fromBufferAttribute(g.attributes.position, i); if (typeof color === 'function') color(p, c, i); else c.set(color); c.toArray(a, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
const facet = (g) => { const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); return n; };
const put = (g, x, y, z, ry = 0, s = 1) => g.scale(s, s, s).rotateY(ry).translate(x, y, z);

/** 雲海の霧。低い所ほど空の色にとける。 */
THREE.ShaderChunk.fog_pars_vertex = THREE.ShaderChunk.fog_pars_vertex.replace('#ifdef USE_FOG', '#ifdef USE_FOG\n\tvarying float vHigh;');
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n\tvFogDepth = - mvPosition.z;\n\tvHigh = ( inverse( viewMatrix ) * mvPosition ).y;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = THREE.ShaderChunk.fog_pars_fragment.replace('#ifdef USE_FOG', '#ifdef USE_FOG\n\tvarying float vHigh;');
THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace('gl_FragColor.rgb = mix', 'fogFactor = max( fogFactor, 1.0 - smoothstep( -12.0, 0.5, vHigh ) );\n\tgl_FragColor.rgb = mix');

const ROCK = { moss: [0x8f7890, 0x68587a, 0xa58a94], rock: [0x93789c, 0x68587f, 0xb0929f], peak: [0x8a7f9c, 0x5f5a7c, 0xa99cb0], ridge: [0x7a6480, 0x574a6e, 0x937a8a], slate: [0x53699a, 0x42557f, 0x6d86b4], ice: [0x9fdbe8, 0x6fb9d4, 0xc9f1f4], snow: [0xfff4e6, 0xe9dbe6, 0xffffff] };
/** 岩の側面。小さく分けて内側へけずる(手がめりこんで見えないように、外へは出さない)。深い所だけ外へ広げる。 */
function stone(b) {
  const [hx, hy, hz] = b.h, w = hx * 2, h = hy * 2, d = hz * 2, step = b.kind === 'ice' || b.kind === 'slate' ? 1.5 : 1.05, n = (v) => Math.max(1, Math.round(v / step)), g = new THREE.BoxGeometry(w, h, d, n(w), n(h), n(d)), p = g.attributes.position, tone = ROCK[b.kind] ?? ROCK.rock, polish = b.kind === 'slate' ? 0.35 : b.kind === 'ice' ? 0.8 : 1;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const sx = Math.abs(x) > hx - 1e-3 ? Math.sign(x) : 0, sz = Math.abs(z) > hz - 1e-3 ? Math.sign(z) : 0, gx = x + b.c[0], gy = y + b.c[1], gz = z + b.c[2], a = hash(gx.toFixed(2) * 1, gy.toFixed(2) * 1, gz.toFixed(2) * 1), deep = clamp((hy - y - 5.2) / 7, 0, 1), top = y > hy - 1e-3;
    if (b.q[3] === 1) { x -= sx * (0.17 * a * polish + (top ? 0.05 : 0) - deep * (0.5 + a) * 1.5); z -= sz * (0.17 * hash(gz, gx, gy) * polish + (top ? 0.05 : 0) - deep * (0.5 + a) * 1.5); if (!top) y += (hash(gy, gz, gx) - 0.5) * step * 0.5; else y -= 0.03; }
    p.setXYZ(i, x, y, z);
  }
  const f = facet(g), q = f.attributes.position, m = new THREE.Vector3(), faceC = [];
  for (let i = 0; i < q.count; i += 3) { m.set(0, 0, 0); for (let k = 0; k < 3; k++) m.add(new THREE.Vector3().fromBufferAttribute(q, i + k)); m.divideScalar(3).add(new THREE.Vector3(...b.c)); const band = 0.5 + 0.5 * Math.sin(m.y * 1.7 + Math.sin(m.x * 0.35 + m.z * 0.3) * 1.6), r = hash(m.x, m.y, m.z); faceC.push(C(tone[0]).lerp(C(tone[1]), clamp(band * 0.75 + (r - 0.5) * 0.35, 0, 1)).lerp(C(tone[2]), r > 0.82 ? 0.55 : 0).multiplyScalar(1 - 0.28 * smooth(hy - (m.y - b.c[1]), 0, 0.5) * (1 - smooth(hy - (m.y - b.c[1]), 0.5, 1.6)))); }
  paint(f, (_, c, i) => c.copy(faceC[Math.floor(i / 3)])); if (b.q[3] !== 1) f.applyQuaternion(new THREE.Quaternion(...b.q)); f.translate(...b.c); return f;
}
/** 上にかぶさる苔や雪。ふちが少しはみ出して垂れる。 */
function cover(b) {
  const snow = b.kind === 'ice' || b.kind === 'snow' || b.kind === 'peak', tone = snow ? [0xfff6ea, 0xf2dfe2, 0xffffff] : b.kind === 'slate' ? [0xb79a4a, 0x8d8748, 0xd1b05a] : b.kind === 'ridge' ? [0xcf9a45, 0xa9803f, 0xe7bd6a] : [0xd39c3a, 0xa98a3d, 0xe8b955], [hx, hy, hz] = b.h, thick = snow ? 0.3 : 0.17, nx = Math.max(2, Math.round(hx / 0.35)), nz = Math.max(2, Math.round(hz / 0.35)), pos = [], idx = [], id = new Map();
  const add = (x, y, z) => { const k = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`; if (!id.has(k)) { id.set(k, pos.length / 3); pos.push(x, y, z); } return id.get(k); }, wave = (x, z) => 0.028 * Math.sin((x + b.c[0]) * 1.3) * Math.sin((z + b.c[2]) * 1.1) + 0.02;
  const at = (i, j) => { const u = -1 + (2 * i) / nx, v = -1 + (2 * j) / nz, e = 0.055 + 0.05 * hash(i, j, hx); return [u * hx + Math.sign(u) * (Math.abs(u) > 0.999 ? e : 0), wave(u * hx, v * hz) - (Math.abs(u) > 0.999 || Math.abs(v) > 0.999 ? 0.03 : 0), v * hz + Math.sign(v) * (Math.abs(v) > 0.999 ? e : 0)]; };
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = add(...at(i, j)), c = add(...at(i + 1, j)), d = add(...at(i + 1, j + 1)), e = add(...at(i, j + 1)); idx.push(a, e, c, c, e, d); }
  const rim = []; for (let i = 0; i < nx; i++) rim.push(at(i, 0)); for (let j = 0; j < nz; j++) rim.push(at(nx, j)); for (let i = nx; i > 0; i--) rim.push(at(i, nz)); for (let j = nz; j > 0; j--) rim.push(at(0, j));
  const low = rim.map((p, i) => { const drip = thick * (0.45 + 0.9 * Math.abs(Math.sin(i * 0.9 + hx)) * (0.4 + hash(i, hx, hz))), k = 0.985; return [p[0] * k, p[1] - drip, p[2] * k]; }), belly = rim.map((p, i) => [p[0] + Math.sign(p[0]) * (Math.abs(p[0]) > hx - 0.01 ? 0.03 : 0), (p[1] * 0.45 + low[i][1] * 0.55), p[2] + Math.sign(p[2]) * (Math.abs(p[2]) > hz - 0.01 ? 0.03 : 0)]);
  for (let i = 0; i < rim.length; i++) { const j = (i + 1) % rim.length, A = add(...rim[i]), B = add(...rim[j]), D = add(...belly[i]), E = add(...belly[j]), F = add(...low[i]), G = add(...low[j]); idx.push(A, B, D, D, B, E, D, E, F, F, E, G); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.translate(0, hy, 0);
  paint(g, (p, c) => { const x = p.x + b.c[0], z = p.z + b.c[2], r = 0.5 + 0.5 * Math.sin(x * 0.9 + Math.sin(z * 0.7) * 2) * Math.cos(z * 0.8), k = hash(Math.round(x * 2), 1, Math.round(z * 2)); c.set(tone[0]).lerp(C(tone[1]), clamp(r * 0.8 + (k - 0.5) * 0.3, 0, 1)).lerp(C(tone[2]), k > 0.8 ? 0.5 : 0); });
  if (b.q[3] !== 1) g.applyQuaternion(new THREE.Quaternion(...b.q)); g.translate(...b.c); return g.toNonIndexed();
}
const cyl = (r0, r1, h, n = 8) => new THREE.CylinderGeometry(r0, r1, h, n).translate(0, h / 2, 0), bx = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const blob = (r, seed, k = 0.16) => { const g = new THREE.IcosahedronGeometry(r, 2), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = Math.sin(v.x * 4.1 / r + seed) * Math.sin(v.y * 3.7 / r + seed * 2) * Math.sin(v.z * 4.3 / r + seed * 3); v.multiplyScalar(1 + n * k); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; };
/** 秋の木。葉のかたまりを三つ四つ重ねる。 */
function tree(seed, hue) {
  const r = dice(seed), out = [paint(cyl(0.09, 0.17, 1.5, 7).toNonIndexed(), 0x6a4a4d)], tones = [[0xd8452a, 0xf07a3a], [0xee8b2f, 0xf9bf4c], [0xf0b93a, 0xffdf7a], [0xb93a3f, 0xe0603f]][hue];
  [[0, 1.95, 0, 0.92], [0.55, 1.6, 0.25, 0.62], [-0.5, 1.7, -0.3, 0.66], [0.05, 2.65, -0.05, 0.6]].forEach(([x, y, z, s], i) => { const g = blob(s * (0.9 + r() * 0.25), seed + i * 1.7); g.scale(1, 0.84, 1).translate(x + (r() - 0.5) * 0.2, y, z + (r() - 0.5) * 0.2); out.push(paint(g, (p, c) => c.set(tones[0]).lerp(C(tones[1]), smooth(p.y - y + p.x * 0.25, -s * 0.5, s * 0.75)))); });
  return mergeGeometries(out);
}
function pine(seed, snowy) { const r = dice(seed), out = [paint(cyl(0.09, 0.15, 0.8, 7).toNonIndexed(), 0x5b4350)]; for (let i = 0; i < 4; i++) { const s = 0.95 - i * 0.2, g = new THREE.ConeGeometry(s, 1.0, 9, 1).toNonIndexed(); g.rotateY(r() * 3).translate(0, 1.05 + i * 0.56, 0); g.computeVertexNormals(); out.push(paint(g, (p, c) => c.set(0x35606a).lerp(C(snowy ? 0xfff3ea : 0x7da06a), smooth(Math.hypot(p.x, p.z), s * 0.9, s * 0.2) * (snowy ? 0.95 : 0.5)))); } return mergeGeometries(out); }

/** 野営地の印: 小さな天幕と、灯をつるした柱。 */
function camp(x, y, z, ry, tone) {
  const tent = new THREE.BufferGeometry(), a = [-0.85, 0, 0.8], b = [0.85, 0, 0.8], c = [0, 1.05, 0.72], d = [-0.85, 0, -0.8], e = [0.85, 0, -0.8], f = [0, 1.05, -0.72]; tent.setAttribute('position', new THREE.Float32BufferAttribute([a, c, d, d, c, f, b, e, c, c, e, f, d, f, e, a, [-0.28, 0, 0.8], c, [0.28, 0, 0.8], b, c].flat(), 3)); tent.computeVertexNormals();
  const parts = [paint(tent, (p, q, i) => q.set(i % 6 < 3 ? tone : C(tone).lerp(C(0xffffff), 0.16))), paint(cyl(0.035, 0.05, 2.1, 6).toNonIndexed().translate(1.35, 0, 0.5), 0x74503f), paint(bx(0.55, 0.05, 0.05).toNonIndexed().translate(1.12, 2.02, 0.5), 0x74503f)];
  const g = mergeGeometries(parts); g.rotateY(ry).translate(x, y, z); const l = new THREE.Vector3(0.9, 1.72, 0.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry); return { g, lamp: [x + l.x, y + l.y, z + l.z] };
}
/** 絵の看板。言葉がなくても、やることが分かるように。 */
export function sign(draw) { const c = document.createElement('canvas'); c.width = 256; c.height = 192; const g = c.getContext('2d'); g.fillStyle = '#f6e3bd'; g.fillRect(0, 0, 256, 192); g.strokeStyle = '#8a5a34'; g.lineWidth = 12; g.strokeRect(6, 6, 244, 180); g.lineCap = g.lineJoin = 'round'; draw(g); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

/** 動かない山ぜんぶ。 @returns {{group:THREE.Group, lamps:object[], solo:THREE.Object3D}} */
export function buildMountain(shadow) {
  const group = new THREE.Group(), dull = [], shine = [], r = dice(7), solo = new THREE.Group(), veil = []; group.add(solo); // veil: 木とテント。カメラの前に入ると見えなくなるので、カメラだけがよける
  const lambert = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), gloss = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: 0xbfd6ea, flatShading: true });
  for (const b of BOXES) { if (b.solo) { const m = new THREE.Mesh(mergeGeometries([stone({ ...b, q: [0, 0, 0, 1] }), cover(b)]), lambert); m.receiveShadow = m.castShadow = true; solo.add(m); continue; } (b.slick ? shine : dull).push(stone(b)); dull.push(cover(b)); }
  // 振り子をつるす梁、はね橋の柱、鐘のやぐら
  const wood = (g, x, y, z, c = 0x8a5a3c) => dull.push(paint(g.toNonIndexed().translate(x, y, z), (p, q) => q.set(c).multiplyScalar(0.86 + 0.28 * hash(Math.round(p.x * 5), Math.round(p.y * 2), Math.round(p.z * 5)))));
  const beam = SWINGS[0].pivot[1]; wood(bx(0.34, 0.34, 15.4), 30, beam + 0.15, -60.1); for (const z of [-52.7, -67.5]) for (const s of [-1, 1]) { const g = cyl(0.13, 0.17, beam - Y.over + 6, 7).rotateZ(s * 0.13); wood(g, 30 + s * 2.0 + (s * 0.13 * 5), Y.over - 5, z); }
  for (const h of HANDLES) if (h.job === 'a' || h.job === 'b') { wood(bx(0.2, 1.75, 0.2), h.a[0] + 0.34, h.a[1] + 0.12, h.a[2]); wood(bx(0.2, 1.75, 0.2), h.a[0] - 0.34, h.a[1] + 0.12, h.a[2]); wood(bx(1.05, 0.16, 0.24), h.a[0], h.a[1] + 1.02, h.a[2], 0x74493a); dull.push(paint(put(blob(0.35, 3), h.a[0] + 0.4, h.a[1] - 0.72, h.a[2] - 0.1), 0x6b5a78), paint(put(blob(0.3, 5), h.a[0] - 0.45, h.a[1] - 0.72, h.a[2] + 0.1), 0x7d6a88)); }
  for (const s of [-1, 1]) wood(bx(0.24, 2.7, 0.24), s * 1.35, Y.far + 1.2, -41.35); wood(bx(3.1, 0.22, 0.26), 0, Y.far + 2.6, -41.35, 0x74493a);
  const [bx0, , bz] = BELL.at; for (const sx of [-1, 1]) for (const sz of [-1, 1]) wood(cyl(0.14, 0.2, 5.6, 8).rotateX(-sz * 0.09).rotateZ(sx * 0.09), bx0 + sx * 2.5, Y.top, bz + sz * 2.1); for (const sz of [-1, 1]) wood(bx(4.9, 0.24, 0.24), bx0, Y.top + 5.35, bz + sz * 1.6, 0x74493a); wood(bx(0.3, 0.3, 4.2), bx0, Y.top + 5.6, bz, 0x74493a);
  const roof = new THREE.ConeGeometry(4.2, 1.9, 4, 1).rotateY(Math.PI / 4).toNonIndexed(); roof.computeVertexNormals(); dull.push(paint(roof.translate(bx0, Y.top + 6.65, bz), (p, q) => q.set(p.y > Y.top + 6.6 ? 0xfff3e6 : 0xb8473a)));
  // 草木と石。歩く道(中央)はあけておく
  const spots = []; for (const b of BOXES) { if (b.solo || b.kind === 'ridge') continue; const n = Math.round(b.h[0] * b.h[2] * 0.34); for (let i = 0; i < n * 3 && spots.length < 400; i++) { const u = r() * 2 - 1, v = r() * 2 - 1, x = b.c[0] + u * (b.h[0] - 0.7), z = b.c[2] + v * (b.h[2] - 0.7), y = b.c[1] + b.h[1]; if (clear(x, z)) spots.push({ x, y, z, b, edge: Math.max(Math.abs(u), Math.abs(v)) }); } }
  let trees = 0; for (const s of spots) { const k = r(), snowy = s.b.kind === 'ice' || s.b.kind === 'peak'; if (s.edge > 0.66 && k < 0.2 && trees < 26) { trees++; const g = snowy || k < 0.06 ? pine(trees * 3, snowy) : tree(trees * 5, Math.floor(r() * 4)), turned = r() * 6, size = 0.8 + r() * 0.65; dull.push(put(g, s.x, s.y - 0.05, s.z, turned, size)); g.computeBoundingSphere(); g.computeBoundingBox(); const bb = g.boundingBox; veil.push({ c: [s.x, bb.max.y - (bb.max.x - bb.min.x) * 0.5, s.z], r: (bb.max.x - bb.min.x) * 0.5 }); if (snowy) veil.push({ c: [s.x, s.y + 1.1 * size, s.z], r: 0.95 * size }); } else if (k < 0.32) dull.push(paint(put(facet(new THREE.DodecahedronGeometry(0.16 + r() * 0.3, 0)), s.x, s.y + 0.05, s.z, r() * 6), snowy ? 0xb9c6d8 : 0x7d6a88)); else if (!snowy) for (let i = 0; i < 4; i++) { const a = r() * 6, l = 0.18 + r() * 0.26, t = new THREE.ConeGeometry(0.035, l, 3).toNonIndexed().rotateX((r() - 0.5) * 0.8).rotateZ((r() - 0.5) * 0.8).translate(s.x + Math.cos(a) * 0.13, s.y + l * 0.45, s.z + Math.sin(a) * 0.13); dull.push(paint(t, i % 2 ? 0xe9c25c : 0xb99b3e)); } }
  // まわりの岩の柱(行けない所のにぎやかし)
  for (const [x, y, z, w, h] of [[-15, 1, -8, 4, 12], [15, 0, -16, 5, 14], [-14, 5, -30, 5, 16], [14, 3, -33, 4, 16], [-13, 7, -52, 5, 18], [3, 10, -66, 6, 20], [15, 8, -66, 5, 18], [43, 8, -50, 5, 18], [44, 13, -70, 6, 22], [17, 15, -82, 4, 22], [45, 17, -88, 5, 24], [30, 9, -36, 6, 18]]) { const kind = y > 9 ? 'peak' : 'rock', b = { c: [x, y - h / 2, z], h: [w / 2, h / 2, w / 2], q: [0, 0, 0, 1], kind }; dull.push(stone(b), cover(b)); for (let i = 0; i < 2; i++) dull.push(put(kind === 'peak' ? pine(x + i, true) : tree(Math.abs(x * 3) + i, (i + Math.abs(x)) % 4), x + (r() - 0.5) * w * 0.55, y - 0.05, z + (r() - 0.5) * w * 0.55, r() * 6, 1 + r() * 0.5)); }
  const lamps = CAMPS.map((c, i) => { const [ox, oz, ry] = [[4.6, -0.6, -0.7], [-4.7, 0.4, 0.8], [5.2, 0.6, -0.8], [-3.6, -4.6, 0.5], [0.6, 4.4, 2.6], [2.6, -2.2, -0.9], [-4.4, 0.4, 0.8], [-5.4, 0.2, 0.9]][i], q = camp(c.at[0] + ox, c.at[1], c.at[2] + oz, ry, [0x3f8f8a, 0xe0862f, 0x4c6fae, 0xb84a48, 0xe3b13f, 0x4d8f62, 0x8a5bb0, 0xe0862f][i]); dull.push(q.g); veil.push({ c: [c.at[0] + ox, c.at[1] + 0.6, c.at[2] + oz], r: 1.35 }); return { at: q.lamp, i }; });
  const add = (list, mat) => { const m = new THREE.Mesh(mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g))), mat); m.receiveShadow = true; m.castShadow = shadow; group.add(m); list.forEach((g) => g.dispose()); return m; }; add(dull, lambert); add(shine, gloss);
  return { group, lamps, solo, veil };
}
/** 道の上・仕掛けのまわりには物を置かない。 */
function clear(x, z) {
  if (z > -9 && Math.abs(x) < 4.2) return false; if (z <= -9 && z > -23 && x > -4.4) return false; if (z <= -23 && z > -36 && Math.abs(x) < 5) return false; if (x < 6 && z <= -36) return Math.abs(x) > 4.4 && z < -50.5 || (x < -4.6 && z < -45);
  if (x < 21) return Math.abs(z + 48) > 3.4; if (x < 34.5 && z > -54) return x > 32.4 && z > -46; if (z > -75.5) return Math.abs(x - 30) > 4.3; return Math.abs(x - 30) > 4.6 || z < -88;
}
export { bx, cyl, blob, put, facet, hash };

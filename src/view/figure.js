/**
 * 登山隊員の姿。ふくらんだ防寒着・毛糸のぼんぼん・大きな手袋・背中の荷物。モデルのファイルは使わず、ここで形を作る。
 * 体・腕・足は、たくさんの短い骨に巻きつけた一枚の皮で、骨の位置を毎コマ計算して曲げる(腕は弓なりに、体は遅れてしなる)。
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from '../config.js';

const SPINE = [-0.52, -0.24, 0.04, 0.32, 0.62], ARM = 7, LEG = 4, A0 = 5, A1 = A0 + ARM, L0 = A1 + ARM, L1 = L0 + LEG, EYE = L1 + LEG, MOUTH = EYE + 1, BALL = EYE + 2, FLAG = EYE + 3, FOOT0 = EYE + 4, FOOT1 = EYE + 5, HAND0 = EYE + 6, HAND1 = EYE + 7, COUNT = EYE + 8;
const V = (x, y, z) => new THREE.Vector3(x, y, z), smooth = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp;
const PROFILE = [[-0.6, 0], [-0.585, 0.15], [-0.55, 0.25], [-0.48, 0.315], [-0.34, 0.352], [-0.1, 0.355], [0.08, 0.335], [0.2, 0.305], [0.34, 0.318], [0.46, 0.295], [0.56, 0.225], [0.63, 0.13], [0.665, 0]];
const radius = (y) => { let i = 0; while (i < PROFILE.length - 2 && PROFILE[i + 1][0] < y) i++; const [a, b] = [PROFILE[i], PROFILE[i + 1]], k = clamp((y - a[0]) / (b[0] - a[0]), 0, 1); return a[1] + (b[1] - a[1]) * (k * k * (3 - 2 * k) * 0.35 + k * 0.65); };

/** 形に、色と「どの骨に何割ついて動くか」を付ける。 */
function dress(geo, color, weight) {
  const g = geo, n = g.attributes.position.count, col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), p = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(g.attributes.position, i); if (typeof color === 'function') color(p, c); else c.set(color); c.toArray(col, i * 3);
    const w = typeof weight === 'number' ? [weight, 1] : weight(p); for (let k = 0; k < w.length / 2; k++) { si[i * 4 + k] = w[k * 2]; sw[i * 4 + k] = w[k * 2 + 1]; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.deleteAttribute('uv'); return g;
}
const spineWeight = (p) => { let i = 0; while (i < SPINE.length - 2 && p.y > SPINE[i + 1]) i++; const k = smooth(p.y, SPINE[i], SPINE[i + 1]); return [i, 1 - k, i + 1, k]; };
const chain = (first, n) => (p) => { const t = clamp(p.y, 0, 1) * (n - 1), i = Math.min(n - 2, Math.floor(t)), k = t - i; return [first + i, 1 - k, first + i + 1, k]; };
/** 輪を積み上げた形。r(t, a) が半径。 */
function lathe(rows, cols, y, r, squash = 1) {
  const pos = [], idx = []; for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) { const t = i / rows, a = (j / cols) * Math.PI * 2, h = y(t), q = r(h, a); pos.push(Math.sin(a) * q, h, Math.cos(a) * q * squash); }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * (cols + 1) + j, b = a + cols + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal; for (let i = 0; i <= rows; i++) { const a = i * (cols + 1), b = a + cols, v = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); } // 継ぎ目を消す
  return g;
}
const ball = (x, y, z, sx, sy, sz, d = 10) => new THREE.SphereGeometry(1, d, Math.max(6, d - 3)).scale(sx, sy, sz).translate(x, y, z);

/** 隊員ひとりの形。color は防寒着の色。 */
function build(color) {
  const coat = new THREE.Color(color), dark = coat.clone().multiplyScalar(0.52), light = coat.clone().lerp(new THREE.Color(0xffffff), 0.22), skin = new THREE.Color(0xffcfa4), cream = 0xfff1da, ink = 0x2a2433, trouser = 0x39415f, pack = new THREE.Color(0x2f5d62), parts = [];
  const face = (p) => { const a = Math.atan2(p.x, p.z); return (a / 0.74) ** 2 + ((p.y - 0.37) / 0.155) ** 2; }; // 1 より小さい所が顔
  const puff = (y) => Math.abs(Math.sin(((y + 0.5) / 0.165) * Math.PI));
  parts.push(dress(lathe(44, 30, (t) => -0.6 + 1.265 * t, (y, a) => { let r = radius(y); if (y < 0.17 && y > -0.52) r += 0.026 * puff(y) - 0.012; const f = ((a > Math.PI ? a - Math.PI * 2 : a) / 0.74) ** 2 + ((y - 0.37) / 0.155) ** 2; return f < 1 ? r - 0.03 * (1 - f * f) : r; }, 0.96),
    (p, c) => { if (face(p) < 1) return c.copy(skin); c.copy(coat); if (p.y < 0.17) c.lerp(dark, (1 - smooth(puff(p.y), 0, 0.5)) * 0.75).lerp(light, smooth(puff(p.y), 0.75, 1) * 0.5); if (p.y < -0.5) c.lerp(dark, 0.5); if (p.y > 0.17 && p.y < 0.22) c.lerp(dark, 0.4); return c; }, spineWeight));
  for (let i = 0; i < 20; i++) { const u = (i / 20) * Math.PI * 2, a = Math.cos(u) * 0.8, y = 0.37 + Math.sin(u) * 0.172, r = radius(y) + 0.008; parts.push(dress(ball(Math.sin(a) * r, y, Math.cos(a) * r * 0.96, 0.042 + (i % 3) * 0.004, 0.042, 0.04, 7), i % 2 ? cream : 0xf3dcbb, spineWeight)); } // 帽子のふちの毛
  const front = (x, y, out = 0) => { const r = radius(y) - 0.022 + out; return [x, y, Math.sqrt(Math.max(0, r * r - x * x)) * 0.96]; };
  for (const s of [-1, 1]) {
    parts.push(dress(ball(...front(s * 0.088, 0.395), 0.026, 0.038, 0.018, 9), ink, EYE), dress(ball(...front(s * 0.079, 0.411, 0.014), 0.009, 0.011, 0.007, 6), 0xffffff, EYE), dress(ball(...front(s * 0.155, 0.335, -0.004), 0.036, 0.024, 0.012, 8), 0xff9a86, 3));
  }
  parts.push(dress(ball(...front(0, 0.355, 0.008), 0.022, 0.019, 0.018, 8), 0xf07a5c, 3), dress(ball(...front(0, 0.3, 0.0), 0.03, 0.022, 0.014, 9), 0x6d2f35, MOUTH));
  parts.push(dress(ball(0, 0, 0, 0.088, 0.085, 0.088, 9), cream, BALL)); // ぼんぼん
  for (let i = 0; i < 14; i++) { const a = i * 2.4, y = 1 - (i / 13) * 2, r = Math.sqrt(1 - y * y); parts.push(dress(ball(Math.cos(a) * r * 0.062, y * 0.062, Math.sin(a) * r * 0.062, 0.038, 0.038, 0.038, 5), i % 2 ? 0xf6e2c4 : cream, BALL)); }
  // 背中の荷物・巻いた敷物・旗ざお・腰の輪
  const box = new THREE.BoxGeometry(0.4, 0.46, 0.24, 5, 5, 3), bp = box.attributes.position; for (let i = 0; i < bp.count; i++) { const v = V(bp.getX(i) / 0.2, bp.getY(i) / 0.23, bp.getZ(i) / 0.12), l = Math.pow(Math.abs(v.x) ** 5 + Math.abs(v.y) ** 5 + Math.abs(v.z) ** 5, 1 / 5) || 1; bp.setXYZ(i, (v.x / l) * 0.2, (v.y / l) * 0.23, (v.z / l) * 0.13); } box.computeVertexNormals(); box.translate(0, -0.1, -0.42);
  parts.push(dress(box, (p, c) => { c.copy(pack); if (Math.abs(Math.abs(p.x) - 0.11) < 0.03) c.set(0xc98a3c); return c; }, spineWeight));
  parts.push(dress(new THREE.CylinderGeometry(0.085, 0.085, 0.46, 14).rotateZ(Math.PI / 2).translate(0, 0.19, -0.44), (p, c) => c.set(Math.abs(p.x) > 0.2 ? 0xb9553c : Math.abs(p.x) > 0.13 && Math.abs(p.x) < 0.16 ? ink : 0xe9b98a), spineWeight));
  parts.push(dress(new THREE.TorusGeometry(0.36, 0.024, 6, 26).rotateX(Math.PI / 2).scale(1, 1, 0.97).translate(0, -0.2, 0), 0xf5a742, spineWeight), dress(new THREE.TorusGeometry(0.05, 0.013, 6, 12).translate(0.12, -0.24, 0.36), 0xd9dde4, spineWeight));
  parts.push(dress(new THREE.CylinderGeometry(0.011, 0.011, 0.62, 6).translate(0.15, 0.31, 0), 0xe8d3ad, FLAG)); const pen = new THREE.BufferGeometry(); pen.setAttribute('position', new THREE.Float32BufferAttribute([0.15, 0.61, 0, 0.15, 0.4, 0, 0.15, 0.5, -0.34, 0.15, 0.61, 0, 0.15, 0.5, -0.34, 0.15, 0.4, 0], 3)); pen.computeVertexNormals(); pen.setIndex([0, 1, 2, 3, 4, 5]); parts.push(dress(pen, light, FLAG));
  // 腕と手袋。腕は長さ 1 の筒として作り、骨のほうで曲げてのばす
  for (const [first, hand, s] of [[A0, HAND0, 1], [A1, HAND1, -1]]) {
    parts.push(dress(lathe(30, 12, (t) => t, (y) => 0.098 - 0.02 * y + 0.011 * Math.abs(Math.sin(y * 6 * Math.PI)) + (y > 0.97 ? -0.02 : 0)), (p, c) => c.copy(coat).lerp(dark, (1 - smooth(Math.abs(Math.sin(p.y * 6 * Math.PI)), 0, 0.5)) * 0.7), chain(first, ARM)));
    parts.push(dress(new THREE.TorusGeometry(0.075, 0.034, 7, 14).rotateX(Math.PI / 2).translate(0, -0.02, 0), cream, hand), dress(ball(0, 0.1, 0, 0.108, 0.13, 0.082, 12), 0xf08a3c, hand), dress(ball(-s * 0.098, 0.06, 0.02, 0.043, 0.072, 0.043, 8), 0xf08a3c, hand));
  }
  for (const [first, foot] of [[L0, FOOT0], [L1, FOOT1]]) {
    parts.push(dress(lathe(10, 10, (t) => t, () => 0.092), trouser, chain(first, LEG)));
    parts.push(dress(ball(0, 0.03, 0.045, 0.105, 0.085, 0.165, 12), 0x8a4a32, foot), dress(ball(0, -0.022, 0.05, 0.115, 0.036, 0.178, 12), ink, foot), dress(new THREE.TorusGeometry(0.083, 0.03, 6, 14).rotateX(Math.PI / 2).translate(0, 0.095, 0), cream, foot));
  }
  const g = mergeGeometries(parts);
  parts.forEach((q) => q.dispose()); return g;
}

const cache = new Map(), geometry = (color) => { if (!cache.has(color)) cache.set(color, build(color)); return cache.get(color); };
const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
const t0 = V(), t1 = V(), t2 = V(), t3 = V(), t4 = V(), t5 = V(), mq = new THREE.Quaternion(), mq2 = new THREE.Quaternion(), UP = V(0, 1, 0), one = V(1, 1, 1);

export class Figure {
  /** @param {THREE.Object3D} scene @param {number} color */
  constructor(scene, color) {
    this.scene = scene; this.bones = Array.from({ length: COUNT }, () => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; });
    const at = [...SPINE.map((y) => y), ...Array.from({ length: ARM * 2 }, (_, i) => (i % ARM) / (ARM - 1)), ...Array.from({ length: LEG * 2 }, (_, i) => (i % LEG) / (LEG - 1)), 0.395, 0.3, 0, 0, 0, 0, 0, 0], inv = at.map((y) => new THREE.Matrix4().makeTranslation(0, -y, 0));
    this.mesh = new THREE.SkinnedMesh(geometry(color), mat); this.mesh.bindMode = THREE.DetachedBindMode; this.mesh.bind(new THREE.Skeleton(this.bones, inv), new THREE.Matrix4()); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = false; this.color = color; scene.add(this.mesh);
    this.tip = V(); this.tipV = V(); this.ballP = V(); this.ballV = V(); this.flagP = V(); this.flagV = V(); this.last = V(); this.vel = V(); this.squash = 1; this.squashV = 0; this.blink = 2; this.eye = 1; this.mouth = 0.4;
    this.hands = [0, 1].map(() => ({ p: V(), v: V(), out: 0 })); this.feet = [0, 1].map(() => ({ p: V(), from: V(), to: V(), t: 1, yaw: 0 })); this.fresh = true;
  }
  paint(color) { if (color === this.color) return; this.color = color; this.mesh.geometry = geometry(color); }
  dispose() { this.scene.remove(this.mesh); this.mesh.skeleton.dispose(); }
  set(i, p, q, sx = 1, sy = 1, sz = sx) { t5.set(sx, sy, sz); this.bones[i].matrixWorld.compose(p, q, t5); }
  /** 弓なりの曲線に沿って骨を並べる。 */
  bend(first, n, a, b, c, d) {
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), u = 1 - t; t0.set(0, 0, 0).addScaledVector(a, u * u * u).addScaledVector(b, 3 * u * u * t).addScaledVector(c, 3 * u * t * t).addScaledVector(d, t * t * t);
      t1.set(0, 0, 0).addScaledVector(t2.copy(b).sub(a), u * u).addScaledVector(t2.copy(c).sub(b), 2 * u * t).addScaledVector(t2.copy(d).sub(c), t * t); if (t1.lengthSq() < 1e-8) t1.copy(UP); mq2.setFromUnitVectors(UP, t1.normalize()); this.set(first + i, t0, mq2);
    }
    return mq2;
  }
  /**
   * s: { p, q, hands: [{ on, p }], ground, groundY, limp, strain, yaw, hit } すべて世界の値。
   */
  update(s, dt) {
    dt = Math.min(dt, 0.05); const P = t3.set(...s.p), Q = mq.set(...s.q), cfg = CONFIG.body, ideal = V(0, 0.66, 0).applyQuaternion(Q).add(P);
    if (this.fresh || this.last.distanceTo(P) > 2.5) { this.fresh = false; this.tip.copy(ideal); this.tipV.set(0, 0, 0); this.ballP.copy(ideal); this.flagP.copy(ideal); this.last.copy(P); this.hands.forEach((h, i) => { h.p.set(i ? -0.42 : 0.42, -0.3, 0.05).applyQuaternion(Q).add(P); h.v.set(0, 0, 0); }); this.feet.forEach((f, i) => { f.p.set(i ? -0.14 : 0.14, -cfg.stand, 0).applyQuaternion(Q).add(P); f.t = 1; }); }
    if (dt > 0) this.vel.lerp(t0.copy(P).sub(this.last).divideScalar(dt), Math.min(1, dt * 14)); this.last.copy(P); const vel = this.vel;
    const spring = (p, v, to, k, c) => { v.addScaledVector(t0.copy(to).sub(p), k * dt).multiplyScalar(Math.exp(-c * dt)); p.addScaledVector(v, dt); };
    spring(this.tip, this.tipV, ideal, 190, 7.5); const lag = V().copy(this.tip).sub(ideal).clampLength(0, 0.34); this.tip.copy(ideal).add(lag);
    if (s.hit) this.squashV -= s.hit; this.squashV += ((1 - this.squash) * 260 - this.squashV * 13) * dt; this.squash = clamp(this.squash + this.squashV * dt, 0.62, 1.3); const sy = this.squash, sr = 1 / Math.sqrt(sy);
    // 背骨: 上へ行くほど遅れてしなる
    const up = V(0, 1, 0).applyQuaternion(Q), at = (h, out) => { const k = clamp((h + 0.52) / 1.18, 0, 1.1); return out.copy(up).multiplyScalar(h * sy - (1 - sy) * 0.3).add(P).addScaledVector(lag, k * k); }, spineQ = (h, out) => { const k = clamp((h + 0.52) / 1.18, 0, 1.1); t1.copy(up).addScaledVector(lag, (2 * k) / 1.18).normalize(); return out.setFromUnitVectors(up, t1).multiply(Q); };
    for (let i = 0; i < SPINE.length; i++) this.set(i, at(SPINE[i], t4), spineQ(SPINE[i], mq2), sr, sy, sr);
    // 顔: まばたき・ふんばり・びっくり
    this.blink -= dt; if (this.blink < -0.12) this.blink = 1.6 + Math.random() * 3; const fall = !s.ground && vel.y < -5, wantEye = s.limp ? 0.16 : this.blink < 0 ? 0.08 : s.strain ? 0.3 : fall ? 1.35 : 1, wantMouth = fall || s.limp ? 2.1 : s.strain ? 0.55 : 0.75; this.eye += (wantEye - this.eye) * Math.min(1, dt * 22); this.mouth += (wantMouth - this.mouth) * Math.min(1, dt * 14);
    this.set(EYE, at(0.395, t4), spineQ(0.395, mq2), sr, this.eye, sr); this.set(MOUTH, at(0.3, t4), mq2, sr, this.mouth, sr);
    // ぼんぼんと旗
    const top = at(0.725, V()); spring(this.ballP, this.ballV, top, 320, 7); t4.copy(this.ballP).sub(top).clampLength(0, 0.12).add(top); this.set(BALL, t4, spineQ(0.6, mq2));
    const pole = V(0, -0.05, -0.5).applyQuaternion(spineQ(0, mq2)).add(at(0, V())), poleTop = V(0, 0.65, -0.62).applyQuaternion(mq2).add(at(0, V())); spring(this.flagP, this.flagV, poleTop, 120, 4); t1.copy(this.flagP).sub(pole).normalize(); const fq = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0).applyQuaternion(mq2), t1).multiply(mq2); this.set(FLAG, pole, fq);
    // 腕
    const side = V(1, 0, 0).applyQuaternion(Q), fwd = V(0, 0, 1).applyQuaternion(Q), mid = at(cfg.shoulder[1], V());
    for (let i = 0; i < 2; i++) {
      const h = this.hands[i], k = i ? -1 : 1, S = V().copy(mid).addScaledVector(side, k * 0.27), target = s.hands[i];
      if (target.on) { t1.set(...target.p).sub(h.p); const d = t1.length(); h.p.addScaledVector(t1, Math.min(1, dt * (target.grip ? 26 : 16) + (d > 1.5 ? 0.2 : 0))); h.v.set(0, 0, 0); h.out = Math.min(1, h.out + dt * 8); }
      else { // ぶらぶらする手
        h.out = Math.max(0, h.out - dt * 5); const rest = V().copy(S).addScaledVector(side, k * 0.17).addScaledVector(up, -0.52).addScaledVector(fwd, 0.06 + Math.sin((s.phase ?? 0) + (i ? Math.PI : 0)) * 0.24 * Math.min(1, (s.moving ?? 0) / 3)); if (s.limp || !s.ground) rest.y = S.y - 0.55;
        spring(h.p, h.v, rest, s.limp ? 30 : 95, s.limp ? 2 : 6); h.v.addScaledVector(vel, dt * 1.2); t1.copy(h.p).sub(S); if (t1.length() > 0.74) h.p.copy(S).add(t1.setLength(0.74)); t1.copy(h.p).sub(P); t1.addScaledVector(up, -t1.dot(up)); if (t1.length() < 0.42) h.p.addScaledVector(t1.setLength(0.42 - t1.length() || 0.01), 1);
      }
      const H = h.p, d = V().copy(H).sub(S), l = d.length(), slack = Math.max(0, 0.95 - l), out = V().copy(side).multiplyScalar(k * (0.12 + slack * 0.35)).addScaledVector(up, -slack * 0.45), wob = Math.sin(performance.now() / 90 + i * 2) * 0.02 * Math.min(1, vel.length() / 4);
      const B = V().copy(S).addScaledVector(d, 0.3).add(out).addScaledVector(up, wob), C = V().copy(S).addScaledVector(d, 0.72).addScaledVector(out, 0.75).addScaledVector(up, -wob); const e = this.bend(i ? A1 : A0, ARM, S, B, C, H); this.set(i ? HAND1 : HAND0, H, e);
    }
    // 足: 地面に置いた足は動かさず、離れすぎたら一歩ふみ出す
    const flatF = V(Math.sin(s.yaw), 0, Math.cos(s.yaw)), hipBase = at(-0.44, V());
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i], k = i ? -1 : 1, hip = V().copy(hipBase).addScaledVector(side, k * 0.135), stand = s.ground && !s.limp;
      if (stand) {
        const home = V().copy(P).addScaledVector(V(Math.cos(s.yaw), 0, -Math.sin(s.yaw)), k * 0.15); home.y = s.groundY; const lead = V(vel.x, 0, vel.z).multiplyScalar(0.13), other = this.feet[1 - i];
        if (f.air || t1.copy(f.p).sub(home).length() > 0.95) { f.air = false; f.p.copy(home); f.t = 1; } // 野営地へ戻されたときや、コマが飛んだときに、足だけ置き去りにしない
        if (f.t >= 1 && other.t >= 0.55 && t1.copy(f.p).sub(home).setY(0).length() > 0.17 + Math.min(0.22, vel.length() * 0.055)) { f.from.copy(f.p); f.t = 0; if (this.onStep) this.onStep(f.p); }
        if (f.t < 1) { f.to.copy(home).addScaledVector(lead, 1); f.t = Math.min(1, f.t + dt * (5 + vel.length() * 1.2)); f.p.lerpVectors(f.from, f.to, f.t); f.p.y = home.y + Math.sin(f.t * Math.PI) * 0.17; } else f.p.y += (home.y - f.p.y) * Math.min(1, dt * 20);
        f.yaw = s.yaw + k * 0.16;
      } else { f.air = true; const hang = V().copy(hip).addScaledVector(up, -0.36).addScaledVector(vel, -0.035).addScaledVector(flatF, Math.sin(performance.now() / 130 + i * 3) * 0.09); f.p.lerp(hang, Math.min(1, dt * 12)); t1.copy(f.p).sub(hip); if (t1.length() > 0.46) f.p.copy(hip).add(t1.setLength(0.46)); }
      const d = V().copy(f.p).sub(hip), slack = Math.max(0, 0.42 - d.length()), ankle = V().copy(f.p).addScaledVector(UP, 0.07), B = V().copy(hip).addScaledVector(d, 0.35).addScaledVector(flatF, slack * 0.5), C = V().copy(hip).addScaledVector(d, 0.75).addScaledVector(flatF, slack * 0.5); this.bend(i ? L1 : L0, LEG, hip, B, C, ankle);
      if (stand) mq2.setFromAxisAngle(UP, f.yaw); else mq2.copy(Q); this.set(i ? FOOT1 : FOOT0, t4.copy(f.p).addScaledVector(UP, 0.05), mq2);
    }
  }
}

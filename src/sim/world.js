/** 山ひとつぶんの物理。1 人の端末が、自分の体と「自分が受け持つ物」だけを計算し、ほかは知らせどおりに動かす。 */
import { Body, Box, ContactMaterial, Material, Sphere, Vec3, World } from 'cannon-es';
import { BOXES, BRIDGE, bridgePose, CRATE, HANDLES, SWINGS, swingPose, TREE, treePose } from '../level.js';
import { Climber, GROUP, holdPoint, limit, makeBody, shoulderOf, unflat } from './climber.js';
import { add, clamp, len, Space, sub, turn } from './space.js';

const flat = (yaw, v) => unflat(-yaw, v), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const arr = (v) => [v.x, v.y, v.z];

export class Sim {
  constructor(cfg) {
    this.cfg = cfg; this.time = 0; this.left = 0; this.space = new Space(); this.mates = new Map(); this.alone = true; this.open = 0; this.lean = 0;
    const w = this.world = new World({ gravity: new Vec3(0, -cfg.world.gravity, 0) }); w.solver.iterations = 12; w.defaultContactMaterial.friction = 0; w.defaultContactMaterial.restitution = 0;
    const ground = new Material('ground'), load = new Material('load'); this.grind = new ContactMaterial(ground, load, { friction: 0.35, restitution: 0 }); w.addContactMaterial(this.grind);
    const solid = (b, type = Body.STATIC) => { const body = new Body({ mass: 0, type, material: ground, collisionFilterGroup: GROUP.STATIC, collisionFilterMask: GROUP.ME | GROUP.THING }); body.addShape(new Box(new Vec3(...b.h))); body.position.set(...b.c); body.quaternion.set(...b.q); w.addBody(body); return body; };
    this.boxes = BOXES.map((d) => { const b = this.space.add({ ...d }); b.body = solid(b); return b; });
    this.bridge = this.space.add({ ...bridgePose(0), h: BRIDGE.h, kind: 'plank', move: true, v: [0, 0, 0] }); this.bridge.body = solid(this.bridge, Body.KINEMATIC);
    this.tree = this.space.add({ ...treePose(0), h: TREE.h, kind: 'tree', move: true, slick: true, v: [0, 0, 0] }); this.tree.body = solid(this.tree, Body.KINEMATIC);
    this.swings = SWINGS.map((s) => { const body = new Body({ mass: 0, type: Body.KINEMATIC, collisionFilterGroup: GROUP.STATIC, collisionFilterMask: GROUP.ME }); body.addShape(new Sphere(s.r)); w.addBody(body); return { s, body, a: 0, c: [0, 0, 0] }; });
    this.handles = HANDLES.map((h) => ({ ...h }));
    this.things = [CRATE].map((d) => {
      const body = new Body({ mass: 0, type: Body.KINEMATIC, material: load, linearDamping: 0.05, angularDamping: 0.3, collisionFilterGroup: GROUP.THING, collisionFilterMask: GROUP.STATIC | GROUP.ME }); body.addShape(new Box(new Vec3(...d.h))); body.position.set(...d.home); w.addBody(body);
      return { id: d.id, d, body, box: this.space.add({ c: [...d.home], h: d.h, q: [0, 0, 0, 1], kind: 'crate', thing: d.id, v: [0, 0, 0] }), mine: false, need: 1, enough: false, count: 0, still: 0, rels: new Map(), target: null };
    });
    this.me = new Climber(this, cfg); w.addBody(this.me.body); this.setAlone(true);
  }
  thing(id) { return this.things.find((t) => t.id === id); }
  handle(id) { return this.handles.find((h) => h.id === id); }
  /** 一人のときだけの足場。 */
  setAlone(on) { this.alone = on; for (const b of this.boxes) if (b.solo) { b.off = !on; b.body.collisionResponse = on; } }

  /** 仲間の今の姿を伝える。pose: { x,y,z,yaw,ux,uz,pitch,lift,grips } */
  setMate(id, pose) {
    let m = this.mates.get(id);
    if (!m) {
      const body = makeBody(this.cfg, { mass: 0, type: Body.KINEMATIC, collisionFilterGroup: GROUP.MATE, collisionFilterMask: GROUP.ME }); body.position.set(pose.x, pose.y, pose.z); this.world.addBody(body);
      this.mates.set(id, (m = { id, body, p: [pose.x, pose.y, pose.z], q: [0, 0, 0, 1], up: [0, 1, 0], v: [0, 0, 0] }));
    }
    m.pose = pose; m.q = poseQuat(pose); m.up = turn(m.q, [0, 1, 0]); m.holdsMe = pose.grips.some((g) => g?.type === 'm' && g.id === this.id);
  }
  dropMate(id) { const m = this.mates.get(id); if (m) { this.world.removeBody(m.body); this.mates.delete(id); } }
  /** 自分をつかんでいる仲間の手: [持っていたい位置, つかまれている点] の列。 */
  *holdsOnMe() {
    for (const m of this.mates.values()) for (let i = 0; i < 2; i++) {
      const g = m.pose.grips[i]; if (g?.type !== 'm' || g.id !== this.id) continue;
      const s = shoulderOf(this.cfg, m.p, m.q, i), P = add(this.me.p, turn(this.me.q, g.local)); if (len(sub(P, s)) > this.cfg.arm.stretch + 0.6) continue;
      yield [holdPoint(this.cfg, s, m.pose.yaw, m.pose.pitch, m.pose.lift), P];
    }
  }

  /** dt 秒進める。cmd は Climber.control を参照。clock: 共通の時計(秒)。 */
  step(dt, cmd, clock) {
    this.left = Math.min(this.left + dt, this.cfg.world.step * this.cfg.world.maxSteps); let first = true;
    while (this.left >= this.cfg.world.step - 1e-9) { this.left -= this.cfg.world.step; this.fixed(this.cfg.world.step, first ? cmd : { ...cmd, jump: false }, clock - this.left); first = false; }
    if (first && cmd.jump) this.later = true; // 1 刻みに満たないときの「跳ぶ」を取りこぼさない
  }
  fixed(dt, cmd, clock) {
    if (this.later) { cmd = { ...cmd, jump: true }; this.later = false; }
    this.time += dt; const place = (b, pose) => { const c = pose.c; b.v = [(c[0] - b.c[0]) / dt, (c[1] - b.c[1]) / dt, (c[2] - b.c[2]) / dt]; if (len(b.v) > 12) b.v = [0, 0, 0]; b.c = c; b.q = pose.q; b.body.position.set(...c); b.body.quaternion.set(...pose.q); b.body.aabbNeedsUpdate = true; };
    place(this.bridge, bridgePose(this.open)); const tp = treePose(this.lean); place(this.tree, tp);
    for (const h of this.handles) if (h.tree) { h.a = add(tp.foot, tp.axis, h.tree[0]); h.b = add(tp.foot, tp.axis, h.tree[1]); h.off = this.lean > 0.6; }
    for (const s of this.swings) { const n = swingPose(s.s, clock + dt), o = s.on ? s.c : n.c; s.on = true; s.a = n.a; s.v = [(n.c[0] - o[0]) / dt, (n.c[1] - o[1]) / dt, 0]; if (len(s.v) > 25) s.v = [0, 0, 0]; s.c = n.c; s.body.position.set(...o); s.body.velocity.set(...s.v); }
    for (const m of this.mates.values()) {
      const p = arr(m.body.position), t = [m.pose.x, m.pose.y, m.pose.z], d = sub(t, p), l = len(d); if (l > 3) m.body.position.set(...t);
      m.v = l > 3 ? [0, 0, 0] : limit([d[0] / dt, d[1] / dt, d[2] / dt], 14); m.body.velocity.set(...m.v); m.p = arr(m.body.position); m.body.quaternion.set(...m.q);
      m.body.collisionResponse = !(m.holdsMe || this.me.hands.some((h) => h.grip?.type === 'm' && h.grip.id === m.id));
    }
    this.me.control(dt, cmd); this.hazards(); for (const t of this.things) this.move(t, dt);
    this.world.step(dt);
    for (const t of this.things) { const p = arr(t.body.position), q = t.body.quaternion; t.box.v = t.mine ? arr(t.body.velocity) : [(p[0] - t.box.c[0]) / dt, (p[1] - t.box.c[1]) / dt, (p[2] - t.box.c[2]) / dt]; if (len(t.box.v) > 12) t.box.v = [0, 0, 0]; t.box.c = p; t.box.q = [q.x, q.y, q.z, q.w]; }
  }
  /** 振り子に当たると、ふっ飛んでぐにゃっとなる。 */
  hazards() {
    const me = this.me, up = me.up; for (const s of this.swings) {
      if ((s.cool = (s.cool ?? 0) - this.cfg.world.step) > 0) continue;
      for (let i = 0; i < 3; i++) { const c = add(me.p, up, this.cfg.body.y[i]), d = sub(c, s.c), l = len(d); if (l < s.s.r + this.cfg.body.r[i] + 0.05) { const v = me.body.velocity, side = Math.sign(s.v[0]) || 1; v.x += side * 5.2; v.y += 2.2; me.body.angularVelocity.z -= side * 5; me.flop(1.2, 'bonk'); s.cool = 0.8; break; } }
    }
  }

  /** 物を受け持つ/手放す。受け持つ人だけが本物の重さで計算する。 */
  own(t, on) {
    if (t.mine === on) return; t.mine = on; const b = t.body; t.still = 0; b.type = on ? Body.DYNAMIC : Body.KINEMATIC; b.mass = on ? this.cfg.thing.heavy : 0; b.updateMassProperties(); if (!on) { b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0); t.target = null; } b.wakeUp();
  }
  /** その物をつかんでいる手の一覧(自分と、知らせのあった仲間)。 */
  grips(t) {
    const out = []; for (const h of this.me.hands) if (h.grip?.type === 'c' && !h.grip.air && h.grip.id === t.id) out.push({ who: 'me', key: `me${h.side}`, s: this.me.shoulder(h.side), yaw: this.me.yaw, lift: this.me.lift, local: h.grip.local, mx: this.me.mx ?? 0, mz: this.me.mz ?? 0 });
    for (const m of this.mates.values()) m.pose.grips.forEach((g, i) => { if (g?.type === 'c' && g.id === t.id && !g.air) out.push({ who: m.id, key: `${m.id}${i}`, s: shoulderOf(this.cfg, m.p, m.q, i), yaw: m.pose.yaw, lift: m.pose.lift, local: g.local, mx: m.pose.mx, mz: m.pose.mz }); });
    return out;
  }
  /** 置き場所の近くまで来たか。位置だけで決めるので、全員の画面で同じ答えになる。 */
  docked(p, d) { return !!d.goal && p[2] < d.goal[2] + this.cfg.thing.dock && Math.abs(p[1] - d.goal[1]) < 0.8; }
  /** 置き場所へ、すべるようにはまる。間に人がいるうちは待つ。 */
  dock(t, dt) {
    const b = t.body, p = arr(b.position), g = t.d.goal, q = b.quaternion, near = Math.abs(p[0] - g[0]) < 1.7, dx = near ? g[0] - p[0] : 0, dz = g[2] - p[2], top = p[1] + t.d.h[1];
    const inside = [this.me.p, ...[...this.mates.values()].map((m) => m.p)].some((a) => a[2] < p[2] - 0.4 && a[2] > g[2] - 0.9 && Math.abs(a[0] - p[0]) < 1.25 && a[1] - this.cfg.body.stand < top - 0.25), k = inside ? 0 : 1;
    const f = turn([q.x, q.y, q.z, q.w], [0, 0, 1]), a = Math.atan2(f[0], f[2]), e = a - Math.round(a / Math.PI) * Math.PI; // どちら向きでも、まっすぐに直す
    b.velocity.x = clamp(dx * 5, -1.4, 1.4) * k; b.velocity.z = clamp(dz * 5, -1.4, 1.4) * k; b.angularVelocity.set(0, clamp(-e * 5, -1.5, 1.5) * k, 0); this.grind.friction = 0; t.still = Math.abs(dz) < 0.03 && Math.abs(dx) < 0.03 && Math.abs(e) < 0.03 ? t.still + dt : 0;
  }
  move(t, dt) {
    const c = this.cfg.thing, b = t.body, holds = this.grips(t), was = t.set; t.set = this.docked(arr(b.position), t.d); t.count = new Set(holds.map((h) => h.who)).size; t.enough = !t.set && t.count >= t.need;
    if (t.set && was === false) { const had = this.me.gripping('c'); this.me.release((g) => g.type === 'c' && g.id === t.id && !g.air); this.me.say('docked', { had }); }
    for (const k of t.rels.keys()) if (!holds.some((h) => h.key === k)) t.rels.delete(k);
    if (!t.mine) {
      const g = t.target; if (!g) { b.velocity.set(0, 0, 0); return; }
      const p = arr(b.position), d = [g.x - p[0], g.y - p[1], g.z - p[2]]; if (len(d) > 2.5) { b.position.set(g.x, g.y, g.z); b.velocity.set(0, 0, 0); } else b.velocity.set(...limit([d[0] / dt, d[1] / dt, d[2] / dt], 10)); b.quaternion.set(g.qx, g.qy, g.qz, g.qw); return;
    }
    if (t.set) { if (b.mass !== c.heavy) { b.mass = c.heavy; b.updateMassProperties(); } this.dock(t, dt); return; }
    const mass = t.enough ? c.light : c.heavy; if (b.mass !== mass) { b.mass = mass; b.updateMassProperties(); } this.grind.friction = t.enough ? 0.03 : 0.5;
    const q = [b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w], p = arr(b.position), v = b.velocity, w = b.angularVelocity;
    if (t.enough) {
      for (const h of holds) {
        const r = turn(q, h.local), A = add(p, r); let rel = t.rels.get(h.key); if (!rel || rel.for !== h.local.join()) { rel = { for: h.local.join(), v: unflat(h.yaw, sub(A, h.s)) }; t.rels.set(h.key, rel); }
        const T = add(h.s, flat(h.yaw, rel.v)), ahead = this.cfg.arm.push * (h.who === 'me' ? 1 : 1.6);
        T[0] += h.mx * ahead; T[2] += h.mz * ahead; if (h.lift) T[1] = h.s[1] + 0.62; // 進みたい向きへ押す。相手の姿は少し遅れて届くので、そのぶん強める
        const vA = add(arr(v), cross(arr(w), r)), want = limit([(T[0] - A[0]) * 8, (T[1] - A[1]) * 8, (T[2] - A[2]) * 8], 3);
        const lift = h.lift ? 1.05 : 0.55, j = limit([(want[0] - vA[0]) * mass * 0.35, (want[1] - vA[1]) * mass * (h.lift ? 0.35 : 0.08) + (mass * this.cfg.world.gravity * lift * dt) / holds.length, (want[2] - vA[2]) * mass * 0.35], this.cfg.arm.force * dt * 1.6);
        b.applyImpulse(new Vec3(...j), new Vec3(...r));
      }
      const up = turn(q, [0, 1, 0]), l = cross(up, [0, 1, 0]); w.x += (l[0] * 160 - w.x * 16) * dt; w.y -= w.y * 3 * dt; w.z += (l[2] * 160 - w.z * 16) * dt;
    } else { v.x *= Math.exp(-6 * dt); v.z *= Math.exp(-6 * dt); }
    t.still = v.length() + w.length() * 0.4 < c.quiet * 2 && !holds.length ? t.still + dt : 0;
    if (p[1] < t.d.floor) { b.position.set(...t.d.home); b.quaternion.set(0, 0, 0, 1); v.set(0, 0, 0); w.set(0, 0, 0); }
  }
}
/** 送られてきた向きと傾きから、体の四元数を作る。 */
export function poseQuat(p) {
  const uy = Math.sqrt(Math.max(0, 1 - p.ux * p.ux - p.uz * p.uz)) * (p.down ? -1 : 1), s = Math.hypot(p.ux, p.uz), a = Math.atan2(s, uy), t = s > 1e-5 ? [p.uz / s, 0, -p.ux / s] : [1, 0, 0], h = Math.sin(a / 2), A = [t[0] * h, 0, t[2] * h, Math.cos(a / 2)], y = [0, Math.sin(p.face / 2), 0, Math.cos(p.face / 2)];
  return [A[3] * y[0] + A[0] * y[3] + A[1] * y[2] - A[2] * y[1], A[3] * y[1] - A[0] * y[2] + A[1] * y[3] + A[2] * y[0], A[3] * y[2] + A[0] * y[1] - A[1] * y[0] + A[2] * y[3], A[3] * y[3] - A[0] * y[0] - A[1] * y[1] - A[2] * y[2]];
}
/** 体の四元数から、送るための向きと傾き。 */
export function quatPose(q) { const u = turn(q, [0, 1, 0]), h = Math.hypot(u[0], u[2]), a = Math.atan2(h, u[1]), t = h > 1e-5 ? [u[2] / h, 0, -u[0] / h] : [1, 0, 0], s = Math.sin(-a / 2), k = [t[0] * s, 0, t[2] * s, Math.cos(-a / 2)], f = turn(k, turn(q, [0, 0, 1])); return { ux: u[0], uz: u[2], down: u[1] < 0, face: Math.atan2(f[0], f[2]) }; }
export { clamp };

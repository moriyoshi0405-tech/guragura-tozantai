/**
 * 登山隊員の体。固い骨組みは持たず、「たてに並べた三つの球」を弱いばねで起こしておくので、動くたびに揺れる。
 * 足は下へのばした探り線の上に浮かせ、腕は「肩とつかんだ点を引き合う力」で表す。見た目の手足は view/figure.js が曲げて描く。
 */
import { Body, Sphere, Vec3 } from 'cannon-es';
import { add, aim, clamp, dot, len, raySphere, sub, turn, wrap } from './space.js';

export const GROUP = { STATIC: 1, THING: 2, ME: 4, MATE: 8 };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const flat = (yaw, v) => { const s = Math.sin(yaw), c = Math.cos(yaw); return [v[0] * c + v[2] * s, v[1], v[2] * c - v[0] * s]; }; // 向き yaw の体から見た位置 → 世界
export const unflat = (yaw, v) => flat(-yaw, v);
export const limit = (v, max) => { const l = len(v); return l > max ? [(v[0] / l) * max, (v[1] / l) * max, (v[2] / l) * max] : v; };
/** 三つの球を持つ体を作る。仲間の体(動かされる側)も同じ形。 */
export function makeBody(cfg, options) {
  const b = new Body(options); cfg.body.r.forEach((r, i) => b.addShape(new Sphere(r), new Vec3(0, cfg.body.y[i], 0)));
  return b;
}
/** 肩の位置。side: 0 左、1 右。 */
export const shoulderOf = (cfg, p, q, side) => add(p, turn(q, [side ? -cfg.body.shoulder[0] : cfg.body.shoulder[0], cfg.body.shoulder[1], 0]));
/** つかんだ物を持っていたい位置。自分の画面でも相手の画面でも同じ式を使う。 */
export function holdPoint(cfg, s, yaw, pitch, lift) { const a = cfg.arm; return add(s, aim(yaw, lift ? a.liftPitch : clamp(pitch, -1.2, 0.5)), lift ? a.liftLength : a.hold); }

export class Climber {
  constructor(sim, cfg) {
    this.sim = sim; this.cfg = cfg;
    this.body = makeBody(cfg, { mass: cfg.body.mass, linearDamping: 0.02, angularDamping: 0.05, collisionFilterGroup: GROUP.ME, collisionFilterMask: GROUP.STATIC | GROUP.THING | GROUP.MATE });
    this.hands = [0, 1].map((side) => ({ side, state: 'idle', t: 0, p: [0, 0, 0], grip: null, block: false, slipT: 0 }));
    this.events = []; this.yaw = 0; this.pitch = 0; this.limp = 0; this.stun = 0; this.air = 0; this.noGround = 0; this.jumpT = 0; this.lift = false; this.flex = false; this.held = 0; this.free = 0; this.phase = 0; this.climbing = 0; this.grounded = false; this.ground = null; this.falls = 0; this.moving = 0; this.strain = 0;
  }
  get p() { const b = this.body.position; return [b.x, b.y, b.z]; }
  get q() { const b = this.body.quaternion; return [b.x, b.y, b.z, b.w]; }
  get v() { const b = this.body.velocity; return [b.x, b.y, b.z]; }
  get up() { return turn(this.q, [0, 1, 0]); }
  shoulder(i) { return shoulderOf(this.cfg, this.p, this.q, i); }
  say(type, more) { this.events.push({ type, ...more }); if (this.events.length > 40) this.events.shift(); }
  gripping(...types) { return this.hands.some((h) => h.grip && types.includes(h.grip.type)); }

  /** ある場所へ置き直す。 */
  warp(at, yaw, drop = 0) {
    const b = this.body; this.release(); b.position.set(at[0], at[1] + this.cfg.body.stand + drop, at[2]); b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0); b.quaternion.setFromAxisAngle(new Vec3(0, 1, 0), yaw);
    this.yaw = yaw; this.limp = this.stun = this.held = 0; this.lift = false; this.fallV = 0; this.noGround = 0;
  }
  flop(t, why = 'limp') { if (this.limp <= 0) { this.falls++; this.say(why); } this.limp = Math.max(this.limp, t); this.release(); }
  release(kind) { for (const h of this.hands) if (h.grip && (!kind || kind(h.grip))) { h.grip = null; h.state = 'idle'; h.block = true; } if (!this.gripping('c', 'm')) this.lift = false; }

  /** つかんだ点の今の位置。もう無ければ null。 */
  anchor(g) {
    if (g.type === 's') return g.p;
    if (g.type === 'k' || g.type === 'c') return g.box.off ? null : add(g.box.c, turn(g.box.q, g.local));
    if (g.type === 'h') { const h = this.sim.handle(g.id); return h && add(h.a, sub(h.b, h.a), g.k); }
    const m = this.sim.mates.get(g.id); return m ? add(m.p, turn(m.q, g.local)) : null;
  }

  /** 手の届く所から、いちばん自然につかめる点を探す。 */
  probe(i) {
    const { arm, body } = this.cfg, sim = this.sim, s = this.shoulder(i), yaw = this.yaw, F = aim(yaw, 0), dir = aim(yaw, this.pitch), L = arm.length, p = this.p, feet = p[1] - body.stand, air = !this.grounded;
    // 下にいる仲間へは、腕がびよーんとのびる
    let below = null; if (!air) {
      let best = null; for (const m of sim.mates.values()) { const top = add(m.p, m.up, body.y[2]), d = sub(top, s), l = len(d); if (d[1] < -0.8 && l < arm.stretch && Math.hypot(d[0], d[2]) < 1.5 && dot(d, F) > -0.3 && (!best || l < best.l)) best = { l, m }; }
      if (best) below = { type: 'm', id: best.m.id, local: [0, body.y[2] + 0.1, 0], n: [0, 1, 0] }; if (below && this.pitch < -0.45) return below;
    }
    // 取っ手と綱
    for (const h of sim.handles) { const a = h.a, d = sub(h.b, a), k = clamp(dot(sub(add(s, F, 0.35), a), d) / dot(d, d), 0, 1), q = add(a, d, k), e = sub(q, s), l = len(e); if (l < L + (h.wide ?? 0.12) && dot(e, F) > -0.1) return { type: 'h', id: h.id, k, n: [-F[0], 0, -F[2]] }; }
    const direct = (d, reach = L + 0.1) => {
      const hit = sim.space.ray(s, d, reach); let mate = null, t = hit?.t ?? reach;
      for (const m of sim.mates.values()) for (let j = 0; j < 3; j++) { const u = raySphere(add(m.p, m.up, body.y[j]), body.r[j], s, d); if (u < t) { t = u; mate = m; } }
      if (mate) return { type: 'm', id: mate.id, local: air ? [0, body.y[2] + 0.2, 0] : [0, 0.05, 0], n: [-F[0], 0, -F[2]], air };
      return hit && this.take(hit, air, feet, F);
    };
    if (!air) {
      // 荷物が前にあれば、となりの仲間より先に荷物をつかむ
      for (const dy of [0, 0.35, -0.35]) for (const dp of [0, -0.3]) { const h = sim.space.ray(s, aim(yaw + dy, clamp(this.pitch + dp, -0.9, 0.3)), L + 0.1); if (h?.box.thing) return this.take(h, air, feet, F); }
      const c = direct(dir); if (c?.type === 'm') return c;
    }
    const ledge = this.ledge(s, F, L, feet, air); if (ledge) return ledge;
    for (const [dy, dp] of [[0, 0], [0, 0.35], [0, -0.3], [0.35, 0], [-0.35, 0], [0, 0.75], [0.6, 0.2], [-0.6, 0.2], [0, -0.7]]) { const c = direct(aim(yaw + dy, clamp(this.pitch + dp, -1.3, 1.35))); if (c && !c.slip) return c; if (c?.slip) this.slipping = true; }
    return below;
  }
  /** 当たった面をつかむ。つるつるの面と、足もとの床はつかめない。 */
  take(hit, air, feet, F) {
    if (hit.n[1] > 0.7 && !air && hit.p[1] < feet + 0.45) return null;
    if (hit.box.slick && hit.n[1] < 0.6) return { slip: true };
    const n = Math.hypot(hit.n[0], hit.n[2]) > 0.3 ? hit.n : [-F[0], 0, -F[2]];
    return this.hold(hit.box, hit.p, n, hit.n[1] > 0.6, air);
  }
  hold(box, p, n, ledge, air) {
    if (box.thing) return { type: 'c', id: box.thing, box, local: turn([-box.q[0], -box.q[1], -box.q[2], box.q[3]], sub(p, box.c)), n, ledge, air };
    if (box.move) return { type: 'k', box, local: turn([-box.q[0], -box.q[1], -box.q[2], box.q[3]], sub(p, box.c)), n, ledge };
    return { type: 's', p, n, ledge };
  }
  /** 段のふちを探す。少し前の、手がいちばん高く届く所から下を見る。 */
  ledge(s, F, L, feet, air) {
    for (const f of [0.28, 0.42, 0.56, 0.7, 0.85]) {
      const q = [s[0] + F[0] * f, s[1] + L * 0.98, s[2] + F[2] * f]; if (this.sim.space.inside(q)) return null; // 壁が手より高くまで続いている
      const h = this.sim.space.ray(q, [0, -1, 0], L * 1.6); if (!h || h.n[1] < 0.7) continue;
      if (h.p[1] < (air ? s[1] - 0.75 : feet + 0.62) || len(sub(h.p, s)) > L + 0.08) continue;
      if (h.box.thing && !air) continue;
      return this.hold(h.box, h.p, [-F[0], 0, -F[2]], true, air);
    }
    return null;
  }

  /** 手を動かす。 */
  reach(dt, cmd) {
    const { arm } = this.cfg, live = this.limp <= 0;
    for (const h of this.hands) {
      const s = this.shoulder(h.side), on = live && cmd.hands[h.side];
      if (!cmd.hands[h.side]) h.block = false;
      if (!on || h.block) { if (h.grip) this.say('letgo', { side: h.side }); h.state = 'idle'; h.grip = null; h.t = 0; continue; }
      if (h.grip) {
        const a = this.anchor(h.grip), far = h.grip.type === 'm' ? arm.stretch + 0.5 : h.grip.type === 's' || h.grip.type === 'k' ? 2.2 : arm.slip;
        if (!a || len(sub(a, s)) > far) { h.grip = null; h.state = 'idle'; h.block = true; this.say('slip', { side: h.side }); continue; }
        h.vel = h.at ? [(a[0] - h.at[0]) / dt, (a[1] - h.at[1]) / dt, (a[2] - h.at[2]) / dt] : [0, 0, 0]; h.at = a; h.p = a;
        // 体を引き上げて、ふちに手が届くようになったら、片手ずつ自分でかけ直す。両手を離さなくても登りきれる
        if (this.climbing > 0 && h.grip.type === 's' && !h.grip.ledge && s[1] > a[1] + 0.3 && (this.regrab = (this.regrab ?? 0) - dt) <= 0) { const F = aim(this.yaw, 0), l = this.ledge(s, F, arm.length, this.p[1] - this.cfg.body.stand, true); if (l && l.type === 's' && l.p[1] > a[1] + 0.05) { h.grip = l; h.at = null; h.p = l.p; this.regrab = 0.16; this.say('grip', { side: h.side, kind: 's' }); } }
        continue;
      }
      if (h.state !== 'reach') { h.state = 'reach'; h.t = 0; }
      h.t += dt; h.p = add(s, aim(this.yaw, this.pitch), arm.length * Math.min(1, h.t / 0.12)); this.slipping = false;
      const g = h.t > arm.wait ? this.probe(h.side) : null;
      if (g) { h.grip = g; h.state = 'grip'; h.at = null; h.p = this.anchor(g); this.say('grip', { side: h.side, kind: g.type }); if (g.type === 's' || g.type === 'k' || g.air) this.flex = this.shoulder(h.side)[1] > h.p[1] - 0.7; } else if (this.slipping && (h.slipT -= dt) <= 0) { h.slipT = 0.5; this.say('slick', { side: h.side }); }
    }
    if (!this.gripping('c', 'm')) this.lift = false;
  }
  /** 腕の長さより遠くへ行けないようにする(ひもでつながれた状態)。 */
  tether(a, av, s, L, cap = 900) {
    const d = sub(a, s), l = len(d); if (l <= L || l < 1e-6) return;
    const b = this.body, n = [d[0] / l, d[1] / l, d[2] / l], r = sub(s, this.p), w = b.angularVelocity, vs = add(this.v, cross([w.x, w.y, w.z], r)), vn = dot(sub(vs, av), n), need = Math.min(6, (l - L) * 9);
    if (vn >= need) return;
    const rn = cross(r, n), I = b.invInertiaWorld.vmult(new Vec3(...rn)), k = b.invMass + dot(cross([I.x, I.y, I.z], r), n), j = Math.min(cap, (need - vn) / k);
    b.applyImpulse(new Vec3(n[0] * j, n[1] * j, n[2] * j), new Vec3(r[0], r[1], r[2]));
  }

  /** 足もとを探る。箱の上でも、仲間の肩の上でも立てる。 */
  sense() {
    const { body } = this.cfg, p = this.p, reach = body.stand + 0.45; let best = null;
    for (const [x, z] of [[0, 0], [0.15, 0], [-0.15, 0], [0, 0.15], [0, -0.15]]) {
      const o = [p[0] + x, p[1], p[2] + z], h = this.sim.space.ray(o, [0, -1, 0], reach); if (h && h.n[1] > 0.45 && (!best || h.t < best.t)) best = { t: h.t, box: h.box, v: h.box.v ?? [0, 0, 0] };
      for (const m of this.sim.mates.values()) { if (this.hands.some((k) => k.grip?.type === 'm' && k.grip.id === m.id && !k.grip.air) || m.holdsMe) continue; const t = raySphere(add(m.p, m.up, body.y[2]), body.r[2], o, [0, -1, 0]); if (t < reach && t > 0.05 && (!best || t < best.t)) best = { t, mate: m, v: m.v }; }
    }
    return best;
  }

  /** 1 刻み進める。cmd: { x, z: 動く向き(世界), yaw, pitch: 手の向き, jump: 押した瞬間, hands: [左, 右] } */
  control(dt, cmd) {
    const c = this.cfg, m = c.move, g = c.world.gravity, b = this.body, v = b.velocity, w = b.angularVelocity;
    this.limp = Math.max(0, this.limp - dt); this.stun = Math.max(0, this.stun - dt); this.noGround = Math.max(0, this.noGround - dt); this.jumpT = cmd.jump ? m.buffer : Math.max(0, this.jumpT - dt); this.held = Math.max(0, this.held - dt); this.free = Math.max(0, this.free - dt);
    const live = this.limp <= 0; this.pitch = cmd.pitch; if (live) this.yaw = cmd.yaw;
    const was = this.grounded, gr = this.ground = this.sense(), fall = -(v.y - (gr?.v[1] ?? 0));
    this.grounded = live && !!gr && gr.t < c.body.stand + 0.12 && this.noGround <= 0 && fall > -3;
    if (gr && gr.t < c.body.stand + 0.12 && !this.touch && this.noGround <= 0) { this.touch = true; const hit = Math.max(fall, this.fallV ?? 0); if (hit > c.wobble.hard) this.flop(c.wobble.limp, 'splat'); else { if (hit > c.wobble.soft) this.stun = 0.5; if (hit > 2.5) this.say('land', { hit }); } } else if (!gr || gr.t > c.body.stand + 0.3) this.touch = false;
    this.fallV = Math.max(0, fall); this.air = this.grounded ? 0 : this.air + dt;
    this.reach(dt, cmd);

    // --- つかんでいる手
    const fixed = this.hands.filter((h) => h.grip && (h.grip.type === 's' || h.grip.type === 'k' || h.grip.air)), hung = this.hands.filter((h) => h.grip?.type === 'h'), pushing = this.hands.filter((h) => h.grip?.type === 'c' && !h.grip.air), mates = this.hands.filter((h) => h.grip?.type === 'm' && !h.grip.air);
    let mx = live ? cmd.x : 0, mz = live ? cmd.z : 0; const mag = Math.min(1, Math.hypot(mx, mz)); let applied = [0, 0, 0];
    this.climbing = 0; this.mx = mx; this.mz = mz;
    if (fixed.length) {
      const hi = Math.max(...fixed.map((h) => h.p[1])), lo = Math.min(...fixed.map((h) => h.p[1])), n = fixed.reduce((a, h) => add(a, h.grip.n), [0, 0, 0]), nl = Math.hypot(n[0], n[2]) || 1, nx = n[0] / nl, nz = n[2] / nl, along = -(mx * nx + mz * nz), sy = (this.shoulder(0)[1] + this.shoulder(1)[1]) / 2, ledge = fixed.some((h) => h.grip.ledge && h.p[1] > hi - 0.1);
      const want = along > 0.35 ? 1 : along < -0.35 ? -1 : 0, over = ledge && sy > hi + 0.42; this.climbing = want;
      if (over && gr && Math.abs(this.p[1] - gr.t - hi) < 0.4 && sy > hi + 0.6) { this.release((k) => k.type === 's' || k.type === 'k' || k.air); this.say('climbed'); this.flex = false; v.y = Math.min(v.y, 1.2); }
      else {
        if (want > 0) this.flex = true; if (want < 0 && sy < hi - c.arm.length * 0.86) this.flex = false;
        if (this.flex && !(this.grounded && want <= 0)) {
          const top = Math.min(lo + 1.02, hi + 1.02), two = fixed.length > 1, vy = want > 0 ? clamp((top - sy) * 8, 0, two ? c.arm.climb : c.arm.climbOne) : want < 0 ? -1.7 : 0, a = clamp((vy - v.y) * 13 + g, 0, two ? c.arm.pullTwo : c.arm.pullOne);
          v.y += a * dt; if (want > 0) this.noGround = Math.max(this.noGround, 0.03);
          const ax = fixed.reduce((s, h) => s + h.p[0], 0) / fixed.length, az = fixed.reduce((s, h) => s + h.p[2], 0) / fixed.length, off = over ? -0.5 : 0.36, px = this.p[0], pz = this.p[2], sx = two ? 0 : (px - (this.shoulder(fixed[0].side)[0])), sz = two ? 0 : (pz - this.shoulder(fixed[0].side)[2]);
          v.x += clamp((clamp((ax + nx * off + sx - px) * 7, -2.6, 2.6) - v.x) * 10, -16, 16) * dt; v.z += clamp((clamp((az + nz * off + sz - pz) * 7, -2.6, 2.6) - v.z) * 10, -16, 16) * dt;
        }
        for (const h of fixed) this.tether(h.p, h.vel ?? [0, 0, 0], this.shoulder(h.side), c.arm.length + 0.04);
      }
    }
    for (const h of hung) this.tether(h.p, h.vel ?? [0, 0, 0], this.shoulder(h.side), c.arm.length + 0.1);
    for (const h of pushing) this.tether(h.p, h.vel ?? [0, 0, 0], this.shoulder(h.side), c.arm.length + 0.12, 400);

    // --- 仲間に持ち上げられている
    if (!fixed.length && !(this.grounded && (pushing.length || hung.length)) && this.free <= 0) for (const [H, P] of this.sim.holdsOnMe()) {
      const vw = limit([(H[0] - P[0]) * 7, (H[1] - P[1]) * 7, (H[2] - P[2]) * 7], c.arm.mateSpeed), a = limit([(vw[0] - v.x) * 8, (vw[1] - v.y) * 8 + g, (vw[2] - v.z) * 8], c.arm.carry); v.x += a[0] * dt; v.y += a[1] * dt; v.z += a[2] * dt; this.held = 0.2;
    }

    // --- 跳ぶ / 持ち上げる
    if (this.jumpT > 0 && live) {
      if (this.grounded && (pushing.length || mates.length)) { this.lift = !this.lift; this.jumpT = 0; this.say(this.lift ? 'lift' : 'lower'); }
      else if (this.held > 0 && !this.grounded) { this.free = 1.1; this.held = 0; v.y = Math.max(v.y, 0) * 0.3 + m.jump * 0.92; this.jumpT = 0; this.noGround = 0.2; this.say('jump'); }
      else if (fixed.length && !this.grounded) { this.release(); v.y = Math.max(v.y, 3.4); this.jumpT = 0; this.noGround = 0.15; this.say('jump'); }
      else if ((this.grounded || (this.air < m.coyote && this.noGround <= 0)) && !hung.length) { v.y = (gr?.v[1] ?? 0) + m.jump; this.jumpT = 0; this.noGround = 0.2; this.grounded = false; this.say('jump'); }
    }

    // --- 足。下のものとの間を、やわらかいばねで保つ
    if (this.grounded && this.noGround <= 0) { const a = clamp(m.spring * (c.body.stand - gr.t) - m.damp * (v.y - gr.v[1]) + g, 0, 90); v.y += a * dt; }
    const heavy = pushing.length && !this.sim.thing(pushing[0].grip.id)?.enough; this.strain = heavy && mag > 0.3 ? 1 : 0;
    const speed = m.speed * (this.stun > 0 ? 0.45 : 1), top = heavy ? m.strain : pushing.length || mates.length ? m.grip : speed, gv = this.grounded ? gr.v : [0, 0, 0], tx = gv[0] + mx * top, tz = gv[2] + mz * top;
    if (this.grounded || (mag > 0.1 && !(fixed.length && this.flex))) { const max = this.grounded ? m.accel : fixed.length || hung.length ? m.hang : this.held > 0 ? 3 : m.air, a = limit([(tx - v.x) * 10, 0, (tz - v.z) * 10], max); applied = a; v.x += a[0] * dt; v.z += a[2] * dt; }
    if (!live && gr && gr.t < c.body.stand) { const k = Math.exp(-3.5 * dt); v.x *= k; v.z *= k; w.x *= k; w.y *= k; w.z *= k; }

    // --- ぐらぐら
    const up = this.up, hanging = !this.grounded && (fixed.length > 0 || hung.length > 0 || this.held > 0); this.moving = this.grounded ? Math.hypot(v.x - gv[0], v.z - gv[2]) : 0; this.phase += dt * (this.moving > 0.3 ? 4 + this.moving * 1.7 : 0);
    if (live) {
      const wob = c.wobble, roll = this.moving > 0.4 ? Math.sin(this.phase) * wob.sway : 0, right = [-Math.cos(this.yaw), 0, Math.sin(this.yaw)], want = [right[0] * roll + applied[0] * 0.004, 1, right[2] * roll + applied[2] * 0.004], kp = hanging ? wob.hangKp : this.stun > 0 ? wob.kp * 0.35 : wob.kp, kd = hanging ? wob.hangKd : wob.kd, t = cross(up, want), lag = cross(applied, up);
      const wu = w.x * up[0] + w.y * up[1] + w.z * up[2];
      w.x += (t[0] * kp - (w.x - wu * up[0]) * kd + lag[0] * wob.lag) * dt; w.y += (t[1] * kp - (w.y - wu * up[1]) * kd) * dt; w.z += (t[2] * kp - (w.z - wu * up[2]) * kd + lag[2] * wob.lag) * dt;
      const f = turn(this.q, [0, 0, 1]), now = Math.atan2(f[0], f[2]), busy = this.hands.some((h) => h.state !== 'idle'), n = fixed[0]?.grip?.n ?? hung[0]?.grip?.n, face = n ? Math.atan2(-n[0], -n[2]) : busy ? this.yaw : mag > 0.15 ? Math.atan2(mx, mz) : (this.faced ?? now); this.faced = face; w.y += (wrap(face - now) * m.turn - w.y * m.turnDamp) * dt;
    }
    const wl = Math.hypot(w.x, w.y, w.z); if (wl > 14) w.scale(14 / wl, w); const vl = v.length(); if (vl > 24) v.scale(24 / vl, v);
    if (was && !this.grounded && !this.touch) this.say('off');
  }
}

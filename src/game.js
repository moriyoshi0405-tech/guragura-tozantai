/** ゲーム 1 人ぶん。物理・部屋・目標をつなぐ。画面の機能は使わないので、試験と練習相手もこれをそのまま使う。 */
import { crew } from './config.js';
import { CAMPS, LAST } from './level.js';
import { Goal } from './coop/goal.js';
import { ThingSync } from './net/things.js';
import { tail } from './net/protocol.js';
import { quatPose, Sim } from './sim/world.js';

export class Game {
  /** @param {object} cfg CONFIG @param {import('./net/session.js').Session} net @param {() => number} [clock] 部屋に入っていないときの時計(ms) */
  constructor(cfg, net, clock = () => Date.now()) {
    this.cfg = cfg; this.net = net; this.clock = clock; this.sim = new Sim(cfg); this.alone = {}; this.camp = 0; this.helps = 0; this.events = []; this.behind = 0; this.started = false;
    // 部屋に入っていないときは、手もとの箱に印を書く。入ったら部屋の記録に書く
    this.goal = new Goal(cfg.rules, {
      put: (path, v) => (net.code ? (net.putThing('', null), net.put(path, v)) : (this.things.clear(), this.shared((this.alone = v)))),
      claim: (path, v) => (net.code ? net.claim(path, v) : ((this.alone.f ??= {})[path.slice(2)] ??= v, this.shared(this.alone))),
    });
    this.things = new ThingSync(this.sim, net, cfg);
    net.onShared = (v) => this.shared(v); net.onThings = (v) => this.things.read(v);
    this.goal.read(this.alone); this.place(0, 0);
  }
  get now() { return this.net.db && this.net.code ? this.net.db.serverNow() : this.clock(); }
  get me() { return this.sim.me; }
  get n() { return this.net.code ? this.net.others.size + 1 : 1; }
  get id() { return this.net.code ? this.net.db.uid : 'solo'; }
  shared(v) {
    const first = !this.goal.known; if (first && this.net.code && !v && this.carry) { this.net.put('', (v = this.carry)); this.camp = this.kept; this.place(this.camp); } // 一人で登った続きから、友だちを呼べる
    const list = this.goal.read(v); this.events.push(...list);
    if (list.some((e) => e.type === 'reset')) { this.camp = 0; this.me.falls = this.helps = 0; this.place(0); }
    else if (first && this.net.code && this.goal.lit > 0) { this.camp = Math.max(this.camp, this.goal.lit); this.place(this.camp); }
  }
  /** 部屋に入る前に呼ぶ。進みを読み直す用意をする。 */
  enter() { this.carry = !this.net.code && this.alone.f && !this.alone.f.f ? structuredClone(this.alone) : null; this.kept = this.camp; this.goal.clear(0); this.goal.known = false; this.things.clear(); this.camp = 0; this.me.falls = this.helps = 0; for (const id of [...this.sim.mates.keys()]) this.sim.dropMate(id); this.fresh = 0.4; this.place(0); }
  /** 部屋を出た(入れなかった)とき。一人で最初から。 */
  exit() { this.enter(); this.carry = null; this.alone = {}; this.goal.read(this.alone); }
  /** 野営地へ戻す。 */
  place(i, drop = 0.4) { const c = CAMPS[i], k = (this.slot ?? 0) * 1.1 - 1.2; this.me.warp([c.at[0] + Math.cos(c.look) * -k * 0.8, c.at[1], c.at[2] + Math.sin(c.look) * k * 0.8], c.look, drop); this.events.push({ type: 'place', look: c.look, camp: i }); }
  /** 仲間のいる野営地へ。 */
  catchUp() { const best = Math.max(this.camp, ...[...this.net.others.values()].map((o) => o.body?.camp ?? 0)); if (best > this.camp) { this.camp = best; this.behind = 0; this.place(best, 2); } }
  /** 今つかんでいる仕掛け。 */
  job(cmd) { const h = this.me.hands.find((k) => k.grip?.type === 'h'); if (!h) return ''; const { job } = this.sim.handle(h.grip.id); return job === 't' ? (cmd.x > 0.35 ? 't1' : 't0') : job; }
  /** 送る姿。 */
  pose() {
    const m = this.me, p = m.p, t = quatPose(m.q);
    return { x: p[0], y: p[1], z: p[2], ...t, yaw: m.yaw, pitch: Math.max(-1.6, Math.min(1.6, m.pitch)), ground: m.grounded, limp: m.limp > 0, lift: m.lift, reach: m.hands.map((h) => h.state === 'reach'), camp: this.camp, falls: m.falls, helps: this.helps, mx: m.mx ?? 0, mz: m.mz ?? 0, grips: m.hands.map((h) => (!h.grip ? null : h.grip.type === 'k' ? { type: 's', p: h.p } : h.grip)) };
  }
  /** dt 秒進める。cmd は Climber.control を参照。 */
  tick(dt, cmd) {
    const { net, sim, goal } = this, now = this.now, others = net.code ? [...net.others.values()] : [], n = this.n; sim.id = tail(this.id); if (net.code) this.slot = [net.db.uid, ...net.others.keys()].sort().indexOf(net.db.uid);
    if (this.fresh > 0 && net.code && (this.fresh -= dt) <= 0) this.place(this.camp); // 並ぶ場所が決まってから、重ならないように立つ
    const here = new Set(); for (const o of others) { const pose = o.track.at(now); if (!pose) continue; const id = tail(o.id); here.add(id); o.pose = pose; sim.setMate(id, pose); }
    for (const id of [...sim.mates.keys()]) if (!here.has(id)) sim.dropMate(id);
    if (sim.alone !== (n === 1)) sim.setAlone(n === 1);
    const low = (this.camp < 2 ? 1 : 0) + others.filter((o) => (o.body?.camp ?? 0) < 2).length; // まだ荷箱の段にいる人。先に行った人を待たせず、残った人だけで動かせる
    for (const t of sim.things) t.need = Math.min(crew(this.cfg.rules.crate, n), Math.max(1, low));
    this.hold = this.job(cmd); goal.step(dt, now, { id: this.id, hold: this.hold, camp: this.camp }, others.map((o) => ({ id: o.id, hold: o.hold, camp: o.body?.camp ?? 0 })));
    sim.open = goal.open; sim.lean = goal.lean; if (goal.has('t')) this.me.release((g) => g.type === 'h' && g.id === 'h2');
    this.things.step(dt, now); sim.step(dt, cmd, now / 1000);
    for (const e of this.me.events.splice(0)) { if (e.type === 'lift' && this.me.gripping('m')) this.helps++; this.events.push(e); }
    // 着いた野営地を覚える。落ちたら、そこへ戻る
    const p = this.me.p; if (this.me.grounded) for (let i = this.camp + 1; i <= LAST; i++) { const a = CAMPS[i].area; if (p[0] > a[0] && p[0] < a[1] && p[2] > a[2] && p[2] < a[3] && p[1] > a[4] + 0.4) { this.camp = i; this.behind = 0; this.events.push({ type: 'camp', i }); } }
    if (p[1] < CAMPS[this.camp].at[1] - this.cfg.world.fall || !Number.isFinite(p[1])) { this.me.falls++; this.place(this.camp, 2.4); this.me.limp = 0.5; this.events.push({ type: 'fell' }); }
    this.behind = others.some((o) => (o.body?.camp ?? 0) > this.camp) ? this.behind + dt : 0;
    if (net.code) { net.doing(this.hold); net.update(dt, this.pose()); }
    if (this.events.length > 60) this.events.splice(0, this.events.length - 60);
  }
}

/**
 * みんなで動かす物の受け持ち。islands/<部屋>/o/<物> = { o: 受け持つ人, n: 受け持ちの番号, r: 止まっているか, t: 時刻, s: 位置と向き }
 *  - 受け持った 1 人だけが本物の重さで計算し、1 秒 8 回まで送る。ほかの人は、少し遅れて同じ動きをなぞる。
 *  - つかんだ人が受け持つ。すでに誰かが受け持ってつかんでいる間は、手伝う側になる(力は体の位置から受け持つ人が計算する)。
 *  - 受け持つ人が抜けたら、つかんでいる人が、いなければ(まだ動いているときだけ)id のいちばん小さい人が代わる。
 */
import { tail, thingCodec, Track } from './protocol.js';

export class ThingSync {
  constructor(sim, net, cfg) { this.sim = sim; this.net = net; this.cfg = cfg; this.codec = thingCodec(cfg.world.reach); this.clear(); }
  clear() {
    this.list = new Map(this.sim.things.map((t) => [t.id, { t, owner: '', n: 0, rest: true, track: new Track(this.codec, this.cfg.room.delay - 60, 0), wait: 0, sent: '', asked: -1e12 }]));
    for (const t of this.sim.things) { this.sim.own(t, false); this.home(t); }
  }
  home(t) { const [x, y, z] = t.d.home; t.body.position.set(x, y, z); t.body.quaternion.set(0, 0, 0, 1); t.box.c = [x, y, z]; t.box.q = [0, 0, 0, 1]; t.target = null; t.still = 0; }
  /** 部屋の記録を取りこむ。 */
  read(all) {
    for (const k of this.list.values()) {
      const r = all && typeof all === 'object' ? all[k.t.id] : null, body = r && typeof r === 'object' && typeof r.o === 'string' && Number.isFinite(r.n) && Number.isFinite(r.t) ? this.codec.unpack(r.s) : null;
      if (!body) { if (k.n || k.owner) { Object.assign(k, { owner: '', n: 0, rest: true, sent: '' }); k.track.list = []; this.sim.own(k.t, false); this.home(k.t); } continue; } // 「もう一度」で消えたら、もとの場所へ
      if (r.n < k.n) continue;
      if (r.n > k.n || r.o !== k.owner) { k.owner = r.o; k.n = r.n; k.sent = ''; }
      k.rest = !!r.r; if (k.owner !== this.net.db.uid) k.track.add(r.t, body);
    }
  }
  pose(t) { const p = t.body.position, q = t.body.quaternion; return { x: p.x, y: p.y, z: p.z, qx: q.x, qy: q.y, qz: q.z, qw: q.w }; }
  holds(who, id) { return who.body?.grips.some((g) => g?.type === 'c' && g.id === id && !g.air); }
  step(dt, now) {
    const { net, sim } = this; if (!net.code) { for (const k of this.list.values()) sim.own(k.t, true); return; }
    const me = net.db.uid, first = [me, ...net.others.keys()].sort()[0] === me;
    for (const k of this.list.values()) {
      const mine = k.owner === me, grab = sim.me.hands.some((h) => h.grip?.type === 'c' && h.grip.id === k.t.id && !h.grip.air), owner = net.others.get(k.owner), busy = owner && this.holds(owner, k.t.id);
      if (!mine && now - k.asked > 700 && ((grab && !busy) || (first && !owner && k.owner && !k.rest))) { k.asked = now; net.claimThing(k.t.id, k.n, { o: me, n: k.n + 1, r: 0, t: now, s: this.codec.pack(this.pose(k.t)) }); }
      sim.own(k.t, mine); k.t.target = mine ? null : k.track.at(now);
      if (!mine) continue;
      const rest = k.t.still > this.cfg.thing.rest, s = this.codec.pack(this.pose(k.t)); k.wait -= dt;
      if (k.wait <= 0 && (s !== k.sent || rest !== k.rest) && !(rest && k.rest)) { k.wait = 1 / this.cfg.thing.rate; k.sent = s; k.rest = rest; net.putThing(k.t.id, { o: me, n: k.n, r: rest ? 1 : 0, t: now, s }); }
    }
  }
}
export { tail };

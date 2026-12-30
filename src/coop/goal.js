/**
 * みんなで達成すること: 頂上の鐘を、全員で鳴らす。とちゅうの仕掛けの進みも、ここで決める。
 * 全員が同じ計算をし、同じ答えになる。共有記録は「増えるだけの印」(f/<鍵> = 回:だれ:いつ)なので、
 * 二人が同時に書いても、途中で誰かが抜けても、進みは失われない。判定役の端末も要らない。画面の機能は使わない。
 *
 * 印: go 出発した / c1〜c7 その野営地に全員がそろった / b はね橋の留め金 / t 枯れ木が倒れた / f 鐘が鳴った
 */
import { crew } from '../config.js';
import { LAST } from '../level.js';

const FLAG = /^(go|c[1-7]|b|t|f)$/, FLAT = Math.PI / 2;

export class Goal {
  /** @param {object} cfg CONFIG.rules @param {{put:(path:string, value:unknown) => void, claim:(path:string, value:string) => void}} store 共有記録への書きこみ */
  constructor(cfg, store) { this.cfg = cfg; this.store = store; this.clear(0); this.known = false; }
  clear(run) { this.run = run; this.flags = new Map(); this.asked = new Map(); this.crew = []; this.open = 0; this.lean = 0; this.timers = {}; this.now ??= 0; }
  /** 共有記録を取りこむ。新しく起きたこと('reset' | 'flag')を返すので、音や演出はこれを使う。 */
  read(raw) {
    const out = [], v = raw && typeof raw === 'object' ? raw : {}, run = Number.isFinite(v.r) && v.r > 0 ? Math.floor(v.r) : 0;
    if (run !== this.run) { this.clear(run); if (this.known) out.push({ type: 'reset' }); }
    for (const [k, s] of Object.entries(v.f && typeof v.f === 'object' ? v.f : {}).slice(0, 40)) {
      const m = /^(\d{1,14}):([\w-]{1,64}):(\d{1,14})$/.exec(typeof s === 'string' ? s : '');
      if (this.flags.has(k) || !FLAG.test(k) || !m || Number(m[1]) !== run) continue; // 前の回の印やこわれた値は無視
      const f = { by: m[2], t: Number(m[3]) };
      this.flags.set(k, f); if (this.known) out.push({ type: 'flag', key: k, ...f });
    }
    if (!this.known) { this.open = this.flags.has('b') ? 1 : 0; this.lean = this.flags.has('t') ? FLAT : 0; } // 途中から来た人には、済んだ仕掛けをすぐ見せる
    this.known = true;
    return out;
  }
  has(k) { return this.flags.has(k); }
  get done() { return this.flags.has('f'); }
  /** 全員がそろった、いちばん先の野営地。途中から来た人はここから始める。 */
  get lit() { let i = 0; while (this.flags.has(`c${i + 1}`)) i++; return i; }
  /** 出発から達成までの秒数。まだなら 0。 */
  get took() { const a = this.flags.get('go'), b = this.flags.get('f'); return a && b ? Math.max(0, (b.t - a.t) / 1000) : 0; }
  /** 印をひとつ書く。届かなかったときのために、しばらくしてから書き直す。 */
  mark(key) { if (this.flags.has(key) || this.now - (this.asked.get(key) ?? -1e12) < this.cfg.retry) return; this.asked.set(key, this.now); this.store.claim(`f/${key}`, `${this.run}:${this.me.id}:${Math.round(this.now)}`); }
  /** 最初から始める。 */
  again(now) { this.store.put('', { r: Math.max(1, Math.round(now)) }); }
  /** ok が secs 秒つづいたら書く。書くのは id の小さい人から。返事がなければ次の人が代わる。 */
  latch(ok, key, secs, who, dt) { const t = (this.timers[key] = ok ? (this.timers[key] ?? 0) + dt : 0), rank = who.map((p) => p.id).sort().indexOf(this.me.id); if (ok && rank >= 0 && t >= secs + rank * this.cfg.lag) this.mark(key); return Math.min(1, t / secs); }
  /**
   * 毎フレーム呼ぶ。hold は「今つかんでいる仕掛け」: a・b はね橋の取っ手 / t0 枯れ木 / t1 枯れ木を押している / r 鐘の綱。
   * @param {number} now 共通の時計(ms) @param {{id:string, hold:string, camp:number}} me @param {{id:string, hold:string, camp:number}[]} others
   */
  step(dt, now, me, others) {
    this.now = now; this.me = me; const c = this.cfg, all = (this.crew = [me, ...others]), n = all.length, at = (...h) => all.filter((p) => h.includes(p.hold));
    if (me.camp > 0) this.mark('go');
    for (let i = 1; i <= LAST; i++) if (!this.flags.has(`c${i}`) && all.every((p) => p.camp >= i)) this.latch(true, `c${i}`, 0.01, all, dt);
    // はね橋: 取っ手を引いている間だけ下りる。奥の取っ手まで引けば、留め金がかかってもう上がらない
    const near = at('a'), far = at('b'), down = this.has('b') || near.length + far.length > 0;
    this.open = Math.max(0, Math.min(1, this.open + (down ? c.bridgeDown : -c.bridgeUp) * dt)); this.pulling = near.length + far.length;
    const latchers = n === 1 ? at('a', 'b') : far; this.latched = this.latch(this.open >= 0.99 && latchers.length > 0, 'b', n === 1 ? c.solo : c.latch, latchers, dt);
    // 枯れ木: 必要な人数で同時に押している間だけ傾く。戻りきる前に tip を越えると倒れる
    this.treeNeed = crew(c.tree, n); const push = at('t1'); this.pushing = push.length;
    if (!this.has('t')) { const ok = push.length >= this.treeNeed; this.lean = Math.max(0, Math.min(c.treeTip, this.lean + (ok ? c.treePush : -c.treeBack) * dt)); if (this.lean >= c.treeTip - 1e-6) this.latch(true, 't', 0.01, push, dt); }
    else { const u = Math.max(0, Math.min(1, (now - this.flags.get('t').t) / 1000 / c.treeFall)); this.lean = Math.max(this.lean, c.treeTip + (FLAT - c.treeTip) * u * u); }
    // 頂上の鐘: 全員が綱をつかむ
    const ring = at('r'); this.ringing = ring.length; this.ready = this.latch(ring.length === n, 'f', c.bell, ring, dt);
  }
}

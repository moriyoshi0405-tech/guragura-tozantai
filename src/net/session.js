/**
 * みんなで入る部屋ひとつ。
 *   islands/<prefix>_<コード>/p/<uid>  その人の名前・色・位置・ひとこと・今していること。抜けると消える
 *   islands/<prefix>_<コード>/v        部屋で達成したこと。残るので、別の日に続きから遊べる。名前は入れない
 *   islands/<prefix>_<コード>/o/<物>   動かせる物の位置と、今それを受け持つ人(net/things.js)
 */
import { bodyCodec, readPlayer, Track } from './protocol.js';

export class Session {
  /** @param {object} cfg CONFIG.room @param {() => Promise<object>} open データベースを開く関数 @param {object} [codec] */
  constructor(cfg, open, codec = bodyCodec(60)) {
    this.cfg = cfg; this.open = open; this.codec = codec; this.db = null; this.code = ''; this.others = new Map(); this.stops = [];
    this.online = false; this.hold = ''; this.said = null; this.bubble = null; this.last = null; this.sent = ''; this.wait = 0;
    /** 人・色・通信の状態が変わったとき / 部屋の共有記録(v)が変わったとき */
    this.onChange = () => {}; this.onShared = () => {}; this.onThings = () => {};
  }
  get root() { return `islands/${this.cfg.prefix}_${this.code}`; }
  get mine() { return `${this.root}/p/${this.db.uid}`; }

  /** 部屋に入る。だれもいなければ作る。読める言葉の Error を投げる。 @param {{name:string,color:number}} who @returns {Promise<number[]>} ほかの人の色 */
  async join(code, who) {
    if (this.code) await this.leave();
    const root = `islands/${this.cfg.prefix}_${code}`;
    let timer, taken = [];
    const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error('つながりませんでした。通信の状態を確かめて、もう一度押してください。')), this.cfg.timeout); });
    try {
      await Promise.race([late, (async () => {
        this.db ??= await this.open();
        const all = (await this.db.get(`${root}/p`)) ?? {}, now = this.db.serverNow();
        const here = Object.entries(all).filter(([u, p]) => u !== this.db.uid && now - (p?.t ?? 0) < this.cfg.stale);
        if (here.length >= this.cfg.players) throw new Error(`この部屋は満員です（${this.cfg.players}人まで）。`);
        taken = here.map(([, p]) => p.c);
        for (const [u, p] of Object.entries(all)) if (u !== this.db.uid && now - (p?.t ?? 0) > 60000) this.db.remove(`${root}/p/${u}`).catch(() => {}); // 落ちた端末の置き土産
      })()]);
    } finally { clearTimeout(timer); }
    this.code = code; this.who = who; this.sent = ''; this.wait = 0;
    this.stops = [
      this.db.onConnected((on) => { this.online = on; if (on && this.code) Promise.resolve(this.db.onDisconnectRemove(this.mine)).catch(() => {}); this.sent = ''; this.onChange(); }), // つなぎ直すたびに予約し直す
      this.db.onValue(`${this.root}/p`, (v) => this.read(v ?? {})),
      this.db.onValue(`${this.root}/v`, (v) => this.onShared(v)),
      this.db.onValue(`${this.root}/o`, (v) => this.onThings(v)),
    ];
    this.beat = setInterval(() => { if (this.last) this.send(this.last); this.sweep(); }, this.cfg.keepAlive);
    this.onChange();
    return taken;
  }
  /** ほかの人の記録を取りこむ。 */
  read(all) {
    let changed = false;
    for (const [u, raw] of Object.entries(all).slice(0, 40)) {
      if (u === this.db.uid) continue;
      const p = readPlayer(raw, this.codec);
      if (!p || this.db.serverNow() - p.t > this.cfg.stale) continue;
      let o = this.others.get(u);
      if (!o) {
        if (this.others.size >= this.cfg.players - 1) continue;
        this.others.set(u, (o = { id: u, track: new Track(this.codec, this.cfg.delay, this.cfg.ahead), bubble: null, heard: 0 })); changed = true;
      }
      if (o.name !== p.name || o.color !== p.color) changed = true;
      Object.assign(o, { name: p.name, color: p.color, t: p.t, hold: p.hold, body: p.body });
      o.track.add(p.t, p.body);
      if (p.say && p.say.n !== o.heard) { o.heard = p.say.n; o.bubble = { i: p.say.i, until: p.say.n + this.cfg.bubble }; } // 時刻で決めるので、入る前の古いひとことは出ない
    }
    for (const u of [...this.others.keys()]) if (!all[u]) { this.others.delete(u); changed = true; }
    if (changed) this.onChange();
  }
  /** 便りのない人を外す。 */
  sweep() { let gone = false; for (const [u, o] of this.others) if (this.db.serverNow() - o.t > this.cfg.stale) { this.others.delete(u); gone = true; } if (gone) this.onChange(); }
  send(body) {
    const v = { n: this.who.name, c: this.who.color, t: this.db.serverNow(), s: (this.sent = this.codec.pack(body)) };
    if (this.hold) v.h = this.hold;
    if (this.said) v.e = `${this.said.i}:${this.said.n}`;
    return Promise.resolve(this.db.set(this.mine, v)).catch(() => {});
  }
  /** 毎フレーム呼ぶ。変わったときだけ、決まった回数で送る。 */
  update(dt, body) { if (!this.code) return; this.last = body; this.wait -= dt; if (this.wait <= 0 && this.codec.pack(body) !== this.sent) { this.wait = 1 / this.cfg.rate; this.send(body); } }
  /** 今していること(1 文字と番号)を、すぐ知らせる。 */
  doing(what) { if (what !== this.hold) { this.hold = what; this.sent = ''; this.wait = 0; } }
  /** 部屋の共有記録に書く。path が空なら全部を置きかえる。 */
  put(path, value) { if (this.code) Promise.resolve(this.db.set(`${this.root}/v${path ? `/${path}` : ''}`, value)).catch(() => {}); }
  /** 先に書いた人の値を残す。'<回>:…' の形の印に使い、同じ回の印がもうあれば何もしない。時刻や「だれが」を全員で同じにするため。 */
  claim(path, value) { if (this.code) Promise.resolve(this.db.transaction(`${this.root}/v/${path}`, (cur) => (typeof cur === 'string' && cur.split(':')[0] === value.split(':')[0] ? undefined : value))).catch(() => {}); }
  /** 動かせる物の今の様子を書く。受け持っている人だけが使う。 */
  putThing(id, value) { if (this.code) Promise.resolve(this.db.set(`${this.root}/o${id ? `/${id}` : ''}`, value)).catch(() => {}); }
  /** 物を受け持ちたいと申し出る。番号 n が変わっていたら(だれかが先に取った)何もしない。 */
  async claimThing(id, n, value) { if (!this.code) return; try { await this.db.transaction(`${this.root}/o/${id}`, (cur) => ((Number.isFinite(cur?.n) ? cur.n : 0) === n ? value : undefined)); } catch { /* 次にまた申し出る */ } }
  /** 決まった言葉をひとこと。 */
  say(i) { if (!this.code) return; const now = this.db.serverNow(); this.said = { i, n: Math.round(now) }; this.bubble = { i, until: now + this.cfg.bubble }; if (this.last) this.send(this.last); }
  /** 部屋を出て、自分の記録を消す。 */
  async leave() {
    if (!this.code) return;
    clearInterval(this.beat); for (const f of this.stops) f?.(); this.stops = [];
    const mine = this.mine;
    this.code = ''; this.others.clear(); this.last = this.said = this.bubble = null; this.hold = ''; this.onChange();
    // 消してから予約を取り消す。逆にすると、ページを閉じる途中で通信が切れたとき、抜けた人の記録が残ってしまう
    try { await this.db.remove(mine); await this.db.cancelOnDisconnect(mine); } catch { /* 切れていれば、予約のほうが消してくれる */ }
  }
}

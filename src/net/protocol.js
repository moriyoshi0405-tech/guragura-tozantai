/** 送り合う内容の作り方と読み方。届いたものはすべて疑って読む(部屋コードを知る人は誰でも書けるため)。ブラウザの機能は使わない。 */
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 見まちがえやすい I O 0 1 は使わない
/** 自分の色の候補。 */
export const COLORS = [0xd8432f, 0x2f6fc4, 0x3d9a58, 0xe77fa6, 0x8658b8, 0x2aa3ad, 0xf2c23e, 0xf1ead9];
export const COLOR_NAMES = ['朱', '青', '緑', 'もも', '紫', '水色', '黄', '白'];
/** 決まった言葉。番号だけを送るので、自由な文章は送れない(荒らし対策)。 */
export const PHRASES = ['せーの！', 'つかんで！', '持ち上げて', 'まってるよ', 'ありがとう', 'わはは'];

/** 6 文字の部屋コードを作る。islands のルールは 6 文字以上を求める。 @param {()=>number} rnd */
export const newCode = (rnd = Math.random) => Array.from({ length: 6 }, () => ALPHA[Math.floor(rnd() * ALPHA.length)]).join('');
/** 入力された部屋コードを整える。使えなければ ''。全角や小文字も受け取る。 */
export function readCode(s) {
  const c = String(s ?? '').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return c.length === 6 && [...c].every((x) => ALPHA.includes(x)) ? c : '';
}
/** 名前。制御文字を除き、12 文字まで。 */
export function readName(s) {
  const n = [...String(typeof s === 'string' ? s : '').normalize('NFKC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 12).join('');
  return n || '隊員';
}
/** 部屋でまだ誰も使っていない色。 @param {number[]} taken @param {number} mine */
export function freeColor(taken, mine) {
  if (!taken.includes(mine)) return mine;
  const i = COLORS.findIndex((_, k) => !taken.includes(k));
  return i < 0 ? mine : i;
}

/** 部屋の中での短い名前。uid の終わりの 4 文字(タブごとに変わる所)を使う。 */
export const tail = (uid) => String(uid).replace(/[^\w-]/g, '').slice(-4);
const q = (v, k) => Math.round(v * k) || 0, INT = '-?\\d{1,6}', VEC = `${INT},${INT},${INT}`;
/** つかんでいる物。s: 山(世界の位置) h: 取っ手 c: 動かせる物 m: 仲間。最後の 1 は「宙でつかんだ」。 */
const GRIP = new RegExp(`^(?:s:(${VEC})|h:(\\d{1,2}),(\\d{1,3})|([cm]):([\\w-]{1,4}),(${VEC}),([01]))$`);
const packGrip = (g) => (!g ? '' : g.type === 'h' ? `h:${g.id.slice(1)},${q(g.k, 100)}` : g.type === 'c' || g.type === 'm' ? `${g.type}:${g.id},${g.local.map((v) => q(v, 100)).join(',')},${g.air ? 1 : 0}` : `s:${g.p.map((v) => q(v, 100)).join(',')}`);
function readGrip(s) {
  if (s === '') return null; const m = GRIP.exec(s); if (!m) return undefined; const vec = (t) => t.split(',').map((v) => Number(v) / 100);
  return m[1] ? { type: 's', p: vec(m[1]) } : m[2] ? { type: 'h', id: `h${m[2]}`, k: Math.min(1, m[3] / 100) } : { type: m[4], id: m[5], local: vec(m[6]).map((v) => Math.max(-3, Math.min(3, v))), air: m[7] === '1' };
}
const lerp = (u, v, k) => u + (v - u) * k, arc = (u, v, k) => u + Math.atan2(Math.sin(v - u), Math.cos(v - u)) * k, KEEP = ['mx', 'mz', 'down', 'ground', 'limp', 'lift', 'reach', 'grips', 'camp', 'falls', 'helps'];
/**
 * 体の状態を短い文字列にする決まり。位置は cm、向きと傾きは 1/100 の整数。1 回の送信は 100 バイトほど。
 * face: 体の向き、ux・uz: 体の傾き(上向きの矢印の横成分)、yaw・pitch: 手の向き、mx・mz: 進もうとしている向き(物をいっしょに運ぶときの力になる)。
 */
export const bodyCodec = (reach) => ({
  pack(b) {
    const a = (v) => q(Math.atan2(Math.sin(v), Math.cos(v)), 100), f = (b.ground ? 1 : 0) | (b.limp ? 2 : 0) | (b.lift ? 4 : 0) | (b.reach[0] ? 8 : 0) | (b.reach[1] ? 16 : 0) | (b.down ? 32 : 0);
    return `${[q(b.x, 100), q(b.y, 100), q(b.z, 100), a(b.face), q(b.ux, 100), q(b.uz, 100), a(b.yaw), q(b.pitch, 100), f, b.camp, Math.min(999, b.falls), Math.min(999, b.helps), q(b.mx, 9), q(b.mz, 9)].join(',')}|${packGrip(b.grips[0])}|${packGrip(b.grips[1])}`;
  },
  /** 範囲の外・形がおかしいものは null。 */
  unpack(s) {
    if (typeof s !== 'string' || s.length > 160) return null;
    const [n, l, r, more] = s.split('|'); if (more !== undefined || l === undefined || r === undefined || !/^-?\d{1,6}(,-?\d{1,6}){13}$/.test(n)) return null;
    const v = n.split(',').map(Number), grips = [readGrip(l), readGrip(r)], f = v[8]; if (grips.includes(undefined)) return null;
    const b = { x: v[0] / 100, y: v[1] / 100, z: v[2] / 100, face: v[3] / 100, ux: v[4] / 100, uz: v[5] / 100, yaw: v[6] / 100, pitch: v[7] / 100, ground: !!(f & 1), limp: !!(f & 2), lift: !!(f & 4), reach: [!!(f & 8), !!(f & 16)], down: !!(f & 32), camp: v[9], falls: v[10], helps: v[11], mx: v[12] / 9, mz: v[13] / 9, grips };
    return Math.abs(b.x) > reach || Math.abs(b.y) > reach || Math.abs(b.z) > reach || Math.abs(b.face) > 3.2 || Math.abs(b.yaw) > 3.2 || Math.abs(b.pitch) > 1.7 || Math.hypot(b.ux, b.uz) > 1.02 || f < 0 || f > 63 || b.camp < 0 || b.camp > 9 || b.falls < 0 || b.helps < 0 || Math.hypot(b.mx, b.mz) > 1.2 ? null : b;
  },
  /** a と b の間。遠く離れていれば(復帰)すべらせずに飛ばす。 */
  mix(a, b, k) {
    if (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > 6) return k < 0.5 ? a : b;
    const o = { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), ux: lerp(a.ux, b.ux, k), uz: lerp(a.uz, b.uz, k), face: arc(a.face, b.face, k), yaw: arc(a.yaw, b.yaw, k), pitch: lerp(a.pitch, b.pitch, k), vx: a.vx, vz: a.vz }, near = k < 0.5 ? a : b;
    for (const n of KEEP) o[n] = near[n]; return o;
  },
  /** 次の知らせが遅れたとき、t 秒だけ先へ進める。歩いているときだけ。 */
  ahead(b, t) { return b.ground && b.vx !== undefined ? { ...b, x: b.x + b.vx * t, z: b.z + b.vz * t } : b; },
});
/** 動かせる物の位置と向き。位置は mm。 */
export const thingCodec = (reach) => ({
  pack(b) { return [q(b.x, 1000), q(b.y, 1000), q(b.z, 1000), q(b.qx, 1000), q(b.qy, 1000), q(b.qz, 1000), q(b.qw, 1000)].join(','); },
  unpack(s) {
    if (typeof s !== 'string' || !/^-?\d{1,6}(,-?\d{1,6}){6}$/.test(s)) return null;
    const v = s.split(',').map((x) => Number(x) / 1000), l = Math.hypot(v[3], v[4], v[5], v[6]); if (l < 0.5 || l > 1.5 || v.slice(0, 3).some((x) => Math.abs(x) > reach)) return null;
    return { x: v[0], y: v[1], z: v[2], qx: v[3] / l, qy: v[4] / l, qz: v[5] / l, qw: v[6] / l };
  },
  mix(a, b, k) {
    if (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > 4) return k < 0.5 ? a : b;
    const s = a.qx * b.qx + a.qy * b.qy + a.qz * b.qz + a.qw * b.qw < 0 ? -1 : 1, o = { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), qx: lerp(a.qx, b.qx * s, k), qy: lerp(a.qy, b.qy * s, k), qz: lerp(a.qz, b.qz * s, k), qw: lerp(a.qw, b.qw * s, k) }, l = Math.hypot(o.qx, o.qy, o.qz, o.qw) || 1;
    o.qx /= l; o.qy /= l; o.qz /= l; o.qw /= l; return o;
  },
  ahead: (b) => b,
});

/** 1 人ぶんの記録を読む。使えなければ null。 @param {object} codec bodyCodec の戻り値 */
export function readPlayer(p, codec) {
  if (!p || typeof p !== 'object' || !Number.isFinite(p.t)) return null;
  const body = codec.unpack(p.s);
  if (!body) return null;
  const e = typeof p.e === 'string' && /^\d{1,2}:\d{1,14}$/.test(p.e) ? p.e.split(':').map(Number) : null;
  return {
    name: readName(p.n), color: Number.isInteger(p.c) && COLORS[p.c] !== undefined ? p.c : 0, t: p.t, body,
    say: e && PHRASES[e[0]] ? { i: e[0], n: e[1] } : null, hold: typeof p.h === 'string' && /^[a-z]\d{0,3}$/.test(p.h) ? p.h : '',
  };
}

/** 1 人の最近の位置。少し遅れて再生し、とびとびの知らせをなめらかな動きにする。 */
export class Track {
  /** @param {object} codec @param {number} delay 何 ms 遅れで見せるか @param {number} ahead 先読みの上限 ms */
  constructor(codec, delay = 280, ahead = 260) { this.codec = codec; this.delay = delay; this.ahead = ahead; this.list = []; }
  /** 時刻 t(ms、共通の時計)の位置を足す。古い知らせ・同じ知らせは捨てる。 */
  add(t, body) {
    const last = this.list.at(-1);
    if (last && t <= last.t) return;
    if (last && t - last.t > 450) this.list.push({ t: t - 130, body: last.body }); // 止まっていた間を、最初の一歩で引きのばさない
    else if (last && 'vx' in body === false) { const s = (t - last.t) / 1000, b = last.body; body.vx = Math.max(-5, Math.min(5, (body.x - b.x) / s)); body.vz = Math.max(-5, Math.min(5, (body.z - b.z) / s)); } // 先読みに使う速さ
    this.list.push({ t, body });
    if (this.list.length > 40) this.list.splice(0, this.list.length - 40);
  }
  /** 時刻 now に見せる位置。まだ何も届いていなければ null。 */
  at(now) {
    const t = now - this.delay, l = this.list;
    if (!l.length) return null;
    let i = l.length - 1;
    while (i > 0 && l[i].t > t) i--;
    const a = l[i], b = l[i + 1];
    if (i > 1) l.splice(0, i - 1);
    if (t <= a.t) return a.body;
    return b ? this.codec.mix(a.body, b.body, Math.min(1, (t - a.t) / (b.t - a.t))) : this.codec.ahead(a.body, Math.min(this.ahead, t - a.t) / 1000);
  }
}

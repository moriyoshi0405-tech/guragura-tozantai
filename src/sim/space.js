/** 傾いた箱どうしの「どこに当たるか」を調べる小さな道具。物理の部品(cannon-es)とは別に、足もと・手・カメラの探りに使う。 */
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** 四元数 [x,y,z,w] でベクトルを回す。 */
export function turn(q, v) {
  const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
}
export const back = (q, v) => turn([-q[0], -q[1], -q[2], q[3]], v);
/** 軸 (x,y,z) まわりに a 回す四元数。 */
export const spin = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
export const mulQ = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
/** 向き yaw と上下 pitch の方角。yaw 0 は +z。 */
export const aim = (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];

/**
 * 箱: { c: 中心, h: 半分の大きさ, q: 向き, slick: 横の面がつかめない, off: 今は無い, thing: 動かせる物の名前 }
 * 線が箱に当たる所。中から出る線は当たらない。
 */
export function rayBox(b, o, d, max) {
  const m = sub(b.c, o), s = dot(m, d), r = b.r ?? (b.r = len(b.h));
  if (s < -r || s - r > max || dot(m, m) - s * s > r * r) return null;
  const lo = back(b.q, sub(o, b.c)), ld = back(b.q, d); let near = -Infinity, far = Infinity, axis = 0, sign = 0;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(ld[i]) < 1e-9) { if (Math.abs(lo[i]) > b.h[i]) return null; continue; }
    let a = (-b.h[i] - lo[i]) / ld[i], c = (b.h[i] - lo[i]) / ld[i], g = -1;
    if (a > c) { [a, c] = [c, a]; g = 1; }
    if (a > near) { near = a; axis = i; sign = g; }
    if (c < far) far = c;
    if (near > far) return null;
  }
  if (near < 0 || near > max) return null;
  const n = [0, 0, 0]; n[axis] = sign;
  return { t: near, n: turn(b.q, n), box: b };
}
export function insideBox(b, p, k = 0) { const l = back(b.q, sub(p, b.c)); return Math.abs(l[0]) < b.h[0] + k && Math.abs(l[1]) < b.h[1] + k && Math.abs(l[2]) < b.h[2] + k; }
/** 線が球に当たる所までの長さ。当たらなければ Infinity。 */
export function raySphere(c, r, o, d) { const m = sub(o, c), b = dot(m, d), k = dot(m, m) - r * r, e = b * b - k; if (e < 0 || (k > 0 && b > 0)) return Infinity; return Math.max(0, -b - Math.sqrt(e)); }

export class Space {
  constructor() { this.boxes = []; }
  add(b) { this.boxes.push(b); return b; }
  /** @returns {{t:number, n:number[], box:object, p:number[]}|null} いちばん近い当たり */
  ray(o, d, max, skip) {
    let best = null;
    for (const b of this.boxes) { if (b.off || skip?.(b)) continue; const h = rayBox(b, o, d, best ? best.t : max); if (h) best = h; }
    if (best) best.p = add(o, d, best.t);
    return best;
  }
  inside(p, k = 0) { for (const b of this.boxes) if (!b.off && insideBox(b, p, k)) return b; return null; }
}

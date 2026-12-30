/** うしろから追うカメラ。壁にめりこまず、縦長の画面では広めに写す。 */
import * as THREE from 'three';
import { aim, clamp, raySphere, wrap } from '../sim/space.js';

export class Follow {
  constructor(cfg, aspect, veil = []) { this.cfg = cfg; this.veil = veil; this.up = 0; this.cam = new THREE.PerspectiveCamera(cfg.fov, aspect, 0.08, 900); this.yaw = Math.PI; this.pitch = cfg.pitch; this.want = cfg.distance; this.dist = cfg.distance; this.at = new THREE.Vector3(); this.resize(aspect); }
  resize(aspect) { const c = this.cfg, wide = Math.tan((c.minWide * Math.PI) / 360); this.cam.aspect = aspect; this.cam.fov = Math.max(c.fov, Math.min(c.maxTall, (Math.atan(wide / aspect) * 360) / Math.PI)); this.cam.updateProjectionMatrix(); }
  snap(p) { this.at.set(p[0], p[1] + 0.55, p[2]); this.dist = this.want; }
  /** 手をのばす上下の向き。見上げると高く、見おろすと低くなる。 */
  get reach() { return clamp(this.pitch * 1.3 + 0.62, -1.25, 1.2); }
  look(inp, dt, idle, heading) {
    const c = this.cfg; this.yaw = wrap(this.yaw - inp.dx * c.sensitivity); this.pitch = clamp(this.pitch - inp.dy * c.sensitivity, c.low, c.high); this.want = clamp(this.want * (1 + inp.wheel * 0.07), c.min, c.max);
    if (heading !== null && idle > 1.1) { const e = wrap(heading - this.yaw); if (Math.abs(e) < 2.2) this.yaw = wrap(this.yaw + e * (1 - Math.exp(-0.75 * dt))); } // 見回していないときは、進む向きへゆっくり回りこむ
  }
  /** 頂上で鐘が鳴ったあと: ゆっくり回って、晴れた景色を見せる。 */
  gaze(dt) { const k = 1 - Math.exp(-0.6 * dt); this.yaw = wrap(this.yaw + dt * 0.09); this.pitch += (-0.13 - this.pitch) * k; this.want += (8.2 - this.want) * k; }
  /** o からうしろへ、上下 pitch の向きに、どこまで下がれるか。 */
  room(o, pitch, space) {
    const f = aim(this.yaw, pitch), d = [-f[0], -f[1], -f[2]], far = this.want + this.cfg.margin, hit = space.ray(o, d, far, (b) => b.thing || b.kind === 'tree'); let t = hit ? hit.t - this.cfg.margin : this.want;
    for (const v of this.veil) if (Math.hypot(v.c[0] - o[0], v.c[1] - o[1], v.c[2] - o[2]) > v.r + 0.3) { const k = raySphere(v.c, v.r, o, d); if (k < t + 0.3) t = Math.max(0.7, k - 0.3); }
    return { d, t: Math.max(0.7, t) };
  }
  update(p, space, dt) {
    const c = this.cfg, k = 1 - Math.exp(-c.follow * dt); this.at.x += (p[0] - this.at.x) * k; this.at.z += (p[2] - this.at.z) * k; this.at.y += (p[1] + 0.55 - this.at.y) * (1 - Math.exp(-7 * dt));
    // うしろがふさがっているときは、近づく前に、上から見おろす向きを探す
    const o = [this.at.x, this.at.y, this.at.z], enough = Math.min(this.want, c.roomy); let best = 0, far = 0; for (const up of [0, 0.3, 0.6, 0.9, 1.15]) { const a = Math.max(c.low, this.pitch - up), t = this.room(o, a, space).t; if (t > far + 0.4) { far = t; best = this.pitch - a; } if (t >= enough || a === c.low) break; }
    this.up += (best - this.up) * (1 - Math.exp(-(best > this.up ? 7 : 2) * dt)); const { d, t } = this.room(o, Math.max(c.low, this.pitch - this.up), space); this.dist = t < this.dist ? this.dist + (t - this.dist) * (1 - Math.exp(-22 * dt)) : this.dist + (t - this.dist) * (1 - Math.exp(-4 * dt));
    this.cam.position.set(o[0] + d[0] * this.dist, o[1] + d[1] * this.dist, o[2] + d[2] * this.dist); this.cam.lookAt(this.at);
  }
}

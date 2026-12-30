/** 調整できる値はすべてここに置く。長さは m、時間は特に書かなければ秒、room の時間は ms、角度はラジアン。 */
export const CONFIG = {
  /**
   * prefix: Firebase の islands/<prefix>_<部屋コード> に使う。ほかのゲームと重ねない。
   * rate: 動いている間の送信回数/秒。delay: ほかの人を何 ms 遅れで描くか(なめらかにするため)。ahead: 知らせが遅れたとき先読みする上限。
   * stale: これだけ便りが無い人は、いないとみなす。keepAlive: 止まっていても送る間隔。
   */
  room: { prefix: 'gura', players: 4, rate: 8, delay: 240, ahead: 200, stale: 8000, keepAlive: 2500, bubble: 5000, timeout: 15000 },
  world: { gravity: 15, step: 1 / 60, maxSteps: 5, reach: 160, fall: 7 },
  /** 体。r・y は、たてに並べた三つの球の半径と高さ。shoulder は肩の位置(左が +x)。 */
  body: { mass: 40, leg: 0.32, r: [0.3, 0.32, 0.28], y: [-0.22, 0.08, 0.36], shoulder: [0.3, 0.12, 0], stand: 0.84, top: 0.64 },
  move: { speed: 4.2, grip: 2.3, strain: 0.9, accel: 24, air: 8, hang: 6, jump: 5.05, coyote: 0.12, buffer: 0.14, spring: 300, damp: 19, turn: 70, turnDamp: 12 },
  /** ぐらぐらの度合い。kp: 起き上がる強さ(弱いほど揺れる)、kd: 揺れのおさまり、lag: 急に動いたとき上半身が遅れる度合い。 */
  wobble: { kp: 62, kd: 4.6, lag: 0.5, sway: 0.1, hangKp: 16, hangKd: 1.6, hard: 11.5, soft: 7.5, limp: 1.1, up: 0.5 },
  /** 腕。length: ふつうに届く長さ、stretch: 下にいる仲間へのばせる長さ、climb: よじ登る速さ、force: 物を動かす力(片手)。 */
  arm: { length: 1.0, stretch: 3.1, hold: 0.72, liftPitch: 1.25, liftLength: 0.98, climb: 1.9, climbOne: 1.35, pullOne: 27, pullTwo: 42, wait: 0.05, force: 430, slip: 1.75, mateSpeed: 2.6, carry: 24, push: 0.32 },
  /** 動かせる物。light: 人数が足りているときの重さ、heavy: 足りないときの重さ。 */
  thing: { dock: 0.95, light: 46, heavy: 420, rate: 8, rest: 0.6, quiet: 0.06 },
  /** 仕掛け。needs: 部屋の人数(1〜4)ごとに必要な人数。 */
  rules: { crate: [1, 2, 2, 3], tree: [1, 2, 2, 3], bridgeDown: 0.55, bridgeUp: 0.32, latch: 1, solo: 0.8, treePush: 0.2, treeBack: 0.5, treeTip: 0.3, treeFall: 1.5, bell: 1.4, camp: 2.6, retry: 2500, lag: 0.6, behind: 40 },
  camera: { fov: 58, minWide: 50, maxTall: 78, distance: 5.4, height: 1.15, side: 0, pitch: -0.24, min: 2.6, max: 9, sensitivity: 0.0034, margin: 0.25, follow: 9, low: -1.25, high: 0.75, roomy: 3.6 },
  touch: { radius: 54, dead: 0.14, pull: 1.35, stickZone: 0.46, look: 1.5 },
  render: { maxScale: 2, startScale: 1.5, minScale: 0.7, targetMs: 24, raiseMs: 15, shadow: 1024 },
};
/** 部屋に n 人いるとき、その仕掛けに必要な人数。 */
export const crew = (table, n) => table[Math.max(0, Math.min(table.length - 1, n - 1))];

/**
 * 山の形と仕掛けの場所。画面の機能は使わないので、試験からもそのまま読める。
 * 道は -z へ進み、とちゅうで +x へ曲がり、もう一度 -z へ向かって頂上へ出る。
 */
import { spin } from './sim/space.js';

/** 段の高さ。 */
export const Y = { base: 0, step: 0.6, crate: 2.4, bridge: 5.9, far: 5.9, tree: 9, over: 9, wall: 11.5, top: 16.1 };
const DEEP = 16; // 岩の柱が雲の下まで続く長さ
/** 上の面の高さで置く。 */
const slab = (x0, x1, top, z0, z1, kind, deep = DEEP, more = {}) => ({ c: [(x0 + x1) / 2, top - deep / 2, (z0 + z1) / 2], h: [(x1 - x0) / 2, deep / 2, (z1 - z0) / 2], q: [0, 0, 0, 1], kind, slick: kind === 'slate' || kind === 'ice', ...more });

const RISE = Math.atan2(Y.wall - Y.over, 14), RIDGE = Math.hypot(14, Y.wall - Y.over);
export const BOXES = [
  slab(-7, 7, Y.base, -4, 7, 'moss'), slab(-7, 7, Y.step, -9, -4, 'moss'),
  slab(-7, 7, Y.crate, -23, -9, 'rock'),
  slab(-7, 7, Y.bridge, -35, -23, 'slate'),
  slab(-6, 6, Y.far, -53, -41, 'rock'),
  slab(6, 20, Y.tree, -54, -42, 'ice'),
  slab(26.5, 34, Y.over, -53, -43, 'rock'),
  { c: [30, (Y.over + Y.wall) / 2 - 0.4 * Math.cos(RISE), -60 - 0.4 * Math.sin(RISE)], h: [0.95, 0.4, RIDGE / 2], q: spin(1, 0, 0, RISE), kind: 'ridge' },
  slab(24, 36, Y.wall, -75, -67, 'rock'),
  slab(22, 38, Y.top, -92, -75, 'peak', DEEP + 4),
  // 一人のときだけ現れる雪の台(部屋の人数で on/off)
  slab(4.7, 6, Y.far + 0.85, -50, -46, 'snow', 1.2, { solo: true }),
];

/** 野営地。area に立つと着いたことになり、落ちたらそこへ戻る。at: 戻る場所、look: そのとき向く方角。 */
export const CAMPS = [
  { name: 'ふもと', at: [0, Y.base, 3], look: Math.PI, area: [-7, 7, -4, 7, Y.base] },
  { name: '荷箱の岩だな', at: [-1, Y.crate, -11], look: Math.PI, area: [-7, 7, -23, -9, Y.crate] },
  { name: 'はね橋の手前', at: [-1, Y.bridge, -25.5], look: Math.PI, area: [-7, 7, -35, -23, Y.bridge] },
  { name: '氷の壁の下', at: [0, Y.far, -44.5], look: Math.PI / 2, area: [-6, 6, -53, -41, Y.far] },
  { name: '枯れ木の岩だな', at: [9, Y.tree, -48], look: Math.PI / 2, area: [6, 20, -54, -42, Y.tree] },
  { name: '尾根の入口', at: [29.6, Y.over, -47.5], look: Math.PI, area: [26.5, 34, -53, -43, Y.over] },
  { name: '最後の岩壁', at: [30, Y.wall, -69.5], look: Math.PI, area: [24, 36, -75, -67, Y.wall] },
  { name: '頂上', at: [30, Y.top, -77.5], look: Math.PI, area: [22, 38, -92, -75, Y.top] },
];
export const LAST = CAMPS.length - 1;

/** 荷箱。みんなでつかんで、壁の下まで運ぶ。 */
export const CRATE = { id: 'c', home: [2.4, Y.crate + 0.625, -14.6], h: [0.8, 0.625, 0.65], goal: [2.4, Y.crate + 0.625, -22.3], floor: Y.crate - 5 };

/** はね橋。奥の岩に付いた板が、取っ手を引いている間だけ下りる。open: 0 で立っている、1 で渡れる。 */
export const BRIDGE = { hinge: [0, Y.far + 0.03, -41.05], h: [1.05, 0.11, 3.12], up: 1.35 };
export function bridgePose(open) { const a = (1 - open) * BRIDGE.up, l = BRIDGE.h[2]; return { c: [0, BRIDGE.hinge[1] - 0.11 * Math.cos(a) + Math.sin(a) * l, BRIDGE.hinge[2] + Math.cos(a) * l], q: spin(1, 0, 0, -a) }; }

/** 枯れ木。根もとを押して、谷へ倒す。lean: 0 で立っている、π/2 で橋になる。 */
export const TREE = { foot: [19.2, Y.tree, -48], h: [0.3, 4.3, 0.34], toward: Math.PI / 2 };
export function treePose(a) { const s = Math.sin(a), c = Math.cos(a), y = TREE.foot[1] - 0.24 * s, l = TREE.h[1]; return { c: [TREE.foot[0] + s * l, y + c * l, TREE.foot[2]], q: spin(0, 0, 1, -a), axis: [s, c, 0], foot: [TREE.foot[0], y, TREE.foot[2]] }; }

/** 振り子の丸太。だれが見ても同じになるように、共通の時計から角度を決める。 */
const ridgeAt = (z) => Y.over + ((-53 - z) / 14) * (Y.wall - Y.over);
export const SWINGS = [-56.2, -60, -63.8].map((z, i) => ({ pivot: [30, Y.wall + 4.6, z], l: Y.wall + 4.6 - ridgeAt(z) - 0.8, r: 0.55, amp: 1.0, w: [1.55, 1.75, 1.95][i], p: i * 1.9 }));
/** t は秒。 */
export function swingPose(s, t) { const a = s.amp * Math.sin(s.w * t + s.p); return { a, c: [s.pivot[0] + Math.sin(a) * s.l, s.pivot[1] - Math.cos(a) * s.l, s.pivot[2]] }; }

/** 頂上の鐘と、四本の綱。 */
export const BELL = { at: [30, Y.top + 3.5, -84], ropes: [[-1.15, -0.8], [1.15, -0.8], [-1.15, 0.9], [1.15, 0.9]] };

/** つかめる取っ手。a と b を結ぶ線のどこでもつかめる。tree の線は木といっしょに動く。 */
export const HANDLES = [
  { id: 'h0', job: 'a', a: [3.6, Y.bridge + 0.7, -32.4], b: [3.6, Y.bridge + 1.25, -32.4] },
  { id: 'h1', job: 'b', a: [-2.9, Y.far + 0.7, -43.4], b: [-2.9, Y.far + 1.25, -43.4] },
  { id: 'h2', job: 't', tree: [0.7, 1.45], a: [19.2, Y.tree + 0.7, -48], b: [19.2, Y.tree + 1.45, -48], wide: 0.3 },
  ...BELL.ropes.map(([x, z], i) => ({ id: `h${3 + i}`, job: 'r', a: [BELL.at[0] + x, Y.top + 0.75, BELL.at[2] + z], b: [BELL.at[0] + x, Y.top + 1.75, BELL.at[2] + z] })),
];

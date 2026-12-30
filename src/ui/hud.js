/** 画面の文字: いまの目標、山の断面図、名札。 */
import { CONFIG, crew } from '../config.js';
import { CAMPS, LAST, Y } from '../level.js';
const $ = (s) => document.querySelector(s), NS = 'http://www.w3.org/2000/svg';

/** いま自分がすることを、一言と短い説明で返す。n / k は数字を目立たせる印 [ ] で包む。 */
export function advice(g, touch) {
  const goal = g.goal, n = g.n, me = g.me, c = g.camp, t = g.sim.things[0], hands = touch ? '左手・右手ボタン' : '左右のクリック', count = (a, b) => `[${Math.min(a, b)} / ${b}人]`;
  if (goal.done) return ['鐘が鳴った！', 'みんなで、やりとげた'];
  if (me.gripping('m')) return ['仲間をつかんだ', me.lift ? '持ち上げている。段の上へ運んで、手を離そう' : `${touch ? '「持ち上げる」' : 'スペース'}で、頭の上へ持ち上げる`];
  if (me.held > 0 && !me.grounded) return ['持ち上げられている', '段のふちへ手をのばそう。跳ぶと、ふりほどける'];
  if (c === 0) return me.p[2] < -7 ? ['岩をよじ登る', `${hands}でふちをつかんで、前へ進むと登れる`] : ['頂上を目指そう', touch ? '左の指で歩く。右の指で見回す' : 'WASDで歩く。画面を押すとマウスで見回せる'];
  if (c === 1) { const need = t.need; if (t.set) return ['箱からふちへ', '箱に登って、跳んで、壁のふちをつかもう']; return need > 1 ? ['重い荷箱', `${count(t.count, need)} いっしょにつかんで、壁の下の印まで運ぼう`] : ['荷箱を運ぶ', '両手でつかんで、壁の下の印まで押そう']; }
  if (c === 2) return goal.has('b') ? ['橋がかかった', '奥の岩へ渡ろう'] : n === 1 ? ['はね橋', '右の取っ手をつかんで、橋が下りきるまで待とう'] : g.hold === 'a' ? ['橋を下ろしている', '仲間が渡るまで、離さないで'] : goal.pulling ? ['いまのうちに渡ろう', '渡ったら、奥の取っ手をつかもう'] : ['はね橋', '一人が取っ手を引いている間だけ、橋が下りる'];
  if (c === 3) { if (!goal.has('b') && n > 1) return g.hold === 'b' ? ['留め金をかけている', '橋が下りきるまで、そのまま'] : ['向こう岸に着いた', '左の取っ手をつかんで、橋を留めよう']; return n === 1 ? ['氷の壁', '右奥の雪の台から跳んで、ふちをつかもう'] : ['氷の壁', 'つるつるで登れない。仲間をつかんで、持ち上げよう']; }
  if (c === 4) { const low = [...g.net.others.values()].some((o) => o.body && o.body.camp >= 3 && o.body.x < 6 && o.body.z < -40 && o.body.y < Y.tree); if (n > 1 && low) return ['仲間を引き上げる', 'ふちに立って下へ手をのばすと、腕がのびる']; if (goal.has('t')) return ['木が倒れた！', '木の上を渡ろう']; const need = crew(CONFIG.rules.tree, n); return ['枯れ木を倒す', need > 1 ? `${count(goal.pushing ?? 0, need)} いっしょにつかんで、谷のほうへ押そう` : 'つかんで、谷のほうへ押そう']; }
  if (c === 5) return ['ゆれる丸太の尾根', '丸太が通りすぎたら、走りぬけよう'];
  if (c === 6) return ['最後の岩壁', touch ? '前へ進みながら、左手と右手をかわるがわる押す' : '前へ進みながら、左手と右手をかわるがわる離して、つかむ'];
  return n === 1 ? ['頂上！', '綱をつかんで、鐘を鳴らそう'] : ['頂上！', `${count(goal.ringing ?? 0, n)} 全員で綱をつかむと、鐘が鳴る`];
}

const PX = (i) => 8 + (i / LAST) * 92, PY = (y) => 92 - (y / Y.top) * 74;
export class Hud {
  constructor() {
    const m = $('#map'), line = CAMPS.map((c, i) => `${PX(i)},${PY(c.at[1])}`), add = (tag, o, to = m) => { const e = document.createElementNS(NS, tag); for (const k in o) e.setAttribute(k, o[k]); to.append(e); return e; };
    add('rect', { x: 0, y: 0, width: 112, height: 104, rx: 14, fill: '#fff4e0', opacity: 0.9 }); let d = `M4 100 L4 ${PY(0)} `; CAMPS.forEach((c, i) => { d += `L${PX(i)} ${PY(c.at[1])} `; if (i < LAST) d += `L${PX(i + 0.62)} ${PY(c.at[1])} `; }); add('path', { d: `${d}L108 ${PY(Y.top)} L108 100 Z`, fill: '#8f7a9c' }); add('path', { d: `M${PX(LAST) - 5} ${PY(Y.top)} h10 l3 5 l-7 -2 l-5 4 l-6 -1 z`, fill: '#fff' });
    this.lamps = CAMPS.map((c, i) => add('circle', { cx: PX(i), cy: PY(c.at[1]) + 6, r: 2.6, fill: '#5a4a68' })); this.bell = add('path', { d: `M${PX(LAST)} ${PY(Y.top) - 15} q4 1 4 7 l2 3 h-12 l2 -3 q0 -6 4 -7`, fill: '#d9a03a' }); this.dots = add('g', {}); this.add = add; this.tags = new Map(); this.text = ''; this.t = 0;
  }
  /** 断面図の上での場所。 */
  spot(p, camp) { const a = CAMPS[camp].at, b = CAMPS[Math.min(LAST, camp + 1)].at, d = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, k = camp >= LAST ? 0 : Math.max(0, Math.min(0.96, ((p[0] - a[0]) * (b[0] - a[0]) + (p[2] - a[2]) * (b[2] - a[2])) / d / d)); return [PX(camp + k), PY(Math.min(Y.top, Math.max(0, p[1] - 0.84))) - 4]; }
  update(dt, g, people, touch) {
    if ((this.t -= dt) > 0) return; this.t = 0.12; const [a, b] = advice(g, touch), s = a + b;
    if (s !== this.text) { this.text = s; const h = document.createElement('b'), p = document.createElement('p'); h.textContent = a; for (const w of b.split(/(\[[^\]]+\])/)) { if (w[0] === '[') { const i = document.createElement('i'); i.textContent = `${w.slice(1, -1)} `; p.append(i); } else p.append(w); } $('#goal').replaceChildren(h, p); }
    this.lamps.forEach((l, i) => l.setAttribute('fill', i <= g.goal.lit ? '#ffb52e' : '#5a4a68')); this.bell.setAttribute('fill', g.goal.done ? '#ff8a2a' : '#d9a03a');
    while (this.dots.childNodes.length < people.length) this.add('circle', { r: 4.6, stroke: '#3b2f4a', 'stroke-width': 1.6 }, this.dots); while (this.dots.childNodes.length > people.length) this.dots.lastChild.remove();
    people.forEach((p, i) => { const e = this.dots.childNodes[people.length - 1 - i], [x, y] = this.spot(p.p, p.camp); e.setAttribute('cx', x.toFixed(1)); e.setAttribute('cy', y.toFixed(1)); e.setAttribute('fill', p.css); });
  }
  /** 名札とひとこと。at: 画面の位置(px)か null。 */
  tag(id, name, at, talk) {
    let t = this.tags.get(id); if (!t) { t = document.createElement('span'); t.append(document.createTextNode(''), document.createElement('em')); $('#tags').append(t); this.tags.set(id, t); }
    t.hidden = !at; if (!at) return; if (t.firstChild.data !== name) t.firstChild.data = name; if (talk) t.lastChild.textContent = talk; t.classList.toggle('talk', !!talk); t.style.background = name ? '' : 'none'; t.style.transform = `translate(${at[0].toFixed(1)}px,${at[1].toFixed(1)}px) translate(-50%,-100%)`;
  }
  drop(keep) { for (const [id, t] of this.tags) if (!keep.has(id)) { t.remove(); this.tags.delete(id); } }
}

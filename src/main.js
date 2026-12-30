/** 画面のまとめ役: 操作を読み、ゲームを進め、描く。計算は game.js、見た目は view/、文字は ui/ にある。 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { createFirebaseDB, createLocalDB } from './net/db.js';
import { bodyCodec, COLORS, PHRASES } from './net/protocol.js';
import { css, panel } from './net/panel.js';
import { Session } from './net/session.js';
import { Game } from './game.js';
import { CAMPS } from './level.js';
import { holdPoint, shoulderOf } from './sim/climber.js';
import { add, aim, turn, wrap } from './sim/space.js';
import { Figure } from './view/figure.js';
import { Gadgets } from './view/gadgets.js';
import { buildMountain } from './view/mountain.js';
import { Sky } from './view/sky.js';
import { Controls } from './ui/input.js';
import { Follow } from './ui/camera.js';
import { Hud } from './ui/hud.js';
import { Sound } from './ui/sound.js';
import { Resolution } from './ui/quality.js';

const $ = (s) => document.querySelector(s), query = new URLSearchParams(location.search), local = query.get('db') === 'local', { room } = CONFIG, body = document.body;
if (matchMedia('(pointer: coarse)').matches || query.has('touch')) body.classList.add('touch'); addEventListener('touchstart', () => body.classList.add('touch'), { once: true, passive: true });

const open = local ? async () => createLocalDB() : async () => { const { firebaseConfig } = await import('./net/firebase-config.js'); return createFirebaseDB(firebaseConfig, room.prefix); };
const net = new Session(room, open, bodyCodec(CONFIG.world.reach)), game = new Game(CONFIG, net), { sim, goal } = game;

// --- 絵
const view = $('#view'), renderer = new THREE.WebGLRenderer({ canvas: view, antialias: true, powerPreference: 'high-performance' }), scene = new THREE.Scene(), small = Math.min(innerWidth, innerHeight) < 600;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping;
const res = new Resolution(CONFIG.render, devicePixelRatio || 1), sky = new Sky(scene, { shadow: small ? 768 : CONFIG.render.shadow }), mountain = buildMountain(true), gadgets = new Gadgets(scene, mountain.lamps, sim), cam = new Follow(CONFIG.camera, innerWidth / innerHeight, mountain.veil), hud = new Hud(); scene.add(mountain.group);
const resize = () => { cam.resize(innerWidth / innerHeight); renderer.setPixelRatio(res.scale); renderer.setSize(innerWidth, innerHeight, false); }; addEventListener('resize', resize); resize();
const figures = new Map(), dust = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0xfff0dc, emissive: 0x554450 }), 40), bits = []; dust.frustumCulled = false; scene.add(dust);
/** 土けむり。 */
const smoke = (p, n, s = 1) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, v = (0.6 + Math.random()) * s; bits.push({ p: [...p], v: [Math.cos(a) * v, 0.5 + Math.random() * s, Math.sin(a) * v], t: 0, s: (0.07 + Math.random() * 0.09) * s }); } if (bits.length > 40) bits.splice(0, bits.length - 40); };

// --- 画面のボタン
const party = panel(net, { prefix: room.prefix, local, enter: () => game.enter(), exit: () => { game.exit(); $('#end').hidden = true; }, joined: () => begin(), dye: () => {} });
const sound = new Sound(party.kept('sound') !== 'off'), controls = new Controls({ view, stick: $('#stick'), hands: [$('#hand0'), $('#hand1')], jump: $('#jump') }, { gripping: (i) => !!game.me.hands[i].grip });
const tone = () => { $('#sound').textContent = sound.on ? '音 入' : '音 切'; $('#sound').setAttribute('aria-pressed', sound.on); }; tone();
for (const n of ['pointerdown', 'keydown']) addEventListener(n, () => sound.wake(), { capture: true });
$('#sound').addEventListener('click', () => { sound.toggle(!sound.on); party.keep('sound', sound.on ? 'on' : 'off'); tone(); });
$('#back').addEventListener('click', () => game.place(game.camp, 1.6)); $('#catch').addEventListener('click', () => game.catchUp());
$('#solo').addEventListener('click', () => begin()); $('#with').addEventListener('click', () => party.show(true));
$('#talk').addEventListener('click', () => $('#say').classList.toggle('on')); $('#stay').addEventListener('click', () => { $('#end').hidden = true; }); $('#again').addEventListener('click', () => { $('#end').hidden = true; goal.again(game.now); });
function begin() { if (body.classList.contains('play')) return; body.classList.add('play'); $('#title').hidden = true; controls.on = true; cam.yaw = CAMPS[game.camp].look; cam.snap(game.me.p); view.focus(); }
let bigT = 0; const shout = (t, s = 2.2) => { $('#big').textContent = t; $('#big').classList.add('on'); bigT = s; };

/** 仲間がつかんでいる点、のばしている手の先。 */
function mateHand(m, i) {
  const o = m.pose, g = o.grips[i], s = shoulderOf(CONFIG, m.p, m.q, i); if (!g) return o.reach[i] ? { on: true, grip: false, p: add(s, aim(o.yaw, o.pitch), CONFIG.arm.length * 0.95) } : { on: false };
  if (g.type === 's') return { on: true, grip: true, p: g.p }; if (g.type === 'h') { const h = sim.handle(g.id); return h ? { on: true, grip: true, p: [h.a[0] + (h.b[0] - h.a[0]) * g.k, h.a[1] + (h.b[1] - h.a[1]) * g.k, h.a[2] + (h.b[2] - h.a[2]) * g.k] } : { on: false }; }
  if (g.type === 'c') { const t = sim.thing(g.id); return t ? { on: true, grip: true, p: add(t.box.c, turn(t.box.q, g.local)) } : { on: false }; }
  const q = g.id === sim.id ? game.me : sim.mates.get(g.id); return q ? { on: true, grip: true, p: add(q.p, turn(q.q, g.local)) } : { on: false };
}
const near = (p) => { const d = Math.hypot(p[0] - game.me.p[0], p[1] - game.me.p[1], p[2] - game.me.p[2]); return Math.max(0, 1 - d / 22); };
/** 起きたことに、音・けむり・文字を付ける。 */
function react(e) {
  const p = game.me.p, foot = [p[0], p[1] - 0.8, p[2]];
  if (e.type === 'flag') { if (e.key === 'b') { sound.play('latch'); shout('橋がかかった！'); } else if (e.key === 't') { sound.play('timber'); shout('たおれるぞー！'); } else if (e.key === 'f') { sound.play('bell'); sound.done = true; gadgets.strike(); shout('ゴーーーン', 4); endT = 5.5; } else if (e.key[0] === 'c') { sound.play('camp'); shout(e.key === 'c7' ? '全員、頂上へ！' : game.n > 1 ? '全員そろった' : '野営地に着いた', 1.7); } return; }
  if (e.type === 'docked') { if (near(sim.thing('c').box.c) > 0.3) { sound.play('latch'); smoke(sim.thing('c').box.c, 8, 1.4); if (e.had) shout('ぴったり！', 1.4); } return; }
  if (e.type === 'reset') { $('#end').hidden = true; sound.done = false; endT = 0; return; }
  if (e.type === 'place') { cam.yaw = e.look; cam.pitch = CONFIG.camera.pitch; cam.snap(game.me.p); return; }
  if (e.type === 'land' || e.type === 'splat') { mine.hit = Math.min(5, (e.hit ?? 12) * 0.5); smoke(foot, e.type === 'splat' ? 12 : 5, e.type === 'splat' ? 1.7 : 1); } if (e.type === 'climbed') smoke(foot, 3); if (e.type === 'bonk') smoke(p, 8, 1.6);
  sound.play(e.type);
}
game.me.warp([game.me.p[0], 0, game.me.p[2]], 0.25); // はじめの画面では、こちらを向いて立つ
let endT = 0; const mine = { hit: 0 };
function finish() {
  const t = Math.round(goal.took), list = [{ id: net.db?.uid ?? 'solo', name: net.code ? net.who.name : 'あなた', color: net.who?.color ?? party.color(), falls: game.me.falls, helps: game.helps }, ...(net.code ? [...net.others.values()].map((o) => ({ name: o.name, color: o.color, falls: o.body?.falls ?? 0, helps: o.body?.helps ?? 0 })) : [])];
  $('#end p').textContent = `${game.n > 1 ? `${game.n}人で` : ''}${Math.floor(t / 60)}分${t % 60}秒。霧が晴れて、遠くの山まで見える。`; $('#end ul').replaceChildren(...list.map((p) => { const li = document.createElement('li'), d = document.createElement('i'), n = document.createElement('b'); d.style.background = css(COLORS[p.color]); n.textContent = p.name; li.append(d, n, `ころんだ ${p.falls}回`, ...(game.n > 1 ? [`　持ち上げた ${p.helps}回`] : [])); return li; })); $('#end').hidden = false;
}

/** ゲームを dt 秒進める。描画とは分けてあるので、画面が裏にあっても試験から進められる。 */
export function tick(dt) {
  const inp = controls.take(dt), playing = body.classList.contains('play'), heading = Math.hypot(inp.x, inp.y) > 0.4 && inp.y > -0.5 && !game.me.hands.some((h) => h.grip) ? cam.yaw - Math.atan2(inp.x, inp.y) : null; cam.look(inp, dt, controls.idle, body.classList.contains('touch') ? heading : null);
  const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw); let cmd = { x: s * inp.y - c * inp.x, z: c * inp.y + s * inp.x, yaw: cam.yaw, pitch: cam.reach, jump: inp.jump, hands: inp.hands };
  if (window.__game?.auto) { cmd = window.__game.auto(dt); if (playing && !goal.done) { cam.yaw = wrap(cam.yaw + wrap(cmd.yaw - cam.yaw) * Math.min(1, dt * 2.2)); } } if (!playing) cmd = { x: 0, z: 0, yaw: 0.25, pitch: 1.1, jump: false, hands: [Math.sin(time * 0.8) > 0.55, false] }, game.me.faced = 0.25;
  if (goal.done && controls.idle > 2.5 && playing) cam.gaze(dt);
  game.tick(dt, cmd); for (const e of game.events.splice(0)) react(e);
  if (bigT > 0 && (bigT -= dt) <= 0) $('#big').classList.remove('on'); if (endT > 0 && (endT -= dt) <= 0 && goal.done) finish(); time += dt;
}
let time = 0; const v3 = new THREE.Vector3(), o3 = new THREE.Object3D();
const project = (p, up) => { v3.set(p[0], p[1] + up, p[2]).project(cam.cam); return v3.z > 1 ? null : [((v3.x + 1) / 2) * innerWidth, ((1 - v3.y) / 2) * innerHeight]; };
/** dt 秒ぶん見た目を進めて、1 枚描く。 */
export function draw(dt) {
  const me = game.me, playing = body.classList.contains('play'), touch = body.classList.contains('touch'), keep = new Set(['me']), people = [], now = game.now;
  const show = (id, color, s) => { let f = figures.get(id); if (!f) { f = new Figure(scene, color); f.onStep = id === 'me' ? () => sound.play('step') : null; figures.set(id, f); } f.paint(color); f.update(s, dt); };
  const color = net.who && net.code ? net.who.color : party.color(), gy = me.ground ? me.p[1] - me.ground.t : me.p[1] - 0.84; show('me', COLORS[color], { p: me.p, q: me.q, yaw: sim.me.faced ?? me.yaw, hands: me.hands.map((h) => ({ on: h.state !== 'idle', grip: !!h.grip, p: h.p })), ground: me.grounded, groundY: gy, limp: me.limp > 0, strain: me.strain || (me.flex && me.climbing > 0) || me.lift, phase: me.phase, moving: me.moving, hit: mine.hit }); mine.hit = 0; people.push({ p: me.p, camp: game.camp, css: css(COLORS[color]) });
  if (net.code) for (const o of net.others.values()) { const m = sim.mates.get(o.id.slice(-4)); if (!m) continue; const q = m.pose, sp = Math.hypot(m.v[0], m.v[2]); keep.add(o.id); o.phase = (o.phase ?? 0) + dt * (sp > 0.3 ? 4 + sp * 1.7 : 0); show(o.id, COLORS[o.color], { p: m.p, q: m.q, yaw: q.face, hands: [mateHand(m, 0), mateHand(m, 1)], ground: q.ground, groundY: m.p[1] - 0.84, limp: q.limp, strain: q.lift, phase: o.phase, moving: sp }); people.push({ p: m.p, camp: q.camp, css: css(COLORS[o.color]) }); hud.tag(o.id, o.name, project(m.p, 1.05), o.bubble && o.bubble.until > now ? PHRASES[o.bubble.i] : ''); }
  const own = net.bubble && net.bubble.until > now ? PHRASES[net.bubble.i] : ''; if (own) keep.add('me'); hud.tag('me', '', own ? project(me.p, 1.05) : null, own);
  for (const [id, f] of figures) if (!keep.has(id)) { f.dispose(); figures.delete(id); } hud.drop(keep);
  gadgets.lines.forEach((l, i) => { const id = `h${3 + i}`; l.held = me.hands.some((h) => h.grip?.id === id) || [...sim.mates.values()].some((m) => m.pose.grips.some((g) => g?.id === id)); }); mountain.solo.visible = sim.alone; gadgets.update(dt, goal, time);
  if (playing) cam.update(me.p, sim.space, dt); else { cam.at.set(0, 1.6, -1); const a = Math.sin(time * 0.13) * 0.3 + 0.12, d = innerHeight > innerWidth ? 5.2 : 4.3; cam.cam.position.set(me.p[0] + Math.sin(a) * d, 1.25, me.p[2] + Math.cos(a) * d); cam.cam.lookAt(me.p[0] + (innerHeight > innerWidth ? 0 : innerHeight < 481 ? 2.1 : 0.2), innerHeight > innerWidth ? 1.0 : 1.75, me.p[2]); }
  bits.forEach((b, i) => { b.t += dt; b.v[1] -= dt * 1.1; for (let k = 0; k < 3; k++) b.p[k] += b.v[k] * dt; o3.position.set(...b.p); o3.scale.setScalar(b.s * (1 + b.t * 3) * Math.max(0, 1 - b.t / 0.7)); o3.updateMatrix(); dust.setMatrixAt(i, o3.matrix); }); dust.count = bits.length; dust.instanceMatrix.needsUpdate = true; while (bits.length && bits[0].t > 0.7) bits.shift();
  sky.update(dt, time, me.p, cam.cam.position, goal.done ? 1 : 0); if (playing) { hud.update(dt, game, people, touch); body.classList.toggle('learned', game.camp > 1); } sound.update(me.p[1]);
  me.hands.forEach((h, i) => { const b = $(`#hand${i}`), c = h.grip ? 'grip' : h.state === 'reach' ? 'reach' : ''; if (b.className !== c) { b.className = c; b.lastElementChild.textContent = h.grip ? '離す' : i ? '右手' : '左手'; } }); const lift = me.grounded && me.hands.some((h) => h.grip && !h.grip.air && (h.grip.type === 'c' || h.grip.type === 'm')), j = $('#jump'), label = lift ? (me.lift ? 'おろす' : '持ち上げる') : '跳ぶ'; if (j.firstElementChild.textContent !== label) { j.firstElementChild.textContent = label; j.className = lift ? 'lift' : ''; }
  $('#talk').hidden = !net.code; if (!net.code) $('#say').classList.remove('on'); $('#catch').hidden = game.behind < CONFIG.rules.behind; renderer.render(scene, cam.cam);
}
let last = performance.now(), sum = 0, count = 0;
const frame = (t) => { requestAnimationFrame(frame); if (window.__game.hold) return; const dt = Math.max(0, Math.min(0.1, (t - last) / 1000)); last = t; tick(dt); draw(dt); sum += dt * 1000; if (++count >= 90) { if (res.step(sum / count)) resize(); sum = count = 0; } }; // 最初の dt は負になることがあるので 0 で止める
// 別のアプリやタブへ移ると、この画面は止まる。つかんだまま固まると仲間が荷箱を動かせないので、手を放してから離れる
document.addEventListener('visibilitychange', () => { if (!document.hidden || window.__game.hold) return; controls.release(); game.tick(1 / 60, { x: 0, z: 0, yaw: cam.yaw, pitch: 0.3, jump: false, hands: [false, false] }); if (net.code) net.send(game.pose()); });
/** 試験用の取っ手。hold: 自動で進めるのを止める、auto: 操作の代わり。 */
window.__game = { game, net, sim, goal, tick, draw, cam, controls, renderer, scene, sky, gadgets, figures, sound, party, begin, CONFIG, THREE, holdPoint, hold: false, auto: null };
requestAnimationFrame(frame);
if (query.has('bots') || query.has('auto')) import('./dev/bots.js').then((m) => m.start(window.__game, query)); // dev/ は公開用に入らない

/** 操作。パソコンはマウスとキー、スマホは左の指で歩き、右の指で見回し、二つの手のボタンを押す。 */
import { CONFIG } from '../config.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Controls {
  /** @param {{view:HTMLElement, stick:HTMLElement, hands:HTMLElement[], jump:HTMLElement}} ui @param {{gripping:(i:number)=>boolean}} state */
  constructor(ui, state) {
    this.ui = ui; this.state = state; this.keys = new Set(); this.dx = this.dy = this.wheel = 0; this.jump = false; this.stick = { x: 0, y: 0 }; this.on = false; this.mouse = [false, false]; this.key = [false, false]; this.want = [false, false]; this.press = [null, null]; this.looks = new Map(); this.base = null; this.idle = 0; this.pinch = 0;
    const el = ui.view, typing = (e) => e.target.matches?.('input');
    addEventListener('keydown', (e) => { if (typing(e) || e.metaKey || e.ctrlKey || !this.on) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (e.repeat) return; this.keys.add(e.code); if (e.code === 'Space') this.jump = true; if (e.code === 'KeyQ') this.key[0] = true; if (e.code === 'KeyE') this.key[1] = true; });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.code === 'KeyQ') this.key[0] = false; if (e.code === 'KeyE') this.key[1] = false; });
    addEventListener('blur', () => this.release()); el.addEventListener('contextmenu', (e) => e.preventDefault());
    // --- マウス: 一度押すと固定。固定中は左右のボタンが左手と右手
    const touchy = (e) => e.pointerType === 'touch' || document.body.classList.contains('touch');
    el.addEventListener('mousedown', (e) => { if (!this.on || document.body.classList.contains('touch')) return; if (document.pointerLockElement !== el) { this.drag = true; el.requestPointerLock?.()?.catch?.(() => {}); return; } if (e.button === 0) this.mouse[0] = true; if (e.button === 2) this.mouse[1] = true; });
    addEventListener('mouseup', (e) => { this.drag = false; if (e.button === 0) this.mouse[0] = false; if (e.button === 2) this.mouse[1] = false; });
    addEventListener('mousemove', (e) => { if (document.body.classList.contains('touch') || !this.on) return; if (this.drag || document.pointerLockElement === el) { this.dx += e.movementX; this.dy += e.movementY; } });
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== el) this.mouse = [false, false]; });
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.wheel += Math.sign(e.deltaY); }, { passive: false });
    // --- 指
    el.addEventListener('pointerdown', (e) => { if (!touchy(e) || !this.on) return; e.preventDefault(); if (!this.base && e.clientX < innerWidth * CONFIG.touch.stickZone) { this.base = { id: e.pointerId, x: e.clientX, y: e.clientY }; this.steer(e); } else this.looks.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
    ui.hands.forEach((b, i) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!this.on || this.press[i]) return; try { b.setPointerCapture(e.pointerId); } catch { /* もう離れている指 */ } const held = state.gripping(i); this.press[i] = { id: e.pointerId, t: performance.now(), held }; this.looks.set(e.pointerId, { x: e.clientX, y: e.clientY, hand: true }); this.want[i] = !held; }));
    ui.jump.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!this.on) return; this.jump = true; this.looks.set(e.pointerId, { x: e.clientX, y: e.clientY, hand: true }); });
    addEventListener('pointermove', (e) => { if (!touchy(e)) return; if (this.base?.id === e.pointerId) return this.steer(e); const p = this.looks.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; const free = [...this.looks.values()].filter((q) => !q.hand); if (free.length >= 2 && !p.hand) { const d = Math.hypot(free[0].x - free[1].x, free[0].y - free[1].y); if (this.pinch) this.wheel += (this.pinch - d) * 0.03; this.pinch = d; return; } this.dx += dx * CONFIG.touch.look; this.dy += dy * CONFIG.touch.look; });
    for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { if (this.base?.id === e.pointerId) { this.base = null; this.stick = { x: 0, y: 0 }; ui.stick.hidden = true; } this.looks.delete(e.pointerId); this.pinch = 0; this.press.forEach((p, i) => { if (p?.id !== e.pointerId) return; this.press[i] = null; if (this.want[i] && !state.gripping(i)) this.off = this.off ?? [0, 0], this.off[i] = Math.max(0.05, 0.38 - (performance.now() - p.t) / 1000); }); });
  }
  steer(e) {
    const b = this.base, c = CONFIG.touch, far = c.radius * c.pull; let dx = e.clientX - b.x, dy = e.clientY - b.y; const d = Math.hypot(dx, dy); if (d > far) { const k = 1 - far / d; b.x += dx * k; b.y += dy * k; dx -= dx * k; dy -= dy * k; } // 大きく引くと輪がついてくるので、すぐ折り返せる
    const l = Math.hypot(dx, dy), m = clamp((l / c.radius - c.dead) / (1 - c.dead), 0, 1); this.stick = l > 0 ? { x: (dx / l) * m, y: (-dy / l) * m } : { x: 0, y: 0 }; const s = this.ui.stick; s.style.left = `${b.x}px`; s.style.top = `${b.y}px`; s.firstElementChild.style.transform = `translate(${clamp(dx, -46, 46)}px,${clamp(dy, -46, 46)}px)`; s.hidden = false;
  }
  release() { this.keys.clear(); this.mouse = [false, false]; this.key = [false, false]; this.want = [false, false]; this.press = [null, null]; this.base = null; this.looks.clear(); this.stick = { x: 0, y: 0 }; this.drag = false; this.ui.stick.hidden = true; }
  /**
   * このコマの操作。hands は「出していたいか」。
   * スマホの手: つかむと指を離してもつかんだまま。もう一度さわると離し、押しつづけるとすぐ次をつかみに行く(壁登り用)。
   */
  take(dt) {
    const k = (a, b) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0); let x = this.stick.x + k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), y = this.stick.y + k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'); const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    for (let i = 0; i < 2; i++) { const p = this.press[i]; if (p?.held && !this.want[i] && performance.now() - p.t > 170) { this.want[i] = true; p.held = false; } if (this.off?.[i] > 0 && (this.off[i] -= dt) <= 0 && !p && !this.state.gripping(i)) this.want[i] = false; if (!p && this.want[i] && !(this.off?.[i] > 0) && !this.state.gripping(i)) this.want[i] = false; }
    const o = { x, y, dx: this.dx, dy: this.dy, wheel: this.wheel, jump: this.jump, hands: [0, 1].map((i) => this.want[i] || this.mouse[i] || this.key[i]) }; this.idle = this.dx || this.dy ? 0 : this.idle + dt; this.dx = this.dy = this.wheel = 0; this.jump = false; return o;
  }
}

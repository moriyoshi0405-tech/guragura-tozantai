/** 「いっしょに遊ぶ」の画面: 名前・色・部屋コード・招待リンク・ひとこと。 */
import { COLOR_NAMES, COLORS, freeColor, newCode, PHRASES, readCode, readName } from './protocol.js';

export const css = (c) => `#${c.toString(16).padStart(6, '0')}`;
/** 友だちを同じ部屋へ招くリンク。?room= は盤遊びのロビーからの引きつぎとも同じ名前。 */
export function inviteUrl(href, code, local) { const u = new URL(href); u.hash = ''; u.search = ''; u.searchParams.set('room', code); if (local) u.searchParams.set('db', 'local'); return u.toString(); }

/** @param {import('./session.js').Session} net @param {{prefix:string, local:boolean, enter:() => void, exit:() => void, joined:() => void}} o enter: 入る直前、exit: 出た(入れなかった)あと、joined: 入れたあと */
export function panel(net, o) {
  const $ = (s) => document.querySelector(s), box = $('#party'), open = $('#open-party'), note = $('#note');
  // 盤遊びに置くと、ほかのゲームと保存場所が共通になる。名前の前にゲームの印を付ける
  const keep = (k, v) => { try { localStorage.setItem(`${o.prefix}_${k}`, v); } catch { /* 保存できない設定 */ } }, kept = (k) => { try { return localStorage.getItem(`${o.prefix}_${k}`); } catch { return null; } };
  let color = Number(kept('color')) || 0, busy = false;
  if (!COLORS[color]) color = 0;
  $('#who').value = kept('name') ?? ''; $('#code').value = readCode(new URLSearchParams(location.search).get('room'));
  const show = (on) => { box.hidden = !on; document.body.classList.toggle('panel', on); open.setAttribute('aria-expanded', on); };
  const button = (text, act, cls = 'pill') => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text; b.addEventListener('click', act); return b; };
  COLORS.forEach((c, i) => { const b = button('', () => { color = i; o.dye?.(); keep('color', i); if (net.code) { net.who.color = i; net.sent = ''; } draw(); }, ''); b.style.background = css(c); b.title = COLOR_NAMES[i]; b.setAttribute('aria-label', `色：${COLOR_NAMES[i]}`); $('#colors').append(b); });
  PHRASES.forEach((p, i) => $('#say').append(button(p, () => { net.say(i); $('#say').classList.remove('on'); })));
  const draw = () => {
    const on = !!net.code;
    $('#before').hidden = $('#rooms').hidden = on; $('#after').hidden = $('#talk').hidden = !on;
    [...$('#colors').children].forEach((b, i) => b.setAttribute('aria-pressed', i === color));
    open.textContent = on ? `${net.code}・${net.others.size + 1}人` : '友だちと';
    if (!on) return;
    $('#room').textContent = net.code;
    $('#members').replaceChildren(...[{ name: `${net.who.name}（自分）`, color: net.who.color }, ...net.others.values()].map((p) => { const e = document.createElement('li'), d = document.createElement('i'); d.style.background = css(COLORS[p.color]); e.append(d, p.name); return e; })); // 名前は必ず文字として入れる(innerHTML は使わない)
    if (!busy) note.textContent = net.online ? '' : '通信が切れています。つながり直すのを待っています。';
  };
  const go = async (code) => {
    if (busy) return;
    if (!code) { note.textContent = '部屋コードは6文字です。'; return; }
    busy = true; note.textContent = 'つないでいます…';
    const name = readName($('#who').value); keep('name', name); $('#who').value = name;
    try {
      o.enter(); const taken = await net.join(code, { name, color }); o.joined();
      if (kept('color') === null) { color = freeColor(taken, color); net.who.color = color; net.sent = ''; }
      note.textContent = ''; if (taken.length || net.others.size) show(false);
      const u = new URL(location.href); u.searchParams.set('room', code); history.replaceState(null, '', u);
    } catch (e) { o.exit(); note.textContent = /[ぁ-ん]/.test(e.message) ? e.message : 'つながりませんでした。この場所からは通信できないか、通信が切れています。'; console.warn('room', e.message); }
    busy = false; draw();
  };
  open.addEventListener('click', () => show(box.hidden)); $('#close').addEventListener('click', () => show(false));
  $('#make').addEventListener('click', () => go(newCode())); $('#enter').addEventListener('submit', (e) => { e.preventDefault(); go(readCode($('#code').value)); });
  $('#leave').addEventListener('click', async () => { await net.leave(); o.exit(); const u = new URL(location.href); u.searchParams.delete('room'); history.replaceState(null, '', u); draw(); });
  $('#copy').addEventListener('click', async () => {
    const url = inviteUrl(location.href, net.code, o.local), here = /^(localhost|127\.|\[::1\])/.test(location.hostname);
    try { await navigator.clipboard.writeText(url); note.textContent = here ? 'コピーしました。いまの場所はこのMacの中なので、このMacでだけ開けます。' : '招待リンクをコピーしました。'; } catch { note.textContent = url; }
  });
  addEventListener('pagehide', () => net.leave()); net.onChange = draw; draw();
  if ($('#code').value) show(true);
  return { show, color: () => color, keep, kept };
}

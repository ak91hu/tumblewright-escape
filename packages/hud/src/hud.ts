import { icon, type IconName } from './icons.ts';

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const cap = (key: string, wide = false) => `<kbd class="cap${wide || key.length > 1 ? ' wide' : ''}">${esc(key)}</kbd>`;

export interface Step { text: string; state: 'done' | 'now' | 'todo' }
export interface Objective { kicker: string; title: string; steps: Step[] }
export interface Breath { label: string; value: number; bpm: number; water: string; low: boolean }
export interface Rhythm { label: string; hint: string; key: string; streak: number; hold: boolean }
export interface Hold { key: string; kicker: string; label: string; detail?: string; versus?: [string, string]; done?: boolean }
export interface Prompt { key: string; label: string; detail?: string }
export interface Marker { id: string; label: string; distance?: string; tone: 'brass' | 'signal' }
export interface Notice { kicker: string; title: string; detail?: string; icon: IconName }
export interface Subtitle { who?: string; text: string }
export interface Lock { label: string; state: 'done' | 'now' | 'locked' }
export interface Workstation { kicker: string; title: string; link: string; locks: Lock[]; code?: { label: string; check: string; value?: string } }
/** Stands for the key `code`: `bar` is a small one without a visible text. */
export interface HudButton { code: string; icon: IconName; label: string; place: 'bar' | 'main' | 'side' | 'back' }
export interface Inspect { kicker: string; title: string; text: string; transcript?: [string, string]; icon: IconName }

/**
 * The heads-up display: plain DOM over the 3D view. Text slots are rewritten only when their content changes; values
 * that change in every frame are CSS variables or transforms.
 */
export class Hud {
  root: HTMLElement;
  /** What can be used becomes a button. It names its key in `data-code`; the game listens. */
  touch = false;
  onCode?: (code: string) => Promise<string | undefined>;
  #slots = new Map<string, { el: HTMLElement; html: string }>();
  #noticeTimer?: ReturnType<typeof setTimeout>;
  #markers = new Map<string, HTMLElement>();

  constructor(host: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'tw hud';
    host.append(this.root);
    for (const id of ['scrim', 'alert', 'bars', 'objective', 'elapsed', 'compass', 'station', 'notice', 'voicemail', 'markers', 'brackets', 'prompts', 'hold', 'rhythm', 'breath', 'chips', 'subtitle', 'keys', 'chapter', 'inspect', 'pill', 'reticle', 'buttons']) {
      const el = document.createElement('div');
      el.className = `s-${id}`;
      el.hidden = true;
      this.root.append(el);
      this.#slots.set(id, { el, html: '' });
    }
    this.#el('subtitle').setAttribute('role', 'status');
    this.#el('notice').setAttribute('role', 'status');
    this.#el('objective').setAttribute('aria-live', 'polite');
    this.#set('scrim', ' ');
  }
  #el(id: string) { return this.#slots.get(id)!.el; }
  #set(id: string, html: string | undefined) {
    const s = this.#slots.get(id)!;
    s.el.hidden = !html;
    if (html === undefined || html === s.html) return;
    s.el.innerHTML = s.html = html;
  }
  set visible(on: boolean) { this.root.hidden = !on; }

  objective(o?: Objective) {
    this.#set('objective', o && `<p class="kicker">${icon('key')}${esc(o.kicker)}</p><h2>${esc(o.title)}</h2><ul>${o.steps.map((s) => `<li class="${s.state}"><i>${s.state === 'done' ? icon('check') : ''}</i><span>${esc(s.text)}</span></li>`).join('')}</ul>`);
  }
  elapsed(label?: string, value = '') { this.#set('elapsed', label && `<span class="label">${esc(label)}</span><b>${esc(value)}</b>`); }
  breath(b?: Breath) {
    const n = 12, on = b ? Math.ceil((b.value / 100) * n) : 0;
    this.#el('breath').classList.toggle('low', Boolean(b?.low));
    this.#set('breath', b && `<p>${icon('lungs')}<span class="label">${esc(b.label)}</span><b>${Math.round(b.value)}%</b></p><div class="cells" role="meter" aria-label="${esc(b.label)}" aria-valuenow="${Math.round(b.value)}">${Array.from({ length: n }, (_, i) => `<i${i < on ? ' class="on"' : ''}></i>`).join('')}</div><p class="vitals"><span>${icon('heart')}${Math.round(b.bpm)} bpm</span><span>${icon('drop')}${esc(b.water)}</span></p>`);
  }
  /** `at` and `target` run from 0 to 1 along the bar. */
  rhythm(r?: Rhythm, at = 0, target = 0.8) {
    this.#set('rhythm', r && `<p><span class="label">${esc(r.label)}</span><span>${esc(r.hint)}</span><span class="dots">${[0, 1, 2].map((i) => `<i${i < r.streak ? ' class="on"' : ''}></i>`).join('')}</span></p><div class="beat">${cap(r.key, true)}<div class="track${r.hold ? ' hold' : ''}">${Array.from({ length: 6 }, (_, i) => `<i style="left:${i * 20}%"></i>`).join('')}<em></em><b></b></div></div>`);
    const s = this.#el('rhythm').style;
    s.setProperty('--at', String(at));
    s.setProperty('--target', String(target));
  }
  rhythmFeedback(kind: 'hit' | 'miss') {
    const el = this.#el('rhythm');
    el.classList.remove('hit', 'miss');
    void el.offsetWidth;
    el.classList.add(kind);
  }
  prompts(list: Prompt[]) { this.#set('prompts', list.length ? list.map((p) => `${this.touch ? `<button class="prompt" data-code="Key${p.key}">${icon(({ E: 'hand', G: 'hand', R: 'arrow' } as Record<string, IconName>)[p.key] ?? 'eye', '1.5em')}` : `<div class="prompt">${cap(p.key)}`}<div><b>${esc(p.label)}</b>${p.detail ? `<small>${esc(p.detail)}</small>` : ''}</div>${this.touch ? '</button>' : '</div>'}`).join('') : undefined); }
  hold(h?: Hold, progress = 0) {
    this.#el('hold').classList.toggle('done', Boolean(h?.done));
    this.#set('hold', h && `${this.touch ? `<button class="ring" data-code="Key${h.key}" aria-label="${esc(h.label)}">` : '<div class="ring">'}<svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="36"/><circle class="arc" cx="40" cy="40" r="36" pathLength="100"/></svg>${h.done ? icon('check', '1.6em') : this.touch ? icon('hand', '2em') : cap(h.key)}${this.touch ? '</button>' : '</div>'}<div><span class="label">${esc(h.kicker)}</span><b>${esc(h.label)}</b>${h.detail ? `<small>${esc(h.detail)}</small>` : ''}${h.versus ? `<div class="versus"><span>${esc(h.versus[0])}</span><span>${esc(h.versus[1])}</span><div class="cells">${'<i></i>'.repeat(10)}</div></div>` : ''}</div>`);
    const el = this.#el('hold');
    el.style.setProperty('--p', String(progress));
    if (h?.versus) el.querySelectorAll('.versus .cells i').forEach((c, i) => c.classList.toggle('on', i < Math.round(progress * 10)));
  }
  /** Corner frame around something that can be touched, in CSS pixels. */
  brackets(box?: { x: number; y: number; w: number; h: number }) {
    this.#set('brackets', box && '<i></i><i></i><i></i><i></i>');
    if (box) this.#el('brackets').style.cssText = `left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px`;
  }
  markers(list: (Marker & { x: number; y: number; edge: boolean })[]) {
    const host = this.#el('markers');
    host.hidden = !list.length;
    for (const [id, el] of this.#markers) if (!list.some((m) => m.id === id)) { el.remove(); this.#markers.delete(id); }
    for (const m of list) {
      let el = this.#markers.get(m.id);
      if (!el) { el = document.createElement('div'); el.innerHTML = '<i></i><p><span></span><b></b></p>'; host.append(el); this.#markers.set(m.id, el); }
      el.className = `marker ${m.tone}${m.edge ? ' edge' : ''}`;
      el.style.transform = `translate(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px)`;
      const [label, distance] = el.querySelectorAll<HTMLElement>('span, b');
      if (label.textContent !== m.label) label.textContent = m.label;
      if (distance.textContent !== (m.distance ?? '')) distance.textContent = m.distance ?? '';
    }
  }
  /** Names of the eight directions, clockwise from north. */
  winds = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  /** Heading in degrees clockwise from north; the target is a search area, never the answer. */
  compass(heading?: number, target?: { label: string; distance: string; bearing: number }) {
    if (heading === undefined) { this.#set('compass', undefined); return; }
    const marks: string[] = [];
    for (let a = -90; a < 450; a += 15) { const k = (((a / 45) % 8) + 8) % 8; marks.push(`<i style="left:${a / 1.8}%"${a % 45 ? '' : ' class="big"'}>${a % 45 ? '' : `<b${k === 0 ? ' class="north"' : ''}>${esc(this.winds[k])}</b>`}</i>`); }
    this.#set('compass', `<div class="pointer"></div><div class="window"><div class="tape">${marks.join('')}</div></div><div class="goal"><i></i><p><span></span><b></b></p></div>`);
    const el = this.#el('compass'), h = ((heading % 360) + 360) % 360;
    el.style.setProperty('--h', String(h / 1.8));
    const goal = el.querySelector<HTMLElement>('.goal')!;
    goal.hidden = !target;
    if (target) {
      const off = ((((target.bearing - h + 180) % 360) + 360) % 360) - 180;
      el.style.setProperty('--g', String(Math.max(-0.5, Math.min(0.5, off / 125))));
      const [label, distance] = goal.querySelectorAll<HTMLElement>('span, b');
      if (label.textContent !== target.label) label.textContent = target.label;
      if (distance.textContent !== target.distance) distance.textContent = target.distance;
    }
  }
  subtitle(s?: Subtitle) { this.#set('subtitle', s && `<div>${s.who ? `<span class="label">${esc(s.who)}</span>` : ''}<p${s.who ? '' : ' class="caption"'}>${esc(s.text)}</p></div>`); }
  notice(n: Notice, ms = 4000) {
    clearTimeout(this.#noticeTimer);
    this.#set('notice', undefined);
    this.#slots.get('notice')!.html = '';
    this.#set('notice', `<i>${icon(n.icon, '1.4em')}</i><div><span class="label">${esc(n.kicker)}</span><b>${esc(n.title)}</b>${n.detail ? `<small>${esc(n.detail)}</small>` : ''}</div>`);
    this.#noticeTimer = setTimeout(() => this.#set('notice', undefined), ms);
  }
  voicemail(v?: { kicker: string; name: string }, progress = 0) {
    const n = 38;
    this.#set('voicemail', v && `<i>${icon('phone', '1.4em')}</i><div><span class="label"></span><b>${esc(v.name)}</b><div class="wave">${Array.from({ length: n }, (_, i) => `<i style="height:${Math.round(22 + 78 * Math.abs(Math.sin(i * 1.9) * Math.cos(i * 0.37)))}%"></i>`).join('')}</div></div>`);
    if (!v) return;
    const el = this.#el('voicemail');
    el.querySelector('.label')!.textContent = v.kicker;
    el.querySelectorAll('.wave i').forEach((b, i) => b.classList.toggle('on', i / n < progress));
  }
  chips(list: { icon: IconName; text: string; tone?: 'signal' }[], detail = '') { this.#set('chips', list.length ? `<p>${list.map((c) => `<span class="chip ${c.tone ?? ''}">${icon(c.icon)}${esc(c.text)}</span>`).join('')}</p>${detail ? `<small>${esc(detail)}</small>` : ''}` : undefined); }
  keys(list: [string[], string][]) { this.#set('keys', list.length ? list.map(([k, label]) => `<span>${k.map((x) => cap(x)).join('')}${esc(label)}</span>`).join('') : undefined); }
  buttons(list: HudButton[]) {
    this.#set('buttons', list.length ? (['back', 'bar', 'side', 'main'] as const).map((place) => { const own = list.filter((b) => b.place === place); return own.length ? `<div class="t-${place}">${own.map((b) => `<button data-code="${b.code}" aria-label="${esc(b.label)}">${icon(b.icon, '1.5em')}<span>${esc(b.label)}</span></button>`).join('')}</div>` : ''; }).join('') : undefined);
  }
  pill(text?: string, name: IconName = 'bulb') { this.#set('pill', text && `${icon(name)}<span>${esc(text)}</span>`); }
  reticle(on: boolean) { this.#set('reticle', on ? ' ' : undefined); }
  alert(level: number) { this.#set('alert', level > 0 ? ' ' : undefined); this.#el('alert').style.setProperty('--level', String(level)); }
  /** Black bars of a cutscene, with the hold-to-skip ring. */
  bars(b?: { left: string; time: string; key: string; skip: string }, skip = 0) {
    this.#set('bars', b && `<div><p>${icon('check')}<span class="label">${esc(b.left)}</span><b>${esc(b.time)}</b></p>${this.touch ? '<button class="skip" data-code="Space">' : '<p class="skip">'}<span class="skipring"><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="36"/><circle class="arc" cx="40" cy="40" r="36" pathLength="100"/></svg>${this.touch ? icon('arrow') : cap(b.key)}</span>${esc(b.skip)}${this.touch ? '</button>' : '</p>'}</div><div></div>`);
    this.#el('bars').style.setProperty('--p', String(skip));
    this.root.classList.toggle('cinema', Boolean(b));
  }
  chapter(c?: { kicker: string; title: string; detail: string }) { this.#set('chapter', c && `<span class="label">${esc(c.kicker)}</span><h1>${esc(c.title)}</h1><hr><p>${esc(c.detail)}</p>`); }
  station(w?: Workstation) {
    const before = this.#slots.get('station')!.html;
    // What was typed, what was answered and the focus survive a change of the header.
    const old = this.#el('station').querySelector('form'), typed = old?.querySelector('input')?.value ?? '', answer = old?.querySelector('output')?.textContent ?? '', focused = old?.contains(document.activeElement);
    this.#set('station', w && `<div class="who"><p class="kicker">${icon('key')}${esc(w.kicker)}</p><h1>${esc(w.title)}</h1><p class="link">${icon('link')}${esc(w.link)}</p></div><ol class="locks">${w.locks.map((l, i) => `<li class="${l.state}"><i>${l.state === 'done' ? icon('check') : l.state === 'locked' ? icon('lock') : ''}</i><span>0${i + 1} · ${esc(l.label)}</span></li>`).join('')}</ol>${w.code ? `<form class="doorcode"><label for="doorcode">${esc(w.code.label)}</label><div><input id="doorcode" inputmode="numeric" autocomplete="off" maxlength="6" placeholder="– – – – – –" value="${esc(w.code.value ?? '')}"><button class="btn brass">${esc(w.code.check)}</button></div><output role="status"></output></form>` : ''}`);
    if (!w?.code || this.#slots.get('station')!.html === before) return;
    const form = this.#el('station').querySelector('form')!, input = form.querySelector('input')!;
    if (typed) input.value = typed;
    form.querySelector('output')!.textContent = answer;
    if (focused) input.focus();
    input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, ''); form.querySelector('output')!.textContent = ''; });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (input.value.length !== 6) return;
      const said = (await this.onCode?.(input.value)) ?? '';
      // The header may have been drawn again while the server answered.
      const output = this.#el('station').querySelector('output');
      if (output) output.textContent = said;
    });
  }
  inspect(i?: Inspect) {
    this.#set('inspect', i && `<div class="frame"><i></i><i></i><i></i><i></i></div><section><p class="kicker">${icon(i.icon)}${esc(i.kicker)}</p><h1>${esc(i.title)}</h1><p>${esc(i.text)}</p>${i.transcript ? `<hr><span class="label">${esc(i.transcript[0])}</span><b>${esc(i.transcript[1])}</b>` : ''}</section>`);
  }
}

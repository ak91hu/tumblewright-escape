import { cap, esc, type Step } from './hud.ts';
import { icon, type IconName } from './icons.ts';

export interface Control { key: string; label: string; help?: string; type: 'choice' | 'switch' | 'range'; options?: [string, string][]; min?: number; max?: number; step?: number; show?: (v: number) => string }
export interface SettingsPage { id: string; label: string; icon: IconName; controls: Control[]; presets?: boolean }
export interface SettingsModel { title: string; back: string; pages: SettingsPage[]; values: Record<string, unknown>; preview: { label: string; who: string; text: string }; presets: { label: string; note: string; key: string; list: { id: string; name: string; note: string; size: string }[] } }
export interface CaseFile {
  title: string; tabs: { id: string; label: string; icon: IconName; count?: string }[]; elapsed: [string, string]; close: [string, string]; heading: string;
  chapters: { kicker: string; title: string; state: 'done' | 'now' | 'locked'; status: string; steps: Step[] }[];
  side: string; cards: { kind: 'evidence' | 'item'; kicker: string; title: string; detail: string; art: string; strong?: boolean }[]; empty: string;
  /** Everything on paper, to be read again. A table has rows, everything else a text. */
  documents: { id: string; title: string; from: string; text?: string; rows?: string[][] }[]; none: string;
  hints: { heading: string; task: string; texts: string[]; button?: string; wait?: string; cost: string }[];
  pair: { kicker: string; text: string; code: string; note: string; qr: string };
}
export interface EndScreen { kicker: string; title: string; subtitle: string; stats: [string, string, boolean?][]; parts: { label: string; time: string; share: number; tone: 'bone' | 'brass' | 'signal' | 'green' }[]; heading: string; lessons: string[]; bonus?: string; buttons: [string, string, string] }
export interface TitleScreen {
  kicker: string; title: string; tagline: string; items: { act: string; label: string; detail?: string; disabled?: boolean }[]; host: string;
  stream?: { label: string; loaded: string; share: number; text: string }; headphones: string; background?: string; note?: string;
}

/** Full-screen menus. Every screen is one element with native controls; actions are reported through `onAct`. */
export class Screens {
  host: HTMLElement;
  onAct?: (act: string, value?: unknown) => void;
  #el?: HTMLElement;
  /** A button or a slider is pressed. A new one in its place would lose the click and let go of the finger, so the change waits. */
  #held = false;
  #late?: () => void;
  #html = '';
  #name = '';
  #model?: SettingsModel;
  #page = 'accessibility';
  #tab = 'objectives';
  #case?: CaseFile;
  /** The paper that lies open. */
  #paper?: string;
  #back?: HTMLElement;

  constructor(host: HTMLElement) { this.host = host; }
  get current() { return this.#name; }
  close() { if (!this.#el) return; this.#el.remove(); this.#el = undefined; this.#name = this.#html = ''; this.#late = undefined; this.#back?.focus?.(); this.#back = undefined; }

  #open(name: string, label: string, html: string, focus?: string) {
    if (this.#name === name && this.#held) { this.#late = () => this.#open(name, label, html, focus); return; }
    this.#late = undefined;
    if (this.#name === name && this.#html === html) return;
    const same = this.#name === name && this.#el, active = same ? (document.activeElement as HTMLElement | null)?.dataset.id : undefined, scroll = same ? this.#el!.querySelector('.scroll')?.scrollTop : 0;
    if (!same) { this.close(); this.#back = document.activeElement as HTMLElement; }
    const el = same ? this.#el! : document.createElement('div');
    el.className = `tw screen ${name}`;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', label);
    el.innerHTML = this.#html = html;
    if (!same) {
      this.host.append(el);
      el.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (b && !(b as HTMLButtonElement).disabled) this.#act(b.dataset.act!, b.dataset.value); });
      el.addEventListener('input', (e) => { const i = e.target as HTMLInputElement; if (i.type === 'range') { const c = this.#control(i.dataset.key!)!; i.nextElementSibling!.textContent = c.show?.(Number(i.value)) ?? i.value; this.onAct?.('set', { key: i.dataset.key, value: Number(i.value) }); } });
      el.addEventListener('pointerdown', () => {
        this.#held = true;
        // The click comes after the release and may already show something new.
        const free = () => { window.removeEventListener('pointerup', free); window.removeEventListener('pointercancel', free); this.#held = false; setTimeout(() => { if (!this.#held) this.#late?.(); }); };
        window.addEventListener('pointerup', free); window.addEventListener('pointercancel', free);
      });
      // The focus stays inside of the dialog.
      el.addEventListener('keydown', (e) => {
        if (e.key !== 'Tab' || this.#name === 'casefile') return;
        const all = [...el.querySelectorAll<HTMLElement>('button:not(:disabled), input, a[href]')], first = all[0], last = all.at(-1);
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      });
    }
    this.#el = el;
    this.#name = name;
    if (scroll) el.querySelector('.scroll')!.scrollTop = scroll;
    const target = active ? `[data-id="${active}"]` : focus;
    if (target) el.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
  }
  #control(key: string) { return this.#model?.pages.flatMap((p) => p.controls).find((c) => c.key === key); }
  #act(act: string, value?: string) {
    if (act === 'page') { this.#page = value!; this.settings(this.#model!); this.#el!.scrollTop = 0; return; }
    if (act === 'tab') { this.#tab = value!; this.casefile(this.#case!); return; }
    if (act === 'paper') { this.#paper = this.#paper === value ? undefined : value; this.casefile(this.#case!); return; }
    if (act === 'toggle') { this.onAct?.('set', { key: value, value: !this.#model!.values[value!] }); return; }
    if (act === 'choose') { const [key, v] = value!.split('='); this.onAct?.('set', { key, value: v }); return; }
    this.onAct?.(act, value);
  }

  title(t: TitleScreen) {
    this.#open('title', t.title, `${t.background ? `<img class="backdrop" src="${esc(t.background)}" alt="">` : ''}<div class="shade"></div><main>
      <p class="kicker">${icon('key', '1.9em')}${esc(t.kicker)}</p><h1>${esc(t.title)}</h1><p class="tagline">${esc(t.tagline)}</p>
      <nav>${t.items.map((i, k) => `<button data-act="${i.act}" data-id="${i.act}"${k ? '' : ' class="first"'}${i.disabled ? ' disabled' : ''}>${esc(i.label)}${i.detail ? `<small>${esc(i.detail)}</small>` : ''}</button>`).join('')}</nav>
      <footer><span>${esc(t.host)}</span>${t.note ? `<span class="privacy">${esc(t.note)}</span>` : ''}</footer></main>
      <aside>${t.stream ? `<p>${icon('download')}<span class="label">${esc(t.stream.label)}</span><b>${esc(t.stream.loaded)}</b></p><div class="bar"><i style="width:${Math.round(t.stream.share * 100)}%"></i></div><p>${esc(t.stream.text)}</p>` : ''}<p>${icon('headphones')}${esc(t.headphones)}</p></aside>`, 'nav button:not(:disabled)');
  }

  /** A list of actions on a dark ground: pause, chapters, credits. */
  list(name: string, title: string, items: { act: string; value?: string; label: string; detail?: string; disabled?: boolean; /** Address of a picture; the row becomes a tile. */ art?: string }[], text: string[] = [], back?: [string, string]) {
    this.#open(`list ${name}`, title, `<main><h1>${icon('key', '.62em')}${esc(title)}</h1>${text.map((p) => `<p>${esc(p)}</p>`).join('')}<nav>${items.map((i) => `<button class="row${i.art === undefined ? '' : ' tile'}" data-act="${i.act}"${i.value ? ` data-value="${i.value}"` : ''} data-id="${i.act}${i.value ?? ''}"${i.disabled ? ' disabled' : ''}><i class="still">${i.art ? `<img src="${esc(i.art)}" alt="">` : i.art === undefined ? '' : icon('lock', '2em')}</i><span>${esc(i.label)}</span>${i.detail ? `<small>${esc(i.detail)}</small>` : ''}</button>`).join('')}</nav>${back ? `<footer><button class="plainkey" data-act="back">${cap(back[0])}${esc(back[1])}</button></footer>` : ''}</main>`, 'button:not(:disabled)');
  }

  settings(m: SettingsModel) {
    this.#model = m;
    const page = m.pages.find((p) => p.id === this.#page) ?? m.pages[0], v = m.values;
    const control = (c: Control) => {
      const body = c.type === 'switch' ? `<button class="switch" role="switch" aria-checked="${Boolean(v[c.key])}" aria-label="${esc(c.label)}" data-act="toggle" data-value="${c.key}" data-id="${c.key}"><i></i></button>`
        : c.type === 'range' ? `<span class="range"><input type="range" aria-label="${esc(c.label)}" data-key="${c.key}" data-id="${c.key}" min="${c.min}" max="${c.max}" step="${c.step}" value="${v[c.key]}"><output>${esc(c.show?.(Number(v[c.key])) ?? String(v[c.key]))}</output></span>`
          : `<span class="seg" role="group" aria-label="${esc(c.label)}">${c.options!.map(([id, label]) => `<button aria-pressed="${String(v[c.key]) === id}" data-act="choose" data-value="${c.key}=${id}" data-id="${c.key}-${id}">${esc(label)}</button>`).join('')}</span>`;
      return `<div class="row"><div><b>${esc(c.label)}</b>${c.help ? `<small>${esc(c.help)}</small>` : ''}</div>${body}</div>`;
    };
    this.#open('settings', m.title, `<nav><h1>${icon('gear', '.62em')}${esc(m.title)}</h1>${m.pages.map((p) => `<button data-act="page" data-value="${p.id}" data-id="page-${p.id}" aria-current="${p.id === page.id}">${icon(p.icon)}${esc(p.label)}</button>`).join('')}<button class="plainkey" data-act="back" data-id="back">${cap('Esc')}${esc(m.back)}</button></nav>
      <section class="scroll"><span class="label">${esc(page.label)}</span>${page.controls.map(control).join('')}${page.id === 'accessibility' ? `<span class="label">${esc(m.preview.label)}</span><div class="s-subtitle preview"><div><span class="label">${esc(m.preview.who)}</span><p>${esc(m.preview.text)}</p></div></div>` : ''}</section>
      <aside><span class="label">${esc(m.presets.label)}</span><div role="radiogroup" aria-label="${esc(m.presets.label)}">${m.presets.list.map((p) => `<button role="radio" aria-checked="${v[m.presets.key] === p.id}" data-act="choose" data-value="${m.presets.key}=${p.id}" data-id="preset-${p.id}"><i></i><span><b>${esc(p.name)}</b><small>${esc(p.note)}</small></span><em>${esc(p.size)}</em></button>`).join('')}</div><p>${esc(m.presets.note)}</p></aside>`, '[aria-current="true"]');
  }

  casefile(c: CaseFile) {
    this.#case = c;
    const cards = (kind?: 'evidence' | 'item') => { const list = c.cards.filter((x) => !kind || x.kind === kind); return list.length ? list.map((x) => `<article><div class="art">${x.art}</div><div><span class="label${x.kind === 'evidence' ? ' brass' : ''}">${esc(x.kicker)}</span><b>${esc(x.title)}</b><small${x.strong ? ' class="strong"' : ''}>${esc(x.detail)}</small></div></article>`).join('') : `<p class="empty">${esc(c.empty)}</p>`; };
    const main = this.#tab === 'objectives' ? c.chapters.map((x) => `<div class="chapter ${x.state}"><header><span class="label">${esc(x.kicker)}</span><h2>${esc(x.title)}</h2><em>${x.state === 'done' ? icon('check') : x.state === 'locked' ? icon('lock') : ''}${esc(x.status)}</em></header>${x.steps.length ? `<ul>${x.steps.map((s) => `<li class="${s.state}"><i>${s.state === 'done' ? icon('check') : ''}</i><span>${esc(s.text)}</span></li>`).join('')}</ul>` : ''}</div>`).join('')
      : this.#tab === 'hints' ? c.hints.map((h) => `<div class="hintset"><h3>${esc(h.heading)}</h3>${h.texts.map((t, i) => `<p><b>${i + 1}</b>${esc(t)}</p>`).join('')}${h.button ? `<button class="btn line" data-act="hint" data-value="${h.task}" data-id="hint-${h.task}">${icon('bulb')}${esc(h.button)}</button><small>${esc(h.cost)}</small>` : h.wait ? `<small>${esc(h.wait)}</small>` : ''}</div>`).join('') || `<p class="empty">${esc(c.empty)}</p>`
        : this.#tab === 'documents' ? c.documents.map((d) => { const shown = d.id === this.#paper; return `<div class="paper"><button data-act="paper" data-value="${esc(d.id)}" data-id="paper-${esc(d.id)}" aria-expanded="${shown}">${icon('note')}<b>${esc(d.title)}</b><small>${esc(d.from)}</small></button>${shown ? d.rows ? `<table>${d.rows.map((r, i) => `<tr>${r.map((x) => (i ? `<td>${esc(x)}</td>` : `<th>${esc(x)}</th>`)).join('')}</tr>`).join('')}</table>` : `<p>${esc(d.text!)}</p>` : ''}</div>`; }).join('') || `<p class="empty">${esc(c.none)}</p>`
          : cards(this.#tab === 'items' ? 'item' : 'evidence');
    this.#open('casefile', c.title, `<div class="sheet"><nav><h1>${icon('key', '.7em')}${esc(c.title)}</h1>${c.tabs.map((t) => `<button data-act="tab" data-value="${t.id}" data-id="tab-${t.id}" aria-current="${t.id === this.#tab}">${icon(t.icon)}${esc(t.label)}${t.count ? `<em>${esc(t.count)}</em>` : ''}</button>`).join('')}<footer><p><span class="label">${esc(c.elapsed[0])}</span><b>${esc(c.elapsed[1])}</b></p><button class="plainkey" data-act="back" data-id="back">${cap(c.close[0])}${esc(c.close[1])}</button></footer></nav>
      <section class="scroll"><span class="label">${esc(c.tabs.find((t) => t.id === this.#tab)?.label ?? c.heading)}</span>${main}</section>
      <aside><span class="label">${esc(c.side)}</span><div class="scroll">${cards()}</div><div class="pairing"><div class="qr">${c.pair.qr}</div><div><span class="label brass">${esc(c.pair.kicker)}</span><p>${esc(c.pair.text)}</p><b>${esc(c.pair.code)}</b><small>${esc(c.pair.note)}</small></div></div></aside></div>`, '[aria-current="true"]');
  }

  end(e: EndScreen) {
    this.#open('end', e.title, `<div class="shade"></div><main><p class="kicker">${icon('key')}${esc(e.kicker)}</p><h1>${esc(e.title)}</h1><p class="tagline">${esc(e.subtitle)}</p>
      <dl>${e.stats.map(([k, x, brass]) => `<div><dt>${esc(k)}</dt><dd${brass ? ' class="brass"' : ''}>${esc(x)}</dd></div>`).join('')}</dl>
      <div class="split">${e.parts.map((p) => `<div class="${p.tone}" style="flex:${Math.max(0.12, p.share)}"><i></i><span class="label">${esc(p.label)}</span><b>${esc(p.time)}</b></div>`).join('')}</div>
      ${e.bonus ? `<p class="bonus">${icon('star')}${esc(e.bonus)}</p>` : ''}
      <span class="label">${esc(e.heading)}</span><ol>${e.lessons.map((l, i) => `<li><b>0${i + 1}</b>${esc(l)}</li>`).join('')}</ol>
      <nav><button class="btn brass" data-act="new" data-id="new">${icon('replay')}${esc(e.buttons[0])}</button><button class="btn line" data-act="share" data-id="share">${icon('share')}${esc(e.buttons[1])}</button><button class="btn bare" data-act="title" data-id="title">${esc(e.buttons[2])}</button></nav></main>`, '.btn');
  }
}

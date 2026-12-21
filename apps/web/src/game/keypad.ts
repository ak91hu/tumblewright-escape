import { icon } from '@tumblewright/hud';
import { t } from '../i18n';
import { useSession } from '../session';
import { sound } from './audio';

/** The keypad next to Meeting 2, close up: rubber keys, a small display and a light with a text. */
export class Keypad {
  #el = document.createElement('div');
  #pin = '';
  #busy = false;
  #submit: (pin: string) => Promise<boolean>;
  #leave: () => void;
  constructor(host: HTMLElement, { submit, leave }: { submit(pin: string): Promise<boolean>; leave(): void }) {
    this.#submit = submit;
    this.#leave = leave;
    this.#el.className = 'tw keypad';
    this.#el.hidden = true;
    this.#el.setAttribute('role', 'dialog');
    this.#el.tabIndex = -1;
    this.#el.setAttribute('aria-label', t('keypad.title'));
    host.append(this.#el);
    this.#el.addEventListener('click', (e) => { const k = (e.target as HTMLElement).closest<HTMLElement>('[data-k]')?.dataset.k; if (k) this.#press(k); });
    addEventListener('keydown', (e) => {
      if (this.#el.hidden) return;
      if (/^\d$/.test(e.key)) this.#press(e.key);
      else if (e.key === 'Backspace') this.#press('<');
      else if (e.key === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) this.#press('ok');
    });
  }
  show(on: boolean) {
    if (on === !this.#el.hidden) return;
    this.#el.hidden = !on;
    this.#pin = '';
    // The dialog itself takes the focus: with a focused key, Enter would press that key instead of confirming the code.
    if (on) { this.#draw(); this.#el.focus({ preventScroll: true }); }
  }
  #draw() {
    const { pin } = useSession.getState().state!, notes = localStorage.getItem('tw-notes');
    if (!this.#el.firstChild) this.#el.innerHTML = `<h2>${t('keypad.title')}</h2><output aria-live="polite"><small>${t('keypad.pin')}</small><span></span></output><div class="pad">${[...'123456789'].map((d) => `<button data-k="${d}">${d}</button>`).join('')}<button data-k="C" aria-label="${t('keypad.clear')}">C</button><button data-k="0">0</button><button data-k="ok" class="go" aria-label="${t('keypad.ok')}">${icon('check')}</button></div><p class="reader">${icon('badge')}<span>${t('keypad.reader')}</span></p><p class="saved"></p><button class="btn line" data-k="leave">${t('keypad.back')}</button>`;
    this.#el.querySelector('output span')!.textContent = this.#pin.padEnd(6, '·').split('').join(' ');
    this.#el.querySelector('.saved')!.textContent = [pin && `${t('keypad.known')}: ${pin}`, notes && `${t('os.notes')}: ${notes.slice(0, 160)}`].filter(Boolean).join(' · ');
  }
  #press(k: string) {
    if (k === 'leave') { this.#leave(); return; }
    if (this.#busy) return;
    sound.key();
    if (k === 'ok') { void this.#enter(); return; }
    this.#pin = k === 'C' ? '' : k === '<' ? this.#pin.slice(0, -1) : (this.#pin + k).slice(0, 6);
    this.#draw();
  }
  async #enter() {
    if (this.#pin.length !== 6) return;
    this.#busy = true;
    try { await this.#submit(this.#pin); } catch { sound.bad(); } finally { this.#busy = false; this.#pin = ''; if (!this.#el.hidden) this.#draw(); }
  }
}

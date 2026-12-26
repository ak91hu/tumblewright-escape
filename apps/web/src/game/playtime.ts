import { game } from './store';

/** After this long without a key, a click or a touch nobody is counted as playing any more. Reading takes less. */
const AWAY = 180, REPORT = 60;

/**
 * Counts the seconds in which somebody really plays: the game is running and visible, no menu but the case file is
 * open, and the player is there. The server adds them up under the one-way hash of the session.
 */
export class Playtime {
  #seconds = 0; #still = 0;
  readonly #send: (seconds: number) => boolean;
  constructor(send: (seconds: number) => boolean) { this.#send = send; }
  tick(seconds: number, visible: boolean, active: boolean) {
    const { started, menu } = game();
    this.#still = active ? 0 : this.#still + seconds;
    if (started && visible && (!menu || menu === 'casefile') && this.#still < AWAY) this.#seconds += seconds; else this.report();
    if (this.#seconds >= REPORT) this.report();
  }
  report() {
    const whole = Math.floor(this.#seconds);
    if (whole && this.#send(whole)) this.#seconds -= whole;
  }
}

export function measure() {
  const time = new Playtime((seconds) => navigator.sendBeacon('/v1/time', JSON.stringify({ seconds })));
  let last = performance.now();
  setInterval(() => {
    const now = performance.now();
    // A sleeping computer does not play. The activation of the page includes that of the pages on the screens of the game.
    time.tick(Math.min(2, (now - last) / 1000), !document.hidden, navigator.userActivation?.isActive ?? true);
    last = now;
  }, 1000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) time.report(); });
  addEventListener('pagehide', () => time.report());
}

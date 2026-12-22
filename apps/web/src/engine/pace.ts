/** Lowers the resolution when the machine is too slow and raises it again when there is room. */
export class Pace {
  scale: number;
  #min: number;
  #max: number;
  #phone: boolean;
  #sum = 0;
  #n = 0;
  /** Steps down in a row, and the time of a frame before the first of them. */
  #down = 0;
  #slow = 0;
  /** Time of a frame that fewer pixels did not improve. */
  #deaf = 0;
  #good = 0;
  #raised = false;
  /** A phone starts in the middle: it has more pixels than it needs, and it gets warm. */
  constructor(min: number, max: number, phone = false) { this.#min = min; this.#max = max; this.#phone = phone; this.scale = phone ? max * 0.85 : max; }
  add(dt: number): number | undefined {
    if (dt > 0.4) return undefined; // a loading hitch, not a slow frame
    this.#sum += dt;
    if (++this.#n < 45) return undefined;
    const ms = (this.#sum / this.#n) * 1000, before = this.scale;
    this.#sum = this.#n = 0;
    if (this.#phone) this.#hand(ms); else if (ms > 21) this.scale = Math.max(this.#min, before - 0.08); else if (ms < 13.5) this.scale = Math.min(this.#max, before + 0.04);
    return Math.abs(before - this.scale) > 0.001 ? this.scale : undefined;
  }
  /** Screens of phones run at 60 Hz, or at 30 to save energy: then fewer pixels only cost sharpness. */
  #hand(ms: number) {
    if (ms > 21) {
      this.#good = 0;
      if (ms < this.#deaf * 1.2) return;
      if (this.#down >= 2 && ms > this.#slow * 0.93) { this.#deaf = ms; this.#down = 0; this.scale = Math.max(this.scale, this.#max * 0.85); return; }
      if (!this.#down++) this.#slow = ms;
      // What was too much once is not tried again.
      if (this.#raised) this.#max = Math.max(this.#min, this.scale - 0.04);
      this.#raised = false;
      this.scale = Math.max(this.#min, this.scale - 0.08);
    } else {
      this.#down = this.#deaf = 0;
      if (ms > 17.6 || ++this.#good < 4) return;
      this.#good = 0;
      this.#raised = this.scale < this.#max;
      this.scale = Math.min(this.#max, this.scale + 0.04);
    }
  }
}

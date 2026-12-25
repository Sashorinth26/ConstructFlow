// At most 20 wrong logins from one address in 15 minutes (D74). Owner: M1.
// Kept in memory: there is one server (D50), and a restart starts the count again.
import { TooManyAttemptsError } from '../errors/errors.js';

export const ADDRESS_LIMIT = 20;
export const ADDRESS_WINDOW_MS = 15 * 60 * 1000;

export class AddressLimiter {
  #tries = new Map();
  #now;

  constructor({ now = () => new Date() } = {}) {
    this.#now = now;
  }

  // Counts a login before it is checked, so many at the same moment cannot slip through.
  // Call succeeded() on the answer to take a correct login out of the count again.
  start(address) {
    const now = this.#now().getTime();
    if (this.#tries.size > 10_000) this.#forgetOld(now);
    const recent = (this.#tries.get(address) ?? []).filter((time) => now - time < ADDRESS_WINDOW_MS);
    if (recent.length >= ADDRESS_LIMIT) throw new TooManyAttemptsError();
    recent.push(now);
    this.#tries.set(address, recent);
    return {
      succeeded: () => {
        const list = this.#tries.get(address);
        const index = list?.indexOf(now) ?? -1;
        if (index >= 0) list.splice(index, 1);
      },
    };
  }

  #forgetOld(now) {
    for (const [address, list] of this.#tries) {
      if (list.every((time) => now - time >= ADDRESS_WINDOW_MS)) this.#tries.delete(address);
    }
  }
}

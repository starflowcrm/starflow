// Small guards: double taps, answers that arrive out of order, saves that are refused.
// This file has no imports so the test can load it directly (npm test).

/** One request at a time: a second tap while the first is still on its way does nothing. */
export function oneAtATime() {
  let busy = false;
  return async <T>(job: () => Promise<T>): Promise<T | undefined> => {
    if (busy) return undefined;
    busy = true;
    try {
      return await job();
    } finally {
      busy = false;
    }
  };
}

/**
 * Only the answer to the newest question counts:
 * `const mine = turn(); const data = await ask(); if (!mine()) return;`
 */
export function newestOnly() {
  let asked = 0;
  return () => {
    const mine = ++asked;
    return () => mine === asked;
  };
}

/** The amount box of a tip request: what the chatter set by hand is never replaced by something that loads later. */
export function amountToShow(setByHand: boolean, current: string, suggested: number | null | undefined): string {
  return setByHand ? current : String(suggested || 100);
}

/** Save, then close the editor. A refused save leaves the editor open with the text in it. */
export async function saveThenClose(send: () => Promise<unknown>, close: () => void, failed: (err: unknown) => void): Promise<boolean> {
  try {
    await send();
  } catch (err) {
    failed(err);
    return false;
  }
  close();
  return true;
}

/**
 * Save a thing, then add what belongs to it (its pictures). `saved` hears about the save the
 * moment it went through, so pressing Save again after a failed picture changes the same thing
 * instead of making a second one.
 */
export async function saveInSteps<T>(save: () => Promise<T>, saved: (row: T) => void, extras: (row: T) => Promise<unknown>): Promise<{ row: T; extraError?: unknown }> {
  const row = await save();
  saved(row);
  try {
    await extras(row);
  } catch (err) {
    return { row, extraError: err };
  }
  return { row };
}

/** Goes with a request that must count once even if it arrives twice. */
export function requestKey(): string {
  const random = globalThis.crypto?.randomUUID?.();
  if (random) return random;
  return `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * For a confirm box: a failure is passed on with what failed in front of it,
 * so the box stays open and says so instead of closing as if it had worked.
 */
export async function orSay(job: Promise<unknown>, what: string): Promise<void> {
  try {
    await job;
  } catch (err) {
    const why = err instanceof Error && err.message ? err.message : "";
    throw new Error(why ? `${what} ${why}` : what);
  }
}

/**
 * Ask again and again until the answer says it is done (a payment that takes a few seconds to
 * show). `each` gets every answer, `done` is told once when it is done, so whatever depends on
 * it can reload. True when done, false when the tries ran out or the page was left.
 */
export async function askUntil<T>(ask: () => Promise<T>, isDone: (answer: T) => boolean, o: { tries: number; waitMs: number; alive?: () => boolean; each?: (answer: T) => void; done?: (answer: T) => void }): Promise<boolean> {
  const alive = o.alive ?? (() => true);
  for (let i = 0; i < o.tries && alive(); i++) {
    let answer: T | undefined;
    let got = false;
    try {
      answer = await ask();
      got = true;
    } catch {
      // keep trying until the tries run out
    }
    if (!alive()) return false;
    if (got) {
      o.each?.(answer as T);
      if (isDone(answer as T)) {
        o.done?.(answer as T);
        return true;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, o.waitMs));
  }
  return false;
}

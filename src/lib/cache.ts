// What each page showed last time, kept in memory so a second visit paints at
// once while the fresh copy loads behind it. One store for the whole app, and
// it belongs to exactly one sign-in: asking as anyone else empties it first, so
// nobody can see another account's data, not even for a frame.
//
// Memory only: nothing is written to the device, and each tab has its own.
// This file has no imports so the test can load it directly (npm test).

let owner: string | null = null;
// Goes up each time the store is emptied
let emptied = 0;
// Saves so far, per part of the app and in total
const saves = new Map<string, number>();
let allSaves = 0;
const answers = new Map<string, unknown>();

/**
 * Billing, credits, pay and bot balance: never shown from an old copy after something changed.
 * Star balances are read under /channels, sales under /sell and earnings under /analytics and /home.
 */
const MONEY = /^\/(billing|credits|pay|bots|teams|channels|sell|analytics|home)(\/|\?|$)/;

export function isMoney(path: string) {
  return MONEY.test(path);
}

/** The part of the app a path belongs to: "/chatters/5" and "/chatters/" are both "chatters". */
const area = (path: string) => path.split("?")[0].split("/")[1] ?? "";

function claim(who: string | null): boolean {
  if (who !== owner) {
    emptyCache();
    owner = who;
  }
  return who !== null;
}

/** Sign-out, sign-in and agency switch. */
export function emptyCache() {
  answers.clear();
  saves.clear();
  owner = null;
  emptied++;
}

/** What `who` was last shown for this path, or undefined. */
export function peekAnswer<T>(who: string | null, path: string): T | undefined {
  if (!claim(who)) return undefined;
  return answers.get(path) as T | undefined;
}

const stamp = (path: string) => `${emptied}:${saves.get(area(path)) ?? 0}:${isMoney(path) ? allSaves : 0}`;

/** Take this before asking the server; keepAnswer needs it back. */
export function startAnswer(who: string | null, path: string): string | null {
  return claim(who) ? stamp(path) : null;
}

/**
 * Keeps a fresh answer, unless the sign-in changed while it was on its way, or
 * something was saved that could have made it out of date.
 */
export function keepAnswer(who: string | null, ticket: string | null, path: string, data: unknown) {
  if (who === null || ticket === null || who !== owner || ticket !== stamp(path)) return;
  answers.set(path, data);
}

export function forgetAnswer(path: string) {
  answers.delete(path);
}

/**
 * After a save: drop the kept copies it may have made wrong. That is everything
 * in the same part of the app, plus every money number whatever was saved.
 */
export function forgetAfterSave(path: string) {
  const saved = area(path);
  saves.set(saved, (saves.get(saved) ?? 0) + 1);
  allSaves++;
  for (const key of Array.from(answers.keys())) {
    if (area(key) === saved || isMoney(key)) answers.delete(key);
  }
}

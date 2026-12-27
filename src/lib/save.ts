// One way to do a small save: change the screen the moment it is tapped, send
// it, and put the screen back with a short message if the server says no.
//
// Not for anything that moves money or credits or sends something to a fan:
// those keep waiting for the server.
// This file has no imports so the test can load it directly (npm test).

export interface Toast {
  id: number;
  tone: "error" | "success";
  text: string;
}

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

export function subscribeToasts(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const currentToasts = () => toasts;

export function dismissToast(id: number) {
  if (!toasts.some((t) => t.id === id)) return;
  toasts = toasts.filter((t) => t.id !== id);
  tell();
}

/** A small message at the bottom of the screen. Errors stay longer. */
export function toast(text: string, tone: Toast["tone"] = "success") {
  const id = nextId++;
  // The same message twice in a row replaces itself, and at most 3 show
  toasts = [...toasts.filter((t) => t.text !== text).slice(-2), { id, tone, text }];
  tell();
  // Long enough to read: errors stay longer, and so do long sentences
  setTimeout(() => dismissToast(id), tone === "error" ? 6000 : Math.min(6000, 2200 + text.length * 30));
  return id;
}

// Goes up each time a save starts or finishes
let moves = 0;
let sending = 0;

/**
 * For the quiet reload behind a page. An answer that crossed a save on its way
 * could paint an older state over a newer change, so it is asked for again
 * (a few times at most, then the latest answer is used as it is).
 */
export async function freshAnswer<T>(ask: () => Promise<T>): Promise<T> {
  for (let tries = 0; ; tries++) {
    const mark = moves;
    const answer = await ask();
    if ((mark === moves && sending === 0) || tries >= 3) return answer;
  }
}

/**
 * Change it now, undo it if the save fails.
 * `undo` should take back this one change only, so two quick saves do not
 * undo each other. Answers true when the save went through.
 */
export async function saveNow<T>({
  apply,
  send,
  undo,
  saved,
  failed = "That was not saved. Try again.",
  after,
  refresh,
}: {
  /** Change the screen */
  apply: () => void;
  /** The save itself */
  send: () => Promise<T>;
  /** Put the screen back */
  undo: () => void;
  /** Shown when it went through. Leave out when the change on screen says enough. */
  saved?: string;
  /** Shown when the server gives no reason */
  failed?: string;
  /** With the server's answer */
  after?: (answer: T) => void;
  /** Reload quietly once this went through and no other save is still on its way */
  refresh?: () => void;
}): Promise<boolean> {
  apply();
  moves++;
  sending++;
  let answer: T;
  try {
    answer = await send();
  } catch (err) {
    moves++;
    sending--;
    undo();
    toast(err instanceof Error && err.message ? err.message : failed, "error");
    return false;
  }
  moves++;
  sending--;
  if (saved) toast(saved);
  after?.(answer);
  if (refresh && sending === 0) refresh();
  return true;
}

// Small rules for what a page shows, kept apart from the pages so they can be tested (npm test).

/** A page about one thing out of a list. A list that could not load is "error", never "missing",
 *  and a copy from last time stays on screen while the list loads again. */
export function faceOf(s: { found: boolean; loading: boolean; error: string }): "loading" | "ready" | "error" | "missing" {
  if (s.found) return "ready";
  if (s.loading) return "loading";
  return s.error ? "error" : "missing";
}

/** Dollars per Star: the server's number when it sent a usable one, else the last one known. */
export function starRate(fromServer: unknown, known = 0.013): number {
  return typeof fromServer === "number" && Number.isFinite(fromServer) && fromServer > 0 ? fromServer : known;
}

export function aboutUsd(stars: number | null | undefined, rate: number): string {
  return stars == null ? "" : `about $${(stars * rate).toFixed(2)}`;
}

/** The Stars of one group on the Channels page (accounts, bots or channels) added up. A balance
 *  that could not be read is left out of the sum and counted, so the subtotal never passes for the whole. */
export function starsSubtotal(rows: { balance?: number | null; error?: string }[]): { stars: number; unread: number } {
  let stars = 0;
  let unread = 0;
  for (const r of rows) {
    if (r.error || r.balance == null) unread += 1;
    else stars += r.balance;
  }
  return { stars, unread };
}

/** Where a person lands after signing in and from the logo: the owner on Home, a chatter on the inbox
 *  (agency money is the owner's, so a chatter has no Home). */
export function landingFor(role: string | null | undefined): "/home" | "/inbox" {
  return role === "agency" ? "/home" : "/inbox";
}

/** The change line under a Home number, worded as on Analytics. Null when the period before had nothing. */
export function homeChange(now: number, prev: number): { up: boolean; text: string } | null {
  if (!prev) return null;
  const pct = ((now - prev) / prev) * 100;
  return { up: pct >= 0, text: `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(Math.abs(pct))}% vs before` };
}

/** From this many accounts on, the inbox shows the compact account picker instead of the row of avatars. */
export const PICKER_FROM = 6;

/** The inbox account picker: the search narrows by name, @username or phone; unread first, then accounts that are down, then by name. */
export function pickerList<T extends { id: number; phone: string; display_name: string | null; username: string | null; session_status?: string | null }>(
  accounts: T[], unread: (id: number) => number, search: string,
): T[] {
  const q = search.trim().toLowerCase().replace(/^@/, "");
  const name = (a: T) => (a.display_name || a.phone || "").toLowerCase();
  const down = (a: T) => !!a.session_status && a.session_status !== "connected";
  return accounts
    .filter((a) => !q || name(a).includes(q) || (a.username ?? "").toLowerCase().includes(q) || (a.phone ?? "").includes(q))
    .sort((a, b) => unread(b.id) - unread(a.id) || Number(down(b)) - Number(down(a)) || name(a).localeCompare(name(b)));
}

/** What the inbox opens on: the account the person last chose if it is still theirs, else every account
 *  in one list when there is more than one, else the only account. */
export function startScope(accounts: { id: number }[], remembered: string | null | undefined): "all" | number | null {
  const id = Number(remembered);
  if (remembered && remembered !== "all" && accounts.some((a) => a.id === id)) return id;
  if (accounts.length > 1) return "all";
  return accounts[0]?.id ?? null;
}

/** The "All accounts" line of the picker stays while the search is empty or spells part of it. */
export function allLineShown(search: string): boolean {
  const q = search.trim().toLowerCase();
  return !q || "all accounts".includes(q);
}

/** What the list under the folder box offers: the folders that match what is typed, and whether a new one can be made. */
export function folderChoices(folders: string[], typed: string, picked = typed) {
  const all = Array.from(new Set(folders.map((f) => f.trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b));
  const name = typed.trim();
  // Opened without typing (the box still holds the chosen folder): show every folder
  const needle = name === picked.trim() ? "" : name.toLowerCase();
  const shown = needle ? all.filter((f) => f.toLowerCase().includes(needle)) : all;
  const create = !!name && !all.some((f) => f.toLowerCase() === name.toLowerCase());
  return { shown, create, name };
}

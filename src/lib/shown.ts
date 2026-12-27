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

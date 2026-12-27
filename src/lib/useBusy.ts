"use client";

import { useCallback, useRef, useState } from "react";
import { oneAtATime } from "./guard";

/**
 * For a button that sends something: `busy` greys it out, and a second tap
 * while the first is still on its way does nothing (lib/guard.ts).
 */
export function useBusy() {
  const [busy, setBusy] = useState(false);
  const gate = useRef(oneAtATime());
  const run = useCallback(<T>(job: () => Promise<T>) => gate.current(async () => {
    setBusy(true);
    try {
      return await job();
    } finally {
      setBusy(false);
    }
  }), []);
  return [busy, run] as const;
}

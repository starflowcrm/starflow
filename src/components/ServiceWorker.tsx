"use client";

import { useEffect } from "react";

export function ServiceWorker() {
  useEffect(() => {
    // Android only: shrink the page when the keyboard opens, so the composer
    // stays above it. Safari does this its own way and logs an error on the key.
    if (/Android/.test(navigator.userAgent)) {
      const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
      if (viewport && !viewport.content.includes("interactive-widget")) viewport.content += ", interactive-widget=resizes-content";
    }
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
    }
  }, []);
  return null;
}

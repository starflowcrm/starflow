"use client";

import { useEffect, useRef, useState } from "react";
import { Film, Image as ImageIcon } from "lucide-react";
import { vaultApi } from "@/lib/api";
import { cn } from "@/lib/utils";

/** A vault item's small preview, fetched only when it scrolls into view. */
export function useVaultThumb<T extends HTMLElement>(itemId: number) {
  const ref = useRef<T>(null);
  // One fetched before is shown at once. vaultApi keeps them for the sign-in, so nothing is revoked here.
  const [url, setUrl] = useState<string | null>(() => vaultApi.thumbLast(itemId));

  useEffect(() => {
    const el = ref.current;
    const known = vaultApi.thumbLast(itemId);
    setUrl(known);
    if (!el || known) return;
    let gone = false;
    const watcher = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      watcher.disconnect();
      vaultApi.thumbUrl(itemId)
        .then((next) => { if (!gone) setUrl(next); })
        .catch(() => { /* the icon stays */ });
    });
    watcher.observe(el);
    return () => { gone = true; watcher.disconnect(); };
  }, [itemId]);

  return { ref, url };
}

/** The picture, or the photo or video icon until there is one. */
export function VaultThumbImage({ url, mediaType }: { url: string | null; mediaType: "photo" | "video" }) {
  const Icon = mediaType === "video" ? Film : ImageIcon;
  if (!url) return <Icon className="h-5 w-5" />;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" className="h-full w-full object-cover" />
      {mediaType === "video" && (
        <Film className="absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-sm bg-overlay/60 p-0.5 text-primary-foreground" />
      )}
    </>
  );
}

/** For lists where the whole row is already a button. */
export function VaultThumb({ itemId, mediaType, className }: { itemId: number; mediaType: "photo" | "video"; className?: string }) {
  const { ref, url } = useVaultThumb<HTMLSpanElement>(itemId);
  return (
    <span ref={ref} className={cn("relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-muted-foreground", className)}>
      <VaultThumbImage url={url} mediaType={mediaType} />
    </span>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileIcon, ImageIcon, Mic, Music, Play, Sticker, X } from "lucide-react";
import { messagesApi } from "@/lib/api";
import { cn } from "@/lib/utils";

export interface MediaInfo {
  type: "photo" | "video" | "voice" | "audio" | "sticker" | "document" | string;
  name: string | null;
  mime: string | null;
  size: number | null;
  available: boolean;
}

const LABELS: Record<string, string> = {
  photo: "Photo", video: "Video", voice: "Voice message", audio: "Audio", sticker: "Sticker", document: "File",
};
const ICONS: Record<string, typeof FileIcon> = {
  photo: ImageIcon, video: Play, voice: Mic, audio: Music, sticker: Sticker, document: FileIcon,
};

export const mediaLabel = (type: string) => LABELS[type] || "File";

function formatSize(bytes: number | null) {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Loads the file once the bubble is near the screen, and frees it on unmount. */
function useMediaUrl(messageId: number, enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [wanted, setWanted] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    const observer = new IntersectionObserver(
      (entries) => { if (entries.some((e) => e.isIntersecting)) setWanted(true); },
      { rootMargin: "400px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [enabled]);

  useEffect(() => {
    if (!wanted || !enabled) return;
    let made: string | null = null;
    let gone = false;
    messagesApi.mediaUrl(messageId)
      .then((u) => { made = u; if (gone) URL.revokeObjectURL(u); else setUrl(u); })
      .catch(() => { if (!gone) setFailed(true); });
    return () => { gone = true; if (made) URL.revokeObjectURL(made); };
  }, [wanted, enabled, messageId]);

  return { ref, url, failed };
}

/** Full-screen viewer. Pinch to zoom, swipe down or tap the cross to close. */
export function MediaViewer({ url, type, name, onClose }: { url: string; type: string; name: string | null; onClose: () => void }) {
  const start = useRef<number | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={name || mediaLabel(type)}
      className="fixed inset-0 z-[60] flex flex-col bg-overlay/95 pt-safe pb-safe animate-in fade-in duration-150"
      onTouchStart={(e) => { start.current = e.touches.length === 1 ? e.touches[0].clientY : null; }}
      onTouchEnd={(e) => {
        if (start.current !== null && e.changedTouches[0].clientY - start.current > 120 && (window.visualViewport?.scale ?? 1) <= 1.01) onClose();
        start.current = null;
      }}
    >
      <div className="flex shrink-0 items-center justify-end gap-1 px-2 py-1">
        <a href={url} download={name || "file"} aria-label="Download" className="flex h-11 w-11 items-center justify-center rounded-lg text-paper hover:bg-paper/10">
          <Download className="h-5 w-5" />
        </a>
        <button type="button" onClick={onClose} aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-lg text-paper hover:bg-paper/10">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-2" style={{ touchAction: "pinch-zoom pan-x pan-y" }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        {type === "video" ? (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <video src={url} controls autoPlay playsInline className="max-h-full max-w-full" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={name || "Photo"} className="max-h-full max-w-full object-contain" />
        )}
      </div>
    </div>
  );
}

export function MessageMedia({ messageId, media }: { messageId: number; media: MediaInfo }) {
  const { ref, url, failed } = useMediaUrl(messageId, media.available);
  const [viewing, setViewing] = useState(false);
  const Icon = ICONS[media.type] || FileIcon;
  const label = mediaLabel(media.type);
  const visual = media.type === "photo" || media.type === "video" || (media.type === "sticker" && (media.mime || "").startsWith("image/"));

  if (!media.available || failed) {
    return (
      <div ref={ref} className="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
        <Icon className="h-4 w-4 shrink-0" />
        <span>{label}{media.size ? ` (${formatSize(media.size)})` : ""}: not stored here, open it in Telegram</span>
      </div>
    );
  }

  if (visual) {
    return (
      <div ref={ref}>
        <button
          type="button"
          onClick={() => url && setViewing(true)}
          aria-label={`Open ${label.toLowerCase()}`}
          className={cn("relative block overflow-hidden rounded-lg bg-muted", media.type === "sticker" ? "h-32 w-32 bg-transparent" : "h-52 w-64 max-w-full")}
        >
          {url && media.type === "video" ? (
            // eslint-disable-next-line jsx-a11y/media-has-caption
            <video src={`${url}#t=0.1`} preload="metadata" muted playsInline className="h-full w-full object-cover" />
          ) : url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={label} className={cn("h-full w-full", media.type === "sticker" ? "object-contain" : "object-cover")} />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-muted-foreground"><Icon className="h-6 w-6 animate-pulse" /></span>
          )}
          {url && media.type === "video" && (
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-overlay/70 text-paper"><Play className="h-5 w-5 fill-current" /></span>
            </span>
          )}
        </button>
        {viewing && url && <MediaViewer url={url} type={media.type === "video" ? "video" : "photo"} name={media.name} onClose={() => setViewing(false)} />}
      </div>
    );
  }

  if (media.type === "voice" || media.type === "audio") {
    return (
      <div ref={ref} className="w-64 max-w-full">
        <div className="mb-1 flex items-center gap-1.5 text-xs opacity-75"><Icon className="h-3.5 w-3.5" />{media.type === "audio" && media.name ? media.name : label}</div>
        {url ? (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <audio src={url} controls preload="metadata" className="h-10 w-full" />
        ) : <div className="h-10 animate-pulse rounded-lg bg-muted" />}
      </div>
    );
  }

  return (
    <div ref={ref}>
      <a
        href={url || undefined}
        download={media.name || "file"}
        className="flex w-64 max-w-full items-center gap-3 rounded-lg bg-muted/60 px-3 py-2.5 hover:bg-muted"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-info/15 text-info"><Icon className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{media.name || label}</span>
          <span className="block text-xs text-muted-foreground">{formatSize(media.size) || label}</span>
        </span>
        <Download className="h-4 w-4 shrink-0 text-muted-foreground" />
      </a>
    </div>
  );
}

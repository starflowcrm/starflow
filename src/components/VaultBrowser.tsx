"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronDown, Eye, Film, Folder, Image as ImageIcon, Images } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loading } from "@/components/ui/states";
import { useVaultThumb } from "@/components/VaultThumb";
import { vaultApi } from "@/lib/api";
import { cn, starsText } from "@/lib/utils";
import {
  folderLines, folderPathOf, folderTitle, looseItems, moveInGrid, shownItems,
  type BrowseFolder, type BrowseItem, type FolderLine, type FolderPick, type KindFilter, type SortKey,
} from "@/lib/vaultBrowse";

export type VaultMark = "sent" | "bought";
const MARK_WORDS: Record<VaultMark, string> = { sent: "Sent to this fan", bought: "Bought by this fan" };
const PAGE = 60; // tiles drawn at a time, so a vault of hundreds stays smooth

export function VaultMarkLine({ mark, className }: { mark?: VaultMark; className?: string }) {
  if (!mark) return null;
  return (
    <span className={cn("flex items-center gap-1 text-xs font-medium leading-tight", mark === "bought" ? "text-success" : "text-info", className)}>
      <Check className="h-3 w-3 shrink-0" />
      {MARK_WORDS[mark]}
    </span>
  );
}

/** A vault item's picture at any size: the small preview, fetched when it scrolls into view. */
export function VaultPicture({ item, className }: { item: BrowseItem; className?: string }) {
  const { ref, url } = useVaultThumb<HTMLDivElement>(item.id);
  const Icon = item.media_type === "video" ? Film : ImageIcon;
  return (
    <div ref={ref} className={cn("relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground", className)}>
      {url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
        : <Icon className="h-6 w-6" />}
      {item.media_type === "video" && (
        <span className="absolute bottom-1 left-1 flex items-center gap-1 rounded-md bg-overlay/70 px-1.5 py-0.5 text-xs font-medium text-paper">
          <Film className="h-3 w-3" />Video
        </span>
      )}
    </div>
  );
}

/** The item large, before choosing: the photo in full, or the video playing, when the server has a copy. */
function BiggerLook({ item, mark, path, onBack, onChoose }: { item: BrowseItem; mark?: VaultMark; path: string; onBack: () => void; onChoose: () => void }) {
  const [full, setFull] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const backRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    backRef.current?.focus();
    if (!item.has_server_copy) return;
    let gone = false;
    let made: string | null = null;
    vaultApi.fileUrl(item.id)
      .then((url) => { made = url; if (gone) URL.revokeObjectURL(url); else setFull(url); })
      .catch(() => { if (!gone) setFailed(true); });
    return () => { gone = true; if (made) URL.revokeObjectURL(made); };
  }, [item.id, item.has_server_copy]);

  const small = !item.has_server_copy || failed;
  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-popover" role="group" aria-label={`A bigger look at ${item.name}`}>
      <div className="flex items-center gap-2 border-b p-3">
        <Button ref={backRef} type="button" variant="ghost" size="icon" aria-label="Back to the vault" onClick={onBack}><ArrowLeft /></Button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{item.name}</p>
          <p className="truncate text-xs text-muted-foreground">{[path || "No folder", starsText(item.default_star_price)].join(" · ")}</p>
        </div>
        <VaultMarkLine mark={mark} className="max-sm:hidden" />
      </div>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 overflow-hidden bg-muted/40 p-3">
        {small ? (
          <>
            <VaultPicture item={item} className="aspect-auto h-full max-h-80 w-auto min-w-40 max-w-full" />
            <p className="max-w-sm text-center text-sm text-muted-foreground">
              {item.media_type === "video"
                ? "The server has no copy of this video yet, so it cannot play here. This is its small preview."
                : "The server has no copy of this photo yet. This is its small preview."}
            </p>
          </>
        ) : !full ? (
          <Loading>Loading...</Loading>
        ) : item.media_type === "video" ? (
          <video src={full} controls playsInline autoPlay className="max-h-full max-w-full rounded-lg" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={full} alt={item.name} className="max-h-full max-w-full rounded-lg object-contain" />
        )}
      </div>
      <div className="flex items-center gap-2 border-t p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
        <VaultMarkLine mark={mark} className="sm:hidden" />
        <Button type="button" variant="outline" className="ml-auto" onClick={onBack}>Back</Button>
        <Button type="button" onClick={onChoose}>Choose this one</Button>
      </div>
    </div>
  );
}

/** `folder` is undefined while a search is on: no line is the current one then. */
function FolderList({ lines, total, loose, folder, onPick }: { lines: FolderLine[]; total: number; loose: number; folder: FolderPick | undefined; onPick: (f: FolderPick) => void }) {
  const row = (key: string, value: FolderPick, name: string, count: number, depth: number, icon: React.ReactNode) => (
    <li key={key}>
      <button type="button" aria-current={folder === value ? "true" : undefined} onClick={() => onPick(value)}
        style={{ paddingLeft: `${0.625 + depth * 1.125}rem` }}
        className={cn("flex min-h-11 w-full items-center gap-2 rounded-lg pr-2.5 text-left text-sm transition-colors sm:min-h-10",
          folder === value ? "bg-info/15 font-medium text-info" : "hover:bg-accent/60")}>
        {icon}
        <span className="min-w-0 flex-1 truncate">{name}</span>
        <span className={cn("shrink-0 tabular-nums text-xs", folder === value ? "text-info" : "text-muted-foreground")}>{count}</span>
      </button>
    </li>
  );
  return (
    <ul className="space-y-0.5" aria-label="Folders">
      {row("all", null, "All media", total, 0, <Images className="h-4 w-4 shrink-0" />)}
      {lines.map((l) => row(String(l.id), l.id, l.name, l.count, l.depth, <Folder className="h-4 w-4 shrink-0" />))}
      {loose > 0 && row("none", "none", "No folder", loose, 0, <Folder className="h-4 w-4 shrink-0 opacity-50" />)}
    </ul>
  );
}

interface VaultBrowserProps<T extends BrowseItem> {
  items: T[];
  folders: BrowseFolder[];
  /** For this fan: item id -> sent or bought. Display only. */
  marks?: Record<string, VaultMark>;
  selectedId?: number | null;
  onPick: (item: T) => void;
  /** Esc closes the bigger look or the folder list first; the window asks here before it closes. */
  layerRef?: React.MutableRefObject<(() => boolean) | null>;
}

/** Browse the vault and pick one item: folders with their subfolders, a grid of previews,
 *  search, photo or video, sort, and a bigger look. Fills the box it is put in. */
export function VaultBrowser<T extends BrowseItem>({ items, folders, marks, selectedId, onPick, layerRef }: VaultBrowserProps<T>) {
  const [folder, setFolder] = useState<FolderPick>(null);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<KindFilter>("all");
  const [sort, setSort] = useState<SortKey>("newest");
  const [foldersOpen, setFoldersOpen] = useState(false);
  const [look, setLook] = useState<T | null>(null);
  const [drawn, setDrawn] = useState(PAGE);
  const gridRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);

  const lines = useMemo(() => folderLines(folders, items), [folders, items]);
  const loose = useMemo(() => looseItems(items, lines).length, [items, lines]);
  const shown = useMemo(() => shownItems(items, lines, { folder, query, kind, sort }), [items, lines, folder, query, kind, sort]);
  const searching = !!query.trim();
  const title = searching ? "Search in every folder" : folderTitle(folder, lines);

  // A new folder, search, filter or sort starts again from the top
  useEffect(() => { setDrawn(PAGE); gridRef.current?.scrollTo({ top: 0 }); }, [folder, query, kind, sort]);

  // More tiles are drawn as the end of the grid comes near
  useEffect(() => {
    const el = moreRef.current;
    if (!el || drawn >= shown.length) return;
    const watcher = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setDrawn((n) => n + PAGE);
    }, { root: gridRef.current, rootMargin: "600px" });
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [drawn, shown.length]);

  useEffect(() => {
    if (!layerRef) return;
    layerRef.current = () => {
      if (look) { setLook(null); return true; }
      if (foldersOpen) { setFoldersOpen(false); return true; }
      return false;
    };
    return () => { layerRef.current = null; };
  }, [layerRef, look, foldersOpen]);

  const tiles = () => Array.from(gridRef.current?.querySelectorAll<HTMLButtonElement>("button[data-tile]") ?? []);
  const onGridKey = (e: React.KeyboardEvent) => {
    if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const all = tiles();
    if (all.length === 0) return;
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    const top = all[0].getBoundingClientRect().top;
    const columns = Math.max(1, all.filter((t) => Math.abs(t.getBoundingClientRect().top - top) < 2).length);
    const next = moveInGrid(at, e.key, all.length, columns);
    e.preventDefault();
    all[next]?.focus();
  };

  const pickFolder = (f: FolderPick) => { setFolder(f); setQuery(""); setFoldersOpen(false); };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className="space-y-2 border-b p-3">
        <Input type="search" aria-label="Search the vault" placeholder="Search every folder by name" value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); tiles()[0]?.focus(); } }} />
        <div className="flex items-center gap-2">
          <div className="flex gap-0.5 rounded-lg bg-muted p-0.5" role="group" aria-label="Photos or videos">
            {([["all", "All"], ["photo", "Photos"], ["video", "Videos"]] as const).map(([key, label]) => (
              <button key={key} type="button" aria-pressed={kind === key} onClick={() => setKind(key)}
                className={cn("min-h-11 rounded-md px-3 text-sm font-medium transition-colors sm:min-h-9", kind === key ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground")}>
                {label}
              </button>
            ))}
          </div>
          <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}
            className="ml-auto h-11 min-w-0 rounded-lg border border-input bg-background px-2 text-sm sm:h-10">
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="name">Name</option>
            <option value="price">Price</option>
          </select>
        </div>
        <button type="button" onClick={() => setFoldersOpen(true)} aria-haspopup="dialog"
          className="flex min-h-11 w-full items-center gap-2 rounded-lg border bg-card px-3 text-left text-sm sm:hidden">
          <Folder className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate"><span className="text-muted-foreground">Folder: </span><span className="font-medium">{folderTitle(folder, lines)}</span></span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>
      </div>

      <div className="flex min-h-0 flex-1">
        <nav className="hidden w-52 shrink-0 overflow-y-auto overscroll-contain border-r p-2 sm:block md:w-60">
          <FolderList lines={lines} total={items.length} loose={loose} folder={searching ? undefined : folder} onPick={pickFolder} />
        </nav>

        <div ref={gridRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3" onKeyDown={onGridKey}>
          <p className="mb-2 flex items-baseline gap-2 text-sm">
            <span className="min-w-0 truncate font-medium">{title}</span>
            <span className="shrink-0 tabular-nums text-muted-foreground">{shown.length} {shown.length === 1 ? "item" : "items"}</span>
          </p>
          {shown.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              {searching ? "Nothing in the vault has that name." : kind !== "all" ? `No ${kind === "photo" ? "photos" : "videos"} in this folder.` : "This folder is empty."}
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(132px,1fr))] sm:gap-3" role="list" aria-label="Vault items">
              {shown.slice(0, drawn).map((item) => {
                const chosen = selectedId === item.id;
                const mark = marks?.[String(item.id)];
                const path = folderPathOf(item, lines);
                return (
                  <div key={item.id} role="listitem" className="relative min-w-0">
                    <button type="button" data-tile aria-pressed={chosen} onClick={() => onPick(item)}
                      aria-label={`${item.name}, ${item.media_type}, ${starsText(item.default_star_price)}${mark ? `, ${MARK_WORDS[mark]}` : ""}`}
                      className={cn("block w-full rounded-xl p-1 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                        chosen ? "bg-primary/15 ring-2 ring-primary" : "hover:bg-accent/60")}>
                      <VaultPicture item={item} />
                      <span className="mt-1 block truncate text-sm font-medium">{item.name}</span>
                      <span className="block truncate text-xs tabular-nums text-muted-foreground">{starsText(item.default_star_price)}</span>
                      {searching && <span className="block truncate text-xs text-muted-foreground">in {path || "No folder"}</span>}
                      <VaultMarkLine mark={mark} className="mt-0.5" />
                    </button>
                    <button type="button" aria-label={`A bigger look at ${item.name}`} onClick={() => setLook(item)}
                      className="absolute right-1 top-1 flex h-11 w-11 items-start justify-end p-1 outline-none [&:focus-visible>span]:ring-2 [&:focus-visible>span]:ring-ring">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-overlay/70 text-paper"><Eye className="h-4 w-4" /></span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          {drawn < shown.length && <div ref={moreRef} className="h-10" aria-hidden />}
        </div>
      </div>

      {foldersOpen && (
        <div className="absolute inset-0 z-10 flex flex-col bg-popover sm:hidden" role="dialog" aria-label="Choose a folder">
          <div className="flex items-center gap-2 border-b p-3">
            <Button type="button" variant="ghost" size="icon" aria-label="Back to the vault" onClick={() => setFoldersOpen(false)}><ArrowLeft /></Button>
            <p className="font-medium">Folders</p>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]">
            <FolderList lines={lines} total={items.length} loose={loose} folder={folder} onPick={pickFolder} />
          </div>
        </div>
      )}

      {look && (
        <BiggerLook item={look} mark={marks?.[String(look.id)]} path={folderPathOf(look, lines)}
          onBack={() => setLook(null)} onChoose={() => { const item = look; setLook(null); onPick(item); }} />
      )}
    </div>
  );
}

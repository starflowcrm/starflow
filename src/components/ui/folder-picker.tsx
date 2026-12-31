"use client";

import * as React from "react";
import { Check, ChevronDown, FolderPlus, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { folderChoices } from "@/lib/shown";
import { cn } from "@/lib/utils";

function scrollParent(el: HTMLElement | null): HTMLElement | null {
  for (let p = el?.parentElement ?? null; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === "auto" || o === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

/**
 * A folder box in Starflow's own style: pick an existing folder with a tap or the arrow keys,
 * or type a new name. Empty stays allowed. Replaces the browser's own suggestion list.
 */
export function FolderPicker({
  id, value, onChange, folders, maxLength = 40, placeholder = "No folder", disabled,
}: {
  id?: string;
  value: string;
  onChange: (folder: string) => void;
  folders: string[];
  maxLength?: number;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [opened, setOpened] = React.useState(value);
  const [active, setActive] = React.useState(-1);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const listId = React.useId();

  const { shown, create, name } = folderChoices(folders, value, opened);
  const options = [...shown.map((f) => ({ key: f, folder: f, isNew: false })), ...(create ? [{ key: "\u0000new", folder: name, isNew: true }] : [])];

  const show = () => { if (!open) { setOpened(value); setActive(-1); setOpen(true); } };
  const pick = (folder: string) => { onChange(folder); setOpened(folder); setOpen(false); };

  // Close on a tap outside
  React.useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  // Keep the open list in view: inside the dialog and above the on-screen keyboard
  React.useEffect(() => {
    if (!open) return;
    const fit = () => {
      const list = listRef.current;
      if (!list) return;
      const vv = window.visualViewport;
      const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
      const over = list.getBoundingClientRect().bottom + 8 - bottom;
      if (over > 0) scrollParent(list)?.scrollBy({ top: over });
    };
    const t = setTimeout(fit, 50);
    window.visualViewport?.addEventListener("resize", fit);
    return () => { clearTimeout(t); window.visualViewport?.removeEventListener("resize", fit); };
  }, [open, options.length]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) { show(); return; }
      if (!options.length) return;
      const next = e.key === "ArrowDown" ? (active + 1) % options.length : (active <= 0 ? options.length - 1 : active - 1);
      setActive(next);
      listRef.current?.querySelector(`[data-index="${next}"]`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      if (active >= 0 && options[active]) pick(options[active].folder); else pick(name);
    } else if (e.key === "Escape" && open) {
      // Esc closes the list only, not the dialog around it (the dialog listens on the document)
      e.preventDefault(); e.stopPropagation(); e.nativeEvent.stopImmediatePropagation();
      setOpen(false);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div ref={wrapRef} className="relative" data-folder-picker>
      <Input
        id={id} value={value} maxLength={maxLength} placeholder={placeholder} disabled={disabled}
        role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list" autoComplete="off"
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        className="pr-16"
        onChange={(e) => { onChange(e.target.value); setActive(-1); setOpen(true); }}
        onFocus={show} onClick={show} onKeyDown={onKeyDown}
      />
      <div className="absolute inset-y-0 right-1 flex items-center">
        {value && !disabled && (
          <button type="button" aria-label="No folder" onClick={() => pick("")}
            className="flex h-9 w-7 items-center justify-center rounded-md text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        )}
        <button type="button" tabIndex={-1} aria-label={open ? "Close the folder list" : "Show folders"} disabled={disabled}
          onClick={() => (open ? setOpen(false) : show())}
          className="flex h-9 w-7 items-center justify-center rounded-md text-muted-foreground hover:text-foreground">
          <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
        </button>
      </div>
      {open && (
        <div ref={listRef} id={listId} role="listbox" aria-label="Folders"
          className="absolute left-0 right-0 top-full z-50 mt-1 max-h-52 overflow-y-auto overscroll-contain rounded-lg border bg-popover p-1 text-sm text-popover-foreground shadow-float">
          {options.length === 0 && (
            <div className="px-3 py-2.5 text-muted-foreground">No folders yet. Type a name to make the first one.</div>
          )}
          {options.map((o, i) => (
            <button key={o.key} type="button" role="option" id={`${listId}-${i}`} data-index={i} aria-selected={!o.isNew && o.folder === value.trim()}
              // Keep the focus in the box so the keyboard stays up on phones
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => pick(o.folder)}
              onMouseEnter={() => setActive(i)}
              className={cn("flex min-h-10 w-full items-center gap-2 rounded-md px-3 py-2 text-left", i === active && "bg-accent text-accent-foreground")}>
              {o.isNew
                ? <><FolderPlus className="h-4 w-4 shrink-0 text-info" /><span className="min-w-0 truncate">Create &quot;{o.folder}&quot;</span></>
                : <><span className="min-w-0 flex-1 truncate">{o.folder}</span>{o.folder === value.trim() && <Check className="h-4 w-4 shrink-0 text-info" />}</>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

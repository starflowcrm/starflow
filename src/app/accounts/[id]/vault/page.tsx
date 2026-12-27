"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { ArrowDown, ArrowUp, Folder, FolderPlus, GripVertical, Pencil, Trash2, Upload } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { useVaultThumb, VaultThumbImage } from "@/components/VaultThumb";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState, ListSkeleton, Notice } from "@/components/ui/states";
import { getAuthData, clearAuth, errorMessage, vaultApi } from "@/lib/api";
import { freshAnswer, saveNow, toast } from "@/lib/save";
import { cn } from "@/lib/utils";

interface VaultItem {
  id: number;
  name: string;
  media_type: "photo" | "video";
  file_id: string;
  default_star_price: number;
  created_at: string;
  folder_id?: number | null;
}

interface VaultFolder {
  id: number;
  name: string;
  parent_id?: number | null;
  sort_order?: number;
  created_at?: string | null;
}

type DropPosition = "before" | "inside" | "after";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

function authFetch(path: string, opts: RequestInit = {}) {
  const token = getAuthData()?.token;
  return fetch(`${API_BASE}${path}`, {
    ...opts,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(opts.headers || {}),
    },
  });
}

async function failure(res: Response, fallback: string): Promise<Error> {
  const body = await res.json().catch(() => ({}));
  return new Error(typeof body.detail === "string" ? body.detail : fallback);
}

/** One file to the vault, reporting how much has been sent. */
function uploadWithProgress(form: FormData, onProgress: (fraction: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE}/vault/`);
    const token = getAuthData()?.token;
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    xhr.onerror = () => reject(new Error("Connection lost during the upload"));
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let detail = "";
      try { detail = JSON.parse(xhr.responseText).detail; } catch { /* not JSON */ }
      reject(new Error(typeof detail === "string" && detail ? detail : "Upload failed"));
    };
    xhr.send(form);
  });
}

function ItemThumb({ item, onOpen }: { item: VaultItem; onOpen: (url: string) => void }) {
  const { ref, url } = useVaultThumb<HTMLButtonElement>(item.id);
  return (
    <button
      ref={ref}
      type="button"
      disabled={!url}
      onClick={() => url && onOpen(url)}
      aria-label={url ? `Preview ${item.name}` : `${item.media_type}, no preview yet`}
      className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground"
    >
      <VaultThumbImage url={url} mediaType={item.media_type} />
    </button>
  );
}

function sortFolders(folders: VaultFolder[]) {
  return [...folders].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name));
}

function buildFolderOptions(folders: VaultFolder[], parentId: number | null = null, depth = 0): { id: number; label: string }[] {
  return sortFolders(folders)
    .filter((folder) => (folder.parent_id ?? null) === parentId)
    .flatMap((folder) => [
      { id: folder.id, label: `${"\u00a0\u00a0\u00a0".repeat(depth)}${folder.name}` },
      ...buildFolderOptions(folders, folder.id, depth + 1),
    ]);
}

function isDescendant(folders: VaultFolder[], folderId: number, possibleAncestorId: number) {
  let current = folders.find((folder) => folder.id === folderId);
  while (current?.parent_id != null) {
    if (current.parent_id === possibleAncestorId) return true;
    current = folders.find((folder) => folder.id === current?.parent_id);
  }
  return false;
}

function computeDropPosition(ratio: number): DropPosition {
  if (ratio < 1 / 3) return "before";
  if (ratio > 2 / 3) return "after";
  return "inside";
}

type DropTarget =
  | { kind: "folder"; folderId: number; position: DropPosition }
  | { kind: "root" };

function layoutKey(folders: VaultFolder[]): string {
  return folders
    .map((f) => `${f.id}:${f.parent_id ?? ""}:${f.sort_order ?? 0}`)
    .sort()
    .join("|");
}

function applyFolderMove(
  folders: VaultFolder[],
  draggedId: number,
  target: DropTarget,
): VaultFolder[] | null {
  const next = folders.map((folder) => ({ ...folder }));
  const dragged = next.find((folder) => folder.id === draggedId);
  if (!dragged) return null;

  let newParentId: number | null;
  let anchor: { id: number; position: "before" | "after" } | null = null;

  if (target.kind === "root") {
    newParentId = null;
  } else {
    const targetFolder = next.find((folder) => folder.id === target.folderId);
    if (!targetFolder || targetFolder.id === dragged.id) return null;
    if (target.position === "inside") {
      newParentId = targetFolder.id;
    } else {
      newParentId = targetFolder.parent_id ?? null;
      anchor = { id: targetFolder.id, position: target.position };
    }
  }

  if (newParentId === dragged.id) return null;
  if (newParentId != null && isDescendant(next, newParentId, dragged.id)) return null;

  const oldParentId = dragged.parent_id ?? null;
  dragged.parent_id = newParentId;

  const destSiblings = sortFolders(next).filter(
    (folder) => (folder.parent_id ?? null) === newParentId && folder.id !== dragged.id
  );
  let insertAt = destSiblings.length;
  if (anchor) {
    const anchorIndex = destSiblings.findIndex((folder) => folder.id === anchor!.id);
    if (anchorIndex !== -1) insertAt = anchor.position === "before" ? anchorIndex : anchorIndex + 1;
  }
  destSiblings.splice(insertAt, 0, dragged);
  destSiblings.forEach((folder, index) => {
    folder.sort_order = index;
  });

  if (oldParentId !== newParentId) {
    sortFolders(next)
      .filter((folder) => (folder.parent_id ?? null) === oldParentId)
      .forEach((folder, index) => {
        folder.sort_order = index;
      });
  }

  return next;
}

function FolderRow({
  folder,
  depth,
  activeFolderId,
  draggingFolderId,
  dropPreview,
  onSelect,
  onDelete,
  onMove,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  readOnly,
}: {
  folder: VaultFolder;
  readOnly?: boolean;
  depth: number;
  activeFolderId: number | null;
  draggingFolderId: number | null;
  dropPreview: { folderId: number | null; position: DropPosition | null };
  onSelect: (id: number) => void;
  onDelete: (id: number) => void;
  onMove: (id: number, direction: "up" | "down") => void;
  onDragStart: (folderId: number, e: React.DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
  onDragOver: (folderId: number, e: React.DragEvent<HTMLElement>, rowEl: HTMLElement | null) => void;
  onDrop: (folderId: number, e: React.DragEvent<HTMLElement>, rowEl: HTMLElement | null) => void;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const isDragging = draggingFolderId === folder.id;
  const isSubfolder = depth > 0;
  const isPreviewBefore = dropPreview.folderId === folder.id && dropPreview.position === "before";
  const isPreviewInside = dropPreview.folderId === folder.id && dropPreview.position === "inside";
  const isPreviewAfter = dropPreview.folderId === folder.id && dropPreview.position === "after";

  return (
    // The wrapper also catches drags so drops in the gaps between rows land;
    // geometry is always measured against the row itself (rowRef), and the
    // indicators are absolutely positioned overlays, so nothing shifts layout
    // mid-drag, which is what made drops miss before.
    <div
      onDragOver={(e) => onDragOver(folder.id, e, rowRef.current)}
      onDrop={(e) => onDrop(folder.id, e, rowRef.current)}
      className={isSubfolder ? "ml-3 border-l pl-2" : ""}
    >
      <div
        ref={rowRef}
        className={cn(
          "relative flex w-full items-center gap-1 rounded-lg pl-2",
          activeFolderId === folder.id ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/60",
          isDragging && "opacity-50",
          isPreviewInside && "vault-row-drop-inside"
        )}
      >
        {isPreviewBefore && <div className="pointer-events-none absolute -top-[3px] left-0 right-0 h-[3px] rounded-full bg-primary" />}
        {isPreviewAfter && <div className="pointer-events-none absolute -bottom-[3px] left-0 right-0 h-[3px] rounded-full bg-primary" />}
        {!readOnly && <button
          type="button"
          draggable
          onDragStart={(e) => onDragStart(folder.id, e)}
          onDragEnd={onDragEnd}
          onClick={(e) => e.preventDefault()}
          className="cursor-grab rounded active:cursor-grabbing max-md:hidden"
          aria-label={`Drag to reorder ${folder.name}`}
        >
          <GripVertical className="h-4 w-4 shrink-0 opacity-60" />
        </button>}
        <button
          type="button"
          aria-pressed={activeFolderId === folder.id}
          onClick={() => onSelect(folder.id)}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded text-left font-medium md:min-h-10"
        >
          <Folder className="h-4 w-4 shrink-0" />
          <span className="truncate">{folder.name}</span>
        </button>
        {!readOnly && <div className="flex items-center">
          {([
            { label: `Move ${folder.name} up`, icon: ArrowUp, run: () => onMove(folder.id, "up") },
            { label: `Move ${folder.name} down`, icon: ArrowDown, run: () => onMove(folder.id, "down") },
            { label: `Delete ${folder.name}`, icon: Trash2, run: () => onDelete(folder.id) },
          ]).map(({ label, icon: Icon, run }) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              onClick={run}
              className="flex h-11 w-11 items-center justify-center rounded-md hover:text-foreground md:h-8 md:w-7 touch:!h-10 touch:!w-10"
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          ))}
        </div>}
      </div>
    </div>
  );
}

function FolderTreeView({
  folders,
  parentId,
  depth,
  activeFolderId,
  draggingFolderId,
  dropPreview,
  onSelect,
  onDelete,
  onMove,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  readOnly,
}: {
  folders: VaultFolder[];
  readOnly?: boolean;
  parentId: number | null;
  depth: number;
  activeFolderId: number | null;
  draggingFolderId: number | null;
  dropPreview: { folderId: number | null; position: DropPosition | null };
  onSelect: (id: number) => void;
  onDelete: (id: number) => void;
  onMove: (id: number, direction: "up" | "down") => void;
  onDragStart: (folderId: number, e: React.DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
  onDragOver: (folderId: number, e: React.DragEvent<HTMLElement>, rowEl: HTMLElement | null) => void;
  onDrop: (folderId: number, e: React.DragEvent<HTMLElement>, rowEl: HTMLElement | null) => void;
}) {
  const children = sortFolders(folders).filter((folder) => (folder.parent_id ?? null) === parentId);
  if (!children.length) return null;

  return (
    <div className="space-y-1">
      {children.map((folder) => (
        <div key={folder.id}>
          <FolderRow
            folder={folder}
            depth={depth}
            activeFolderId={activeFolderId}
            draggingFolderId={draggingFolderId}
            dropPreview={dropPreview}
            onSelect={onSelect}
            onDelete={onDelete}
            onMove={onMove}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            onDragOver={onDragOver}
            onDrop={onDrop}
            readOnly={readOnly}
          />
          <FolderTreeView
            folders={folders}
            parentId={folder.id}
            depth={depth + 1}
            activeFolderId={activeFolderId}
            draggingFolderId={draggingFolderId}
            dropPreview={dropPreview}
            onSelect={onSelect}
            onDelete={onDelete}
            onMove={onMove}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            onDragOver={onDragOver}
            onDrop={onDrop}
            readOnly={readOnly}
          />
        </div>
      ))}
    </div>
  );
}

export default function AccountVaultPage() {
  const router = useRouter();
  const params = useParams();
  const accountId = Number(params.id);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [folderOpen, setFolderOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<{ kind: "folder" | "item"; id: number; name: string } | null>(null);
  const dragFrame = useRef<number | null>(null);
  const [mounted, setMounted] = useState(false);
  // Chatters can look through the vault of an account they work on, nothing more
  const [canEdit, setCanEdit] = useState(false);
  const [progress, setProgress] = useState<{ at: number; of: number; name: string; fraction: number } | null>(null);
  const [fileCount, setFileCount] = useState(0);
  const [preview, setPreview] = useState<{ url: string; name: string } | null>(null);
  const [editing, setEditing] = useState<VaultItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [items, setItems] = useState<VaultItem[]>([]);
  const [folders, setFolders] = useState<VaultFolder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [price, setPrice] = useState("100");
  const [selectedFolderId, setSelectedFolderId] = useState<string>("");
  const [newFolderName, setNewFolderName] = useState("");
  const [newFolderParentId, setNewFolderParentId] = useState<string>("");
  const [activeFolderFilter, setActiveFolderFilter] = useState<number | null>(null);
  const [draggingFolderId, setDraggingFolderId] = useState<number | null>(null);
  const [dropPreview, setDropPreview] = useState<{ folderId: number | null; position: DropPosition | null }>({ folderId: null, position: null });
  const [rootDropActive, setRootDropActive] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const auth = getAuthData();
    if (!auth?.token) { router.replace("/login"); return; }
    setCanEdit(auth.role === "agency");
    setMounted(true);
  }, [router]);


  // Each folder's last list, so a folder click shows its items at once. The
  // loader shows on the first load only: after that the list is changed in place.
  const seen = useRef(new Map<number | null, VaultItem[]>());
  const folderNow = useRef<number | null>(null);
  folderNow.current = activeFolderFilter;

  async function loadVault() {
    const folder = folderNow.current;
    try {
      setError("");
      const params = new URLSearchParams();
      params.set("account_id", String(accountId));
      if (folder) params.set("folder_id", String(folder));
      // Asked again if a save crossed it, so an older answer never paints over a newer change
      const data = await freshAnswer(async () => {
        const res = await authFetch(`/vault/?${params.toString()}`);
        if (res.status === 401) return null;
        if (!res.ok) throw await failure(res, "Failed to load vault");
        return res.json();
      });
      if (!data) {
        clearAuth();
        router.replace("/login");
        return;
      }
      seen.current.set(folder, data.items || []);
      // The answer for a folder that is no longer the open one is kept, not shown
      if (folder !== folderNow.current) return;
      setItems(data.items || []);
      setFolders(data.folders || []);
    } catch (err) {
      setError(errorMessage(err, "Failed to load vault"));
    } finally {
      setLoading(false);
    }
  }

  /** After an upload or a folder change the kept lists are out of date */
  function reloadAll() {
    seen.current.clear();
    return loadVault();
  }

  function pickFolder(id: number | null) {
    if (id === activeFolderFilter) return;
    const all = seen.current.get(null) ?? (activeFolderFilter === null ? items : undefined);
    const known = seen.current.get(id) ?? (id === null ? undefined : all?.filter((x) => x.folder_id === id));
    if (known) setItems(known);
    setActiveFolderFilter(id);
  }

  /** Change the list on screen and the kept lists the same way */
  function patchLists(change: (list: VaultItem[], folder: number | null) => VaultItem[]) {
    const open = folderNow.current;
    seen.current.forEach((list, folder) => seen.current.set(folder, change(list, folder)));
    setItems((list) => change(list, open));
  }

  useEffect(() => {
    if (mounted && accountId) loadVault();
  }, [mounted, accountId, activeFolderFilter]);

  const folderOptions = useMemo(() => buildFolderOptions(folders), [folders]);

  async function persistFolderLayout(nextFolders: VaultFolder[]): Promise<VaultFolder[]> {
    const res = await authFetch("/vault/folders/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        folders: nextFolders.map((f) => ({
          id: f.id,
          parent_id: f.parent_id ?? null,
          sort_order: f.sort_order ?? 0,
        })),
      }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.detail || "Failed to save folder order");
    }
    const data = await res.json();
    return (data.folders || []) as VaultFolder[];
  }

  const folderMoves = useRef(0);
  async function commitFolderMove(draggedId: number, target: DropTarget) {
    const moved = applyFolderMove(folders, draggedId, target);
    if (!moved || layoutKey(moved) === layoutKey(folders)) return;

    const previousFolders = folders;
    const move = ++folderMoves.current;
    setError("");
    await saveNow({
      apply: () => setFolders(moved),
      send: () => persistFolderLayout(moved),
      undo: () => { if (move === folderMoves.current) setFolders(previousFolders); else reloadAll(); },
      failed: "Failed to save folder order",
      // The server's own numbering, unless a newer move is already on screen
      after: (canonical) => { if (move === folderMoves.current) setFolders(canonical); },
    });
  }

  function handleDragStart(folderId: number, e: React.DragEvent<HTMLElement>) {
    setDraggingFolderId(folderId);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(folderId));
  }

  function handleDragEnd() {
    setDraggingFolderId(null);
    setDropPreview({ folderId: null, position: null });
    setRootDropActive(false);
    if (dragFrame.current) {
      cancelAnimationFrame(dragFrame.current);
      dragFrame.current = null;
    }
  }

  function handleDragOver(folderId: number, e: React.DragEvent<HTMLElement>, rowEl: HTMLElement | null) {
    e.preventDefault();
    e.stopPropagation();
    const draggedId = Number(e.dataTransfer.getData("text/plain") || draggingFolderId);
    if (!draggedId || draggedId === folderId) return;

    const rect = (rowEl ?? e.currentTarget).getBoundingClientRect();
    const ratio = (e.clientY - rect.top) / rect.height;
    const position = computeDropPosition(ratio);

    if (dragFrame.current) cancelAnimationFrame(dragFrame.current);
    dragFrame.current = requestAnimationFrame(() => {
      setDropPreview((prev) => {
        if (prev.folderId === folderId && prev.position === position) return prev;
        return { folderId: folderId, position };
      });
    });
  }

  async function handleDrop(targetFolderId: number, e: React.DragEvent<HTMLElement>, rowEl: HTMLElement | null) {
    e.preventDefault();
    e.stopPropagation();
    const draggedId = Number(e.dataTransfer.getData("text/plain") || draggingFolderId);
    const rect = (rowEl ?? e.currentTarget).getBoundingClientRect();
    const ratio = (e.clientY - rect.top) / rect.height;
    const position: DropPosition = computeDropPosition(ratio);
    handleDragEnd();

    if (!draggedId || draggedId === targetFolderId) return;
    await commitFolderMove(draggedId, { kind: "folder", folderId: targetFolderId, position });
  }

  function handleRootDragOver(e: React.DragEvent<HTMLElement>) {
    if (draggingFolderId == null) return;
    e.preventDefault();
    e.stopPropagation();
    setRootDropActive(true);
  }

  async function handleRootDrop(e: React.DragEvent<HTMLElement>) {
    e.preventDefault();
    e.stopPropagation();
    const draggedId = Number(e.dataTransfer.getData("text/plain") || draggingFolderId);
    handleDragEnd();
    if (!draggedId) return;
    await commitFolderMove(draggedId, { kind: "root" });
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    const files = Array.from(fileRef.current?.files ?? []);
    if (!files.length) return;

    setSaving(true);
    setError("");
    let done = 0;
    try {
      // One at a time: each file is stored through the Telegram account
      for (const file of files) {
        const form = new FormData();
        form.append("file", file);
        form.append("name", (files.length === 1 && name) || file.name);
        form.append("default_star_price", price || "100");
        form.append("media_type", file.type.startsWith("video") ? "video" : "photo");
        form.append("account_id", String(accountId));
        if (selectedFolderId) form.append("folder_id", selectedFolderId);
        setProgress({ at: done + 1, of: files.length, name: file.name, fraction: 0 });
        await uploadWithProgress(form, (fraction) =>
          setProgress({ at: done + 1, of: files.length, name: file.name, fraction }));
        done += 1;
      }
      setName("");
      setPrice("100");
      setSelectedFolderId("");
      setUploadOpen(false);
    } catch (err) {
      const reason = errorMessage(err, "Upload failed");
      setError(files.length > 1 ? `${done} of ${files.length} uploaded. ${files[done].name}: ${reason}` : reason);
    } finally {
      setProgress(null);
      setSaving(false);
      setFileCount(0);
      if (fileRef.current) fileRef.current.value = "";
      if (done > 0) await reloadAll();
    }
  }

  async function handleEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const stars = Number(editPrice);
    if (!editName.trim()) { setError("Give it a name"); return; }
    if (!Number.isInteger(stars) || stars < 1 || stars > 10000) { setError("The price is a whole number from 1 to 10000 Stars"); return; }
    setSaving(true);
    setError("");
    try {
      const id = editing.id;
      const nextName = editName.trim();
      await vaultApi.update(id, { name: nextName, default_star_price: stars });
      patchLists((list) => list.map((x) => (x.id === id ? { ...x, name: nextName, default_star_price: stars } : x)));
      setEditing(null);
      toast("Saved.");
      loadVault();
    } catch (err) {
      setError(errorMessage(err, "Could not save the change"));
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateFolder(e: React.FormEvent) {
    e.preventDefault();
    if (!newFolderName.trim()) return;

    const form = new FormData();
    form.append("name", newFolderName.trim());
    form.append("account_id", String(accountId));
    if (newFolderParentId) form.append("parent_id", newFolderParentId);

    setSaving(true);
    setError("");
    try {
      const res = await authFetch("/vault/folders", { method: "POST", body: form });
      if (!res.ok) throw await failure(res, "Failed to create folder");
      setNewFolderName("");
      setNewFolderParentId("");
      setFolderOpen(false);
      await reloadAll();
    } catch (err) {
      setError(errorMessage(err, "Failed to create folder"));
    } finally {
      setSaving(false);
    }
  }

  async function handleMoveFolder(folderId: number, direction: "up" | "down") {
    const folder = folders.find((f) => f.id === folderId);
    if (!folder) return;
    const siblings = sortFolders(folders).filter(
      (f) => (f.parent_id ?? null) === (folder.parent_id ?? null)
    );
    const currentIndex = siblings.findIndex((f) => f.id === folderId);
    const swapIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;
    if (currentIndex === -1 || swapIndex < 0 || swapIndex >= siblings.length) return;

    await commitFolderMove(folderId, {
      kind: "folder",
      folderId: siblings[swapIndex].id,
      position: direction === "up" ? "before" : "after",
    });
  }

  async function handleDeleteFolder(folderId: number) {
    try {
      const res = await authFetch(`/vault/folders/${folderId}`, { method: "DELETE" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || "Failed to delete folder");
      }
      if (activeFolderFilter === folderId) setActiveFolderFilter(null);
      await reloadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete folder");
    }
  }

  // Moves and deletes change the list at once and go back if the server says no
  function moveItem(item: VaultItem, folderId: string) {
    const to = folderId ? Number(folderId) : null;
    const moved = { ...item, folder_id: to };
    const before = { shown: items, seen: new Map(seen.current) };
    saveNow({
      apply: () => patchLists((list, folder) => {
        if (folder !== null && folder !== to) return list.filter((x) => x.id !== item.id);
        return list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? moved : x)) : [...list, moved];
      }),
      send: async () => {
        const form = new FormData();
        if (folderId) form.append("folder_id", folderId);
        const res = await authFetch(`/vault/${item.id}/move`, { method: "POST", body: form });
        if (!res.ok) throw await failure(res, "Failed to move item");
      },
      undo: () => { seen.current = before.seen; setItems(before.shown); loadVault(); },
      saved: to ? `Moved to ${folders.find((f) => f.id === to)?.name ?? "the folder"}.` : "Moved out of its folder.",
      failed: "Failed to move item",
      refresh: loadVault,
    });
  }

  function deleteItem(id: number, itemName: string) {
    const before = { shown: items, seen: new Map(seen.current) };
    saveNow({
      apply: () => patchLists((list) => list.filter((x) => x.id !== id)),
      send: async () => {
        const res = await authFetch(`/vault/${id}`, { method: "DELETE" });
        if (!res.ok) throw await failure(res, "Failed to delete item");
      },
      undo: () => { seen.current = before.seen; setItems(before.shown); loadVault(); },
      saved: `Deleted ${itemName}.`,
      failed: "Failed to delete item",
      refresh: loadVault,
    });
  }

  const uploadButton = canEdit ? <Button onClick={() => { setError(""); setUploadOpen(true); }}><Upload />Upload</Button> : undefined;
  const folderSelect = (
    <>
      {folderOptions.map((folder) => (
        <option key={folder.id} value={folder.id}>{folder.label}</option>
      ))}
    </>
  );
  const pageError = error && !uploadOpen && !folderOpen && !editing;

  return (
    <AppShell
      title="Vault"
      description="Photos and videos you can send from the inbox."
      back={canEdit ? { href: `/accounts/${accountId}`, label: "Account" } : { href: "/inbox", label: "Inbox" }}
      actions={uploadButton}
    >
      <div className="grid items-start gap-6 sm:max-md:grid-cols-2 lg:grid-cols-[18rem_1fr]">
        <section aria-labelledby="folders-title" className="rounded-xl border bg-card p-3">
          <div className="mb-1 flex items-center justify-between pl-2">
            <h2 id="folders-title" className="font-sans text-sm font-semibold">Folders</h2>
            {canEdit && <Button variant="ghost" size="sm" onClick={() => { setError(""); setFolderOpen(true); }}><FolderPlus />New folder</Button>}
          </div>
          <button
            type="button"
            aria-pressed={activeFolderFilter === null}
            onClick={() => pickFolder(null)}
            onDragOver={handleRootDragOver}
            onDragLeave={() => setRootDropActive(false)}
            onDrop={handleRootDrop}
            className={cn(
              "mb-1 flex min-h-11 w-full items-center rounded-lg px-3 text-left font-medium md:min-h-10",
              activeFolderFilter === null ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/60",
              rootDropActive && "vault-row-drop-inside"
            )}
          >
            All items
            {draggingFolderId != null && <span className="ml-2 text-xs text-brand">Drop here for top level</span>}
          </button>
          <FolderTreeView
            folders={folders}
            parentId={null}
            depth={0}
            activeFolderId={activeFolderFilter}
            draggingFolderId={draggingFolderId}
            dropPreview={dropPreview}
            onSelect={pickFolder}
            onDelete={(id) => setRemoving({ kind: "folder", id, name: folders.find((f) => f.id === id)?.name ?? "this folder" })}
            onMove={handleMoveFolder}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            readOnly={!canEdit}
          />
          {canEdit && folders.length > 0 && (
            <p className="px-2 pb-1 pt-3 text-xs text-muted-foreground max-md:hidden">
              Drag folders to reorder or nest them. Drop one on All items to move it back to the top level.
            </p>
          )}
        </section>

        <section aria-labelledby="items-title" className="min-w-0">
          {pageError && <Notice className="mb-4">{error}</Notice>}
          <div className="mb-3 flex items-baseline justify-between">
            <h2 id="items-title" className="text-lg font-semibold">
              {folders.find((f) => f.id === activeFolderFilter)?.name ?? "All items"}
            </h2>
            {!loading && <span className="text-muted-foreground">{items.length} {items.length === 1 ? "item" : "items"}</span>}
          </div>

          {loading ? (
            <ListSkeleton rows={4} />
          ) : items.length === 0 ? (
            <div className="rounded-xl border bg-card">
              <EmptyState art="empty-vault" title={activeFolderFilter ? "This folder is empty" : "Your vault is empty"} action={uploadButton}>
                {canEdit ? "Upload a photo or video once, then send it to any fan with a Star price." : "Nothing has been added here yet."}
              </EmptyState>
            </div>
          ) : (
            <ul className="divide-y rounded-xl border bg-card">
              {items.map((item) => {
                return (
                  <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3 md:flex-nowrap md:px-4">
                    <ItemThumb item={item} onOpen={(url) => setPreview({ url, name: item.name })} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{item.name}</div>
                      <div className="text-muted-foreground">
                        <span className="capitalize">{item.media_type}</span>, {item.default_star_price} Stars
                      </div>
                    </div>
                    {canEdit && <><Select
                      aria-label={`Folder for ${item.name}`}
                      value={item.folder_id ?? ""}
                      onChange={(e) => moveItem(item, e.target.value)}
                      className="max-md:order-last md:w-44"
                    >
                      <option value="">No folder</option>
                      {folderSelect}
                    </Select>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Rename or reprice ${item.name}`}
                      onClick={() => { setError(""); setEditName(item.name); setEditPrice(String(item.default_star_price)); setEditing(item); }}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="danger"
                      size="icon"
                      aria-label={`Delete ${item.name}`}
                      onClick={() => setRemoving({ kind: "item", id: item.id, name: item.name })}
                    >
                      <Trash2 />
                    </Button></>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <Dialog open={!!preview} onOpenChange={(open) => { if (!open) setPreview(null); }}>
        <DialogContent className="md:max-w-md">
          <DialogHeader><DialogTitle className="truncate">{preview?.name}</DialogTitle></DialogHeader>
          {preview && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview.url} alt={preview.name} className="mt-4 max-h-[60dvh] w-full rounded-lg bg-muted object-contain" />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={(open) => { if (!open && !saving) { setEditing(null); setError(""); } }}>
        <DialogContent className="md:max-w-md">
          <DialogHeader><DialogTitle>Edit item</DialogTitle></DialogHeader>
          <form onSubmit={handleEdit} className="mt-4 space-y-4">
            {error && <Notice>{error}</Notice>}
            <div className="space-y-1.5">
              <Label htmlFor="edit-name">Name</Label>
              <Input id="edit-name" value={editName} onChange={(e) => setEditName(e.target.value)} maxLength={120} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-price">Price in Stars</Label>
              <Input id="edit-price" value={editPrice} onChange={(e) => setEditPrice(e.target.value)} type="number" inputMode="numeric" min={1} max={10000} required />
            </div>
            <Button type="submit" className="w-full" disabled={saving}>{saving ? "Saving..." : "Save"}</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={uploadOpen} onOpenChange={(open) => { if (saving) return; setUploadOpen(open); if (!open) setError(""); }}>
        <DialogContent className="md:max-w-md">
          <DialogHeader><DialogTitle>Upload to vault</DialogTitle></DialogHeader>
          <form onSubmit={handleUpload} className="space-y-4">
            {error && <Notice>{error}</Notice>}
            <div className="space-y-1.5">
              <Label htmlFor="vault-file">Photos or videos</Label>
              <Input id="vault-file" ref={fileRef} type="file" accept="image/*,video/*" multiple required disabled={saving} onChange={(e) => setFileCount(e.target.files?.length ?? 0)} />
              <p className="text-xs text-muted-foreground">
                {fileCount > 1 ? `${fileCount} files. Each keeps its file name; you can rename them after.` : "You can pick several at once."}
              </p>
            </div>
            {fileCount <= 1 && (
              <div className="space-y-1.5">
                <Label htmlFor="vault-name">Name (optional)</Label>
                <Input id="vault-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Pool video" />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="vault-price">Price in Stars</Label>
                <Input id="vault-price" value={price} onChange={(e) => setPrice(e.target.value)} type="number" inputMode="numeric" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="vault-folder">Folder</Label>
                <Select id="vault-folder" value={selectedFolderId} onChange={(e) => setSelectedFolderId(e.target.value)}>
                  <option value="">No folder</option>
                  {folderSelect}
                </Select>
              </div>
            </div>
            {progress && (
              <div aria-live="polite" className="space-y-1.5">
                <div className="flex justify-between gap-3 text-sm">
                  <span className="truncate">{progress.of > 1 ? `${progress.at} of ${progress.of}: ` : ""}{progress.name}</span>
                  <span className="shrink-0 text-muted-foreground">{progress.fraction >= 1 ? "Saving..." : `${Math.round(progress.fraction * 100)}%`}</span>
                </div>
                <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.fraction * 100)} className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${Math.round(progress.fraction * 100)}%` }} />
                </div>
              </div>
            )}
            <Button type="submit" className="w-full" disabled={saving}>{saving ? "Uploading..." : fileCount > 1 ? `Upload ${fileCount} files` : "Upload"}</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={folderOpen} onOpenChange={(open) => { setFolderOpen(open); if (!open) setError(""); }}>
        <DialogContent className="md:max-w-md">
          <DialogHeader><DialogTitle>New folder</DialogTitle></DialogHeader>
          <form onSubmit={handleCreateFolder} className="space-y-4">
            {error && <Notice>{error}</Notice>}
            <div className="space-y-1.5">
              <Label htmlFor="folder-name">Folder name</Label>
              <Input id="folder-name" value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)} placeholder="e.g. Holidays" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="folder-parent">Inside</Label>
              <Select id="folder-parent" value={newFolderParentId} onChange={(e) => setNewFolderParentId(e.target.value)}>
                <option value="">Top level</option>
                {folderSelect}
              </Select>
            </div>
            <Button type="submit" className="w-full" disabled={saving}>{saving ? "Creating..." : "Create folder"}</Button>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!removing}
        title={`Delete ${removing?.name ?? ""}?`}
        description={removing?.kind === "folder" ? "Items inside it are kept and moved to No folder." : "It is removed from the vault. Messages already sent stay as they are."}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (removing?.kind === "folder") await handleDeleteFolder(removing.id);
          else if (removing) deleteItem(removing.id, removing.name);
        }}
        onClose={() => setRemoving(null)}
      />
    </AppShell>
  );
}

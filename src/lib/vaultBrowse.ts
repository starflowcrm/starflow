// The rules of the vault browser (Send locked and the other "Choose from vault" pickers),
// kept apart from the window so they can be tested (npm test).

export interface BrowseItem {
  id: number;
  name: string;
  media_type: "photo" | "video";
  default_star_price: number;
  folder_id?: number | null;
  created_at?: string | null;
  has_server_copy?: boolean;
}

export interface BrowseFolder {
  id: number;
  name: string;
  parent_id?: number | null;
  sort_order?: number;
}

/** One line of the folder list: how deep it sits, every folder it covers (itself and all its
 *  subfolders) and how many items those hold. */
export interface FolderLine {
  id: number;
  name: string;
  depth: number;
  covers: number[];
  count: number;
  /** "Solo Sets / Solo Set #1" */
  path: string;
}

export type KindFilter = "all" | "photo" | "video";
export type SortKey = "newest" | "oldest" | "name" | "price";
/** null = All media, "none" = items in no folder, a number = that folder with its subfolders */
export type FolderPick = number | "none" | null;

/** The folders in the vault page's own order (sort order, then name), subfolders right under
 *  their parent. A folder whose parent is not in the list is shown at the top level. */
export function folderLines(folders: BrowseFolder[], items: BrowseItem[]): FolderLine[] {
  const known = new Set(folders.map((f) => f.id));
  const parentOf = (f: BrowseFolder) => (f.parent_id != null && known.has(f.parent_id) ? f.parent_id : null);
  const sorted = [...folders].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name));
  const direct = new Map<number, number>();
  for (const item of items) if (item.folder_id != null) direct.set(item.folder_id, (direct.get(item.folder_id) ?? 0) + 1);

  const lines: FolderLine[] = [];
  const seen = new Set<number>();
  const walk = (parentId: number | null, depth: number, trail: string): number[] => {
    const covered: number[] = [];
    for (const folder of sorted) {
      if (parentOf(folder) !== parentId || seen.has(folder.id)) continue;
      seen.add(folder.id);
      const path = trail ? `${trail} / ${folder.name}` : folder.name;
      const line: FolderLine = { id: folder.id, name: folder.name, depth, covers: [folder.id], count: 0, path };
      lines.push(line);
      line.covers.push(...walk(folder.id, depth + 1, path));
      line.count = line.covers.reduce((sum, id) => sum + (direct.get(id) ?? 0), 0);
      covered.push(...line.covers);
    }
    return covered;
  };
  walk(null, 0, "");
  return lines;
}

/** Items that sit in no folder (or in one that is not in the list). */
export function looseItems<T extends BrowseItem>(items: T[], lines: FolderLine[]): T[] {
  const known = new Set(lines.map((l) => l.id));
  return items.filter((item) => item.folder_id == null || !known.has(item.folder_id));
}

/** What the grid shows. A parent folder shows its subfolders' items too. A search looks in every folder. */
export function shownItems<T extends BrowseItem>(
  items: T[],
  lines: FolderLine[],
  pick: { folder: FolderPick; query: string; kind: KindFilter; sort: SortKey },
): T[] {
  const needle = pick.query.trim().toLowerCase();
  let list = items;
  if (needle) {
    list = list.filter((item) => item.name.toLowerCase().includes(needle));
  } else if (pick.folder === "none") {
    list = looseItems(list, lines);
  } else if (pick.folder != null) {
    const covers = new Set(lines.find((l) => l.id === pick.folder)?.covers ?? [pick.folder]);
    list = list.filter((item) => item.folder_id != null && covers.has(item.folder_id));
  }
  if (pick.kind !== "all") list = list.filter((item) => item.media_type === pick.kind);

  const time = (item: BrowseItem) => (item.created_at ? Date.parse(item.created_at) || 0 : 0);
  const sorted = [...list];
  if (pick.sort === "newest") sorted.sort((a, b) => time(b) - time(a) || b.id - a.id);
  else if (pick.sort === "oldest") sorted.sort((a, b) => time(a) - time(b) || a.id - b.id);
  else if (pick.sort === "name") sorted.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || a.id - b.id);
  else sorted.sort((a, b) => b.default_star_price - a.default_star_price || a.name.localeCompare(b.name));
  return sorted;
}

/** The folder an item is in, written out with its parents. Empty for an item in no folder. */
export function folderPathOf(item: BrowseItem, lines: FolderLine[]): string {
  return item.folder_id == null ? "" : lines.find((l) => l.id === item.folder_id)?.path ?? "";
}

/** The name on the folder button and over the grid. */
export function folderTitle(folder: FolderPick, lines: FolderLine[]): string {
  if (folder === null) return "All media";
  if (folder === "none") return "No folder";
  return lines.find((l) => l.id === folder)?.path ?? "All media";
}

/** Where the arrow keys take the highlight in a grid that is `columns` wide. */
export function moveInGrid(index: number, key: string, count: number, columns: number): number {
  if (count === 0) return -1;
  if (index < 0) return 0;
  const step = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : key === "ArrowDown" ? columns : key === "ArrowUp" ? -columns : 0;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  const next = index + step;
  return next < 0 || next >= count ? index : next;
}

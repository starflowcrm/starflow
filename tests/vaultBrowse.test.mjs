// Stage 21, the vault browser: a parent folder shows its subfolders' items, counts include
// subfolders, the list keeps the vault page's order, and a search looks in every folder.
// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { folderLines, shownItems, looseItems, folderPathOf, folderTitle, moveInGrid } from "../src/lib/vaultBrowse.ts";

const folders = [
  { id: 2, name: "Couples", parent_id: null, sort_order: 1 },
  { id: 1, name: "Solo Sets", parent_id: null, sort_order: 0 },
  { id: 4, name: "Solo Set #2", parent_id: 1, sort_order: 1 },
  { id: 3, name: "Solo Set #1", parent_id: 1, sort_order: 0 },
  { id: 5, name: "Outtakes", parent_id: 3, sort_order: 0 },
];
const item = (id, name, folder_id, extra = {}) => ({ id, name, folder_id, media_type: "photo", default_star_price: 100, created_at: `2026-12-${String(id).padStart(2, "0")}T00:00:00Z`, ...extra });
const items = [
  item(1, "set one a", 3),
  item(2, "set one b", 3, { media_type: "video", default_star_price: 500 }),
  item(3, "set two a", 4),
  item(4, "outtake", 5),
  item(5, "couple", 2),
  item(6, "loose", null),
];

test("subfolders sit under their parent, in the vault page's order", () => {
  const lines = folderLines(folders, items);
  assert.deepEqual(lines.map((l) => [l.name, l.depth]), [
    ["Solo Sets", 0], ["Solo Set #1", 1], ["Outtakes", 2], ["Solo Set #2", 1], ["Couples", 0],
  ]);
  assert.equal(lines[2].path, "Solo Sets / Solo Set #1 / Outtakes");
});

test("a folder's count includes its subfolders", () => {
  const count = Object.fromEntries(folderLines(folders, items).map((l) => [l.name, l.count]));
  assert.deepEqual(count, { "Solo Sets": 4, "Solo Set #1": 3, Outtakes: 1, "Solo Set #2": 1, Couples: 1 });
});

test("a parent folder shows its subfolders' items, although none sits in it directly", () => {
  const lines = folderLines(folders, items);
  const names = (folder) => shownItems(items, lines, { folder, query: "", kind: "all", sort: "oldest" }).map((i) => i.name);
  assert.deepEqual(names(1), ["set one a", "set one b", "set two a", "outtake"]);
  assert.deepEqual(names(3), ["set one a", "set one b", "outtake"]);
  assert.deepEqual(names(5), ["outtake"]);
  assert.deepEqual(names(2), ["couple"]);
  assert.equal(names(null).length, 6);
  assert.deepEqual(names("none"), ["loose"]);
});

test("a search looks in every folder and can say where a hit is", () => {
  const lines = folderLines(folders, items);
  // Standing in Couples, a search for "set" still finds the solo sets
  const hits = shownItems(items, lines, { folder: 2, query: " SET ", kind: "all", sort: "name" });
  assert.deepEqual(hits.map((i) => i.name), ["set one a", "set one b", "set two a"]);
  assert.equal(folderPathOf(hits[0], lines), "Solo Sets / Solo Set #1");
  assert.equal(folderPathOf(items[5], lines), "");
});

test("photos, videos and the four sorts", () => {
  const lines = folderLines(folders, items);
  const show = (kind, sort) => shownItems(items, lines, { folder: null, query: "", kind, sort }).map((i) => i.id);
  assert.deepEqual(show("video", "newest"), [2]);
  assert.deepEqual(show("photo", "newest"), [6, 5, 4, 3, 1]);
  assert.deepEqual(show("all", "oldest"), [1, 2, 3, 4, 5, 6]);
  assert.equal(show("all", "price")[0], 2);
  assert.deepEqual(show("all", "name").slice(0, 2), [5, 6]);
});

test("loose items exist only when something is in no folder, and a lost parent does not hide a folder", () => {
  const lines = folderLines(folders, items);
  assert.equal(looseItems(items, lines).length, 1);
  assert.equal(looseItems(items.slice(0, 5), lines).length, 0);
  const orphan = folderLines([{ id: 9, name: "Orphan", parent_id: 404 }], [item(1, "x", 9)]);
  assert.deepEqual(orphan.map((l) => [l.name, l.depth, l.count]), [["Orphan", 0, 1]]);
  assert.equal(folderTitle(null, lines), "All media");
  assert.equal(folderTitle("none", lines), "No folder");
  assert.equal(folderTitle(3, lines), "Solo Sets / Solo Set #1");
});

test("arrow keys move the highlight inside the grid and stop at its edges", () => {
  assert.equal(moveInGrid(-1, "ArrowDown", 10, 3), 0);
  assert.equal(moveInGrid(0, "ArrowRight", 10, 3), 1);
  assert.equal(moveInGrid(1, "ArrowDown", 10, 3), 4);
  assert.equal(moveInGrid(1, "ArrowUp", 10, 3), 1);
  assert.equal(moveInGrid(9, "ArrowRight", 10, 3), 9);
  assert.equal(moveInGrid(8, "ArrowDown", 10, 3), 8);
  assert.equal(moveInGrid(0, "ArrowDown", 0, 3), -1);
});

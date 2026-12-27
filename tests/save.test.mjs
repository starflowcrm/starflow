// The shared "change it now, undo it if the save fails" helper (src/lib/save.ts).
// Run with: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { currentToasts, dismissToast, freshAnswer, saveNow } from "../src/lib/save.ts";

const clear = () => currentToasts().forEach((t) => dismissToast(t.id));
const shown = () => currentToasts().map((t) => [t.tone, t.text]);
// A server answer the test lets through when it wants to
const later = () => {
  let done, fail;
  const p = new Promise((res, rej) => { done = res; fail = rej; });
  return { p, done, fail };
};

test("the screen changes before the server answers, and stays when it says yes", async () => {
  clear();
  let on = false;
  const server = later();
  const saving = saveNow({ apply: () => { on = true; }, send: () => server.p, undo: () => { on = false; }, saved: "Turned on." });
  assert.equal(on, true);
  assert.deepEqual(shown(), []);
  server.done();
  assert.equal(await saving, true);
  assert.equal(on, true);
  assert.deepEqual(shown(), [["success", "Turned on."]]);
});

test("a save the server refuses is put back, with the server's reason", async () => {
  clear();
  let on = false;
  const ok = await saveNow({
    apply: () => { on = true; },
    send: () => Promise.reject(new Error("Not allowed")),
    undo: () => { on = false; },
    saved: "Turned on.",
  });
  assert.equal(ok, false);
  assert.equal(on, false);
  assert.deepEqual(shown(), [["error", "Not allowed"]]);
});

test("a refusal with no reason shows the fallback", async () => {
  clear();
  await saveNow({ apply() {}, send: () => Promise.reject(new Error("")), undo() {}, failed: "The star was not saved. Try again." });
  assert.deepEqual(shown(), [["error", "The star was not saved. Try again."]]);
});

test("a failed save undoes only itself", async () => {
  clear();
  const set = new Set();
  const a = later();
  const b = later();
  const first = saveNow({ apply: () => set.add("a"), send: () => a.p, undo: () => set.delete("a") });
  const second = saveNow({ apply: () => set.add("b"), send: () => b.p, undo: () => set.delete("b") });
  assert.deepEqual([...set], ["a", "b"]);
  a.fail(new Error("no"));
  b.done();
  assert.deepEqual(await Promise.all([first, second]), [false, true]);
  assert.deepEqual([...set], ["b"]);
});

test("the quiet reload waits until no save is still on its way, and is skipped after a refusal", async () => {
  clear();
  let reloads = 0;
  const a = later();
  const b = later();
  const first = saveNow({ apply() {}, send: () => a.p, undo() {}, refresh: () => { reloads++; } });
  const second = saveNow({ apply() {}, send: () => b.p, undo() {}, refresh: () => { reloads++; } });
  a.done();
  await first;
  assert.equal(reloads, 0);
  b.done();
  await second;
  assert.equal(reloads, 1);
  await saveNow({ apply() {}, send: () => Promise.reject(new Error("no")), undo() {}, refresh: () => { reloads++; } });
  assert.equal(reloads, 1);
});

test("an answer that crossed a save is asked for again, so old data never paints over a newer change", async () => {
  clear();
  // The server says "off" until the save lands
  let stored = "off";
  let asks = 0;
  const firstAnswer = later();
  const reading = freshAnswer(() => { asks++; return asks === 1 ? firstAnswer.p : Promise.resolve(stored); });
  const server = later();
  const saving = saveNow({ apply() {}, send: () => server.p.then(() => { stored = "on"; }), undo() {} });
  // The old answer arrives while the save is still on its way
  firstAnswer.done("off");
  server.done();
  await saving;
  assert.equal(await reading, "on");
  assert.ok(asks >= 2);
});

test("a reload with no save around it is asked once", async () => {
  let asks = 0;
  assert.equal(await freshAnswer(async () => { asks++; return 7; }), 7);
  assert.equal(asks, 1);
});

test("the same message twice shows once, and at most three show", () => {
  clear();
  saveNow({ apply() {}, send: () => Promise.resolve(), undo() {} });
  return (async () => {
    const { toast } = await import("../src/lib/save.ts");
    toast("One"); toast("One"); toast("Two"); toast("Three"); toast("Four");
    assert.deepEqual(shown().map((x) => x[1]), ["Two", "Three", "Four"]);
    clear();
  })();
});

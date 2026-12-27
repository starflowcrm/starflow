// Double taps, answers out of order, typed amounts, refused saves (stage 17, D3 to D7).
// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { oneAtATime, newestOnly, amountToShow, saveThenClose, saveInSteps, requestKey } from "../src/lib/guard.ts";

const later = () => {
  let done;
  const promise = new Promise((resolve) => { done = resolve; });
  return { promise, done };
};

test("D4: a second tap while the first is on its way does nothing", async () => {
  const run = oneAtATime();
  const wait = later();
  let sent = 0;
  const job = async () => { sent++; await wait.promise; return "ok"; };
  const first = run(job);
  const second = run(job);
  wait.done();
  assert.equal(await first, "ok");
  assert.equal(await second, undefined);
  assert.equal(sent, 1, "the request went out once");
  // Once it is back, the button works again
  assert.equal(await run(async () => "again"), "again");
});

test("D4: the button works again after a failed request", async () => {
  const run = oneAtATime();
  await assert.rejects(run(async () => { throw new Error("refused"); }));
  assert.equal(await run(async () => "ok"), "ok");
});

test("D4: every press gets its own key, and it looks like one", () => {
  const a = requestKey();
  const b = requestKey();
  assert.match(a, /^[A-Za-z0-9-]{16,64}$/);
  assert.notEqual(a, b);
});

test("D7: an answer that arrives late does not replace a newer one", async () => {
  const turn = newestOnly();
  let shown = "";
  const slow = later();
  const fast = later();
  const load = async (answer) => {
    const mine = turn();
    const data = await answer;
    if (!mine()) return;
    shown = data;
  };
  const first = load(slow.promise);   // asked first, answers last
  const second = load(fast.promise);
  fast.done("this month");
  await second;
  slow.done("last month");
  await first;
  assert.equal(shown, "this month");
});

test("D3: an amount the chatter set is never replaced by a look that loads later", () => {
  // Nothing typed yet: the look's own amount, or the preset, fills the box
  assert.equal(amountToShow(false, "100", 250), "250");
  assert.equal(amountToShow(false, "100", 0), "100");
  assert.equal(amountToShow(false, "100", null), "100");
  // Typed: it stays, whatever arrives
  assert.equal(amountToShow(true, "40", 250), "40");
  assert.equal(amountToShow(true, "40", null), "40");
  assert.equal(amountToShow(true, "", 500), "", "even a box the chatter emptied is left alone");
});

test("D5: a refused save keeps the editor open and says so", async () => {
  let open = true;
  let said = "";
  const ok = await saveThenClose(async () => { throw new Error("Telegram refused"); }, () => { open = false; }, (err) => { said = err.message; });
  assert.equal(ok, false);
  assert.equal(open, true, "the editor with the text stays");
  assert.equal(said, "Telegram refused");
});

test("D5: a save that went through closes the editor", async () => {
  let open = true;
  const ok = await saveThenClose(async () => {}, () => { open = false; }, () => { throw new Error("must not be called"); });
  assert.equal(ok, true);
  assert.equal(open, false);
});

test("D6: a failed picture does not make a second copy on the next Save", async () => {
  let draftId = null;
  let created = 0;
  let updated = 0;
  let pictureWorks = false;
  const press = () => saveInSteps(
    async () => {
      if (draftId) { updated++; return { id: draftId }; }
      created++;
      return { id: 7 };
    },
    (row) => { draftId = row.id; },
    async () => { if (!pictureWorks) throw new Error("upload failed"); },
  );
  const first = await press();
  assert.equal(first.row.id, 7);
  assert.equal(first.extraError?.message, "upload failed", "the picture problem is reported, the save is not undone");
  pictureWorks = true;
  const second = await press();
  assert.equal(second.extraError, undefined);
  assert.equal(created, 1, "made once");
  assert.equal(updated, 1, "the second Save changes the same one");
});

test("D5: a failed refund is passed on and says what failed", async () => {
  const { orSay } = await import("../src/lib/guard.ts");
  await assert.rejects(orSay(Promise.reject(new Error("The bot has too few Stars")), "The refund failed."), { message: "The refund failed. The bot has too few Stars" });
  await assert.rejects(orSay(Promise.reject("odd"), "The refund failed."), { message: "The refund failed." });
  await orSay(Promise.resolve("ok"), "The refund failed.");
});

test("D8: once the top-up shows, the page is told once, so the warning and history reload", async () => {
  const { askUntil } = await import("../src/lib/guard.ts");
  const balances = [5, 5, 30, 30];
  let asked = 0;
  const seen = [];
  let told = 0;
  const paid = await askUntil(async () => ({ credit_balance: balances[asked++] }), (s) => s.credit_balance > 5,
    { tries: 10, waitMs: 1, each: (s) => seen.push(s.credit_balance), done: () => { told++; } });
  assert.equal(paid, true);
  assert.deepEqual(seen, [5, 5, 30], "every answer on the way is shown, and it stops asking once paid");
  assert.equal(told, 1, "the credit history is asked to reload exactly once");
});

test("D8: a payment that never shows tells nobody and gives up", async () => {
  const { askUntil } = await import("../src/lib/guard.ts");
  let told = 0;
  let asked = 0;
  const paid = await askUntil(async () => { asked++; if (asked === 2) throw new Error("network"); return { credit_balance: 5 }; }, (s) => s.credit_balance > 5,
    { tries: 4, waitMs: 1, done: () => { told++; } });
  assert.equal(paid, false);
  assert.equal(asked, 4, "a failed try does not stop the waiting");
  assert.equal(told, 0);
});

test("D8: leaving the page stops the asking", async () => {
  const { askUntil } = await import("../src/lib/guard.ts");
  let asked = 0;
  let here = true;
  const paid = await askUntil(async () => { asked++; here = false; return { credit_balance: 99 }; }, () => true,
    { tries: 5, waitMs: 1, alive: () => here, done: () => { throw new Error("must not be told after leaving"); } });
  assert.equal(paid, false);
  assert.equal(asked, 1);
});

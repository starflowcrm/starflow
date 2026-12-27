// The pages kept for a quick second visit (src/lib/cache.ts) must never cross
// from one sign-in to another. Run with: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { emptyCache, forgetAfterSave, isMoney, keepAnswer, peekAnswer, startAnswer } from "../src/lib/cache.ts";

// Who is signed in, the way lib/api.ts names them: role, user, agency
const A = "agency:1:1";
const B = "agency:2:2";
const A_CHATTER = "chatter:1:1";
const keep = (who, path, data) => keepAnswer(who, startAnswer(who, path), path, data);

test("the same sign-in gets back what it saw last time", () => {
  emptyCache();
  assert.equal(peekAnswer(A, "/accounts/"), undefined);
  keep(A, "/accounts/", ["A's account"]);
  assert.deepEqual(peekAnswer(A, "/accounts/"), ["A's account"]);
});

test("another user or agency never reads the previous one's pages", () => {
  emptyCache();
  keep(A, "/accounts/", ["A's account"]);
  keep(A, "/billing/status", { credit_balance: 50 });
  assert.equal(peekAnswer(B, "/accounts/"), undefined);
  assert.equal(peekAnswer(B, "/billing/status"), undefined);
  // The switch emptied the store, so nothing of A's is left to come back either
  assert.equal(peekAnswer(A, "/accounts/"), undefined);
});

test("a chatter with the same numbers as an owner is somebody else", () => {
  emptyCache();
  keep(A, "/chatters/", ["owner only"]);
  assert.equal(peekAnswer(A_CHATTER, "/chatters/"), undefined);
});

test("signed out reads nothing and keeps nothing", () => {
  emptyCache();
  keep(A, "/accounts/", ["A's account"]);
  assert.equal(peekAnswer(null, "/accounts/"), undefined);
  keep(null, "/accounts/", ["nobody's"]);
  assert.equal(peekAnswer(null, "/accounts/"), undefined);
  assert.equal(peekAnswer(A, "/accounts/"), undefined);
});

test("sign-out empties it", () => {
  emptyCache();
  keep(A, "/accounts/", ["A's account"]);
  emptyCache();
  assert.equal(peekAnswer(A, "/accounts/"), undefined);
});

test("an answer that arrives after the sign-in changed is thrown away", () => {
  emptyCache();
  const asked = startAnswer(A, "/accounts/");
  emptyCache();                                   // A signs out
  assert.equal(peekAnswer(B, "/accounts/"), undefined); // B signs in
  keepAnswer(A, asked, "/accounts/", ["A's account"]);  // A's answer comes back late
  assert.equal(peekAnswer(B, "/accounts/"), undefined);

  // Also when the same person signs straight back in
  emptyCache();
  const again = startAnswer(A, "/accounts/");
  emptyCache();
  keepAnswer(A, again, "/accounts/", ["old"]);
  assert.equal(peekAnswer(A, "/accounts/"), undefined);
});

test("money numbers go after any save, and one asked for before the save is not kept", () => {
  emptyCache();
  keep(A, "/billing/status", { credit_balance: 50 });
  keep(A, "/pay/summary?start=1&end=2", { total: 9 });
  keep(A, "/scripts/library", { scripts: [] });
  const asked = startAnswer(A, "/billing/status");
  forgetAfterSave("/messages/send");
  assert.equal(peekAnswer(A, "/billing/status"), undefined);
  assert.equal(peekAnswer(A, "/pay/summary?start=1&end=2"), undefined);
  assert.deepEqual(peekAnswer(A, "/scripts/library"), { scripts: [] });
  keepAnswer(A, asked, "/billing/status", { credit_balance: 50 });
  assert.equal(peekAnswer(A, "/billing/status"), undefined);
});

test("a save drops the kept pages of the same part of the app, and a late answer from before it", () => {
  emptyCache();
  keep(A, "/chatters/", ["before"]);
  keep(A, "/accounts/", ["untouched"]);
  const asked = startAnswer(A, "/chatters/");
  forgetAfterSave("/chatters/5");
  assert.equal(peekAnswer(A, "/chatters/"), undefined);
  assert.deepEqual(peekAnswer(A, "/accounts/"), ["untouched"]);
  keepAnswer(A, asked, "/chatters/", ["before"]);
  assert.equal(peekAnswer(A, "/chatters/"), undefined);
  keep(A, "/chatters/", ["after"]);
  assert.deepEqual(peekAnswer(A, "/chatters/"), ["after"]);
});

test("Star balances, sales, pay and earnings all follow the money rule", () => {
  emptyCache();
  const money = ["/channels/balances", "/channels/bots", "/channels/7", "/channels", "/sell", "/analytics/v2/overview?days=30",
    "/analytics/v2/meta", "/teams", "/pay/me?start=1&end=2", "/billing/status"];
  for (const path of money) {
    assert.equal(isMoney(path), true, path);
    keep(A, path, { stars: 1 });
    assert.deepEqual(peekAnswer(A, path), { stars: 1 }, path);
  }
  // Any save anywhere, here a chatter being turned off
  forgetAfterSave("/chatters/3");
  for (const path of money) assert.equal(peekAnswer(A, path), undefined, path);
  for (const path of ["/accounts/", "/chatters/", "/scripts/library", "/settings/profile", "/channelsx", "/selling"]) assert.equal(isMoney(path), false, path);
});

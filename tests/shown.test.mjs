// The small ones from the review (stage 17, D10): a list that could not load is not "not found",
// and the dollar estimate on Channels uses the server's rate.
// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { faceOf, starRate, aboutUsd } from "../src/lib/shown.ts";

const source = (file) => readFileSync(new URL(`../src/app/${file}`, import.meta.url), "utf8");

test("a list that could not load is not the same as a thing that is not there", () => {
  assert.equal(faceOf({ found: false, loading: true, error: "" }), "loading");
  assert.equal(faceOf({ found: false, loading: false, error: "Could not load this account" }), "error");
  assert.equal(faceOf({ found: false, loading: false, error: "" }), "missing");
});

test("a saved copy stays on screen while the list loads again, and when that fails", () => {
  assert.equal(faceOf({ found: true, loading: true, error: "" }), "ready");
  assert.equal(faceOf({ found: true, loading: false, error: "Could not load this account" }), "ready");
});

test("the dollar estimate uses the rate the server sent", () => {
  assert.equal(starRate(0.02), 0.02);
  assert.equal(aboutUsd(100, starRate(0.02)), "about $2.00");
});

test("without a usable rate from the server the last known one stays", () => {
  for (const bad of [undefined, null, 0, -1, NaN, "0.02"]) assert.equal(starRate(bad), 0.013);
  assert.equal(starRate(undefined, 0.02), 0.02);
  assert.equal(aboutUsd(100, 0.013), "about $1.30");
  assert.equal(aboutUsd(null, 0.013), "");
});

test("the account page does not call its working Analytics link 'Coming soon'", () => {
  assert.ok(!source("accounts/[id]/page.tsx").includes("Coming soon"));
});

test("the account page and the Channels page use these rules, and Channels has no rate of its own", () => {
  assert.ok(source("accounts/[id]/page.tsx").includes("faceOf("));
  assert.ok(source("channels/page.tsx").includes("starRate("));
  assert.ok(!/USD_PER_STAR\s*=/.test(source("channels/page.tsx")));
});

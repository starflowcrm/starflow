// The small ones from the review (stage 17, D10): a list that could not load is not "not found",
// and the dollar estimate on Channels uses the server's rate.
// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { faceOf, starRate, aboutUsd, starsSubtotal, landingFor, homeChange, folderChoices } from "../src/lib/shown.ts";
import { isMoney } from "../src/lib/cache.ts";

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

// Stage 20: "Where your Stars are" is three headed groups, each with its own subtotal
test("a group's subtotal adds only the balances that could be read, and says how many could not", () => {
  assert.deepEqual(starsSubtotal([{ balance: 120 }, { balance: 30 }, { balance: 0 }]), { stars: 150, unread: 0 });
  assert.deepEqual(starsSubtotal([{ balance: 120 }, { error: "Telegram did not answer" }, { balance: null }]), { stars: 120, unread: 2 });
  assert.deepEqual(starsSubtotal([]), { stars: 0, unread: 0 });
});

test("Where your Stars are lists Accounts, then Bots, then Channels", () => {
  const page = source("channels/page.tsx");
  const at = (title) => page.indexOf(`<BalanceGroup title="${title}"`);
  assert.ok(at("Accounts") > 0 && at("Accounts") < at("Bots") && at("Bots") < at("Channels"));
});

test("the owner lands on Home, a chatter on the inbox", () => {
  assert.equal(landingFor("agency"), "/home");
  assert.equal(landingFor("chatter"), "/inbox");
  assert.equal(landingFor(undefined), "/inbox");
  // The Home page itself sends a chatter away before it asks the server for anything
  const page = readFileSync(new URL("../src/app/home/page.tsx", import.meta.url), "utf8");
  assert.ok(page.indexOf('auth.role !== "agency"') < page.indexOf("homeApi.get()"));
});

test("Home words a change as Analytics does and Home is money for the cache", () => {
  assert.deepEqual(homeChange(150, 100), { up: true, text: "50% vs before" });
  assert.deepEqual(homeChange(50, 100), { up: false, text: "50% vs before" });
  assert.equal(homeChange(10, 0), null);
  assert.equal(isMoney("/home"), true);
  assert.equal(isMoney("/homework"), false);
});

test("the menu starts with Home and Inbox for the owner, and a chatter has no Home", () => {
  const shell = readFileSync(new URL("../src/components/shell/AppShell.tsx", import.meta.url), "utf8");
  assert.ok(shell.includes("all: [home, inbox, accounts, bots, channels, vault, scripts, chatters, analytics, billing, settings, help]"));
  assert.ok(shell.includes("tabs: [home, inbox, accounts, vault]"));
  assert.ok(shell.includes("all: [inbox, vault, scripts, pay, analytics, help, settings]"));
});

test("the inbox account picker: unread first, then accounts that are down, then by name; the search narrows it", async () => {
  const { pickerList, PICKER_FROM } = await import("../src/lib/shown.ts");
  const acc = (id, display_name, username, session_status = "connected") => ({ id, phone: `+1555000${id}`, display_name, username, session_status });
  const accounts = [acc(1, "Zara", "zara"), acc(2, "Aria", "aria"), acc(3, "Mika", "mika", "logged_out"), acc(4, "Bella", "bella")];
  const unread = (id) => ({ 1: 4, 4: 1 })[id] ?? 0;
  assert.deepEqual(pickerList(accounts, unread, "").map((a) => a.display_name), ["Zara", "Bella", "Mika", "Aria"]);
  assert.deepEqual(pickerList(accounts, unread, " @ARI ").map((a) => a.id), [2]);
  assert.deepEqual(pickerList(accounts, unread, "0003").map((a) => a.id), [3]);
  assert.deepEqual(pickerList(accounts, unread, "nobody"), []);
  // 2 to 5 accounts keep the row of avatars
  assert.equal(PICKER_FROM, 6);
  const src = readFileSync(new URL("../src/components/ConversationList.tsx", import.meta.url), "utf8");
  assert.match(src, /accounts\.length >= PICKER_FROM/);
  const page = readFileSync(new URL("../src/app/inbox/page.tsx", import.meta.url), "utf8");
  // The counts for every account come from the one call, and only when the picker is shown
  assert.match(page, /if \(!auth \|\| !manyAccounts\) return;/);
  assert.match(page, /inboxApi\.unreadByAccount\(\)/);
});

test("the folder box offers the folders that match and lets a new name be made", () => {
  const folders = ["Upsell", "Greetings", "", "Greetings", " Goodnight "];
  // Opened without typing: every folder once, in order, nothing to create
  assert.deepEqual(folderChoices(folders, ""), { shown: ["Goodnight", "Greetings", "Upsell"], create: false, name: "" });
  // The box still holds the chosen folder: the whole list shows, not only that one
  assert.deepEqual(folderChoices(folders, "Upsell", "Upsell").shown, ["Goodnight", "Greetings", "Upsell"]);
  // Typing narrows, and a name that does not exist can be created
  assert.deepEqual(folderChoices(folders, "gree", ""), { shown: ["Greetings"], create: true, name: "gree" });
  // An existing name in other letter case is not offered as new
  assert.equal(folderChoices(folders, "greetings", "").create, false);
  assert.deepEqual(folderChoices(folders, "  New Year  ", "Upsell"), { shown: [], create: true, name: "New Year" });
});

test("the read ticks never claim delivered and the folder boxes no longer use the browser's own list", () => {
  const thread = readFileSync(new URL("../src/components/MessageThread.tsx", import.meta.url), "utf8");
  assert.match(thread, /read: "Read by the fan", sent: "Sent, not read yet"/);
  assert.doesNotMatch(thread, /deliver/i);
  for (const file of ["../src/app/scripts/page.tsx", "../src/components/SavedRepliesDialog.tsx"]) {
    const text = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.doesNotMatch(text, /<datalist|list="/);
    assert.match(text, /<FolderPicker /);
  }
});

test("the inbox opens on every account when there are several, and remembers the one chosen in this tab", async () => {
  const { startScope, allLineShown } = await import("../src/lib/shown.ts");
  const three = [{ id: 4 }, { id: 7 }, { id: 9 }];
  assert.equal(startScope(three, null), "all");
  assert.equal(startScope(three, "all"), "all");
  assert.equal(startScope(three, "7"), 7);
  // An account that is no longer theirs (another login in the same tab) is not opened
  assert.equal(startScope(three, "12"), "all");
  assert.equal(startScope([{ id: 4 }], null), 4);
  assert.equal(startScope([{ id: 4 }], "all"), 4);
  assert.equal(startScope([], null), null);
  assert.equal(allLineShown(""), true);
  assert.equal(allLineShown(" All "), true);
  assert.equal(allLineShown("eden"), false);
  const page = readFileSync(new URL("../src/app/inbox/page.tsx", import.meta.url), "utf8");
  // In the All view the list and the chips are asked for without an account; a chosen account still narrows them
  assert.match(page, /if \(scopeAccount\) params\.account_id = scopeAccount;/);
  assert.match(page, /inboxApi\.setup\(scopeAccount\)/);
  // A reply leaves from the chat's own account, whatever the list shows
  assert.match(page, /conversationAccountId=\{selectedConv\.telegram_account_id\}/);
  const list = readFileSync(new URL("../src/components/ConversationList.tsx", import.meta.url), "utf8");
  assert.match(list, /via \{accountNames\.get\(conv\.telegram_account_id\)/);
});

// The live link when the server refuses the sign-in (close code 1008).
// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";

// A stand-in for the browser's WebSocket: the test plays the server
class FakeSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static made = [];
  readyState = 0;
  sent = [];
  constructor(url) { this.url = url; FakeSocket.made.push(this); }
  send(text) { this.sent.push(JSON.parse(text)); }
  close() { this.readyState = 3; }
  open() { this.readyState = 1; this.onopen?.(); }
  say(data) { this.onmessage?.({ data: JSON.stringify(data) }); }
  drop(code) { this.readyState = 3; this.onclose?.({ code }); }
}
globalThis.WebSocket = FakeSocket;
globalThis.window = { addEventListener() {}, removeEventListener() {} };
globalThis.document = { addEventListener() {}, removeEventListener() {}, hidden: false };

const { starflowWS, settleRefusal } = await import("../src/lib/ws.ts");

const REFUSED = 1008;
const last = () => FakeSocket.made[FakeSocket.made.length - 1];

function listen() {
  const heard = [];
  const stop = starflowWS.on("*", (data) => heard.push(data));
  return { heard, stop };
}

test("a refused sign-in is said out loud, not left on reconnecting", () => {
  const { heard, stop } = listen();
  starflowWS.connect("old-token");
  const socket = last();
  socket.open();
  assert.deepEqual(socket.sent, [{ type: "auth", token: "old-token" }]);
  const before = FakeSocket.made.length;
  socket.drop(REFUSED);

  const failed = heard.filter((e) => e.type === "auth_failed");
  assert.equal(failed.length, 1, "the page is told the sign-in was refused");
  assert.equal(failed[0].again, false, "the first refusal is not final yet");
  assert.equal(starflowWS.status, "signed_out", "the label must not say reconnecting");
  assert.equal(FakeSocket.made.length, before, "it does not keep knocking with a refused token");
  stop();
  starflowWS.disconnect();
});

test("refused twice in a row is final", () => {
  const { heard, stop } = listen();
  starflowWS.connect("old-token");
  last().open();
  last().drop(REFUSED);
  // The page checked over HTTP, the sign-in looked fine, so it tries the link once more
  starflowWS.connect("old-token");
  last().open();
  last().drop(REFUSED);

  const failed = heard.filter((e) => e.type === "auth_failed");
  assert.deepEqual(failed.map((e) => e.again), [false, true]);
  stop();
  starflowWS.disconnect();
});

test("a sign-in that works in between starts the count again, and the page catches up", () => {
  const { heard, stop } = listen();
  starflowWS.connect("token");
  last().open();
  last().say({ type: "ready" });
  last().drop(REFUSED);
  starflowWS.connect("token");
  last().open();
  last().say({ type: "ready" });
  assert.equal(starflowWS.status, "online");
  assert.equal(heard.filter((e) => e.type === "reconnected").length, 1, "the inbox reloads what it missed");
  last().drop(REFUSED);

  const failed = heard.filter((e) => e.type === "auth_failed");
  assert.deepEqual(failed.map((e) => e.again), [false, false]);
  stop();
  starflowWS.disconnect();
});

test("an ordinary drop still reconnects by itself and is not called a sign-out", () => {
  const { heard, stop } = listen();
  starflowWS.connect("token");
  last().open();
  last().say({ type: "ready" });
  last().drop(1006);
  assert.equal(starflowWS.status, "offline");
  assert.equal(heard.filter((e) => e.type === "auth_failed").length, 0);
  stop();
  starflowWS.disconnect();
});

test("first refusal: one ordinary request, then the link is tried again", async () => {
  const done = [];
  await settleRefusal(false, async () => { done.push("ask"); }, () => done.push("sign in"), () => done.push("reconnect"));
  assert.deepEqual(done, ["ask", "reconnect"]);
});

test("first refusal with a request that fails: no jump to sign in from here", async () => {
  // A 401 on that request already sends the user to sign in (lib/api.ts); a dead network must not
  const done = [];
  await settleRefusal(false, async () => { done.push("ask"); throw new Error("no network"); }, () => done.push("sign in"), () => done.push("reconnect"));
  assert.deepEqual(done, ["ask", "reconnect"]);
});

test("second refusal: straight to sign in", async () => {
  const done = [];
  await settleRefusal(true, async () => { done.push("ask"); }, () => done.push("sign in"), () => done.push("reconnect"));
  assert.deepEqual(done, ["sign in"]);
});

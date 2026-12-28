import assert from "node:assert/strict";
import test from "node:test";
import { once } from "node:events";

const endpoint = "ws://127.0.0.1:8080/ws/monitors";

async function read(socket) {
  const [event] = await once(socket, "message", {
    signal: AbortSignal.timeout(30000),
  });
  return JSON.parse(event.data)[0].samples;
}

test("Redis triggers a fresh snapshot and reconnect restores history", async (t) => {
  const first = new WebSocket(endpoint);
  t.after(() => first.close());
  const before = await read(first);
  const after = await read(first);
  const last = after.at(-1);
  assert.ok(last.time > (before.at(-1)?.time ?? 0));
  first.close();
  const second = new WebSocket(endpoint);
  t.after(() => second.close());
  const restored = await read(second);
  assert.deepEqual(
    restored.find((sample) => sample.time === last.time),
    last,
  );
});

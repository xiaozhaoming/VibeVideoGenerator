import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHermesRuntimeRouter } from "./hermesRuntimeRoutes.js";

async function withServer(env: NodeJS.ProcessEnv, run: (base: string) => Promise<void>) {
  const app = express(); app.use(express.json()); app.use(createHermesRuntimeRouter(env));
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise<void>(resolve => server.once("listening", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Expected TCP listener");
    await run(`http://127.0.0.1:${address.port}`);
  } finally { await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve())); }
}

test("runtime task API fails closed when local IPC paths are absent", async () => {
  await withServer({}, async base => {
    const res = await fetch(base + "/api/runtime/tasks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "creative_plan", input: { prompt: "test" } }) });
    assert.equal(res.status, 503);
    assert.equal((await res.json() as { code: string }).code, "HERMES_IPC_NOT_CONFIGURED");
  });
});

test("runtime task API submits and exposes status via paired file IPC", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "hermes-api-"));
  try {
    const env = { HERMES_IPC_INBOUND_DIR: path.join(root, "in"), HERMES_IPC_OUTBOUND_DIR: path.join(root, "out") } as NodeJS.ProcessEnv;
    await withServer(env, async base => {
      const submitted = await fetch(base + "/api/runtime/tasks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "creative_plan", input: { topic: "time" }, expectedArtifacts: ["CreativeSpec.json"] }) });
      assert.equal(submitted.status, 202);
      const task = await submitted.json() as { taskId: string; statusUrl: string };
      assert.match(task.taskId, /^hermes-ipc-\d{3,}$/);
      const status = await fetch(base + task.statusUrl);
      assert.equal(status.status, 200);
      assert.equal((await status.json() as { state: string }).state, "queued");
      const cancelled = await fetch(base + task.statusUrl, { method: "DELETE" });
      assert.equal((await cancelled.json() as { cancelled: boolean }).cancelled, true);
    });
  } finally { await rm(root, { recursive: true, force: true }); }
});

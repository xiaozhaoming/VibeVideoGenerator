import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { HermesFileIpcBridge } from "./hermesFileIpcBridge.js";
import { HERMES_BRIDGE_CONTRACT_VERSION } from "./hermesRuntimeBridge.js";

test("file IPC submits a paired request and observes response completion", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "hermes-ipc-"));
  const inboundDir = path.join(root, "inbound"), outboundDir = path.join(root, "outbound");
  try {
    const bridge = new HermesFileIpcBridge({ inboundDir, outboundDir });
    const request = { protocolVersion: HERMES_BRIDGE_CONTRACT_VERSION, taskId: "caller", createdAt: new Date(0).toISOString(), kind: "creative_plan" as const, input: { topic: "entropy" }, expectedArtifacts: ["CreativeSpec.json"], correlation: { idempotencyKey: "idem-1" } };
    const submitted = await bridge.submit(request);
    assert.equal(submitted.taskId, "hermes-ipc-001");
    assert.match(await readFile(path.join(inboundDir, "请求-001.md"), "utf8"), /idempotencyKey/);
    assert.equal((await bridge.getStatus(submitted.taskId)).state, "queued");
    await mkdir(outboundDir, { recursive: true });
    await writeFile(path.join(outboundDir, "响应-001.md"), "# response");
    assert.equal((await bridge.getStatus(submitted.taskId)).state, "succeeded");
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("cancel removes pending request and does not claim runtime completion", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "hermes-ipc-cancel-"));
  try {
    const bridge = new HermesFileIpcBridge({ inboundDir: path.join(root, "in"), outboundDir: path.join(root, "out") });
    const request = { protocolVersion: HERMES_BRIDGE_CONTRACT_VERSION, taskId: "caller", createdAt: new Date(0).toISOString(), kind: "creative_plan" as const, input: {}, expectedArtifacts: [], correlation: { idempotencyKey: "cancel" } };
    const { taskId } = await bridge.submit(request);
    assert.equal(await bridge.cancel(taskId), true);
    assert.equal((await bridge.getStatus(taskId)).state, "failed");
  } finally { await rm(root, { recursive: true, force: true }); }
});

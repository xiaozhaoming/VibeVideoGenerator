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
    await writeFile(path.join(outboundDir, "响应-001.md"), JSON.stringify({
      protocolVersion: "1.0.0", taskId: submitted.taskId, sequence: 2,
      timestamp: new Date().toISOString(), state: "succeeded",
      result: { plan: "validated" }, artifactRefs: []
    }));
    const completed = await bridge.getStatus(submitted.taskId);
    assert.equal(completed.state, "succeeded");
    assert.deepEqual(completed.result, { plan: "validated" });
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

test("sequence numbering advances past 999 and ignores unrelated filenames", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "hermes-ipc-seq-"));
  const inboundDir = path.join(root, "inbound"), outboundDir = path.join(root, "outbound");
  try {
    await mkdir(inboundDir, { recursive: true });
    await mkdir(outboundDir, { recursive: true });
    // Highest existing id lives in outbound; junk files must not derail parsing.
    await writeFile(path.join(inboundDir, "请求-009.md"), "x");
    await writeFile(path.join(inboundDir, "notes.md"), "junk");
    await writeFile(path.join(inboundDir, "请求-abc.md"), "junk");
    await writeFile(path.join(outboundDir, "响应-999.md"), "x");

    const bridge = new HermesFileIpcBridge({ inboundDir, outboundDir });
    const request = {
      protocolVersion: HERMES_BRIDGE_CONTRACT_VERSION,
      taskId: "caller",
      createdAt: new Date(0).toISOString(),
      kind: "creative_plan" as const,
      input: {},
      expectedArtifacts: [],
      correlation: { idempotencyKey: "seq-1000" },
    };

    const first = await bridge.submit(request);
    assert.equal(first.taskId, "hermes-ipc-1000");
    const second = await bridge.submit(request);
    assert.equal(second.taskId, "hermes-ipc-1001");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("invalid or mismatched response envelope never reports success", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "hermes-ipc-invalid-"));
  const inboundDir = path.join(root, "in"), outboundDir = path.join(root, "out");
  try {
    const bridge = new HermesFileIpcBridge({ inboundDir, outboundDir });
    const request = { protocolVersion: HERMES_BRIDGE_CONTRACT_VERSION, taskId: "caller", createdAt: new Date().toISOString(), kind: "creative_plan" as const, input: {}, expectedArtifacts: [], correlation: { idempotencyKey: "bad-envelope" } };
    const { taskId } = await bridge.submit(request);
    await mkdir(outboundDir, { recursive: true });
    await writeFile(path.join(outboundDir, "响应-001.md"), JSON.stringify({
      protocolVersion: "1.0.0", taskId: "wrong-task", sequence: 2,
      timestamp: new Date().toISOString(), state: "succeeded"
    }));
    const status = await bridge.getStatus(taskId);
    assert.equal(status.state, "failed");
    assert.equal(status.error?.code, "IPC_RESPONSE_INVALID");
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("every documented envelope field is actually enforced, not just taskId", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "hermes-ipc-fields-"));
  const inboundDir = path.join(root, "in"), outboundDir = path.join(root, "out");
  try {
    const bridge = new HermesFileIpcBridge({ inboundDir, outboundDir });
    const base = {
      protocolVersion: HERMES_BRIDGE_CONTRACT_VERSION,
      taskId: "caller",
      createdAt: new Date().toISOString(),
      kind: "creative_plan" as const,
      input: {},
      expectedArtifacts: [],
      correlation: { idempotencyKey: "fields" },
    };
    const { taskId } = await bridge.submit(base);
    await mkdir(outboundDir, { recursive: true });

    const valid = () => ({
      protocolVersion: "1.0.0",
      taskId,
      sequence: 2,
      timestamp: new Date().toISOString(),
      state: "succeeded",
    });
    const writeAndRead = async (patch: Record<string, unknown>) => {
      await writeFile(
        path.join(outboundDir, "响应-001.md"),
        JSON.stringify({ ...valid(), ...patch })
      );
      return bridge.getStatus(taskId);
    };

    // Sanity: the baseline envelope is accepted.
    assert.equal((await writeAndRead({})).state, "succeeded");

    const cases: Array<[string, Record<string, unknown>]> = [
      ["protocol version drift", { protocolVersion: "2.0.0" }],
      ["unsupported state", { state: "queued" }],
      ["non-integer sequence", { sequence: 1.5 }],
      ["zero sequence", { sequence: 0 }],
      ["unparseable timestamp", { timestamp: "not-a-date" }],
      ["non-string message", { message: 42 }],
      ["artifactRefs not an array", { artifactRefs: {} }],
      ["artifactRefs missing mediaType", { artifactRefs: [{ name: "a.json", location: "/x" }] }],
      ["error missing retryable", { error: { code: "E", message: "m" } }],
    ];

    for (const [label, patch] of cases) {
      const status = await writeAndRead(patch);
      assert.equal(status.state, "failed", `${label} should be rejected`);
      assert.equal(status.error?.code, "IPC_RESPONSE_INVALID", `${label} should raise IPC_RESPONSE_INVALID`);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

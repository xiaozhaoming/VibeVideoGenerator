import test from "node:test";
import assert from "node:assert/strict";
import { HERMES_BRIDGE_CONTRACT_VERSION, UnconfiguredHermesRuntimeBridge } from "./hermesRuntimeBridge.js";

test("runtime bridge protocol is versioned", () => {
  assert.equal(HERMES_BRIDGE_CONTRACT_VERSION, "1.0.0");
});

test("unconfigured bridge fails closed rather than silently invoking a provider", async () => {
  const bridge = new UnconfiguredHermesRuntimeBridge();
  const request = {
    protocolVersion: HERMES_BRIDGE_CONTRACT_VERSION,
    taskId: "task-test",
    createdAt: new Date(0).toISOString(),
    kind: "creative_plan" as const,
    input: {},
    expectedArtifacts: [],
    correlation: { idempotencyKey: "idem-test" },
  };
  await assert.rejects(() => bridge.submit(request), /bridge is not configured/);
  await assert.rejects(() => bridge.getStatus("task-test"), /bridge is not configured/);
  await assert.rejects(() => bridge.cancel("task-test"), /bridge is not configured/);
});

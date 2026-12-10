import test from "node:test";
import assert from "node:assert/strict";
import type { HermesRuntimeBridge, HermesTaskRequest, HermesTaskEvent } from "./hermesRuntimeBridge.js";
import { HermesAgentOrchestrator } from "./hermesAgentOrchestrator.js";
import { HermesAgentGenerateContentClient } from "./hermesAgentClient.js";

class ResultBridge implements HermesRuntimeBridge {
  request?: HermesTaskRequest;
  constructor(private readonly result: unknown) {}
  async submit(request: HermesTaskRequest): Promise<{ taskId: string; state: "queued" }> {
    this.request = request;
    return { taskId: "hermes-ipc-009", state: "queued" };
  }
  async getStatus(): Promise<HermesTaskEvent> {
    return {
      protocolVersion: "1.0.0", taskId: "hermes-ipc-009", sequence: 2,
      timestamp: "2026-12-10T00:00:00.000Z", state: "succeeded", result: this.result,
    };
  }
  async cancel(): Promise<boolean> { return true; }
}

test("legacy-shaped generateContent call is fulfilled by Agent Runtime and schema-checked", async () => {
  const bridge = new ResultBridge({ title: "A case-specific work", count: 3 });
  const orchestrator = new HermesAgentOrchestrator(bridge, undefined, { pollIntervalMs: 1, sleep: async () => {} });
  const client = new HermesAgentGenerateContentClient({
    orchestrator, roleId: "scriptwriter", taskKind: "project_generation",
  });
  assert.equal(client.runtimeManaged, true);
  const response = await client.models.generateContent({
    model: "not-used-for-local-model-selection",
    contents: "Write the case-specific script.",
    config: {
      systemInstruction: "Act as the assigned specialist.",
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT", properties: { title: { type: "STRING" }, count: { type: "INTEGER" } },
        required: ["title", "count"],
      },
    },
  } as never);
  assert.deepEqual(JSON.parse(response.text ?? "{}"), { title: "A case-specific work", count: 3 });
  assert.equal(bridge.request?.kind, "project_generation");
  const orchestration = bridge.request?.input.orchestration as Record<string, unknown> | undefined;
  const assignment = bridge.request?.input.assignment as Record<string, unknown> | undefined;
  const context = assignment?.context as Record<string, unknown> | undefined;
  const responseSchema = context?.responseSchema as { required?: string[] } | undefined;
  assert.equal((orchestration?.agentRole as Record<string, unknown>).id, "scriptwriter");
  assert.match(String(assignment?.objective), /Turn the approved editorial intent/);
  assert.match(String(assignment?.objective), /完成已确认方向对应的内容与项目交付/);
  assert.equal(responseSchema?.required?.[0], "title");
});

test("Agent Runtime structured result must satisfy the endpoint output contract", async () => {
  const bridge = new ResultBridge({ title: 9 });
  const orchestrator = new HermesAgentOrchestrator(bridge, undefined, { pollIntervalMs: 1, sleep: async () => {} });
  const client = new HermesAgentGenerateContentClient({
    orchestrator, roleId: "distribution-editor", taskKind: "publish_pack",
  });
  await assert.rejects(client.models.generateContent({
    model: "unused",
    contents: "Prepare metadata.",
    config: {
      responseMimeType: "application/json",
      responseSchema: { type: "OBJECT", properties: { title: { type: "STRING" } }, required: ["title"] },
    },
  } as never), /应为字符串/);
});

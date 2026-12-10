import test from "node:test";
import assert from "node:assert/strict";
import type { HermesRuntimeBridge, HermesTaskRequest, HermesTaskEvent } from "./hermesRuntimeBridge.js";
import { HermesAgentOrchestrator, HermesAgentTaskError } from "./hermesAgentOrchestrator.js";
import { AgentRoleRegistry } from "./agentRoles.js";

class FakeBridge implements HermesRuntimeBridge {
  request?: HermesTaskRequest;
  events: HermesTaskEvent[];
  cancelled: string[] = [];
  constructor(events: HermesTaskEvent[]) { this.events = [...events]; }
  async submit(request: HermesTaskRequest): Promise<{ taskId: string; state: "queued" }> {
    this.request = request;
    return { taskId: "hermes-ipc-007", state: "queued" };
  }
  async getStatus(taskId: string): Promise<HermesTaskEvent> {
    assert.equal(taskId, "hermes-ipc-007");
    const event = this.events.shift();
    if (!event) throw new Error("No fake task event remains.");
    return event;
  }
  async cancel(taskId: string): Promise<boolean> { this.cancelled.push(taskId); return true; }
}
const event = (state: HermesTaskEvent["state"], extra: Partial<HermesTaskEvent> = {}): HermesTaskEvent => ({
  protocolVersion: "1.0.0", taskId: "hermes-ipc-007", sequence: state === "queued" ? 1 : 2,
  timestamp: "2026-12-10T00:00:00.000Z", state, ...extra,
});
const noWait = async () => {};

test("orchestrator builds an open role-aware task envelope and returns structured result", async () => {
  const bridge = new FakeBridge([
    event("queued"), event("running"), event("succeeded", { result: { thesis: "A case-specific thesis", scenes: [{ id: "s1" }] } }),
  ]);
  const orchestrator = new HermesAgentOrchestrator(bridge, undefined, { pollIntervalMs: 1, sleep: noWait });
  const outcome = await orchestrator.execute({
    kind: "project_generation", roleId: "visual-researcher/custom",
    objective: "Research and propose the appropriate expression for this project.",
    context: { topic: "A specific case", referencePolicy: "Analyse; do not imitate." },
    outputContract: { type: "object" }, projectId: "project-1",
  });
  assert.equal(outcome.taskId, "hermes-ipc-007");
  assert.deepEqual(outcome.result, { thesis: "A case-specific thesis", scenes: [{ id: "s1" }] });
  const orchestration = bridge.request?.input.orchestration as Record<string, unknown> | undefined;
  const assignment = bridge.request?.input.assignment as Record<string, unknown> | undefined;
  assert.equal(orchestration?.mode, "dynamic-specialist-orchestration");
  assert.equal(orchestration?.modelSelection, "hermes-managed");
  assert.equal((orchestration?.agentRole as Record<string, unknown>).id, "visual-researcher/custom");
  assert.deepEqual(
    (orchestration?.agentRole as Record<string, unknown>).handoffArtifacts,
    ["Case-specific result with supporting evidence, uncertainty and capability status."],
  );
  assert.equal((assignment?.objective),
    "Research and propose the appropriate expression for this project.");
  assert.equal(bridge.request?.correlation.projectId, "project-1");
  assert.equal(bridge.request?.kind, "project_generation");
});

test("orchestrator reports runtime failure without retrying as a provider request", async () => {
  const bridge = new FakeBridge([event("failed", {
    error: { code: "AGENT_TOOL_FAILED", message: "Search tool unavailable.", retryable: true },
  })]);
  const orchestrator = new HermesAgentOrchestrator(bridge, undefined, { sleep: noWait });
  await assert.rejects(
    orchestrator.execute({ kind: "creative_plan", roleId: "research-analyst", objective: "Research.", context: {} }),
    (error: unknown) => error instanceof HermesAgentTaskError
      && error.code === "AGENT_TOOL_FAILED"
      && error.retryable === true,
  );
});

test("orchestrator surfaces an Agent awaiting-input state immediately", async () => {
  const bridge = new FakeBridge([event("awaiting_input", { message: "Please clarify the target audience." })]);
  const orchestrator = new HermesAgentOrchestrator(bridge, undefined, { sleep: noWait });
  await assert.rejects(
    orchestrator.execute({ kind: "creative_plan", roleId: "creative-director", objective: "Plan.", context: {} }),
    (error: unknown) => error instanceof HermesAgentTaskError && error.code === "HERMES_TASK_AWAITING_INPUT",
  );
});

test("role registry accepts custom roles without imposing a closed role enum", () => {
  const registry = new AgentRoleRegistry();
  registry.register({
    id: "studio/particle-specialist", version: "1.2.0", name: "Particle Specialist",
    mission: "Solve the particle representation required by this project.",
    responsibilities: ["Analyse the requested phenomenon and propose an appropriate implementation."],
    boundaries: ["Do not impose a default aesthetic."],
    qualityCriteria: ["The result reflects the actual brief."],
    preferredToolFamilies: ["code-generation", "code-execution"], delegation: "allowed",
  });
  assert.equal(registry.get("studio/particle-specialist").version, "1.2.0");
  assert.equal(registry.get("studio/runtime-defined-role").version, "runtime-defined");
});

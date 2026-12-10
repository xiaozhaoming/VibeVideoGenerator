import { randomUUID } from "node:crypto";
import type { AgentRoleManifest } from "./agentRoles.js";
import { DEFAULT_AGENT_ROLE_REGISTRY, AgentRoleRegistry } from "./agentRoles.js";
import type { HermesRuntimeBridge, HermesTaskKind, HermesTaskEvent } from "./hermesRuntimeBridge.js";

export interface AgentTaskSpec {
  kind: HermesTaskKind;
  roleId: string;
  objective: string;
  context: Record<string, unknown>;
  outputContract?: unknown;
  projectId?: string;
  parentTaskId?: string;
  expectedArtifacts?: string[];
  idempotencyKey?: string;
  signal?: AbortSignal;
}
export interface AgentTaskResult<T = unknown> {
  taskId: string;
  result: T;
  event: HermesTaskEvent;
}
export interface HermesAgentOrchestratorOptions {
  timeoutMs?: number;
  pollIntervalMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}
export class HermesAgentTaskError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly taskId?: string,
    readonly state?: HermesTaskEvent["state"],
    readonly retryable = false,
  ) { super(message); this.name = "HermesAgentTaskError"; }
}
function defaultSleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
function describeRole(role: AgentRoleManifest): Record<string, unknown> {
  return {
    id: role.id, version: role.version, name: role.name, mission: role.mission,
    responsibilities: role.responsibilities, boundaries: role.boundaries,
    handoffArtifacts: role.handoffArtifacts ?? ["Case-specific result with supporting evidence, uncertainty and capability status."],
    qualityCriteria: role.qualityCriteria, preferredToolFamilies: role.preferredToolFamilies,
    delegation: role.delegation, ...(role.instructions ? { instructions: role.instructions } : {}),
  };
}

/** The application schedules work; Hermes owns reasoning, model selection, delegation and tool execution. */
export class HermesAgentOrchestrator {
  private readonly timeoutMs: number;
  private readonly pollIntervalMs: number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => number;
  constructor(
    private readonly bridge: HermesRuntimeBridge,
    private readonly roles: AgentRoleRegistry = DEFAULT_AGENT_ROLE_REGISTRY,
    options: HermesAgentOrchestratorOptions = {},
  ) {
    this.timeoutMs = options.timeoutMs ?? 10 * 60 * 1000;
    this.pollIntervalMs = options.pollIntervalMs ?? 1000;
    this.sleep = options.sleep ?? defaultSleep;
    this.now = options.now ?? Date.now;
  }
  getRoleMission(roleId: string): string {
    return this.roles.get(roleId).mission;
  }

  async execute<T = unknown>(spec: AgentTaskSpec): Promise<AgentTaskResult<T>> {
    if (!spec.objective.trim()) throw new Error("Agent task objective cannot be empty.");
    const role = this.roles.get(spec.roleId);
    const idempotencyKey = spec.idempotencyKey?.trim() || randomUUID();
    const submitted = await this.bridge.submit({
      protocolVersion: "1.0.0", taskId: randomUUID(), createdAt: new Date(this.now()).toISOString(),
      kind: spec.kind, expectedArtifacts: spec.expectedArtifacts ?? ["structured-result"],
      correlation: {
        ...(spec.projectId ? { projectId: spec.projectId } : {}),
        ...(spec.parentTaskId ? { parentTaskId: spec.parentTaskId } : {}),
        idempotencyKey,
      },
      input: {
        orchestration: {
          contractVersion: "1.0.0",
          mode: "dynamic-specialist-orchestration",
          modelSelection: "hermes-managed",
          toolSelection: "hermes-managed-with-role-capabilities",
          delegation: "Hermes may create, sequence or parallelise specialist tasks when useful.",
          agentRole: describeRole(role),
        },
        assignment: {
          objective: spec.objective, outputContract: spec.outputContract ?? null,
          context: spec.context, expectedArtifacts: spec.expectedArtifacts ?? ["structured-result"],
        },
      },
    });
    const deadline = this.now() + this.timeoutMs;
    for (;;) {
      if (spec.signal?.aborted) {
        await this.bridge.cancel(submitted.taskId).catch(() => false);
        throw new HermesAgentTaskError("任务已由调用方取消。", "HERMES_TASK_ABORTED", submitted.taskId, "cancelled");
      }
      if (this.now() >= deadline) {
        await this.bridge.cancel(submitted.taskId).catch(() => false);
        throw new HermesAgentTaskError(
          "Hermes Agent 任务等待超时；任务已请求取消，请检查 Gatekeeper 和任务执行状态。",
          "HERMES_TASK_TIMEOUT", submitted.taskId, "running", true,
        );
      }
      let event: HermesTaskEvent;
      try { event = await this.bridge.getStatus(submitted.taskId); }
      catch (error) {
        throw new HermesAgentTaskError(
          error instanceof Error ? error.message : "读取 Hermes Agent 任务状态失败。",
          "HERMES_TASK_STATUS_FAILED", submitted.taskId, undefined, true,
        );
      }
      if (event.state === "succeeded") {
        if (event.result === undefined || event.result === null) {
          throw new HermesAgentTaskError("Hermes Agent 已返回 succeeded，但没有交付 result。",
            "HERMES_TASK_RESULT_MISSING", submitted.taskId, event.state);
        }
        return { taskId: submitted.taskId, result: event.result as T, event };
      }
      if (event.state === "failed") {
        throw new HermesAgentTaskError(event.error?.message || event.message || "Hermes Agent 执行失败。",
          event.error?.code || "HERMES_TASK_FAILED", submitted.taskId, event.state, event.error?.retryable ?? false);
      }
      if (event.state === "cancelled") {
        throw new HermesAgentTaskError(event.message || "Hermes Agent 任务已取消。",
          "HERMES_TASK_CANCELLED", submitted.taskId, event.state);
      }
      if (event.state === "awaiting_input") {
        throw new HermesAgentTaskError(event.message || "Hermes Agent 需要更多输入才能继续。",
          "HERMES_TASK_AWAITING_INPUT", submitted.taskId, event.state);
      }
      await this.sleep(Math.max(1, Math.min(this.pollIntervalMs, deadline - this.now())));
    }
  }
}

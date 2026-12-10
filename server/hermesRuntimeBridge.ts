/**
 * VibeFrame ↔ Hermes Agent Runtime boundary.
 * VibeFrame release: 0.6.0 | Bridge protocol: 1.0.0
 * Contract only: no undocumented Hermes endpoint or CLI is assumed.
 */
/** Pinned to a literal type so request/event payloads cannot drift from the contract. */
export const HERMES_BRIDGE_CONTRACT_VERSION = '1.0.0' as const;

export type HermesTaskState =
  | "queued" | "accepted" | "running" | "awaiting_input"
  | "succeeded" | "failed" | "cancelled";

export type HermesTaskKind =
  | "creative_plan" | "preview_directions" | "project_generation"
  | "scene_patch" | "publish_pack";

export interface HermesTaskRequest {
  protocolVersion: typeof HERMES_BRIDGE_CONTRACT_VERSION;
  taskId: string;
  createdAt: string;
  kind: HermesTaskKind;
  input: Record<string, unknown>;
  expectedArtifacts: string[];
  correlation: { projectId?: string; parentTaskId?: string; idempotencyKey: string };
}

export interface HermesTaskEvent {
  protocolVersion: typeof HERMES_BRIDGE_CONTRACT_VERSION;
  taskId: string;
  sequence: number;
  timestamp: string;
  state: HermesTaskState;
  message?: string;
  result?: unknown;
  artifactRefs?: Array<{ name: string; mediaType: string; location: string; sha256?: string }>;
  error?: { code: string; message: string; retryable: boolean };
}

export interface HermesRuntimeBridge {
  submit(request: HermesTaskRequest): Promise<{ taskId: string; state: "queued" | "accepted" }>;
  getStatus(taskId: string): Promise<HermesTaskEvent>;
  cancel(taskId: string): Promise<boolean>;
}

/**
 * Fail closed until a verified transport adapter is configured. This prevents
 * model-provider HTTP from being mislabeled as Hermes Agent Runtime execution.
 */
export class UnconfiguredHermesRuntimeBridge implements HermesRuntimeBridge {
  async submit(_request: HermesTaskRequest): Promise<{ taskId: string; state: "queued" | "accepted" }> {
    throw new Error("Hermes Agent Runtime bridge is not configured. Bind a verified local IPC adapter; model-provider HTTP is not an Agent Runtime.");
  }
  async getStatus(_taskId: string): Promise<HermesTaskEvent> {
    throw new Error("Hermes Agent Runtime bridge is not configured.");
  }
  async cancel(_taskId: string): Promise<boolean> {
    throw new Error("Hermes Agent Runtime bridge is not configured.");
  }
}

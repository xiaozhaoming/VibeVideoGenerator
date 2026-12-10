import { mkdir, readdir, readFile, open, unlink, type FileHandle } from "node:fs/promises";
import path from "node:path";
import type { HermesRuntimeBridge, HermesTaskEvent, HermesTaskRequest } from "./hermesRuntimeBridge.js";

export interface FileIpcOptions { inboundDir: string; outboundDir: string }

/**
 * File queue adapter for the established Chinese-named IPC folders.
 * A resident, verified gatekeeper must consume inbound requests and write paired responses.
 * No shell/CLI wake command is guessed or executed here.
 */
export class HermesFileIpcBridge implements HermesRuntimeBridge {
  constructor(private readonly options: FileIpcOptions) {
    if (!options.inboundDir || !options.outboundDir) throw new Error("Hermes IPC inboundDir and outboundDir are required.");
  }
  private requestFile(n: number) { return path.join(this.options.inboundDir, `请求-${String(n).padStart(3, "0")}.md`); }
  private responseFile(n: number) { return path.join(this.options.outboundDir, `响应-${String(n).padStart(3, "0")}.md`); }
  private parseTaskId(taskId: string): number {
    const match = /^hermes-ipc-(\d{3,})$/.exec(taskId);
    if (!match) throw new Error("Invalid Hermes IPC taskId.");
    return Number(match[1]);
  }
  async submit(request: HermesTaskRequest): Promise<{ taskId: string; state: "queued" }> {
    await mkdir(this.options.inboundDir, { recursive: true });
    await mkdir(this.options.outboundDir, { recursive: true });
    const names = [...await readdir(this.options.inboundDir), ...await readdir(this.options.outboundDir)];
    const ids = names.map(name => /(?:请求|响应)-(\d+)\.md$/.exec(name)?.[1]).filter(Boolean).map(Number);
    let n = Math.max(0, ...ids) + 1;
    let handle: FileHandle;
    for (;;) {
      try { handle = await open(this.requestFile(n), "wx"); break; }
      catch (err) { if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err; n++; }
    }
    const taskId = `hermes-ipc-${String(n).padStart(3, "0")}`;
    const envelope = [
      "# VibeFrame → Hermes Agent", "",
      "> IPC envelope v1.0.0. Gatekeeper: consume this request and write the paired 响应 file.", "",
      `- taskId: ${taskId}`, `- idempotencyKey: ${request.correlation.idempotencyKey}`,
      `- kind: ${request.kind}`, `- createdAt: ${request.createdAt}`,
      `- protocolVersion: ${request.protocolVersion}`, "", "## Request payload", "",
      "```json", JSON.stringify({ ...request, taskId }, null, 2), "```", ""
    ].join("\n");
    try { await handle.writeFile(envelope, "utf8"); } finally { await handle.close(); }
    return { taskId, state: "queued" };
  }
  private parseResponse(raw: string, taskId: string): HermesTaskEvent {
    let value: Record<string, unknown>;
    try { value = JSON.parse(raw.trim()) as Record<string, unknown>; }
    catch { throw new Error("Hermes response must be a complete JSON envelope."); }
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Hermes response envelope must be an object.");
    const allowed = new Set(["accepted", "running", "awaiting_input", "succeeded", "failed", "cancelled"]);
    if (value.protocolVersion !== "1.0.0") throw new Error("Hermes response protocolVersion mismatch.");
    if (value.taskId !== taskId) throw new Error("Hermes response taskId mismatch.");
    if (typeof value.state !== "string" || !allowed.has(value.state)) throw new Error("Hermes response state is unsupported.");
    if (!Number.isInteger(value.sequence) || Number(value.sequence) < 1) throw new Error("Hermes response sequence must be a positive integer.");
    if (typeof value.timestamp !== "string" || Number.isNaN(Date.parse(value.timestamp))) throw new Error("Hermes response timestamp is invalid.");
    if (value.message !== undefined && typeof value.message !== "string") throw new Error("Hermes response message must be a string.");
    if (value.artifactRefs !== undefined && (!Array.isArray(value.artifactRefs) || value.artifactRefs.some((item) => {
      if (!item || typeof item !== "object") return true;
      const a = item as Record<string, unknown>;
      return typeof a.name !== "string" || typeof a.mediaType !== "string" || typeof a.location !== "string";
    }))) throw new Error("Hermes artifactRefs shape is invalid.");
    if (value.error !== undefined && (!value.error || typeof value.error !== "object" ||
      typeof (value.error as Record<string, unknown>).code !== "string" ||
      typeof (value.error as Record<string, unknown>).message !== "string" ||
      typeof (value.error as Record<string, unknown>).retryable !== "boolean")) throw new Error("Hermes error envelope is invalid.");
    return {
      protocolVersion: "1.0.0", taskId, sequence: Number(value.sequence), timestamp: value.timestamp,
      state: value.state as HermesTaskEvent["state"],
      ...(typeof value.message === "string" ? { message: value.message } : {}),
      ...(Array.isArray(value.artifactRefs) ? { artifactRefs: value.artifactRefs as HermesTaskEvent["artifactRefs"] } : {}),
      ...(value.result !== undefined ? { result: value.result } : {}),
      ...(value.error !== undefined ? { error: value.error as HermesTaskEvent["error"] } : {}),
    };
  }

  async getStatus(taskId: string): Promise<HermesTaskEvent> {
    const n = this.parseTaskId(taskId), timestamp = new Date().toISOString(), responsePath = this.responseFile(n);
    try {
      const raw = await readFile(responsePath, "utf8");
      try { return this.parseResponse(raw, taskId); }
      catch (err) {
        return { protocolVersion: "1.0.0", taskId, sequence: 2, timestamp, state: "failed",
          error: { code: "IPC_RESPONSE_INVALID", message: err instanceof Error ? err.message : "Invalid Hermes response envelope.", retryable: false },
          artifactRefs: [{ name: path.basename(responsePath), mediaType: "application/json", location: responsePath }] };
      }
    } catch (err) { if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err; }
    try {
      await readFile(this.requestFile(n), "utf8");
      return { protocolVersion: "1.0.0", taskId, sequence: 1, timestamp, state: "queued", message: "Waiting for configured Hermes gatekeeper." };
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
      return { protocolVersion: "1.0.0", taskId, sequence: 1, timestamp, state: "failed",
        error: { code: "IPC_REQUEST_NOT_FOUND", message: "Neither pending request nor paired response exists.", retryable: false } };
    }
  }
  async cancel(taskId: string): Promise<boolean> {
    const n = this.parseTaskId(taskId);
    try { await unlink(this.requestFile(n)); return true; }
    catch (err) { if ((err as NodeJS.ErrnoException).code === "ENOENT") return false; throw err; }
  }
}

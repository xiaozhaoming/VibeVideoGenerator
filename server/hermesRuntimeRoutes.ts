import { Router } from "express";
import { randomUUID } from "node:crypto";
import { HermesFileIpcBridge } from "./hermesFileIpcBridge.js";
import type { HermesRuntimeBridge, HermesTaskKind, HermesTaskRequest } from "./hermesRuntimeBridge.js";
import { HERMES_BRIDGE_CONTRACT_VERSION } from "./hermesRuntimeBridge.js";

const allowedKinds = new Set<HermesTaskKind>(["creative_plan","preview_directions","project_generation","scene_patch","publish_pack"]);

export function createHermesRuntimeBridge(env: NodeJS.ProcessEnv = process.env): HermesRuntimeBridge | null {
  const inboundDir = env.HERMES_IPC_INBOUND_DIR;
  const outboundDir = env.HERMES_IPC_OUTBOUND_DIR;
  return inboundDir && outboundDir ? new HermesFileIpcBridge({ inboundDir, outboundDir }) : null;
}

export function createHermesRuntimeRouter(
  env: NodeJS.ProcessEnv = process.env,
  sharedBridge: HermesRuntimeBridge | null = createHermesRuntimeBridge(env),
): Router {
  const router = Router();
  const bridge = sharedBridge;

  router.post("/api/runtime/tasks", async (req, res) => {
    if (!bridge) {
      res.status(503).json({ error: "Hermes file IPC is not configured. Set HERMES_IPC_INBOUND_DIR and HERMES_IPC_OUTBOUND_DIR to the verified local Gatekeeper folders.", code: "HERMES_IPC_NOT_CONFIGURED" });
      return;
    }
    const body = req.body as { kind?: HermesTaskKind; input?: unknown; expectedArtifacts?: unknown; projectId?: string; parentTaskId?: string; idempotencyKey?: string };
    if (!body || !body.kind || !allowedKinds.has(body.kind) || !body.input || typeof body.input !== "object" || Array.isArray(body.input)) {
      res.status(400).json({ error: "kind must be supported and input must be a JSON object." });
      return;
    }
    if (body.expectedArtifacts !== undefined && (!Array.isArray(body.expectedArtifacts) || body.expectedArtifacts.some(x => typeof x !== "string"))) {
      res.status(400).json({ error: "expectedArtifacts must be a string array." });
      return;
    }
    const request: HermesTaskRequest = {
      protocolVersion: HERMES_BRIDGE_CONTRACT_VERSION,
      taskId: randomUUID(),
      createdAt: new Date().toISOString(),
      kind: body.kind,
      input: body.input as Record<string, unknown>,
      expectedArtifacts: (body.expectedArtifacts as string[] | undefined) ?? [],
      correlation: { projectId: body.projectId, parentTaskId: body.parentTaskId, idempotencyKey: body.idempotencyKey?.trim() || randomUUID() },
    };
    try {
      const submitted = await bridge.submit(request);
      res.status(202).json({ ...submitted, statusUrl: `/api/runtime/tasks/${encodeURIComponent(submitted.taskId)}` });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Hermes IPC submission failed", code: "HERMES_IPC_SUBMIT_FAILED" });
    }
  });

  router.get("/api/runtime/tasks/:taskId", async (req, res) => {
    if (!bridge) { res.status(503).json({ error: "Hermes file IPC is not configured.", code: "HERMES_IPC_NOT_CONFIGURED" }); return; }
    try { res.json(await bridge.getStatus(req.params.taskId)); }
    catch (err) { res.status(400).json({ error: err instanceof Error ? err.message : "Invalid task id" }); }
  });

  router.delete("/api/runtime/tasks/:taskId", async (req, res) => {
    if (!bridge) { res.status(503).json({ error: "Hermes file IPC is not configured.", code: "HERMES_IPC_NOT_CONFIGURED" }); return; }
    try {
      const cancelled = await bridge.cancel(req.params.taskId);
      res.json({ taskId: req.params.taskId, cancelled });
    } catch (err) { res.status(400).json({ error: err instanceof Error ? err.message : "Invalid task id" }); }
  });
  return router;
}

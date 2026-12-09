# Hermes Agent Runtime Bridge

**VibeFrame release:** 0.6.0  
**Bridge protocol:** 1.0.0  
**Status:** Task API and strict response-envelope adapter implemented; local Gatekeeper contract and real round-trip require machine-side validation.

## Runtime boundary

VibeFrame backend owns task infrastructure, HTTP endpoints, and file handoff. Hermes Agent owns LLM reasoning, Skill/MCP/tool selection, multi-step planning, and creative decisions. Rendering remains deterministic. An OpenAI-compatible model endpoint is not Hermes Agent Runtime.

## File IPC

`server/hermesFileIpcBridge.ts` implements `inbound/请求-NNN.md` → `outbound/响应-NNN.md`:
- numbered exclusive-create request files;
- Markdown request envelope with correlation fields and embedded JSON payload;
- response JSON is validated against protocol version, exact taskId, state, sequence, timestamp, message, artifactRefs and error shape; mere file presence never implies success;
- best-effort cancellation removes a pending request;
- no guessed shell, CLI, or hidden wake command.

A resident Gatekeeper must consume the request and write the response. Configure absolute paths:
- `HERMES_IPC_INBOUND_DIR`
- `HERMES_IPC_OUTBOUND_DIR`

The response writer should write to a temporary file and atomically rename it to `响应-NNN.md`, so the backend never observes a partially-written response. Confirm this protocol against the actual local watcher before enabling.

## Task API (v0.6.0)

- `POST /api/runtime/tasks` — submit JSON task; returns HTTP 202 and taskId/statusUrl.
- `GET /api/runtime/tasks/:taskId` — report queued state or validated paired response.
- `DELETE /api/runtime/tasks/:taskId` — remove a pending request (best effort).
- Supported kinds: creative_plan, preview_directions, project_generation, scene_patch, publish_pack.
- If IPC directories are not configured, endpoints return 503 `HERMES_IPC_NOT_CONFIGURED`; no silent fallback to model-provider HTTP.
- Invalid task payloads return 400.

## Response envelope

Gatekeeper atomically publishes UTF-8 JSON to the paired response file, e.g.:

```json
{
  "protocolVersion": "1.0.0",
  "taskId": "hermes-ipc-001",
  "sequence": 2,
  "timestamp": "2026-12-10T10:00:00.000Z",
  "state": "succeeded",
  "message": "Creative plan complete",
  "result": { "operationSpecific": "typed payload" },
  "artifactRefs": []
}
```

For failed tasks, use `state: failed` and an `error` object containing `code`, `message`, and boolean `retryable`. Allowed response states: accepted, running, awaiting_input, succeeded, failed, cancelled. Invalid envelopes surface as `IPC_RESPONSE_INVALID`, never success. Result payloads are transported but still require operation-specific validation before being trusted or persisted.

## Explicit limitations / not yet complete

- The five legacy `/api/ai/*` endpoints are still on the compatibility provider path. This task API is separate; it does not claim legacy route migration.
- No persistent task DB, cross-process idempotency registry, retry policy, event stream, or domain-specific result/artifact schema validation.
- A missing request and missing response currently resolves to a failed/not-found event; cancellation is best-effort and cannot stop a task already claimed by Gatekeeper.
- Adapter paths must be reachable by the same local service process. Do not point to guessed directories.
- GitHub-side changes cannot prove local watcher wake semantics or a real Hermes Agent execution.

## Verification

```bash
bun install
bun run lint
bun run test
bun run build
```

Then configure the two IPC directory variables and run a real submit → gatekeeper consume → atomic response publish → status poll round-trip. Keep PR draft until verified.

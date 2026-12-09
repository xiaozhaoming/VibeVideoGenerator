# Hermes Agent Runtime Bridge

**VibeFrame release:** 0.5.0  
**Bridge protocol:** 1.0.0  
**Status:** Task API and file adapter implemented; local Gatekeeper contract and real round-trip require machine-side validation.

## Runtime boundary

VibeFrame backend owns task infrastructure, HTTP endpoints, and file handoff. Hermes Agent owns LLM reasoning, Skill/MCP/tool selection, multi-step planning, and creative decisions. Rendering remains deterministic. An OpenAI-compatible model endpoint is not Hermes Agent Runtime.

## File IPC

`server/hermesFileIpcBridge.ts` implements `inbound/请求-NNN.md` → `outbound/响应-NNN.md`:
- numbered exclusive-create request files;
- Markdown envelope containing correlation fields and JSON payload;
- paired response file is treated as completion evidence;
- best-effort cancellation removes a pending request;
- no guessed shell, CLI, or hidden wake command.

A resident Gatekeeper must consume the request and write the response. Configure absolute paths:
- `HERMES_IPC_INBOUND_DIR`
- `HERMES_IPC_OUTBOUND_DIR`

The response writer should write to a temporary file and atomically rename it to `响应-NNN.md`, so the backend never observes a partially-written response. Confirm this protocol against the actual local watcher before enabling.

## Task API (v0.5.0)

- `POST /api/runtime/tasks` — submit JSON task; returns HTTP 202 and taskId/statusUrl.
- `GET /api/runtime/tasks/:taskId` — report queued or paired-response completion.
- `DELETE /api/runtime/tasks/:taskId` — remove a pending request (best effort).
- Supported kinds: creative_plan, preview_directions, project_generation, scene_patch, publish_pack.
- If IPC directories are not configured, endpoints return 503 `HERMES_IPC_NOT_CONFIGURED`; they do not silently fall back to a model provider.
- Invalid task payloads return 400.

## Explicit limitations / not yet complete

- The five legacy `/api/ai/*` endpoints are still on the compatibility provider path. This task API is a separate Agent-runtime path; it does not falsely claim legacy route migration.
- Task status currently derives from request/response file presence. No persistent task DB, cross-process idempotency registry, retries, event stream, or response-schema validation.
- Response file presence currently acts as completion marker; gatekeeper must atomically publish final response.
- Adapter's filesystem paths must be reachable by the same local service process. Do not point to guessed directories.
- GitHub-side changes cannot prove local watcher wake semantics or a real Hermes Agent execution.

## Verification commands

```bash
bun install
bun run lint
bun run test
bun run build
```

Then configure the two IPC directory variables and run a real submit → gatekeeper consume → atomic response publish → status poll round-trip. Keep the PR draft until this is verified.

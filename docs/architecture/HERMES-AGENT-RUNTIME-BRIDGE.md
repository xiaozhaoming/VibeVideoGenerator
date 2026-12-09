# Hermes Agent Runtime Bridge

**VibeFrame release:** 0.4.0  
**Bridge protocol:** 1.0.0  
**Status:** File-IPC adapter implemented; production gatekeeper round-trip remains to be verified locally.

## Boundary

VibeFrame backend is task infrastructure, not a second creative agent. Hermes Agent owns LLM reasoning, Skill/MCP/tool selection, multi-step planning, and creative decisions. Rendering remains deterministic. An OpenAI-compatible model endpoint is not Hermes Agent Runtime.

## v0.4.0 adapter

`server/hermesFileIpcBridge.ts` implements the file bridge convention `inbound/请求-NNN.md` → `outbound/响应-NNN.md`:
- allocates numbered requests with exclusive-create collision protection;
- writes a Markdown envelope containing task/correlation metadata and structured JSON;
- treats a paired response file as completion evidence;
- supports best-effort cancellation by deleting a still-pending request;
- does not invoke a shell, guess a Hermes CLI, or silently route to a model provider.

A resident gatekeeper must already consume this envelope and write the paired response. The adapter itself does not verify live watcher wake semantics.

## Explicit limitations

- Task state is derived from file presence; no durable DB, cross-process idempotency registry, event stream, or retry orchestration.
- Concurrent allocators may leave harmless numbering gaps.
- Response file is a completion marker; structured CreativeSpec validation and artifact hash verification are not wired.
- The existing five creative routes still use the compatibility provider path. This is not complete Hermes Agent integration.
- GitHub-only work cannot verify a live local round-trip.

## Next

1. Wire adapter behind a runtime selector and task/status endpoints.
2. Confirm actual gatekeeper envelope and wake/lock semantics locally.
3. Validate responses against CreativeSpec / VisualSpec / VibeProject.
4. Migrate five creative endpoints through task kinds.
5. Run lint, tests, build, and a real local IPC round-trip separately.

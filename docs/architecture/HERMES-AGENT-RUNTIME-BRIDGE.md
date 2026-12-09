# Hermes Agent Runtime Bridge

**VibeFrame release:** 0.3.0  
**Bridge protocol:** 1.0.0  
**Status:** Contract introduced; transport adapter and end-to-end wiring pending.

## Boundary

VibeFrame backend is task infrastructure, not a second creative agent. It validates requests, assigns task/correlation IDs, tracks lifecycle, persists artifacts, and dispatches through a configured Hermes runtime bridge. Hermes Agent owns LLM reasoning, Skill/MCP/tool selection, multi-step planning, and creative decisions. Rendering remains deterministic.

An OpenAI-compatible model endpoint is not Hermes Agent Runtime. The existing HermesGeminiCompatClient is a compatibility/model-provider path, not Agent Runtime integration.

## Contract

The TypeScript contract in `server/hermesRuntimeBridge.ts` defines protocolVersion, taskId, idempotency key, task kind, opaque structured input, expected artifacts, event sequence, artifact references, and queued/accepted/running/awaiting_input/succeeded/failed/cancelled states.

Transport must implement submit, status, and cancel. Event streaming can be added compatibly; consumers should ignore unknown optional fields.

## Transport selection

No undocumented Hermes HTTP API or CLI invocation is assumed. The known local inbound/outbound file IPC convention is a candidate, but its active schema, wake semantics, locking, completion marker, and artifact layout must be verified against the running Hermes installation before adapter implementation.

Until configured, UnconfiguredHermesRuntimeBridge fails closed; there is no silent fallback to a model endpoint.

## Next implementation

1. Verify the active Hermes IPC contract and watcher invocation.
2. Implement a transport adapter behind HermesRuntimeBridge.
3. Persist task state and sequence; deduplicate idempotency keys.
4. Add watcher-driven completion or bounded polling, cancellation and retry policy.
5. Validate CreativeSpec / VisualSpec / VibeProject and artifact hashes.
6. Route all five creative endpoints through task kinds in local Agent Runtime mode.
7. Keep hosted Gemini compatibility behind explicit opt-in.
8. Run lint, tests, build, and a real local round-trip; report each separately.

## Failure semantics

- Runtime unavailable: actionable unavailable status, no hidden fallback.
- Unsupported protocol major: reject.
- Duplicate idempotency key: return existing task.
- Invalid artifact/schema: mark validation failure and preserve raw artifact for diagnosis.
- Cancellation is best-effort; do not claim cancelled before acknowledgement.

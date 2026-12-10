# Hermes Agent Runtime — unified creative execution

**VibeFrame release:** 0.22.0  
**Bridge protocol:** 1.0.0  
**Architecture status:** local creative routes now dispatch through the shared Hermes Agent Runtime bridge; actual Gatekeeper consumption still requires target-machine verification.

## Responsibility boundary

- VibeVideoGenerator owns product interaction, project data, task submission/status, typed output contracts, media assets, rendering, compositing, preview, export and deterministic QA.
- Hermes Agent Runtime owns creative reasoning, model selection, information search, source gathering, specialist selection, delegation, tool selection, script/visual/audio planning, code generation and production task reasoning.
- Reasoning models are selected by Hermes for each task. The application does not bind a specialist role to a specific vendor/model endpoint.
- Renderer / Composer adapters execute deterministic media operations. An agent may request an unavailable capability, but the application must report the gap instead of silently substituting another medium.

A model-provider HTTP endpoint is not Hermes Agent Runtime and is not used by local creative routes in this release.

## Agent Role contract

server/agentRoles.ts defines open, extensible specialist roles. A role describes mission, responsibilities, boundaries, preferred tool families, delegation policy and quality criteria. Roles do not define creative answers: no global shot count, scene duration range, visual style, palette, camera move, music genre, instrument list or fixed narrative structure.

Unknown role IDs are accepted as runtime-defined specialist roles. Built-in role examples include Creative Director, Research Analyst, Editorial Strategist, Scriptwriter, Visual Director, Audio Director, Technical Artist, Production Engineer, Independent Critic / QA and Distribution Editor. Hermes can create and coordinate specialist task instances; the application does not require every project to use every role.

## Unified local execution path

All local creative model work uses one configured HermesAgentOrchestrator and one shared file-IPC bridge:

- V2 routes: /api/ai/chat, /api/ai/generate-mocks, /api/ai/generate-project, /api/ai/patch-scene, /api/ai/publish-pack.
- Creative Intelligence routes: /api/creative/v3/brief, /api/creative/v3/directions, /api/creative/v3/direction-preview, /api/creative/v3/storyboard.
- Task inspection API: POST/GET/DELETE /api/runtime/tasks.

Each route selects a role and task category. The task envelope carries the role manifest, case-specific objective and context, output contract/schema, expected artifacts, and Hermes-managed model/tool selection. The Agent Runtime owns further delegation. Runtime-managed calls are never retried through the provider fallback layer, avoiding duplicate creative tasks.

The old HTTP handlers keep their typed output contracts for V2 compatibility, but their local execution is no longer a direct call to HERMES_LLM_BASE_URL. An absent IPC configuration returns an explicit error and never falls back to model HTTP.

## File IPC

server/hermesFileIpcBridge.ts implements inbound/请求-NNN.md → outbound/响应-NNN.md. Configure absolute paths:
- HERMES_IPC_INBOUND_DIR
- HERMES_IPC_OUTBOUND_DIR

Optional controls:
- HERMES_AGENT_TASK_TIMEOUT_MS (default 600000)
- HERMES_AGENT_TASK_POLL_MS (default 1000)

The response writer must atomically publish UTF-8 JSON to the paired response file. The response envelope must include a direct structured result in result. The application validates that result against the operation's output schema before returning it to the workbench.

Runtime task payload fields:
- input.orchestration.agentRole — role manifest and quality boundaries;
- input.orchestration.modelSelection / toolSelection — both delegated to Hermes;
- input.assignment.objective — the task to perform;
- input.assignment.context — case-specific instructions, source material and output schema;
- input.assignment.outputContract — expected structure, not a creative template.

The local Gatekeeper must pass these fields to Hermes rather than reducing the request to plain prompt text.

## Fail-closed behaviour

If IPC directories are not configured, local creative routes do not fall back to the OpenAI-compatible provider endpoint, Gemini or another direct model-provider HTTP transport. Explicit AI_MODE=gemini remains a separate legacy/hosted compatibility mode and is never selected implicitly.

## Verification boundary

Automated tests cover role resolution, dynamic role IDs, task-envelope construction, polling, failure/awaiting-input handling, result validation and API wiring.

Target-machine checks are still required:
1. Confirm the running Gatekeeper reads input.orchestration.agentRole and input.assignment.
2. Confirm Gatekeeper delegates model selection, MCP/tool selection and specialist execution to Hermes.
3. Confirm it atomically writes the paired response with structured result.
4. Run one V2 and one V3 route end-to-end through the actual Gatekeeper.
5. Verify timeout, awaiting-input, failure, cancellation and artifact handling.
6. Verify no local creative route makes direct model-provider requests.

Do not claim a local Hermes Agent round-trip until these checks have actually run.

# Phase A — CreativeProjectSpec V3 contract slice

Release: **0.8.0**  
Branch: `feat/creative-system-v2` (PR #2 remains Draft)

## Landed in this slice

- Introduces the V3 canonical aggregate with independent ResearchPack, ConceptArchitecture, Direction, Storyboard, VisualSpec, AudioSpec, Timeline, ProductionPlan, and QualityReport contracts.
- Adds a boundary validator that checks schema version, essential required fields, positive durations, non-empty shots, and independent open visual/audio grammar identifiers.
- Adds an import-only `migrateVibeProjectToV3` anti-corruption adapter. It retains legacy identifiers and source facts as explicitly unverified, carries scene order/durations into shots and timeline clips, and marks renderer/composer resolution as required.
- Existing VibeProject remains untouched and continues to serve current UI/API paths. No V3 endpoint or editor cutover is implied.
- Adds migration/validator regression tests and includes `src/domain/*.test.ts` in the test command.

## Important non-claims

This is a contract and migration boundary milestone—not the Creative Intelligence pipeline, renderer/composer execution, Hermes Agent routing, or frontend migration. The migration deliberately returns `productionPlan.status = needs-resolution`; legacy projects are not automatically declared render-ready.

## Validation

GitHub source write/readback and commit ancestry are the remote integrity checks. This execution does not have a checked-out dependency environment, so `bun run lint`, `bun run test`, and `bun run build` have not been run. Hermes should execute all three on the new head and report exact output before this slice is treated as locally verified.


## Phase B — Creative Intelligence API slice (0.9.0)

The following V3 endpoints now run behind the existing `getAiClient()` gateway (Hermes remains the default local provider):

- `POST /api/creative/v3/brief`: accepts a topic brief and returns a ResearchPack plus ConceptArchitecture. AI-generated claims remain marked unverified until independently checked.
- `POST /api/creative/v3/directions`: returns three distinct editorial directions. Each has an independent VisualSpec and AudioSpec; open Grammar IDs replace fixed style enums.
- `POST /api/creative/v3/storyboard`: accepts the approved direction, creates a content-derived shot sequence, normalizes shot durations to the target runtime, and assembles the V3 project and separate media tracks server-side.

The V3 project is returned as a structured project aggregate. This slice does not yet persist it to a durable server-side project store and does not claim renderer or audio composer execution. ProductionPlan remains `needs-resolution` until real adapters are registered and executed. Legacy `/api/ai/*` endpoints remain intact for compatibility.

Remote GitHub write/readback is the only verification completed in this execution. Run `bun run lint && bun run test && bun run build` locally before treating 0.9.0 as runtime-verified.

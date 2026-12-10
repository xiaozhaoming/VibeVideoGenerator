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

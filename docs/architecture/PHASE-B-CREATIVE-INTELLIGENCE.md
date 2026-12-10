# Phase B — Creative Intelligence Pipeline

Release: **0.9.0**

## API sequence

1. `POST /api/creative/v3/brief` — Brief → ResearchPack + ConceptArchitecture.
2. `POST /api/creative/v3/directions` — ConceptArchitecture → three genuinely distinct direction proposals, each with independent VisualSpec + AudioSpec.
3. `POST /api/creative/v3/storyboard` — selected proposal → content-derived Storyboard → server-assembled CreativeProjectSpecV3.

All LLM calls are injected from the existing `getAiClient()` factory. No V3 route creates its own provider or bypasses Hermes default mode.

## Semantics

- IDs for visual/audio grammars are open strings; no five-theme/four-audio-preset output enum is used.
- A direction is different when its editorial thesis, audience outcome and narrative method differ, not merely its palette.
- Visual and audio specifications are separate outputs; neither selects the other's grammar.
- AI-generated research is forcibly marked `unverified` pending independent source verification.
- Scene count is content-derived. Durations are normalized proportionally to the requested total runtime.
- Project assembly happens on the server; the browser does not construct the CreativeSpec.
- Timeline includes distinct video/music tracks plus voiceover/foley/captions tracks where cues exist.
- No adapter is falsely declared executable. The project returns `needs-resolution` with explicit visual/audio execution blockers.

## Still outstanding

- UI is not yet switched to these V3 endpoints; old `/api/ai/*` workflow remains as a compatibility path.
- No durable project repository/persistence store exists for V3 aggregates yet.
- No concrete V3 renderer/composer adapter has been integrated. Preview/export still use legacy code paths.
- Research source URLs are not fetched or independently checked in this pipeline.

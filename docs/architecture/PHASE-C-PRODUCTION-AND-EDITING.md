# Phase C / D — Executable adapters and V3 project editing

Release: **0.12.0**

## Executable adapters

- `renderer.editorial-canvas-2d`: typography-led editorial composition with text wrapping, a restrained palette, animated reveal and a progress treatment.
- `renderer.knowledge-diagram-2d`: Canvas node-and-relation diagrams that use the project concept map.
- `composer.procedural-web-audio`: OfflineAudioContext composer for harmonic beds, simple timbral envelopes, pulse, stereo positioning and modest synthesized tonal foley.

The registry only registers these executable implementations. The planner resolves each storyboard shot and the audio spec independently, pins adapter IDs/versions in the RenderPlan/ComposerPlan, and returns explicit gaps for unimplemented capabilities. Voiceover generation is explicitly unsupported by the current composer, and it blocks composition rather than silently dropping the voice track.

## V3 preview

- Preview reads the adapter IDs and versions already pinned in the project RenderPlan.
- A missing plan, missing binding or version mismatch displays a blocked preview message.
- The V3 workbench now renders the current selected shot and can scrub/play through the storyboard.
- The independent audio audition invokes the pinned composer in the browser and plays the generated buffer.

## V3 editing

- Added operations for update, add, duplicate, delete and reorder shots.
- Shot edits rebuild the video track, captions, voiceover/foley cue tracks, total duration and scene order.
- Audio arrangement/emotion curve times are scaled with project duration edits.
- Every edit re-runs adapter resolution and updates ProductionPlan; unsupported requirements remain blocked.
- The browser only sends user intent and edits existing V3 domain data; it does not manufacture a new CreativeSpec.

## Still not complete

- The audio composer currently renders procedural instruments and simple synthesized foley, not source samples, TTS or voiceover files.
- The V3 timeline editor is a structured shot inspector with reorder buttons; a full multi-track drag/drop timeline UI is not yet migrated from the legacy timeline.
- A V3 MP4/WebM export must be added, using this exact RenderPlan/ComposerPlan. Legacy exporter remains VibeProject-specific until then.

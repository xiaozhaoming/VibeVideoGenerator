# Phase D — V3 video delivery path

Release: **0.13.0**

## Export contract

- V3 export is a separate path; it never accepts or converts to the legacy `VibeProject` type.
- Export requires `ProductionPlan.status = ready`, a pinned RenderPlan and ComposerPlan, and no unresolved capability gaps.
- Renderer adapter IDs and versions are checked before encoding.
- The audio composer creates an OfflineAudioContext buffer from the AudioSpec and V3 timeline.
- Each video frame is produced by the same `renderCreativeProjectFrame` function used by the V3 preview, which follows the adapter bindings pinned in RenderPlan.
- WebCodecs + MP4 muxing is preferred when AVC and AAC are supported. Otherwise, MediaRecorder exports an audio+video WebM.
- Progress reports cover preparation, music composition, frame encoding and muxing.

## Integrity boundary

This is a browser-local export path. It is not a server render farm and it is not the old canvas exporter. Missing renderer/composer capabilities remain a hard block. The current procedural composer only exports its own generated instrumental/synthesized-fx buffer; projects that require TTS, external voice files, sampled libraries or unimplemented effects do not receive a false export-ready status.


## Phase F — Local project repository and legacy import (0.14.0)

- Added `CreativeV3ProjectRepository` using atomic temp-file write + rename, with get/list/delete methods and V3 contract validation.
- Default storage directory is `.data/creative-projects-v3/`; override it using `CREATIVE_V3_PROJECT_DIR`. This directory is Git-ignored.
- Added API routes to list, fetch, save and delete V3 projects.
- The storyboard endpoint attempts to persist the generated aggregate before returning; its response includes an explicit persistence result.
- The workbench debounces writes to the local project repository and still writes a browser localStorage backup.
- On first load, if there is no browser backup, the workbench restores the most recently updated V3 project from the local repository.
- The import control auto-detects V1/V2 `VibeProject` JSON and V3 projects. Legacy import runs through the migration adapter and marks all renderer/composer execution gaps for review.
- Project history can be reopened from the V3 header.

The file repository is intended for the local Node server. It is not a multi-user cloud database; concurrent editing from several separate browsers is outside this milestone.

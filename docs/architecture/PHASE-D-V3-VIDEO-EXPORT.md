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

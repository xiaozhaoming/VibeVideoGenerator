# Phase I — Editable independent audio and multi-track timeline (0.17.0)

- Expanded the timeline view from track counts to positioned clip lanes. Clip position and duration are shown on a shared project-time axis; selecting a video clip seeks preview to its start.
- Added an AudioSpec Inspector for BPM, harmonic language, texture, narrative purpose, voice strategy, and individual arrangement sections.
- Arrangement sections can be added, edited and deleted; the Music Track is rebuilt from the same sections on every edit.
- Voice strategy is explicit. Selecting `none` removes generated voiceover cues from the shots while retaining their on-screen text/caption content. Selecting an unsupported voice strategy requires `voiceover-generation` and blocks audio delivery rather than pretending instrumental audio contains speech.
- Added per-shot VisualIntent editing for open Grammar IDs, required capabilities, preferred renderer IDs and preview fidelity. Renderer capability resolution reruns after each edit.
- New audio-domain operations preserve independent AudioSpec and recompute ComposerPlan/Timeline; BPM is constrained to the supported 45–180 range.

The timeline remains a deterministic multi-track editor with structured clip controls; freeform drag/trim gestures and external asset waveforms are still separate follow-up work. The code does not claim sampled foley or voiceover generation is implemented.

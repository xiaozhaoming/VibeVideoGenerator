# Phase H — Full V3 contract validation (0.16.0)

Expanded runtime validation for the complete V3 aggregate:

- validates ISO timestamps, project brief, aspect ratio and required domain text;
- validates research facts and source metadata, concept fields, direction metadata;
- validates unique shot IDs, contiguous shot order, shot duration sum, and audio cue fields;
- validates open visual/audio grammar IDs, capability arrays, arrangement sections, mix/voice specs;
- validates timeline track/clip IDs, non-negative clip positions, positive duration, and clip containment in timeline;
- validates timeline/storyboard duration parity and references from V3 VisualSpec / foley to actual shots;
- validates production status, pinned Renderer/Composer plan contracts and QualityReport shape.

The guard remains intentionally structural; it does not claim to prove that AI research facts are true or a renderer has already produced media.

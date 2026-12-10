# Phase E — V3 UI entry and local project workflow (0.10.0)

The V3 workbench is now the default entry for a fresh browser profile. Existing users with a saved V2 project stay in the legacy editor until they choose the V3 entry, preventing an implicit destructive migration.

## V3 workbench flow

- Step 1 captures the creative brief and calls the V3 Brief/Research endpoint, followed by direction generation.
- Step 2 compares three candidate directions by editorial thesis, audience outcome, narrative method, Visual Grammar and Audio Grammar. It does not use old theme/audio preset selectors.
- Step 3 requests a server-assembled V3 project, displays the content-derived storyboard and separate timeline tracks, and exposes the production capability gaps honestly.
- V3 projects are stored in browser localStorage and support validated JSON import/export.
- The old React editor remains reachable as a compatibility workspace. Existing VibeProject storage is not silently overwritten by V3.

## Boundary

The UI is now connected to the V3 Creative Intelligence endpoints, but this is not yet the complete editor cutover. The Step 3 view currently inspects the V3 Storyboard/Timeline and exports the V3 project JSON; it does not yet map V3 tracks to editable CanvasStage/SceneTimeline controls or produce final media. V3 remains the source of truth in the new workspace. Legacy V1/V2 projects continue through their old editor path until the migration/editor adapter slice is completed.

# V3 default entry and automatic legacy migration (0.15.0)

- Fresh installs enter the V3 workbench by default.
- Existing V1/V2 `vibeframe_project_v2` browser storage is migrated through `migrateVibeProjectToV3` and displayed in V3 without deleting or overwriting the original legacy data.
- Users can explicitly switch to the legacy editor; that choice is persisted as an explicit workspace preference.
- Switching back to V3 clears the explicit legacy preference.
- V3 local storage takes precedence over automatic legacy migration.
- The old editor remains available for rollback and comparison until the V3 timeline/editor cutover has been accepted.

This is a backward-compatible routing change, not a destructive upgrade. The legacy storage key is left intact.

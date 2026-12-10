# Phase L — User-controlled storyboard density

Release: **0.21.0**

## No hard shot-count cap

The V3 UI, Storyboard response schema, domain validator, timeline model and shot editor do not configure a maximum number of shots. The direction-preview endpoint's exactly-one-shot requirement applies only to its temporary representative sample, not the final storyboard.

## Creative Brief preference

`CreativeBrief.shotDensity` is optional and backwards-compatible:

- `adaptive`: let the director decide from the content.
- `balanced`: guide around 2.5–5 seconds per shot.
- `dense`: guide around 1.2–2.5 seconds per shot; a 60-second video can naturally reach roughly 24–50 shots.
- `very-dense`: guide around 0.7–1.5 seconds per shot.

The generated prompt receives a duration-scaled estimate, but it is explicitly a pacing guide, not a minimum/maximum item count. The model may exceed or fall below the estimate where narrative or information structure requires it. It must not pad with empty or repetitive shots.

Legacy V1/V2 projects that do not carry this field default to `adaptive`. The local smoke script can select a mode with `V3_SHOT_DENSITY=dense`.

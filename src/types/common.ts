/** Output ratios currently implemented by the local Vibe renderer. */
export const SUPPORTED_ASPECT_RATIOS = ['16:9', '9:16', '3:4', '1:1'] as const;
export type AspectRatio = (typeof SUPPORTED_ASPECT_RATIOS)[number];

/** Open ratio token used by Skills and Visual Grammars, e.g. 4:5 or 2.35:1. */
export type AspectRatioToken = string;

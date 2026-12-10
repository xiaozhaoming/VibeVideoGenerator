import type { StudioStage } from '../types/vibe';

export interface WorkflowAccessState {
  hasCreativePreview: boolean;
  hasCompleteProject: boolean;
  currentStage: StudioStage;
  /**
   * Manual seat mode: previews only arrive by importing a JSON the external
   * runtime produced. In the default mode step 2 can still open the built-in
   * fixed style gallery, so a missing preview is not a hard block there.
   */
  manualSeatMode?: boolean;
}

/** A stage unlocks only when its prerequisite artifact exists. */
export function canNavigateToStage(
  targetStage: StudioStage,
  state: WorkflowAccessState
): boolean {
  if (targetStage === state.currentStage || targetStage === 'discuss') return true;
  if (targetStage === 'mock_styles') {
    return state.hasCreativePreview;
  }
  return state.hasCompleteProject;
}

export function getWorkflowStepIndex(stage: StudioStage): number {
  switch (stage) {
    case 'discuss': return 0;
    case 'mock_styles': return 1;
    case 'studio': return 2;
  }
}

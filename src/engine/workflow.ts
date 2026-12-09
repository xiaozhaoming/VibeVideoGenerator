import type { StudioStage } from '../types/vibe';

export interface WorkflowAccessState {
  manualSeatMode: boolean;
  hasCreativePreview: boolean;
  hasCompleteProject: boolean;
  currentStage: StudioStage;
}

/** The stepper and the actual stage switch use this same gate. */
export function canNavigateToStage(
  targetStage: StudioStage,
  state: WorkflowAccessState
): boolean {
  if (targetStage === state.currentStage || targetStage === 'discuss') return true;
  if (!state.manualSeatMode) return true;
  if (targetStage === 'mock_styles') return state.hasCreativePreview;
  return state.hasCompleteProject;
}

export function getWorkflowStepIndex(stage: StudioStage): number {
  switch (stage) {
    case 'discuss': return 0;
    case 'mock_styles': return 1;
    case 'studio': return 2;
  }
}

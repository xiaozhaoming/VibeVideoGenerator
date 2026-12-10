import test from 'node:test';
import assert from 'node:assert/strict';
import { canNavigateToStage, getWorkflowStepIndex } from './workflow';

test('step 1 is always available, later steps require their output artifacts', () => {
  const initial = {
    hasCreativePreview: false,
    hasCompleteProject: false,
    currentStage: 'discuss' as const,
  };
  assert.equal(canNavigateToStage('discuss', initial), true);
  assert.equal(canNavigateToStage('mock_styles', initial), false);
  assert.equal(canNavigateToStage('studio', initial), false);
});

test('a creative preview unlocks step 2 but not step 3', () => {
  const previewReady = {
    hasCreativePreview: true,
    hasCompleteProject: false,
    currentStage: 'discuss' as const,
  };
  assert.equal(canNavigateToStage('mock_styles', previewReady), true);
  assert.equal(canNavigateToStage('studio', previewReady), false);
});

test('a complete project unlocks step 3', () => {
  const projectReady = {
    hasCreativePreview: true,
    hasCompleteProject: true,
    currentStage: 'mock_styles' as const,
  };
  assert.equal(canNavigateToStage('studio', projectReady), true);
});

test('the current stage remains selectable and the step indices stay stable', () => {
  assert.equal(canNavigateToStage('mock_styles', {
    hasCreativePreview: false,
    hasCompleteProject: false,
    currentStage: 'mock_styles',
  }), true);
  assert.equal(getWorkflowStepIndex('discuss'), 0);
  assert.equal(getWorkflowStepIndex('mock_styles'), 1);
  assert.equal(getWorkflowStepIndex('studio'), 2);
});

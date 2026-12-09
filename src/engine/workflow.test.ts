import test from 'node:test';
import assert from 'node:assert/strict';
import { canNavigateToStage, getWorkflowStepIndex } from './workflow';

test('integrated AI mode can navigate through all three workflow stages', () => {
  const state = {
    manualSeatMode: false,
    hasCreativePreview: false,
    hasCompleteProject: false,
    currentStage: 'discuss' as const,
  };
  assert.equal(canNavigateToStage('mock_styles', state), true);
  assert.equal(canNavigateToStage('studio', state), true);
});

test('manual seat mode unlocks preview only after a preview JSON is imported', () => {
  const state = {
    manualSeatMode: true,
    hasCreativePreview: false,
    hasCompleteProject: false,
    currentStage: 'discuss' as const,
  };
  assert.equal(canNavigateToStage('discuss', state), true);
  assert.equal(canNavigateToStage('mock_styles', state), false);
  assert.equal(canNavigateToStage('studio', state), false);
  assert.equal(canNavigateToStage('mock_styles', { ...state, hasCreativePreview: true }), true);
});

test('manual seat mode unlocks editing only after a complete project is imported', () => {
  const state = {
    manualSeatMode: true,
    hasCreativePreview: true,
    hasCompleteProject: false,
    currentStage: 'mock_styles' as const,
  };
  assert.equal(canNavigateToStage('studio', state), false);
  assert.equal(canNavigateToStage('studio', { ...state, hasCompleteProject: true }), true);
});

test('workflow stage indices are zero-based and stable', () => {
  assert.equal(getWorkflowStepIndex('discuss'), 0);
  assert.equal(getWorkflowStepIndex('mock_styles'), 1);
  assert.equal(getWorkflowStepIndex('studio'), 2);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
import { createCreativeV3Router } from './creativeV3Routes';
import { CreativeV3ProjectRepository } from './creativeV3Repository';

const visualSpec = {
  masterSystem: {
    intent: 'Editorial text and layered typography',
    grammarId: 'studio.editorial',
    parameters: {
      visualLanguage: 'editorial motion', composition: 'asymmetric typography', material: 'paper',
      typography: 'large type', motion: 'reveal', camera: 'locked', palette: 'navy and amber',
    },
  },
  requiredCapabilities: ['canvas-2d', 'typography', 'motion-2d', 'editorial-layout'],
  preferredRendererIds: ['renderer.editorial-canvas-2d'],
  previewFidelity: 'native',
};
const audioSpec = {
  brief: 'Restrained instrumental score',
  narrativePurpose: 'Support the conceptual reveal',
  emotionalArc: [{ timeSec: 0, emotion: 'curiosity', intensity: 0.3 }],
  grammar: { id: 'studio.ambient', parameters: { genre: 'ambient', harmonicLanguage: 'major', texture: 'warm', productionAesthetic: 'intimate' } },
  arrangement: [{ id: 'section-1', label: 'Full score', startSec: 0, durationSec: 10, intent: 'Slow harmonic expansion' }],
  tempo: { strategy: 'steady', bpm: 88, meter: '4/4' },
  instrumentation: [{ role: 'pad', timbre: 'sine', notes: 'Soft sustained layer' }],
  motifs: [], foley: [], voice: { strategy: 'none' }, cues: [],
  mixTarget: { notes: ['Keep dynamics restrained'] },
  requiredCapabilities: ['procedural-synth', 'basic-harmonic-synthesis', 'envelope-automation', 'stereo-mix'],
  preferredComposerIds: ['composer.procedural-web-audio'],
};
const proposals = [1, 2, 3].map(index => ({
  direction: {
    id: 'direction-' + index, name: 'Direction ' + index, rationale: 'A distinct creative approach',
    editorialThesis: ['Time is a statistical arrow', 'Memory edits our sense of time', 'Time is experienced through change'][index - 1],
    audienceOutcome: ['Understand entropy', 'Notice memory bias', 'See change as the marker'][index - 1],
    narrativeApproach: ['Thermal diffusion metaphor', 'Personal memory sequence', 'A chain of visible transformations'][index - 1],
  },
  visualSpec: {
    ...visualSpec,
    masterSystem: { ...visualSpec.masterSystem, grammarId: 'studio.editorial.' + index },
  },
  audioSpec: {
    ...audioSpec,
    grammar: { ...audioSpec.grammar, id: 'studio.ambient.' + index },
  },
}));
const researchAndConcept = {
  researchPack: {
    facts: [{ id: 'fact-1', statement: 'Entropy is a state function.', sources: [{ title: 'Thermodynamics reference', url: 'https://example.org/entropy' }], confidence: 'high' }],
    arguments: ['Macroscopic irreversibility'], unresolvedQuestions: [],
  },
  conceptArchitecture: {
    coreQuestion: 'Why does time have a direction?',
    editorialThesis: 'The macroscopic arrow of time emerges from statistical asymmetry.',
    audienceTransformation: 'Move from intuition to statistical reasoning.',
    conceptMap: [], argumentPath: [], emotionalArc: [], analogyBoundaries: [],
  },
};
const generatedPreviewStoryboard = {
  title: 'Visual direction sample',
  storyboard: {
    totalDurationSec: 8, pacingNotes: ['Representative single shot'],
    shots: [{
      id: 'preview-shot', order: 1, purpose: 'Represent the visual metaphor',
      narrationOrText: 'The arrow of time emerges from change.',
      visualDescription: 'A single editorial composition that makes irreversible diffusion visible.',
      durationSec: 8,
      visualIntent: {
        grammarId: 'studio.editorial.1',
        parameters: { composition: 'asymmetric', material: 'paper', motion: 'slow reveal' },
        requiredCapabilities: ['canvas-2d', 'typography', 'motion-2d', 'editorial-layout'],
        preferredRendererIds: ['renderer.editorial-canvas-2d'],
        previewFidelity: 'native',
      },
      audioCues: [], annotations: { previewOnly: true },
    }],
  },
};

const generatedStoryboard = {
  title: 'The direction of time',
  storyboard: {
    totalDurationSec: 10, pacingNotes: ['Question then explanation'],
    shots: [
      { id: 'shot-1', order: 1, purpose: 'Open with a question', narrationOrText: 'Why does hot coffee cool?', visualDescription: 'Steam diffuses into cold air',
        durationSec: 4, visualIntent: { grammarId: 'studio.editorial.1', parameters: { composition: 'left aligned', motion: 'fade' },
          requiredCapabilities: ['canvas-2d', 'typography', 'motion-2d', 'editorial-layout'], preferredRendererIds: ['renderer.editorial-canvas-2d'], previewFidelity: 'native' },
        audioCues: [], annotations: { informationDensity: 'low', visualMeaning: 'irreversibility', factualDependency: 'entropy' } },
      { id: 'shot-2', order: 2, purpose: 'Explain the statistical view', narrationOrText: 'More microscopic arrangements correspond to the dispersed state.',
        visualDescription: 'A field of particles spreads across a volume', durationSec: 6,
        visualIntent: { grammarId: 'studio.editorial.1', parameters: { composition: 'radial', motion: 'expand' },
          requiredCapabilities: ['canvas-2d', 'typography', 'motion-2d', 'editorial-layout'], preferredRendererIds: ['renderer.editorial-canvas-2d'], previewFidelity: 'native' },
        audioCues: [], annotations: { informationDensity: 'medium', visualMeaning: 'statistical distribution', factualDependency: 'entropy' } },
    ],
  },
};

test('V3 HTTP flow completes Brief → Directions → single approved Storyboard and persists project', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'creative-v3-http-'));
  const repository = new CreativeV3ProjectRepository(directory);
  const mockClient = {
    models: {
      generateContent: async (params: { contents: string }) => {
        let response: unknown;
        if (params.contents.includes('方向视觉样片 Brief')) response = generatedPreviewStoryboard;
        else if (params.contents.includes('已确认 Direction')) response = generatedStoryboard;
        else if (params.contents.includes('ConceptArchitecture')) response = { ...researchAndConcept, directions: proposals.slice(0, 2) };
        else response = researchAndConcept;
        return { text: JSON.stringify(response) };
      },
    },
  };
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use(createCreativeV3Router({
    getAiClient: () => mockClient as never,
    modelName: 'test-model',
    projectRepository: repository,
  }));
  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind an ephemeral port.');
  const baseUrl = 'http://127.0.0.1:' + address.port;

  try {
    const briefResponse = await fetch(baseUrl + '/api/creative/v3/brief', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ brief: { topic: 'Entropy and time', targetDurationSec: 10, aspectRatio: '16:9', shotDensity: 'dense' } }),
    });
    assert.equal(briefResponse.status, 200);
    const briefPayload = await briefResponse.json() as Record<string, any>;
    assert.equal(briefPayload.researchPack.facts[0].confidence, 'unverified');
    assert.equal(briefPayload.brief.shotDensity, 'dense');

    const directionsResponse = await fetch(baseUrl + '/api/creative/v3/directions', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(briefPayload),
    });
    assert.equal(directionsResponse.status, 200);
    const directionsPayload = await directionsResponse.json() as Record<string, any>;
    assert.equal(directionsPayload.directions.length, 2);

    const previewResponse = await fetch(baseUrl + '/api/creative/v3/direction-preview', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...briefPayload, proposal: directionsPayload.directions[0] }),
    });
    const previewPayload = await previewResponse.json() as Record<string, any>;
    assert.equal(previewResponse.status, 200, JSON.stringify(previewPayload));
    assert.equal(previewPayload.persisted, false);
    assert.equal(previewPayload.previewProject.direction.selectedByUser, false);
    assert.equal(previewPayload.previewProject.storyboard.shots.length, 1);

    const storyboardResponse = await fetch(baseUrl + '/api/creative/v3/storyboard', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...briefPayload, proposal: directionsPayload.directions[0] }),
    });
    const storyboardPayload = await storyboardResponse.json() as Record<string, any>;
    assert.equal(storyboardResponse.status, 200, JSON.stringify(storyboardPayload));
    assert.equal(storyboardPayload.project.schemaVersion, 3);
    assert.equal(storyboardPayload.persistence.saved, true);
    assert.equal(storyboardPayload.project.storyboard.shots.length, 2);
    assert.equal(storyboardPayload.project.timeline.durationSec, 10);
    assert.equal(storyboardPayload.project.productionPlan.status, 'ready');
    assert.equal(storyboardPayload.project.visualSpec.masterSystem.grammarId, 'studio.editorial.1');
    assert.equal(storyboardPayload.project.audioSpec.grammar.id, 'studio.ambient.1');

    const saved = await repository.get(storyboardPayload.project.id);
    assert.equal(saved?.title, 'The direction of time');
    const listResponse = await fetch(baseUrl + '/api/creative/v3/projects');
    assert.equal(listResponse.status, 200);
    const listPayload = await listResponse.json() as Record<string, any>;
    assert.equal(listPayload.projects.length, 1);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await rm(directory, { recursive: true, force: true });
  }
});

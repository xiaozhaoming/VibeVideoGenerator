import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBgmPromptContext,
  extractGroundingSources,
  formatSseEvent,
  normalizeNextActions,
  parseJsonLenient,
} from './creativeAgents.js';

describe('creativeAgents pure utilities', () => {
  it('extracts deduplicated grounding sources with clean hostnames', () => {
    const fakeResponse = {
      candidates: [
        {
          groundingMetadata: {
            groundingChunks: [
              { web: { uri: 'https://www.nature.com/articles/s41586-024', title: 'Nature Deep Sea Study' } },
              { web: { uri: 'https://www.nature.com/articles/s41586-024', title: 'Duplicate' } },
              { web: { uri: 'https://arxiv.org/abs/2401.00001', title: 'ArXiv Paper' } },
              { web: { uri: '' } },
            ],
          },
        },
      ],
    };

    const sources = extractGroundingSources(fakeResponse);
    assert.equal(sources.length, 2);
    assert.equal(sources[0].domain, 'nature.com');
    assert.equal(sources[0].title, 'Nature Deep Sea Study');
    assert.equal(sources[1].domain, 'arxiv.org');
  });

  it('parses fenced markdown JSON and falls back cleanly on invalid payloads', () => {
    const fenced = 'Here is the result:\n```json\n{"topic":"人生曲线","count":3}\n```';
    const parsed = parseJsonLenient<{ topic?: string; count?: number }>(fenced, {});
    assert.equal(parsed.topic, '人生曲线');
    assert.equal(parsed.count, 3);

    const invalid = parseJsonLenient('not valid json', { ok: false });
    assert.equal(invalid.ok, false);
  });

  it('formats SSE events according to EventSource protocol', () => {
    const chunk = formatSseEvent('signal', { phase: 'research', status: 'running' });
    assert.equal(
      chunk,
      'event: signal\ndata: {"phase":"research","status":"running"}\n\n'
    );
  });

  it('embeds detected BGM drop timestamps into prompt context', () => {
    const ctx = buildBgmPromptContext({
      name: 'interstellar-theme.mp3',
      durationSec: 64.5,
      estimatedBpm: 96,
      beatTimesSec: [0, 0.62],
      dropTimeSec: 32.4,
      sectionMarkersSec: [16.0, 32.4],
      energyProfile: [],
    });
    assert.ok(ctx.includes('interstellar-theme.mp3'));
    assert.ok(ctx.includes('32.4'));
    assert.ok(ctx.includes('96 BPM'));
  });

  it('normalizes NextActionChips and falls back when empty', () => {
    const fallback = [
      { id: 'f1', label: '继续', prompt: '继续', intent: 'edit_global' as const },
    ];
    assert.deepEqual(normalizeNextActions([], fallback), fallback);
    const cleaned = normalizeNextActions(
      [{ label: '改第1镜节奏', prompt: '加快第1镜', intent: 'edit_scene' }],
      fallback
    );
    assert.equal(cleaned.length, 1);
    assert.equal(cleaned[0].intent, 'edit_scene');
  });
});

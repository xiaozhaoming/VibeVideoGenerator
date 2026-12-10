import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  VISUAL_MOTIF_META,
  VISUAL_WORLD_LIST,
  getMotifsForWorld,
  inferWorldAndMotifFromTopic,
  isCosmicSpaceTopic,
  normalizeVisualWorldAndMotif,
  sampleContinuousWorldState,
  shouldUseCosmic3DBackdrop,
  springEase,
  staggeredReveal,
} from './worlds/worldState';
import {
  VISUAL_PRIMITIVE_LIST,
  hasComposableSceneGraph,
  normalizePrimitiveId,
  normalizeSceneVisualLayers,
  normalizeVisualEvent,
} from './worlds/sceneGraphEngine';
import { auditProjectVisuals, healProjectVisuals } from './visualQa';
import { DEMO_PROJECT, SHOWCASE_WORLD_LIST } from './presets';
import type { VibeProject } from '../types/vibe';

describe('Visual Worlds & Composable Scene Graph Catalog', () => {
  it('exposes all 3 studios and 14 composable visual primitives', () => {
    assert.equal(VISUAL_WORLD_LIST.length, 3);
    assert.equal(VISUAL_PRIMITIVE_LIST.length, 14);
    for (const world of VISUAL_WORLD_LIST) {
      const motifs = getMotifsForWorld(world.id);
      assert.ok(motifs.length >= 3, `Expected >=3 motifs for ${world.id}`);
      for (const motif of motifs) {
        assert.equal(motif.worldId, world.id);
      }
    }
  });

  it('normalizes arbitrary primitive names and event labels safely for unseen topics', () => {
    assert.equal(normalizePrimitiveId('network-pulse'), 'network-pulse');
    assert.equal(normalizePrimitiveId('global_trade_graph'), 'network-pulse');
    assert.equal(normalizePrimitiveId('ice_crystal_growth'), 'snowflake-crystal');
    assert.equal(normalizePrimitiveId('unknown-magic'), 'gravity-particles');
    assert.equal(normalizeVisualEvent('snap'), 'snap');
    assert.equal(normalizeVisualEvent('invalid-event'), 'appear');

    const layers = normalizeSceneVisualLayers([
      { primitive: 'network-pulse', role: 'hero', count: 150, label: '全球集装箱航线' },
      { primitive: 'metric-counter', role: 'accent', label: '90%', secondaryLabel: '全球贸易靠海运' },
    ]);
    assert.equal(layers.length, 2);
    assert.equal(layers[0].count, 100); // clamped
    assert.equal(layers[1].primitive, 'metric-counter');
  });

  it('normalizes mismatched world and motif pairs cleanly', () => {
    const res = normalizeVisualWorldAndMotif('editorial-humanist', 'life-lightcone');
    assert.equal(res.visualWorld, 'editorial-humanist');
    assert.equal(VISUAL_MOTIF_META[res.visualMotif].worldId, 'editorial-humanist');

    const fallback = normalizeVisualWorldAndMotif('unknown-world', 'bad-motif');
    assert.equal(fallback.visualWorld, 'cosmic-3d');
    assert.equal(fallback.visualMotif, 'life-lightcone');
  });

  it('infers distinct cinema worlds based on topic semantics and prevents cosmic/lightcone bleed onto industrial topics', () => {
    const snow = inferWorldAndMotifFromTopic('0.002克雪花如何压垮高压输电线');
    assert.equal(snow.visualWorld, 'physical-matter');
    assert.equal(snow.visualMotif, 'snowflake-fracture');

    const container = inferWorldAndMotifFromTopic('集装箱如何改变世界贸易');
    assert.equal(container.visualWorld, 'physical-matter');
    assert.equal(isCosmicSpaceTopic('集装箱如何改变世界'), false);
    assert.equal(
      shouldUseCosmic3DBackdrop({
        topic: '集装箱如何改变世界',
        title: '钢铁脉冲：比互联网更早的全球网',
        visualWorld: 'cosmic-3d',
      }),
      false
    );

    const psych = inferWorldAndMotifFromTopic('富兰克林效应与人际心理博弈');
    assert.equal(psych.visualWorld, 'editorial-humanist');
    assert.equal(psych.visualMotif, 'reciprocity-bridge');

    const cosmos = inferWorldAndMotifFromTopic('用相对论光锥和银河理解人生曲线');
    assert.equal(cosmos.visualWorld, 'cosmic-3d');
    assert.equal(cosmos.visualMotif, 'life-lightcone');
    assert.equal(isCosmicSpaceTopic('用相对论光锥和银河理解人生曲线'), true);
    assert.equal(
      shouldUseCosmic3DBackdrop({
        topic: '用相对论光锥和银河理解人生曲线',
        title: '人生曲线 × 光锥视角',
        visualWorld: 'cosmic-3d',
      }),
      true
    );
  });
});

describe('Continuous Cross-Scene World State Interpolation', () => {
  it('interpolates worldStage smoothly across fast-paced scene cuts without resetting', () => {
    const firstDur = DEMO_PROJECT.scenes[0].durationSec;
    const justBeforeCut = sampleContinuousWorldState(DEMO_PROJECT, firstDur - 0.04, 0.2);
    const justAfterCut = sampleContinuousWorldState(DEMO_PROJECT, firstDur + 0.04, 0.2);

    assert.equal(justBeforeCut.sceneIndex, 0);
    assert.equal(justAfterCut.sceneIndex, 1);

    assert.ok(
      Math.abs(justAfterCut.worldStage - justBeforeCut.worldStage) < 0.08,
      `Expected continuous worldStage across cut, got ${justBeforeCut.worldStage} -> ${justAfterCut.worldStage}`
    );
    assert.ok(justAfterCut.worldStage >= justBeforeCut.worldStage - 0.01);
  });

  it('keeps springEase and staggeredReveal bounded and responsive', () => {
    assert.equal(springEase(0), 0);
    assert.equal(springEase(1), 1);
    assert.ok(springEase(0.35) > 0.35);

    assert.equal(staggeredReveal(0.05, 0.2, 0.5), 0);
    assert.equal(staggeredReveal(0.8, 0.2, 0.5), 1);
    const mid = staggeredReveal(0.45, 0.2, 0.5);
    assert.ok(mid > 0 && mid < 1);
  });
});

describe('High-Density Story Showcases & Automated Visual QA', () => {
  it('all 3 flagship showcases have >=12 fast story beats, Composable Scene Graph layers, and pass QA', () => {
    assert.equal(SHOWCASE_WORLD_LIST.length, 3);
    for (const showcase of SHOWCASE_WORLD_LIST) {
      assert.ok(
        showcase.project.scenes.length >= 12,
        `Expected >=12 fast story beats for ${showcase.id}, got ${showcase.project.scenes.length}`
      );
      assert.ok(
        showcase.project.scenes.every((s) => hasComposableSceneGraph(s)),
        `Expected every beat in ${showcase.id} to use Composable Scene Graph`
      );
      const report = auditProjectVisuals(showcase.project);
      assert.equal(
        report.passed,
        true,
        `Showcase ${showcase.id} failed QA: ${JSON.stringify(report.issues)}`
      );
    }
  });

  it('auto-heals contrast polarity mismatch, missing stages, and overly long captions', () => {
    const broken: VibeProject = {
      ...JSON.parse(JSON.stringify(DEMO_PROJECT)),
      visualWorld: 'editorial-humanist',
      visualMotif: 'life-lightcone',
      themeId: 'obsidian-gold',
      scenes: DEMO_PROJECT.scenes.map((s, idx) => ({
        ...s,
        visualStage: undefined,
        cameraScale: undefined,
        tension: undefined,
        headline:
          idx === 0
            ? '这是一个非常非常长而且明显超过画面可读性上限的主标题文案需要被自动收紧'
            : s.headline,
      })),
    };

    const before = auditProjectVisuals(broken);
    assert.equal(before.passed, false);
    assert.equal(before.contrastMode, 'ink-on-paper');

    const { project: healed, report: healReport } = healProjectVisuals(broken);
    assert.equal(healReport.passed, true);
    assert.equal(healed.themeId, 'editorial-paper');
    assert.equal(healed.visualWorld, 'editorial-humanist');
    assert.equal(VISUAL_MOTIF_META[healed.visualMotif!].worldId, 'editorial-humanist');
    assert.ok(Array.from(healed.scenes[0].headline).length <= 24);
    assert.ok(healed.scenes.every((s) => typeof s.visualStage === 'number'));

    const after = auditProjectVisuals(healed);
    assert.equal(after.passed, true, `Healed project still has issues: ${JSON.stringify(after.issues)}`);
  });
});

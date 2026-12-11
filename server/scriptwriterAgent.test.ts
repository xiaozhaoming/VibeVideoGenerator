import assert from 'node:assert/strict';
import test from 'node:test';
import { selectCrossDomainSample, VIRAL_SCRIPT_SAMPLES } from './scriptSampleLibrary.js';
import {
  countSpokenChars,
  getTargetCharRange,
  validateScriptDraft,
} from './scriptwriterAgent.js';
import { enforceLayoutDiversity } from './creativeAgents.js';
import type { ScriptBeat, VibeScene } from '../src/types/vibe.js';

test('selectCrossDomainSample enforces strict anti-bleed across all 4 built-in domains', () => {
  const shippingSample = selectCrossDomainSample('一只20英尺标准集装箱如何改变全球海运贸易');
  assert.notEqual(shippingSample.id, 'sample-shipping-box');

  const coffeeSample = selectCrossDomainSample('三十块一杯的连锁咖啡到底贵在哪里');
  assert.notEqual(coffeeSample.id, 'sample-coffee-cup');

  const chipSample = selectCrossDomainSample('3纳米光刻机如何把海沙雕成算力芯片');
  assert.notEqual(chipSample.id, 'sample-chip-sand');

  const subwaySample = selectCrossDomainSample('为什么等三分钟地铁比坐十分钟更让人焦虑');
  assert.notEqual(subwaySample.id, 'sample-subway-clock');

  // Verify every sample in the library has both goodScript and badAiContrast
  for (const s of VIRAL_SCRIPT_SAMPLES) {
    assert.ok(s.goodScript.length >= 3, `${s.id} should have >=3 goodScript lines`);
    assert.ok(s.badAiContrast.length >= 2, `${s.id} should have >=2 badAiContrast lines`);
  }
});

test('countSpokenChars & getTargetCharRange calibrate Chinese voiceover budget accurately', () => {
  assert.equal(countSpokenChars('改变世界贸易的，不是发动机。'), 12);
  assert.equal(countSpokenChars('5.8美元跌到0.16美元'), 10); // 6 CJK + 2 numeric tokens * 2 = 10
  assert.equal(countSpokenChars('   '), 0);

  const range10 = getTargetCharRange(10);
  assert.deepEqual(range10, [25, 58]);

  const range30 = getTargetCharRange(30);
  assert.deepEqual(range30, [75, 144]);

  const range60 = getTargetCharRange(60);
  assert.deepEqual(range60, [150, 288]);
});

test('validateScriptDraft passes a crisp, jargon-free script with concrete visual subjects', () => {
  const cleanBeats: ScriptBeat[] = [
    {
      index: 0,
      beatType: 'hook',
      text: '一吨货上船曾花五块八。',
      highlightKeyword: '五块八',
      concreteVisualSubject: '老式港口码头木箱与手推车卸货剪影',
    },
    {
      index: 1,
      beatType: 'turn',
      text: '铁盒子把尺寸彻底锁死。',
      highlightKeyword: '锁死',
      concreteVisualSubject: '红色20英尺波纹钢标准集装箱与角件锁孔',
    },
    {
      index: 2,
      beatType: 'proof',
      text: '装卸成本一夜跌到一毛六。',
      highlightKeyword: '一毛六',
      concreteVisualSubject: '龙门吊吊具精准卡入集装箱四角并排堆叠',
    },
    {
      index: 3,
      beatType: 'echo',
      text: '世界变小因接口变齐。',
      highlightKeyword: '接口变齐',
      concreteVisualSubject: '远洋巨轮满载彩色集装箱驶过深海航道',
    },
  ];

  const report = validateScriptDraft(cleanBeats, 10, 4);
  assert.equal(report.passed, true, `Expected pass, got issues: ${report.issues.join('; ')}`);
  assert.equal(report.jargonHits.length, 0);
  assert.equal(report.clicheHits.length, 0);
  assert.equal(report.missingVisualSubjectCount, 0);
});

test('validateScriptDraft rejects jargon, AI cliches, long beats, and vague visual subjects', () => {
  const badBeats: ScriptBeat[] = [
    {
      index: 0,
      beatType: 'hook',
      text: '你有没有想过集装箱是如何实现全球贸易范式转移与底层逻辑重构的呢？',
      concreteVisualSubject: '抽象线条',
    },
    {
      index: 1,
      beatType: 'interlude',
      text: '总而言之',
      // interlude is allowed to omit concreteVisualSubject
      concreteVisualSubject: '',
    },
    {
      index: 2,
      beatType: 'echo',
      text: '让我们一起拥抱未来。',
      concreteVisualSubject: '粒子',
    },
  ];

  const report = validateScriptDraft(badBeats, 15, 3);
  assert.equal(report.passed, false);
  assert.ok(report.jargonHits.includes('范式转移'));
  assert.ok(report.jargonHits.includes('底层逻辑'));
  assert.ok(report.clicheHits.includes('你有没有想过'));
  assert.ok(report.clicheHits.includes('总而言之'));
  assert.ok(report.clicheHits.includes('让我们一起'));
  assert.ok(report.maxBeatChars > 24);
  // Only beat 0 and beat 2 should be flagged (beat 1 is interlude)
  assert.equal(report.missingVisualSubjectCount, 2);
});

test('enforceLayoutDiversity breaks 3+ consecutive cinema-bottom beats and avoids split-left on portrait', () => {
  const mkScene = (idx: number, overrides: Partial<VibeScene> = {}): VibeScene => ({
    id: `scene-${idx}`,
    role: idx === 0 ? 'hook' : 'core',
    durationSec: 4,
    headline: `标题${idx}`,
    visualBrief: '具体工业画面',
    visualType: 'procedural',
    beatIntensity: 0.75,
    layoutMode: 'cinema-bottom',
    visualProps: {},
    ...overrides,
  });

  // Portrait 9:16: split-left must be converted to cinema-bottom, and 3rd consecutive bottom becomes hero-stamp
  const portraitInput = [
    mkScene(0, { layoutMode: 'split-left' }),
    mkScene(1, { layoutMode: 'cinema-bottom' }),
    mkScene(2, { layoutMode: 'cinema-bottom', metricCallout: { value: '97%', note: '降本' } }),
    mkScene(3, { layoutMode: 'cinema-bottom' }),
  ];
  const portraitOut = enforceLayoutDiversity(portraitInput, '9:16');
  assert.ok(portraitOut.every((s) => s.layoutMode !== 'split-left'));
  assert.equal(portraitOut[0].layoutMode, 'cinema-bottom');
  assert.equal(portraitOut[2].layoutMode, 'hero-stamp');
  assert.equal(portraitOut[2].heroStampText, '97%');

  // Landscape 16:9: 3rd consecutive cinema-bottom breaks into hero-stamp or split-left
  const landscapeInput = [
    mkScene(0, { layoutMode: 'cinema-bottom' }),
    mkScene(1, { layoutMode: 'cinema-bottom' }),
    mkScene(2, { layoutMode: 'cinema-bottom' }),
    mkScene(3, { layoutMode: 'cinema-bottom' }),
    mkScene(4, { layoutMode: 'cinema-bottom' }),
    mkScene(5, { layoutMode: 'cinema-bottom' }),
  ];
  const landscapeOut = enforceLayoutDiversity(landscapeInput, '16:9');
  assert.notEqual(landscapeOut[2].layoutMode, 'cinema-bottom');
  assert.equal(landscapeOut[5].layoutMode, 'split-left');
});

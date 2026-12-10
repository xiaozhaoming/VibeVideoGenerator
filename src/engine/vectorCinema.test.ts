import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHARACTER_ROLES,
  ENVIRONMENT_KINDS,
  normalizeCharacterPose,
  normalizeCharacterRole,
  normalizeEnvironmentKind,
  solveCharacterRig,
} from './vectorCinema.js';
import { validateAndDryRunDrawCode } from './sandbox.js';

test('normalizeCharacterRole, normalizeCharacterPose, and normalizeEnvironmentKind map aliases cleanly', () => {
  assert.equal(normalizeCharacterRole('幼儿'), 'toddler');
  assert.equal(normalizeCharacterRole('elderly mentor'), 'elder');
  assert.equal(normalizeCharacterRole('female protagonist'), 'woman');
  assert.equal(normalizeCharacterRole('engineer'), 'worker');
  assert.equal(normalizeCharacterRole('unknown'), 'adult');

  assert.equal(normalizeCharacterPose('walking'), 'walk');
  assert.equal(normalizeCharacterPose('give'), 'handover');
  assert.equal(normalizeCharacterPose('handshake'), 'hold-hands');
  assert.equal(normalizeCharacterPose('slump'), 'tired');
  assert.equal(normalizeCharacterPose('anything'), 'stand');

  assert.equal(normalizeEnvironmentKind('urban skyline'), 'city-skyline');
  assert.equal(normalizeEnvironmentKind('warm home desk'), 'cozy-room');
  assert.equal(normalizeEnvironmentKind('port dock'), 'harbor-port');
  assert.equal(normalizeEnvironmentKind('starry night hill'), 'starlit-hill');
});

test('solveCharacterRig produces distinct, bounded articulated joint angles across poses', () => {
  const walkA = solveCharacterRig('walk', 'adult', 0.25);
  const walkB = solveCharacterRig('walk', 'adult', 1.0);
  assert.notEqual(walkA.leftThigh, walkB.leftThigh, 'walk cycle should animate legs over time');

  const wave = solveCharacterRig('wave', 'woman', 0.4);
  assert.ok(wave.rightUpperArm > 1.8, 'wave pose should raise right upper arm forward and upward');

  const handover = solveCharacterRig('handover', 'mentor', 0.5);
  assert.ok(handover.rightUpperArm > 0.7, 'handover pose should reach forward toward partner');

  const sit = solveCharacterRig('sit', 'adult', 0.5);
  assert.ok(sit.leftThigh > 1.0 && sit.leftCalf < -1.0, 'sit pose should bend knees forward cleanly');

  const tired = solveCharacterRig('tired', 'adult', 0.5);
  assert.ok(tired.torsoLean > 0.2, 'tired pose should slump torso forward');

  const elderStand = solveCharacterRig('stand', 'elder', 0.5);
  const adultStand = solveCharacterRig('stand', 'adult', 0.5);
  assert.ok(elderStand.torsoLean > adultStand.torsoLean, 'elder posture includes gentle natural bow');
});

test('multi-character complex scene drawCode using drawEnvironment, drawCharacter, drawCrowd, and drawSpeechBubble passes headless sandbox dry-run in both light and dark modes', () => {
  const multiCharCode = `
    const e = v.ease(v.clamp(v.p * 1.4));
    const groundY = v.h * 0.61;
    v.drawEnvironment({ kind: 'park-bench', pan: v.p, alpha: e, groundY });
    v.drawCrowd({ count: 6, x: v.cx, y: groundY - 8, width: v.w * 0.72, scale: 0.68, pose: 'walk', highlightIndex: 3, alpha: 0.45 * e });
    v.drawCharacter({ role: 'mentor', pose: 'handover', mood: 'warm', prop: 'book', x: v.cx - v.u * 0.16, y: groundY, scale: 1.05, facing: 1, alpha: e, label: '富兰克林' });
    v.drawCharacter({ role: 'woman', pose: 'wave', mood: 'happy', prop: 'flower', x: v.cx + v.u * 0.16, y: groundY, scale: 1.0, facing: -1, alpha: e, label: '政敌对手' });
    v.drawSpeechBubble({ text: '能借我那本藏书吗？', x: v.cx - v.u * 0.14, y: groundY - v.u * 0.34, tailDir: 'left', alpha: e });
    v.drawPillTag('心理破冰 · 富兰克林效应', v.cx, v.h * 0.16, v.accent, e);
  `;

  const darkRes = validateAndDryRunDrawCode(multiCharCode, { isLight: false, isPortrait: true });
  assert.equal(darkRes.ok, true, `Dark dry-run failed: ${darkRes.error}`);
  assert.ok(darkRes.drawCalls > 80, `Expected rich multi-layer draw calls, got ${darkRes.drawCalls}`);

  const lightRes = validateAndDryRunDrawCode(multiCharCode, { isLight: true, isPortrait: false });
  assert.equal(lightRes.ok, true, `Light dry-run failed: ${lightRes.error}`);
  assert.ok(lightRes.drawCalls > 80);
});

test('all 7 character roles and all 8 vector environments render cleanly without throwing in sandbox dry-run', () => {
  const allRolesCode = CHARACTER_ROLES.map(
    (role, idx) =>
      `v.drawCharacter({ role: '${role}', pose: '${idx % 2 === 0 ? 'walk' : 'celebrate'}', mood: '${idx % 2 === 0 ? 'happy' : 'anxious'}', prop: '${idx === 0 ? 'heart' : idx === 1 ? 'lantern' : 'briefcase'}', x: v.w * ${((idx + 1) / (CHARACTER_ROLES.length + 1)).toFixed(2)}, y: v.h * 0.6, scale: 0.9 });`
  ).join('\n');

  const roleCheck = validateAndDryRunDrawCode(allRolesCode, { isLight: true, isPortrait: false });
  assert.equal(roleCheck.ok, true, `Role sweep failed: ${roleCheck.error}`);

  for (const env of ENVIRONMENT_KINDS) {
    const envCode = `v.drawEnvironment({ kind: '${env}', pan: v.p, alpha: 1 });`;
    const envCheck = validateAndDryRunDrawCode(envCode, { isLight: false, isPortrait: true });
    assert.equal(envCheck.ok, true, `Environment ${env} failed: ${envCheck.error}`);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  SkillRegistry,
  parseSkillMarkdown,
  serializeSkillMarkdown,
} from './skillRegistry';

test('parseSkillMarkdown extracts frontmatter metadata and body cleanly', () => {
  const md = `---
id: demo-skill
name: 演示 Skill
version: 1.2.0
description: 测试描述
targets:
  - chat
  - generate-project
priority: 90
enabled: true
---
# 规则正文
第一条规则`;

  const parsed = parseSkillMarkdown(md, '/tmp/demo/SKILL.md', 'builtin', 1234);
  assert.ok(parsed.skill);
  assert.equal(parsed.skill.id, 'demo-skill');
  assert.equal(parsed.skill.name, '演示 Skill');
  assert.equal(parsed.skill.version, '1.2.0');
  assert.deepEqual(parsed.skill.targets, ['chat', 'generate-project']);
  assert.equal(parsed.skill.priority, 90);
  assert.equal(parsed.skill.enabled, true);
  assert.match(parsed.skill.body, /第一条规则/);
});

test('SkillRegistry hot-reloads new, updated, toggled, and malformed skills without downtime', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vf-skills-'));
  try {
    const builtinSkillDir = path.join(tmpDir, 'builtin', 'core-sop');
    fs.mkdirSync(builtinSkillDir, { recursive: true });
    fs.writeFileSync(
      path.join(builtinSkillDir, 'SKILL.md'),
      serializeSkillMarkdown({
        id: 'core-sop',
        name: 'Core SOP',
        version: '1.0.0',
        description: 'base',
        targets: ['chat', 'generate-project'],
        priority: 100,
        enabled: true,
        body: '核心规则 A',
      }),
      'utf-8'
    );

    const reg = new SkillRegistry(tmpDir);
    assert.equal(reg.listSkills().skills.length, 1);
    assert.match(reg.composeSystemPrompt('chat', 'BASE'), /核心规则 A/);
    assert.doesNotMatch(
      reg.composeSystemPrompt('patch-scene', 'BASE'),
      /核心规则 A/
    );

    // 1. Hot-drop a custom skill directly on disk
    const customDir = path.join(tmpDir, 'custom', 'pacing-pro');
    fs.mkdirSync(customDir, { recursive: true });
    fs.writeFileSync(
      path.join(customDir, 'SKILL.md'),
      serializeSkillMarkdown({
        id: 'pacing-pro',
        name: 'Pacing Pro',
        version: '2.0.0',
        description: 'accelerando',
        targets: ['generate-project'],
        priority: 120,
        enabled: true,
        body: '阶跃变速 60->120->150',
      }),
      'utf-8'
    );

    const promptAfterDrop = reg.composeSystemPrompt('generate-project', 'BASE');
    assert.match(promptAfterDrop, /阶跃变速 60->120->150/);
    assert.match(promptAfterDrop, /核心规则 A/);
    // Higher priority skill appears first
    assert.ok(
      promptAfterDrop.indexOf('pacing-pro') <
        promptAfterDrop.indexOf('core-sop')
    );

    // 2. Malformed update does not crash or erase existing valid skills
    const brokenPath = path.join(tmpDir, 'custom', 'broken.md');
    fs.writeFileSync(brokenPath, 'no frontmatter here', 'utf-8');
    const listWithBroken = reg.listSkills();
    assert.equal(listWithBroken.skills.length, 2);
    assert.equal(listWithBroken.errors.length, 1);

    // 3. Toggle disabled removes it from prompt injection immediately
    reg.toggleSkill('pacing-pro', false);
    const promptAfterDisable = reg.composeSystemPrompt('generate-project', 'BASE');
    assert.doesNotMatch(promptAfterDisable, /阶跃变速 60->120->150/);
    assert.match(promptAfterDisable, /核心规则 A/);

    // 4. Delete custom skill cleans up cleanly while builtin cannot be deleted
    assert.equal(reg.deleteCustomSkill('core-sop'), false);
    assert.equal(reg.deleteCustomSkill('pacing-pro'), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

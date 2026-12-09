import fs from 'node:fs';
import path from 'node:path';

export type SkillTarget =
  | 'chat'
  | 'generate-mocks'
  | 'generate-project'
  | 'patch-scene'
  | 'publish-pack';

export type SkillSource = 'builtin' | 'custom';

export interface SkillDefinition {
  id: string;
  name: string;
  version: string;
  description: string;
  targets: SkillTarget[];
  priority: number;
  enabled: boolean;
  source: SkillSource;
  filePath: string;
  updatedAt: number;
  body: string;
}

export interface SkillPublicMeta {
  id: string;
  name: string;
  version: string;
  description: string;
  targets: SkillTarget[];
  priority: number;
  enabled: boolean;
  source: SkillSource;
  updatedAt: number;
}

export interface SkillLoadError {
  filePath: string;
  message: string;
}

const VALID_TARGETS = new Set<SkillTarget>([
  'chat',
  'generate-mocks',
  'generate-project',
  'patch-scene',
  'publish-pack',
]);

function stripQuotes(s: string): string {
  const trimmed = s.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export function parseSkillMarkdown(
  raw: string,
  filePath: string,
  source: SkillSource,
  updatedAt = Date.now()
): { skill?: SkillDefinition; error?: SkillLoadError } {
  const normalized = raw.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) {
    return {
      error: {
        filePath,
        message: '缺少合法的 YAML Frontmatter (--- ... ---)',
      },
    };
  }

  const frontmatterText = match[1];
  const body = match[2].trim();
  if (!body) {
    return {
      error: {
        filePath,
        message: 'Skill 正文不能为空',
      },
    };
  }

  const meta: Record<string, string | string[]> = {};
  let currentListKey: string | null = null;

  for (const rawLine of frontmatterText.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    if (line.startsWith('- ') && currentListKey) {
      const arr = meta[currentListKey];
      if (Array.isArray(arr)) {
        arr.push(stripQuotes(line.slice(2)));
      }
      continue;
    }

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const key = line.slice(0, colonIdx).trim();
    const val = line.slice(colonIdx + 1).trim();
    currentListKey = null;

    if (!val) {
      meta[key] = [];
      currentListKey = key;
    } else if (val.startsWith('[') && val.endsWith(']')) {
      meta[key] = val
        .slice(1, -1)
        .split(',')
        .map((item) => stripQuotes(item))
        .filter(Boolean);
    } else {
      meta[key] = stripQuotes(val);
    }
  }

  const fallbackId = path
    .basename(path.dirname(filePath))
    .replace(/[^a-zA-Z0-9_-]/g, '-');
  const idRaw = typeof meta.id === 'string' && meta.id ? meta.id : fallbackId;
  const id = idRaw.replace(/[^a-zA-Z0-9_-]/g, '-');
  if (!id) {
    return { error: { filePath, message: 'Skill id 无效' } };
  }

  const name = typeof meta.name === 'string' && meta.name ? meta.name : id;
  const version =
    typeof meta.version === 'string' && meta.version ? meta.version : '1.0.0';
  const description =
    typeof meta.description === 'string' ? meta.description : '';

  const rawTargets = Array.isArray(meta.targets)
    ? meta.targets
    : typeof meta.targets === 'string'
      ? meta.targets.split(',').map((t) => t.trim())
      : ['chat', 'generate-mocks', 'generate-project', 'patch-scene'];

  const targets = rawTargets.filter((t): t is SkillTarget =>
    VALID_TARGETS.has(t as SkillTarget)
  );
  const effectiveTargets: SkillTarget[] =
    targets.length > 0
      ? targets
      : ['chat', 'generate-mocks', 'generate-project', 'patch-scene'];

  const priorityNum =
    typeof meta.priority === 'string' ? Number(meta.priority) : 50;
  const priority = Number.isFinite(priorityNum) ? priorityNum : 50;

  const enabledStr =
    typeof meta.enabled === 'string' ? meta.enabled.toLowerCase() : 'true';
  const enabled = enabledStr !== 'false' && enabledStr !== '0';

  return {
    skill: {
      id,
      name,
      version,
      description,
      targets: effectiveTargets,
      priority,
      enabled,
      source,
      filePath,
      updatedAt,
      body,
    },
  };
}

export function serializeSkillMarkdown(input: {
  id: string;
  name: string;
  version: string;
  description: string;
  targets: SkillTarget[];
  priority: number;
  enabled: boolean;
  body: string;
}): string {
  const targetsLines = input.targets.map((t) => `  - ${t}`).join('\n');
  return [
    '---',
    `id: ${input.id}`,
    `name: ${input.name}`,
    `version: ${input.version}`,
    `description: ${input.description}`,
    'targets:',
    targetsLines,
    `priority: ${input.priority}`,
    `enabled: ${input.enabled ? 'true' : 'false'}`,
    '---',
    input.body.trim(),
    '',
  ].join('\n');
}

function collectSkillFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const skillFile = path.join(full, 'SKILL.md');
      if (fs.existsSync(skillFile)) {
        results.push(skillFile);
      }
    } else if (
      entry.isFile() &&
      entry.name.endsWith('.md') &&
      entry.name.toUpperCase() !== 'README.MD'
    ) {
      results.push(full);
    }
  }
  return results.sort();
}

export class SkillRegistry {
  private readonly rootDir: string;
  private readonly builtinDir: string;
  private readonly customDir: string;
  private skills: SkillDefinition[] = [];
  private loadErrors: SkillLoadError[] = [];
  private lastSignature = '';
  private watchers: fs.FSWatcher[] = [];
  private debounceTimer: NodeJS.Timeout | null = null;
  private reloadCount = 0;

  constructor(rootDir: string) {
    this.rootDir = path.resolve(rootDir);
    this.builtinDir = path.join(this.rootDir, 'builtin');
    this.customDir = path.join(this.rootDir, 'custom');
    this.ensureDirs();
    this.reload();
  }

  private ensureDirs(): void {
    fs.mkdirSync(this.builtinDir, { recursive: true });
    fs.mkdirSync(this.customDir, { recursive: true });
  }

  private computeDiskSignature(): string {
    const files: Array<{ p: string; src: SkillSource }> = [
      ...collectSkillFiles(this.builtinDir).map((p) => ({
        p,
        src: 'builtin' as const,
      })),
      ...collectSkillFiles(this.customDir).map((p) => ({
        p,
        src: 'custom' as const,
      })),
    ];
    return files
      .map(({ p, src }) => {
        try {
          const st = fs.statSync(p);
          return `${src}:${p}:${st.mtimeMs}:${st.size}`;
        } catch {
          return `${src}:${p}:missing`;
        }
      })
      .join('|');
  }

  public startWatching(): void {
    if (this.watchers.length > 0) return;
    for (const dir of [this.builtinDir, this.customDir]) {
      try {
        const watcher = fs.watch(dir, { recursive: true }, () => {
          if (this.debounceTimer) clearTimeout(this.debounceTimer);
          this.debounceTimer = setTimeout(() => {
            this.ensureFresh();
          }, 100);
        });
        this.watchers.push(watcher);
      } catch {
        // Fallback: ensureFresh() still validates mtimes on every request
      }
    }
  }

  public stopWatching(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    for (const w of this.watchers) {
      try {
        w.close();
      } catch {
        // Ignore close errors
      }
    }
    this.watchers = [];
  }

  public ensureFresh(): boolean {
    const sig = this.computeDiskSignature();
    if (sig !== this.lastSignature) {
      this.reload();
      return true;
    }
    return false;
  }

  public reload(): { loaded: number; errors: SkillLoadError[]; reloadCount: number } {
    this.ensureDirs();
    const nextMap = new Map<string, SkillDefinition>();
    const prevById = new Map(this.skills.map((s) => [s.id, s]));
    const nextErrors: SkillLoadError[] = [];

    const scanList: Array<{ filePath: string; source: SkillSource }> = [
      ...collectSkillFiles(this.builtinDir).map((filePath) => ({
        filePath,
        source: 'builtin' as const,
      })),
      ...collectSkillFiles(this.customDir).map((filePath) => ({
        filePath,
        source: 'custom' as const,
      })),
    ];

    for (const { filePath, source } of scanList) {
      try {
        const st = fs.statSync(filePath);
        const raw = fs.readFileSync(filePath, 'utf-8');
        const parsed = parseSkillMarkdown(raw, filePath, source, st.mtimeMs);
        if (parsed.skill) {
          // Custom skill with same id overrides builtin seamlessly
          nextMap.set(parsed.skill.id, parsed.skill);
        } else if (parsed.error) {
          nextErrors.push(parsed.error);
          // Fault isolation: preserve last known valid version of this file if any
          for (const prev of prevById.values()) {
            if (prev.filePath === filePath) {
              nextMap.set(prev.id, prev);
            }
          }
        }
      } catch (err) {
        nextErrors.push({
          filePath,
          message: err instanceof Error ? err.message : '读取 Skill 失败',
        });
      }
    }

    this.skills = Array.from(nextMap.values()).sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      return a.id.localeCompare(b.id);
    });
    this.loadErrors = nextErrors;
    this.lastSignature = this.computeDiskSignature();
    this.reloadCount += 1;

    return {
      loaded: this.skills.length,
      errors: [...this.loadErrors],
      reloadCount: this.reloadCount,
    };
  }

  public listSkills(): {
    skills: SkillPublicMeta[];
    errors: SkillLoadError[];
    reloadCount: number;
  } {
    this.ensureFresh();
    return {
      skills: this.skills.map(
        ({ id, name, version, description, targets, priority, enabled, source, updatedAt }) => ({
          id,
          name,
          version,
          description,
          targets,
          priority,
          enabled,
          source,
          updatedAt,
        })
      ),
      errors: [...this.loadErrors],
      reloadCount: this.reloadCount,
    };
  }

  public getActiveSkillsForTarget(target: SkillTarget): SkillDefinition[] {
    this.ensureFresh();
    return this.skills.filter((s) => s.enabled && s.targets.includes(target));
  }

  public composeSystemPrompt(target: SkillTarget, baseInstruction: string): string {
    const active = this.getActiveSkillsForTarget(target);
    if (active.length === 0) return baseInstruction;

    const skillBlocks = active
      .map(
        (s) =>
          `### [Skill: ${s.name} v${s.version} (${s.id})]\n${s.body}`
      )
      .join('\n\n');

    return `${baseInstruction}\n\n【工作台内置热插拔 SKILL 规范（动态加载自后端 Skill 注册表）】\n${skillBlocks}`;
  }

  public toggleSkill(id: string, enabled: boolean): SkillPublicMeta | null {
    this.ensureFresh();
    const skill = this.skills.find((s) => s.id === id);
    if (!skill) return null;

    const updatedMarkdown = serializeSkillMarkdown({
      id: skill.id,
      name: skill.name,
      version: skill.version,
      description: skill.description,
      targets: skill.targets,
      priority: skill.priority,
      enabled,
      body: skill.body,
    });
    fs.writeFileSync(skill.filePath, updatedMarkdown, 'utf-8');
    this.reload();
    const refreshed = this.skills.find((s) => s.id === id);
    if (!refreshed) return null;
    return {
      id: refreshed.id,
      name: refreshed.name,
      version: refreshed.version,
      description: refreshed.description,
      targets: refreshed.targets,
      priority: refreshed.priority,
      enabled: refreshed.enabled,
      source: refreshed.source,
      updatedAt: refreshed.updatedAt,
    };
  }

  public upsertCustomSkill(input: {
    id: string;
    name: string;
    version?: string;
    description?: string;
    targets?: SkillTarget[];
    priority?: number;
    enabled?: boolean;
    body: string;
  }): SkillPublicMeta {
    const safeId = input.id.trim().replace(/[^a-zA-Z0-9_-]/g, '-');
    if (!safeId) {
      throw new Error('Skill id 不能为空');
    }
    if (!input.body || !input.body.trim()) {
      throw new Error('Skill 正文不能为空');
    }

    const targets = (input.targets ?? [
      'chat',
      'generate-mocks',
      'generate-project',
      'patch-scene',
    ]).filter((t) => VALID_TARGETS.has(t));

    const dir = path.join(this.customDir, safeId);
    fs.mkdirSync(dir, { recursive: true });
    const filePath = path.join(dir, 'SKILL.md');
    const md = serializeSkillMarkdown({
      id: safeId,
      name: input.name.trim() || safeId,
      version: (input.version || '1.0.0').trim(),
      description: (input.description || '').trim(),
      targets: targets.length > 0 ? targets : ['generate-project'],
      priority: typeof input.priority === 'number' ? input.priority : 85,
      enabled: input.enabled !== false,
      body: input.body,
    });
    fs.writeFileSync(filePath, md, 'utf-8');
    this.reload();

    const saved = this.skills.find((s) => s.id === safeId);
    if (!saved) {
      throw new Error('写入后热加载 Skill 失败');
    }
    return {
      id: saved.id,
      name: saved.name,
      version: saved.version,
      description: saved.description,
      targets: saved.targets,
      priority: saved.priority,
      enabled: saved.enabled,
      source: saved.source,
      updatedAt: saved.updatedAt,
    };
  }

  public deleteCustomSkill(id: string): boolean {
    this.ensureFresh();
    const skill = this.skills.find((s) => s.id === id && s.source === 'custom');
    if (!skill) return false;
    const dir = path.dirname(skill.filePath);
    if (dir === this.customDir) {
      fs.unlinkSync(skill.filePath);
    } else {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    this.reload();
    return true;
  }
}

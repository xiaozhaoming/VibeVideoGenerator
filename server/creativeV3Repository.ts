import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { CreativeProjectSpecV3 } from '../src/domain/creativeProjectV3.js';
import { validateCreativeProjectSpecV3 } from '../src/domain/creativeProjectV3.js';

const PROJECT_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

export class CreativeV3ProjectRepository {
  readonly rootDirectory: string;

  constructor(rootDirectory = process.env.CREATIVE_V3_PROJECT_DIR || resolve(process.cwd(), '.data/creative-projects-v3')) {
    this.rootDirectory = resolve(rootDirectory);
  }

  private pathFor(id: string): string {
    if (!PROJECT_ID_PATTERN.test(id)) throw new Error('Project ID contains unsupported characters.');
    return join(this.rootDirectory, id + '.json');
  }

  async save(value: unknown): Promise<CreativeProjectSpecV3> {
    const validation = validateCreativeProjectSpecV3(value);
    if (!validation.valid) {
      throw new Error('Cannot persist invalid V3 project: ' + validation.issues.map(issue => issue.path).join(', '));
    }
    const project = value as CreativeProjectSpecV3;
    const filePath = this.pathFor(project.id);
    await mkdir(this.rootDirectory, { recursive: true });
    const temporaryPath = join(this.rootDirectory, '.' + project.id + '.' + randomUUID() + '.tmp');
    try {
      await writeFile(temporaryPath, JSON.stringify(project, null, 2) + '\n', { encoding: 'utf8', flag: 'wx', mode: 0o600 });
      await rename(temporaryPath, filePath);
    } catch (error) {
      await unlink(temporaryPath).catch(() => undefined);
      throw error;
    }
    return project;
  }

  async get(id: string): Promise<CreativeProjectSpecV3 | null> {
    const filePath = this.pathFor(id);
    try {
      const raw = await readFile(filePath, 'utf8');
      const value: unknown = JSON.parse(raw);
      const validation = validateCreativeProjectSpecV3(value);
      if (!validation.valid) throw new Error('Stored V3 project is invalid: ' + validation.issues.map(issue => issue.path).join(', '));
      return value as CreativeProjectSpecV3;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  async list(): Promise<CreativeProjectSpecV3[]> {
    let names: string[];
    try { names = await readdir(this.rootDirectory); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw error;
    }
    const projects: CreativeProjectSpecV3[] = [];
    for (const name of names.filter(item => item.endsWith('.json'))) {
      const id = name.slice(0, -5);
      if (!PROJECT_ID_PATTERN.test(id)) continue;
      const project = await this.get(id);
      if (project) projects.push(project);
    }
    return projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async delete(id: string): Promise<boolean> {
    try {
      await unlink(this.pathFor(id));
      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
      throw error;
    }
  }
}

import type { AspectRatioToken } from '../types/common';
import type {
  AspectRatioPolicy,
  CreativeSkillManifest,
  RendererManifest,
  SceneVisualIntent,
  VisualGrammarManifest,
  VisualGrammarSelection,
} from '../types/creativeSystem';

interface VersionedManifest {
  id: string;
  version: string;
}

class VersionedManifestRegistry<T extends VersionedManifest> {
  private readonly entries = new Map<string, T>();

  constructor(private readonly registryName: string) {}

  register(manifest: T): void {
    const id = manifest.id.trim();
    const version = manifest.version.trim();
    if (!id || !version) {
      throw new Error(`${this.registryName} manifest requires a non-empty id and version.`);
    }

    const key = `${id}@${version}`;
    if (this.entries.has(key)) {
      throw new Error(`${this.registryName} manifest already registered: ${key}`);
    }
    this.entries.set(key, manifest);
  }

  get(id: string, version?: string): T | undefined {
    if (version) return this.entries.get(`${id}@${version}`);
    const matches = this.list().filter((entry) => entry.id === id);
    // Never guess which version the author meant.
    return matches.length === 1 ? matches[0] : undefined;
  }

  list(): T[] {
    return [...this.entries.values()];
  }
}

/** Registry for production methods and domain-specific creative expertise. */
export class SkillRegistry extends VersionedManifestRegistry<CreativeSkillManifest> {
  constructor() {
    super('Skill');
  }
}

/** Registry for style systems. A grammar is deliberately not a renderer. */
export class VisualGrammarRegistry extends VersionedManifestRegistry<VisualGrammarManifest> {
  constructor() {
    super('Visual grammar');
  }
}

export interface RendererRequest {
  requiredCapabilities?: string[];
  preferredRendererIds?: string[];
  fallbackRendererIds?: string[];
  aspectRatio?: AspectRatioToken;
}

export interface RendererCandidateReport {
  rendererId: string;
  version: string;
  missingCapabilities: string[];
  supportsAspectRatio: boolean;
}

export type RendererResolution =
  | {
      status: 'matched';
      renderer: RendererManifest;
      requiredCapabilities: string[];
      candidates: RendererCandidateReport[];
    }
  | {
      status: 'unmatched';
      requiredCapabilities: string[];
      candidates: RendererCandidateReport[];
      reason: string;
    };

/**
 * Capability catalogue and resolver. This registry does not dynamically load or
 * execute renderer code; execution adapters are a separate integration step.
 */
export class RendererRegistry extends VersionedManifestRegistry<RendererManifest> {
  constructor() {
    super('Renderer');
  }

  resolve(request: RendererRequest): RendererResolution {
    const requiredCapabilities = [...new Set(request.requiredCapabilities ?? [])].sort();
    const preferred = request.preferredRendererIds ?? [];
    const fallbacks = request.fallbackRendererIds ?? [];

    const candidates = this.list().map((renderer) => {
      const missingCapabilities = requiredCapabilities.filter(
        (capability) => !renderer.capabilities.includes(capability)
      );
      const supportsAspectRatio =
        !request.aspectRatio ||
        !renderer.supportedAspectRatios ||
        renderer.supportedAspectRatios.some((ratio) => ratio === request.aspectRatio);

      return {
        renderer,
        report: {
          rendererId: renderer.id,
          version: renderer.version,
          missingCapabilities,
          supportsAspectRatio,
        },
      };
    });

    const eligible = candidates.filter(
      ({ report }) => report.missingCapabilities.length === 0 && report.supportsAspectRatio
    );

    const preferenceRank = (id: string): number => {
      const preferredIndex = preferred.indexOf(id);
      if (preferredIndex >= 0) return preferredIndex;
      const fallbackIndex = fallbacks.indexOf(id);
      if (fallbackIndex >= 0) return preferred.length + fallbackIndex;
      return preferred.length + fallbacks.length + 1;
    };

    eligible.sort((a, b) => {
      const rankDifference =
        preferenceRank(a.renderer.id) - preferenceRank(b.renderer.id);
      if (rankDifference !== 0) return rankDifference;
      const priorityDifference = (a.renderer.priority ?? 100) - (b.renderer.priority ?? 100);
      if (priorityDifference !== 0) return priorityDifference;
      return a.renderer.id.localeCompare(b.renderer.id);
    });

    const candidateReports = candidates.map(({ report }) => report);
    if (eligible.length > 0) {
      return {
        status: 'matched',
        renderer: eligible[0].renderer,
        requiredCapabilities,
        candidates: candidateReports,
      };
    }

    const ratioNote = request.aspectRatio ? ` and aspect ratio ${request.aspectRatio}` : '';
    const capabilityNote = requiredCapabilities.length
      ? requiredCapabilities.join(', ')
      : 'no explicit capabilities';
    return {
      status: 'unmatched',
      requiredCapabilities,
      candidates: candidateReports,
      reason:
        `No registered renderer satisfies [${capabilityNote}]${ratioNote}. ` +
        'Add a compatible renderer adapter or revise the visual intent; do not silently downgrade.',
    };
  }
}

function getAspectRatioPolicyMismatch(
  policy: AspectRatioPolicy | undefined,
  selectedRatio: AspectRatioToken
): string | undefined {
  if (!policy) return undefined;
  if (policy.mode === 'fixed' && policy.value !== selectedRatio) {
    return `requires ${policy.value}, but the selected output is ${selectedRatio}`;
  }
  if (policy.mode === 'adaptive' && policy.allowed?.length && !policy.allowed.includes(selectedRatio)) {
    return `${selectedRatio} is outside this selection's allowed ratios (${policy.allowed.join(', ')})`;
  }
  if (policy.mode === 'variants' && !policy.values.includes(selectedRatio)) {
    return `${selectedRatio} is outside this selection's variants (${policy.values.join(', ')})`;
  }
  return undefined;
}

export function resolveSceneRenderer(
  intent: VisualGrammarSelection | SceneVisualIntent,
  aspectRatio: AspectRatioToken,
  registry: RendererRegistry
): RendererResolution {
  const policyMismatch = getAspectRatioPolicyMismatch(intent.aspectRatioPolicy, aspectRatio);
  if (policyMismatch) {
    return {
      status: 'unmatched',
      requiredCapabilities: [...new Set(intent.requiredCapabilities ?? [])].sort(),
      candidates: [],
      reason: `Visual grammar "${intent.id}" constraint: ${policyMismatch}`,
    };
  }
  return registry.resolve({
    requiredCapabilities: intent.requiredCapabilities,
    preferredRendererIds: intent.preferredRendererIds,
    fallbackRendererIds: intent.fallbackRendererIds,
    aspectRatio,
  });
}

/**
 * This is the only renderer currently implemented by the application.
 * New manifests must not be registered until their execution adapters exist.
 */
export function createDefaultRendererRegistry(): RendererRegistry {
  const registry = new RendererRegistry();
  registry.register({
    kind: 'renderer',
    id: 'canvas-2d',
    version: '1',
    label: 'Canvas 2D',
    description: '现有 VibeProject 场景与 drawCode 的 Canvas 2D 渲染路径。',
    capabilities: ['canvas-2d', 'vibe-scene-v1', 'drawcode-v1', 'frame-seek'],
    supportedAspectRatios: ['16:9', '9:16', '3:4', '1:1'],
    priority: 100,
    executionKind: 'in-process',
  });
  return registry;
}

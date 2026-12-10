import type { AspectRatio } from '../types/common';
import type { AudioSpec, CreativeProjectSpecV3, Shot, Timeline } from '../domain/creativeProjectV3';

export interface RendererAdapterManifest { id: string; version: string; label: string; description: string; capabilities: string[]; supportedAspectRatios: AspectRatio[]; previewFidelity: 'native' | 'approximate'; }
export interface RendererFrameContext { project: CreativeProjectSpecV3; shot: Shot; timeSec: number; width: number; height: number; }
export interface RendererAdapter { manifest: RendererAdapterManifest; renderFrame: (ctx: CanvasRenderingContext2D, input: RendererFrameContext) => void; }
export interface AudioComposerAdapterManifest { id: string; version: string; label: string; description: string; capabilities: string[]; maxDurationSec: number; }
export interface AudioComposerContext { audioSpec: AudioSpec; durationSec: number; sampleRate?: number; timeline?: Timeline; }
export interface AudioComposerAdapter { manifest: AudioComposerAdapterManifest; compose: (input: AudioComposerContext) => Promise<AudioBuffer>; }
export interface AdapterResolution<T> { status: 'matched' | 'unmatched'; adapter?: T; requiredCapabilities: string[]; candidates: Array<{ id: string; missingCapabilities: string[] }>; reason?: string; }

class CapabilityRegistry<T extends { manifest: { id: string; capabilities: string[] } }> {
  protected readonly adapters = new Map<string, T>();
  register(adapter: T): void {
    const id = adapter.manifest.id.trim();
    if (!id) throw new Error('Adapter id cannot be empty.');
    if (this.adapters.has(id)) throw new Error('Adapter already registered: ' + id);
    this.adapters.set(id, adapter);
  }
  get(id: string): T | undefined { return this.adapters.get(id); }
  list(): T[] { return Array.from(this.adapters.values()); }
  resolve(required: string[], preferred: string[] = []): AdapterResolution<T> {
    const requiredCapabilities = Array.from(new Set(required.filter(Boolean))).sort();
    const candidates = this.list().map(adapter => {
      const supported = new Set(adapter.manifest.capabilities);
      return { adapter, missingCapabilities: requiredCapabilities.filter(capability => !supported.has(capability)) };
    });
    const eligible = candidates.filter(candidate => candidate.missingCapabilities.length === 0);
    eligible.sort((a, b) => {
      const ai = preferred.indexOf(a.adapter.manifest.id);
      const bi = preferred.indexOf(b.adapter.manifest.id);
      const ar = ai < 0 ? Number.MAX_SAFE_INTEGER : ai;
      const br = bi < 0 ? Number.MAX_SAFE_INTEGER : bi;
      return ar - br || a.adapter.manifest.id.localeCompare(b.adapter.manifest.id);
    });
    if (eligible.length) return {
      status: 'matched', adapter: eligible[0].adapter, requiredCapabilities,
      candidates: candidates.map(candidate => ({ id: candidate.adapter.manifest.id, missingCapabilities: candidate.missingCapabilities })),
    };
    return {
      status: 'unmatched', requiredCapabilities,
      candidates: candidates.map(candidate => ({ id: candidate.adapter.manifest.id, missingCapabilities: candidate.missingCapabilities })),
      reason: 'No executable adapter provides every required capability. No silent fallback is allowed.',
    };
  }
}
export class RendererAdapterRegistry extends CapabilityRegistry<RendererAdapter> {
  resolveForShot(shot: Shot, project: CreativeProjectSpecV3): AdapterResolution<RendererAdapter> {
    const intent = shot.visualIntent;
    const required = Array.from(new Set(['canvas-2d', ...(intent?.requiredCapabilities ?? project.visualSpec.requiredCapabilities)]));
    const preferred = intent?.preferredRendererIds?.length ? intent.preferredRendererIds : project.visualSpec.preferredRendererIds;
    const resolution = this.resolve(required, preferred);
    if (resolution.status === 'matched' && resolution.adapter
      && !resolution.adapter.manifest.supportedAspectRatios.includes(project.brief.aspectRatio)) {
      return { ...resolution, status: 'unmatched', adapter: undefined, reason: 'Selected renderer does not support ' + project.brief.aspectRatio + '.' };
    }
    return resolution;
  }
}
export class AudioComposerAdapterRegistry extends CapabilityRegistry<AudioComposerAdapter> {
  resolveForSpec(audioSpec: AudioSpec): AdapterResolution<AudioComposerAdapter> {
    return this.resolve(audioSpec.requiredCapabilities, audioSpec.preferredComposerIds);
  }
}

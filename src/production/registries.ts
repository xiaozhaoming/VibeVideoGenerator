import type { RendererAdapter, AudioComposerAdapter } from './adapterRegistry';
import { RendererAdapterRegistry, AudioComposerAdapterRegistry } from './adapterRegistry';
import { editorialCanvasRenderer, diagramCanvasRenderer } from './visual/canvasRendererAdapters';
import { proceduralAudioComposer } from './audio/proceduralAudioComposer';

export interface ProductionRegistries { renderers: RendererAdapterRegistry; composers: AudioComposerAdapterRegistry; }

/** Only executable, locally implemented adapters are registered. */
export function createProductionRegistries(): ProductionRegistries {
  const renderers = new RendererAdapterRegistry();
  const composers = new AudioComposerAdapterRegistry();
  const rendererAdapters: RendererAdapter[] = [editorialCanvasRenderer, diagramCanvasRenderer];
  const audioAdapters: AudioComposerAdapter[] = [proceduralAudioComposer];
  rendererAdapters.forEach(adapter => renderers.register(adapter));
  audioAdapters.forEach(adapter => composers.register(adapter));
  return { renderers, composers };
}

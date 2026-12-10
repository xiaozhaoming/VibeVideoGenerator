import express from 'express';
import { ThinkingLevel, Type, type GenerateContentParameters } from '@google/genai';
import { generateContentWithRetry, type GenerateContentClient } from './geminiResilience.js';
import type { HermesTaskKind } from './hermesRuntimeBridge.js';
import { validateCreativeProjectSpecV3 } from '../src/domain/creativeProjectV3.js';
import { assembleCreativeProjectV3 } from '../src/domain/creativePipeline.js';
import { CreativeV3ProjectRepository } from './creativeV3Repository.js';
import type { CreativeBrief, ConceptArchitecture, CreativeDirectionProposal, ResearchPack, Storyboard } from '../src/domain/creativeProjectV3.js';

export interface CreativeV3RouteOptions {
  getAiClient: (roleId: string, taskKind: HermesTaskKind) => GenerateContentClient;
  modelName: string;
  projectRepository?: CreativeV3ProjectRepository;
}
const O = Type.OBJECT;
const S = Type.STRING;
const N = Type.NUMBER;
const A = Type.ARRAY;

const researchSchema = {
  type: O,
  properties: {
    researchPack: {
      type: O,
      properties: {
        facts: { type: A, items: { type: O, properties: {
          id: { type: S }, statement: { type: S }, sources: { type: A, items: { type: O, properties: {
            title: { type: S }, url: { type: S }, publisher: { type: S },
          }, required: ['title'] } }, confidence: { type: S }, verificationNotes: { type: S },
        }, required: ['id', 'statement', 'sources', 'confidence'] } },
        arguments: { type: A, items: { type: S } },
        unresolvedQuestions: { type: A, items: { type: S } },
      }, required: ['facts', 'arguments', 'unresolvedQuestions'],
    },
    conceptArchitecture: {
      type: O,
      properties: {
        coreQuestion: { type: S }, editorialThesis: { type: S }, audienceTransformation: { type: S },
        conceptMap: { type: A, items: { type: O, properties: { concept: { type: S }, explanation: { type: S }, relation: { type: S } }, required: ['concept', 'explanation'] } },
        argumentPath: { type: A, items: { type: O, properties: { step: { type: S }, purpose: { type: S } }, required: ['step', 'purpose'] } },
        emotionalArc: { type: A, items: { type: O, properties: { phase: { type: S }, emotion: { type: S }, intensity: { type: N }, rationale: { type: S } }, required: ['phase', 'emotion', 'intensity'] } },
        analogyBoundaries: { type: A, items: { type: S } },
      }, required: ['coreQuestion', 'editorialThesis', 'audienceTransformation', 'conceptMap', 'argumentPath', 'emotionalArc', 'analogyBoundaries'],
    },
  }, required: ['researchPack', 'conceptArchitecture'],
};

const directionSchema = {
  type: O,
  properties: {
    directions: { type: A, minItems: 3, maxItems: 3, items: { type: O, properties: {
      direction: { type: O, properties: {
        id: { type: S }, name: { type: S }, rationale: { type: S }, editorialThesis: { type: S },
        audienceOutcome: { type: S }, narrativeApproach: { type: S },
      }, required: ['id', 'name', 'rationale', 'editorialThesis', 'audienceOutcome', 'narrativeApproach'] },
      visualSpec: { type: O, properties: {
        masterSystem: { type: O, properties: {
          intent: { type: S }, grammarId: { type: S }, grammarVersion: { type: S },
          parameters: { type: O, properties: {
            visualLanguage: { type: S }, composition: { type: S }, material: { type: S },
            typography: { type: S }, motion: { type: S }, camera: { type: S }, palette: { type: S },
          } }, 
        }, required: ['intent', 'grammarId', 'parameters'] },
        requiredCapabilities: { type: A, items: { type: S } },
        preferredRendererIds: { type: A, items: { type: S } },
        previewFidelity: { type: S, enum: ['native', 'approximate', 'concept-only'] },
      }, required: ['masterSystem', 'requiredCapabilities', 'preferredRendererIds', 'previewFidelity'] },
      audioSpec: { type: O, properties: {
        brief: { type: S }, narrativePurpose: { type: S },
        emotionalArc: { type: A, items: { type: O, properties: { timeSec: { type: N }, emotion: { type: S }, intensity: { type: N } }, required: ['timeSec', 'emotion', 'intensity'] } },
        grammar: { type: O, properties: { id: { type: S }, version: { type: S }, parameters: { type: O, properties: {
          genre: { type: S }, harmonicLanguage: { type: S }, texture: { type: S }, productionAesthetic: { type: S },
        } } }, required: ['id', 'parameters'] },
        arrangement: { type: A, items: { type: O, properties: {
          id: { type: S }, label: { type: S }, startSec: { type: N }, durationSec: { type: N }, intent: { type: S },
        }, required: ['id', 'label', 'startSec', 'durationSec', 'intent'] } },
        tempo: { type: O, properties: { strategy: { type: S }, bpm: { type: N }, meter: { type: S } }, required: ['strategy'] },
        instrumentation: { type: A, items: { type: O, properties: { role: { type: S }, timbre: { type: S }, notes: { type: S } }, required: ['role', 'timbre'] } },
        motifs: { type: A, items: { type: O, properties: { id: { type: S }, description: { type: S }, appearances: { type: A, items: { type: N } } }, required: ['id', 'description', 'appearances'] } },
        foley: { type: A, items: { type: O, properties: { id: { type: S }, intent: { type: S }, shotIds: { type: A, items: { type: S } } }, required: ['id', 'intent', 'shotIds'] } },
        voice: { type: O, properties: { strategy: { type: S }, brief: { type: S } }, required: ['strategy'] },
        cues: { type: A, items: { type: O, properties: { shotId: { type: S }, cue: { type: S }, offsetSec: { type: N } }, required: ['shotId', 'cue', 'offsetSec'] } },
        mixTarget: { type: O, properties: { loudnessLufs: { type: N }, truePeakDbfs: { type: N }, notes: { type: A, items: { type: S } } }, required: ['notes'] },
        requiredCapabilities: { type: A, items: { type: S } },
        preferredComposerIds: { type: A, items: { type: S } },
      }, required: ['brief', 'narrativePurpose', 'emotionalArc', 'grammar', 'arrangement', 'tempo', 'instrumentation', 'motifs', 'foley', 'voice', 'cues', 'mixTarget', 'requiredCapabilities', 'preferredComposerIds'] },
    }, required: ['direction', 'visualSpec', 'audioSpec'] } },
  }, required: ['directions'],
};

const storyboardSchema = {
  type: O,
  properties: {
    title: { type: S },
    storyboard: { type: O, properties: {
      totalDurationSec: { type: N }, pacingNotes: { type: A, items: { type: S } },
      shots: { type: A, items: { type: O, properties: {
        id: { type: S }, order: { type: Type.INTEGER }, purpose: { type: S },
        narrationOrText: { type: S }, visualDescription: { type: S }, durationSec: { type: N },
        transitionOut: { type: O, properties: { kind: { type: S }, durationSec: { type: N }, intent: { type: S } } },
        visualIntent: { type: O, properties: {
          grammarId: { type: S }, grammarVersion: { type: S },
          parameters: { type: O, properties: { composition: { type: S }, motion: { type: S }, lighting: { type: S }, subject: { type: S }, camera: { type: S } } },
          requiredCapabilities: { type: A, items: { type: S } }, preferredRendererIds: { type: A, items: { type: S } },
          previewFidelity: { type: S, enum: ['native', 'approximate', 'concept-only'] },
        } },
        audioCues: { type: A, items: { type: O, properties: {
          id: { type: S }, kind: { type: S }, intent: { type: S }, offsetSec: { type: N }, durationSec: { type: N }, assetRef: { type: S },
        }, required: ['id', 'kind', 'intent', 'offsetSec'] } },
        annotations: { type: O, properties: { informationDensity: { type: S }, visualMeaning: { type: S }, factualDependency: { type: S } } },
      }, required: ['id', 'order', 'purpose', 'narrationOrText', 'visualDescription', 'durationSec', 'visualIntent', 'audioCues', 'annotations'] } },
    }, required: ['totalDurationSec', 'pacingNotes', 'shots'] },
  }, required: ['title', 'storyboard'],
};

/**
 * Direction-preview variant: exactly one representative shot.
 *
 * The route rejects anything but a single shot, but the shared schema placed
 * no bound on `shots`, so the model had no way to know and returned four. The
 * count is now stated in the schema itself (and therefore in the generated
 * prompt contract) instead of living only in prose the model can ignore.
 */
const singleShotStoryboardSchema = {
  ...storyboardSchema,
  properties: {
    ...storyboardSchema.properties,
    storyboard: {
      ...storyboardSchema.properties.storyboard,
      properties: {
        ...storyboardSchema.properties.storyboard.properties,
        shots: {
          ...storyboardSchema.properties.storyboard.properties.shots,
          minItems: 1,
          maxItems: 1,
        },
      },
    },
  },
};

function isObject(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function parseJson<T>(text: string | null | undefined, label: string): T {
  if (!text?.trim()) throw new Error(label + '未返回结构化 JSON。');
  try { return JSON.parse(text.trim()) as T; }
  catch { throw new Error(label + '返回的内容不是有效 JSON。'); }
}
function validateBrief(input: unknown): CreativeBrief {
  if (!isObject(input)) throw new Error('brief 必须是对象。');
  const topic = typeof input.topic === 'string' ? input.topic.trim() : '';
  if (!topic) throw new Error('brief.topic 不能为空。');
  const duration = Number(input.targetDurationSec ?? 60);
  if (!Number.isFinite(duration) || duration < 5 || duration > 180) throw new Error('targetDurationSec 必须在 5–180 秒之间。');
  const shotDensity = input.shotDensity === undefined ? 'adaptive' : String(input.shotDensity);
  if (!['adaptive', 'balanced', 'dense', 'very-dense'].includes(shotDensity)) throw new Error('shotDensity 必须是 adaptive、balanced、dense 或 very-dense。');
  const aspectRatio = String(input.aspectRatio ?? '16:9');
  if (!['16:9', '9:16', '3:4', '1:1'].includes(aspectRatio)) throw new Error('当前已实现的输出比例为 16:9、9:16、3:4、1:1。');
  return {
    topic,
    audience: typeof input.audience === 'string' && input.audience.trim() ? input.audience.trim() : '由编导结合主题推断，并在策划中标注',
    intendedOutcome: typeof input.intendedOutcome === 'string' && input.intendedOutcome.trim() ? input.intendedOutcome.trim() : '帮助观众形成一个清晰、可复述的理解或感受',
    targetDurationSec: duration, shotDensity: shotDensity as CreativeBrief['shotDensity'], aspectRatio: aspectRatio as CreativeBrief['aspectRatio'],
    platform: typeof input.platform === 'string' ? input.platform : undefined,
    constraints: Array.isArray(input.constraints) ? input.constraints.filter((item): item is string => typeof item === 'string') : [],
  };
}
function validateResearchConcept(value: unknown): asserts value is { researchPack: ResearchPack; conceptArchitecture: ConceptArchitecture } {
  if (!isObject(value) || !isObject(value.researchPack) || !Array.isArray(value.researchPack.facts)
    || !isObject(value.conceptArchitecture) || typeof value.conceptArchitecture.editorialThesis !== 'string') {
    throw new Error('研究与概念架构输出不完整。');
  }
}
function validateDirections(value: unknown, minimumCount = 2): asserts value is { directions: CreativeDirectionProposal[] } {
  if (!isObject(value) || !Array.isArray(value.directions) || value.directions.length < minimumCount) throw new Error('至少需要 ' + minimumCount + ' 个创意方向进行比较。');
  for (let index = 0; index < value.directions.length; index++) {
    const candidate = value.directions[index];
    if (!isObject(candidate) || !isObject(candidate.direction) || typeof candidate.direction.id !== 'string'
      || !isObject(candidate.visualSpec) || !isObject(candidate.visualSpec.masterSystem)
      || typeof candidate.visualSpec.masterSystem.grammarId !== 'string'
      || !isObject(candidate.audioSpec) || !isObject(candidate.audioSpec.grammar)
      || typeof candidate.audioSpec.grammar.id !== 'string') {
      throw new Error('第 ' + (index + 1) + ' 个方向缺少独立 VisualSpec 或 AudioSpec。');
    }
  }
}

function shotPacingGuidance(brief: CreativeBrief): string {
  const density = brief.shotDensity ?? 'adaptive';
  const settings: Record<NonNullable<CreativeBrief['shotDensity']>, { average: string; estimate: string; note: string }> = {
    adaptive: {
      average: '由内容自然决定，允许 2–5 秒甚至更长的镜头',
      estimate: '不预设镜头数量',
      note: '论证转折和视觉概念变化处拆镜；关键情绪、空间建立和复杂动作允许长镜头。',
    },
    balanced: {
      average: '约 2.5–5 秒/镜头',
      estimate: Math.ceil(brief.targetDurationSec / 5) + '–' + Math.ceil(brief.targetDurationSec / 2.5) + ' 镜左右',
      note: '兼顾叙事舒展与视觉变化，不要为了凑数拆碎完整动作。',
    },
    dense: {
      average: '约 1.2–2.5 秒/镜头',
      estimate: Math.ceil(brief.targetDurationSec / 2.5) + '–' + Math.ceil(brief.targetDurationSec / 1.2) + ' 镜左右',
      note: '适合快节奏知识短片、丰富视觉类比与多层素材切换；60 秒内容通常可达到几十镜。',
    },
    'very-dense': {
      average: '约 0.7–1.5 秒/镜头',
      estimate: Math.ceil(brief.targetDurationSec / 1.5) + '–' + Math.ceil(brief.targetDurationSec / 0.7) + ' 镜左右',
      note: '高频短切；只有每个切点都带来新信息、构图或视觉动作时才使用，避免无意义闪切。',
    },
  };
  const selected = settings[density];
  return [
    '镜头密度偏好：' + density,
    '建议平均时长：' + selected.average,
    '参考数量区间：' + selected.estimate,
    selected.note,
    '数量区间只是节奏指导，不是 shots 的 min/max 硬约束。不得为了凑数填充空镜或重复镜头；内容需要时允许超出区间，内容较少时也允许低于区间。最终镜头数量由有效信息单元、论证转折、视觉概念变化和情绪节拍决定。',
  ].join('\n');
}

function validateStoryboard(value: unknown): asserts value is { title: string; storyboard: Storyboard } {
  if (!isObject(value) || typeof value.title !== 'string' || !isObject(value.storyboard)
    || !Array.isArray(value.storyboard.shots) || value.storyboard.shots.length === 0) throw new Error('Storyboard 输出为空或不完整。');
}
async function generate<T>(
  options: CreativeV3RouteOptions,
  contents: string,
  systemInstruction: string,
  schema: object,
  roleId: string,
  taskKind: HermesTaskKind,
): Promise<T> {
  const params: GenerateContentParameters = {
    model: options.modelName, contents,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      systemInstruction, responseMimeType: 'application/json',
      responseSchema: schema as any,
    },
  };
  const response = await generateContentWithRetry(options.getAiClient(roleId, taskKind), params);
  return parseJson<T>(response.text, 'Creative V3');
}

export function createCreativeV3Router(options: CreativeV3RouteOptions): express.Router {
  const router = express.Router();
  const repository = options.projectRepository ?? new CreativeV3ProjectRepository();

  router.get('/api/creative/v3/projects', async (_req, res) => {
    try {
      const projects = await repository.list();
      res.json({ projects: projects.map(project => ({
        id: project.id, title: project.title, topic: project.brief.topic,
        updatedAt: project.updatedAt, status: project.productionPlan.status,
        durationSec: project.timeline.durationSec, shotCount: project.storyboard.shots.length,
      })) });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : '读取本地 V3 工程列表失败。' });
    }
  });

  router.get('/api/creative/v3/projects/:projectId', async (req, res) => {
    try {
      const project = await repository.get(req.params.projectId);
      if (!project) { res.status(404).json({ error: '工程不存在。' }); return; }
      res.json({ project });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : '读取 V3 工程失败。' });
    }
  });

  router.post('/api/creative/v3/projects', async (req, res) => {
    const validation = validateCreativeProjectSpecV3(req.body);
    if (!validation.valid) { res.status(422).json({ error: 'CreativeProjectSpec V3 校验失败。', issues: validation.issues }); return; }
    try {
      const project = await repository.save(req.body);
      res.json({ project, persistence: { saved: true, location: 'local-project-repository' } });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : '保存 V3 工程失败。' });
    }
  });

  router.delete('/api/creative/v3/projects/:projectId', async (req, res) => {
    try {
      const deleted = await repository.delete(req.params.projectId);
      res.json({ deleted });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : '删除 V3 工程失败。' });
    }
  });

  router.post('/api/creative/v3/brief', async (req, res) => {
    try {
      const brief = validateBrief(req.body?.brief ?? req.body);
      const output = await generate<{ researchPack: ResearchPack; conceptArchitecture: ConceptArchitecture }>(
        options,
        '创作 Brief：\n' + JSON.stringify(brief, null, 2) + '\n只进行研究和内容架构，不设计视觉或音乐，不写分镜。',
        '你是严谨的 Creative Intelligence 研究编导。先建立事实、论据和概念结构。把可验证事实与推断分开，不可伪造来源；无法确认的出处写入 unresolvedQuestions。尽量给出来源标题与 URL，但来源仍须独立核查。输出核心问题、编辑观点、观众转变、概念关系、论证步骤、情绪弧线和类比边界。视觉与音乐风格留给下一阶段。',
        researchSchema,
        'research-analyst', 'creative_plan',
      );
      validateResearchConcept(output);
      output.researchPack.status = output.researchPack.facts.length ? 'partial' : 'not-started';
      output.researchPack.facts = output.researchPack.facts.map(fact => ({
        ...fact, confidence: 'unverified',
        verificationNotes: [fact.verificationNotes, '来源尚未经过独立核验。'].filter(Boolean).join(' '),
      }));
      res.json({ schemaVersion: 3, brief, ...output });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'V3 Brief 阶段失败' });
    }
  });

  router.post('/api/creative/v3/directions', async (req, res) => {
    try {
      const brief = validateBrief(req.body?.brief);
      const researchPack = req.body?.researchPack as ResearchPack;
      const conceptArchitecture = req.body?.conceptArchitecture as ConceptArchitecture;
      if (!isObject(researchPack) || !isObject(conceptArchitecture)) throw new Error('必须提交 Brief、ResearchPack 和 ConceptArchitecture。');
      const output = await generate<{ directions: CreativeDirectionProposal[] }>(
        options,
        'Brief：\n' + JSON.stringify(brief, null, 2) + '\nResearchPack：\n' + JSON.stringify(researchPack, null, 2) +
          '\nConceptArchitecture：\n' + JSON.stringify(conceptArchitecture, null, 2),
        '你是跨媒介创意总监。输出 3 个真正不同的创作方向。差异必须体现在编辑观点、观众收益和叙事方法，不得只是换色。每个方向分别设计 VisualSpec 和 AudioSpec；二者不能互相推导，只能共同服务内容内核、情绪和节奏目标。VisualSpec描述构图、材质、排版、运动、摄影机、灯光和能力要求；AudioSpec描述流派、和声、音色、配器、情绪曲线、节奏、动机、拟音、人声、段落和混音目标。Grammar ID 均为开放字符串，不得限制在内置预设。当前真实可执行视觉能力包括 canvas-2d、typography、motion-2d、editorial-layout、vector-geometry、data-diagram；执行器为 renderer.editorial-canvas-2d 与 renderer.knowledge-diagram-2d。当前真实可执行音乐能力包括 procedural-synth、basic-harmonic-synthesis、envelope-automation、stereo-mix、synthesized-foley；执行器为 composer.procedural-web-audio。优先在不牺牲内容表达的前提下使用这些能力；若方向确实需要 3D/物理模拟、真实采样库、TTS/人声或 AI 音乐，必须把缺口写入 requiredCapabilities，不得冒称可执行。',
        directionSchema,
        'creative-director', 'preview_directions',
      );
      validateDirections(output);
      const ids = new Set(output.directions.map(item => item.direction.id));
      if (ids.size !== output.directions.length) throw new Error('模型返回重复 direction ID，请重新生成。');
      const editorialSignatures = output.directions.map(item =>
        [item.direction.editorialThesis, item.direction.audienceOutcome, item.direction.narrativeApproach]
          .map(value => value.trim().toLowerCase().replace(/[\\s，。；;,.!?！？]+/g, ''))
          .join('|')
      );
      if (new Set(editorialSignatures).size !== editorialSignatures.length) {
        throw new Error('模型返回的方向在观点、受众收益和叙事方法上存在重复，请重新生成。');
      }
      res.json({ schemaVersion: 3, directions: output.directions });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'V3 方向生成失败' });
    }
  });

  router.post('/api/creative/v3/direction-preview', async (req, res) => {
    try {
      const sourceBrief = validateBrief(req.body?.brief);
      const previewBrief: CreativeBrief = { ...sourceBrief, targetDurationSec: Math.min(8, sourceBrief.targetDurationSec) };
      const researchPack = req.body?.researchPack as ResearchPack;
      const conceptArchitecture = req.body?.conceptArchitecture as ConceptArchitecture;
      const proposal = req.body?.proposal as CreativeDirectionProposal;
      if (!isObject(researchPack) || !isObject(conceptArchitecture)) throw new Error('生成方向样片必须提交 ResearchPack 和 ConceptArchitecture。');
      validateDirections({ directions: [proposal] }, 1);
      const output = await generate<{ title: string; storyboard: Storyboard }>(
        options,
        '方向视觉样片 Brief：\n' + JSON.stringify(previewBrief, null, 2)
          + '\nConceptArchitecture：\n' + JSON.stringify(conceptArchitecture, null, 2)
          + '\n候选 Direction + VisualSpec：\n' + JSON.stringify({ direction: proposal.direction, visualSpec: proposal.visualSpec }, null, 2),
        '你是视觉导演。只为候选方向生成一个代表性单镜头样片。必须忠实继承候选 VisualSpec 的 grammarId 和 requiredCapabilities，不得把 3D/物理模拟要求偷换为 Canvas。只输出一个镜头，体现内容观点与构图、材质、排版、运动、摄影机、灯光和视觉语义。这只是方向比较样片，不是最终分镜。',
        singleShotStoryboardSchema,
        'visual-director', 'preview_directions',
      );
      validateStoryboard(output);
      if (output.storyboard.shots.length !== 1) {
        console.warn(
          `[V3 direction-preview] expected exactly 1 shot, model returned ${output.storyboard.shots.length}`
        );
        throw new Error('方向预览必须且只能生成一个代表性镜头。');
      }
      const previewProject = assembleCreativeProjectV3({
        title: output.title, brief: previewBrief, researchPack, conceptArchitecture, proposal, storyboard: output.storyboard,
      });
      previewProject.direction.selectedByUser = false;
      previewProject.title = output.title + ' · 方向视觉样片';
      previewProject.qualityReport.warnings.push('这是方向比较用的单镜头草稿，不是最终分镜或成片。');
      res.json({ previewProject, persisted: false });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : '方向视觉样片生成失败。' });
    }
  });

  router.post('/api/creative/v3/storyboard', async (req, res) => {
    try {
      const brief = validateBrief(req.body?.brief);
      const researchPack = req.body?.researchPack as ResearchPack;
      const conceptArchitecture = req.body?.conceptArchitecture as ConceptArchitecture;
      const proposal = req.body?.proposal as CreativeDirectionProposal;
      if (!isObject(researchPack) || !isObject(conceptArchitecture)) throw new Error('必须提交研究与概念架构。');
      validateDirections({ directions: [proposal] }, 1);
      const output = await generate<{ title: string; storyboard: Storyboard }>(
        options,
        'Brief：\n' + JSON.stringify(brief, null, 2) + '\nResearchPack：\n' + JSON.stringify(researchPack, null, 2) +
          '\nConceptArchitecture：\n' + JSON.stringify(conceptArchitecture, null, 2) + '\n已确认 Direction：\n' + JSON.stringify(proposal, null, 2),
        '你是电影与知识内容双栖总编导。根据已确认方向生成完整 storyboard。镜头数量由论证/叙事结构与信息密度决定，不设固定上限或固定数量；允许几十个镜头，允许长镜头、留白、非线性和多段结构。\n' + shotPacingGuidance(brief) + '\n镜头时长总和接近目标秒数。每镜说明叙事目的、屏幕文字/旁白、视觉表达、visualIntent 和 audioCues。不要在 storyboard 阶段重新发明 Master Visual System 或 AudioSpec。旁白按题材决定，不作默认。转场与音乐 Cue 服务内容推进，不要机械卡点。',
        storyboardSchema,
        'scriptwriter', 'project_generation',
      );
      validateStoryboard(output);
      const project = assembleCreativeProjectV3({
        id: typeof req.body?.projectId === 'string' ? req.body.projectId : undefined,
        title: output.title, brief, researchPack, conceptArchitecture, proposal, storyboard: output.storyboard,
      });
      const validation = validateCreativeProjectSpecV3(project);
      if (!validation.valid) {
        res.status(422).json({ error: '生成的 CreativeProjectSpec V3 未通过契约校验。', issues: validation.issues });
        return;
      }
      let persistence: { saved: boolean; warning?: string } = { saved: false };
      try { await repository.save(project); persistence.saved = true; }
      catch (persistError) {
        persistence.warning = persistError instanceof Error ? persistError.message : '本地磁盘保存失败。';
        console.error('[Creative V3 Repository]', persistence.warning);
      }
      res.json({ project, persistence });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'V3 Storyboard 构建失败' });
    }
  });

  return router;
}

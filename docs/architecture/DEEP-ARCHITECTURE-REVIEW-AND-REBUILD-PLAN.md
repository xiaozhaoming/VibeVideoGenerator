# VibeFrame 前后端深度架构 Review 与重构决策

**Review 基线**：f91a7d31d86d4d4cecabe7cdff3e2b09d4e42c53（feat/creative-system-v2）  
**目标**：对照已讨论的 Creative Intelligence / CreativeSpec / Visual & Audio / Production Orchestration 架构，判断现有代码哪些可以复用、哪些只是协议占位、哪些必须重建。  
**决策摘要**：保留现有 React + Vite + Tailwind UI 表现框架；不再沿旧 VibeProject + themeId + AudioStyleId + drawCode 主模型继续堆补丁。需要重建创作域模型、编导流水线、视觉与音频规格/注册表/执行适配器，以及生产编排层。

---

## 1. Review 范围与结论

本次 Review 检查了以下关键路径：

- 前端：src/App.tsx、AiDirectorPanel.tsx、MockStyleGallery.tsx、AudioStyleSelector.tsx、SceneInspector.tsx、TopBar.tsx。
- 前端领域/执行代码：vibe.ts、creativeSystem.ts、presets.ts、audioStyles.ts、audio.ts、renderer.ts、creativeRegistry.ts、beatMap.ts。
- 后端：server.ts、server/skillRegistry.ts、server/hermesProvider.ts、Hermes runtime bridge 相关文件。
- 架构文档：CREATIVE_SYSTEM_V2.md、LOCAL-HERMES-LLM-INTEGRATION.md、HERMES-V2-HANDOFF.md。

### 总结

当前并不是“新架构已经完整落地，只差丰富样式”。更准确的状态是：

1. 已有开放式 CreativeSpec / Skill / Visual Grammar / Renderer 的部分类型与注册表原型。
2. 当前真正运行的创作主链仍然是早期 VibeProject 模型和五个同步 /api/ai/* 端点。
3. 视觉执行仍由单一 Canvas 2D renderer 直接读取旧 themeId / drawCode。
4. 音频执行仍由四个固定 AudioStyle preset 驱动，没有独立 AudioSpec、Audio Grammar Registry 或 Composer Adapter。
5. 新 CreativeSpec 没有贯穿服务端生成、预览、最终工程与音频编排；视觉 Grammar 字段在现有 AI 生成 schema 中也没有闭环。
6. UI 表现层可保留，但 App 组件承担了过多应用编排和模型 DTO 转换职责，应拆分为薄 UI + application state/use cases。

因此建议进入一次明确的架构重构，而不是继续对旧主模型做小修补。

---

## 2. 关键结构性问题（按优先级）

### P0 — 视觉 Grammar 没有进入真实 Renderer 执行链

证据：

- src/engine/creativeRegistry.ts 定义了 VisualGrammarRegistry 和 RendererRegistry，但 Registry 是内存目录/能力解析器，不是执行器。
- createDefaultRendererRegistry() 目前只登记真实的 canvas-2d。
- src/engine/renderer.ts 的 renderProjectFrame() 仍直接按 project.themeId 读取 STYLE_THEMES，再调用 Canvas 绘制；它没有根据 scene.visualIntent 或项目 Grammar Selection 调度 Renderer Adapter。
- MockStyleGallery.tsx 可以对带视觉意图的方案做 capability check，但通过检查后仍调用 renderMockPreview() 的 Canvas 路径。该机制更像预览前的能力提示，并未成为生产执行分派。

结论：现在存在“Grammar/Renderer 的类型与能力解析”，但还没有“Grammar → Renderer Adapter → Frame/Media Output”的生产执行链。

重构要求：

- 定义真正可执行的 RendererAdapter 契约，例如 prepare / renderFrame 或 renderSequence / dispose。
- Registry 只能登记已实现并通过验收的 Adapter；Manifest 不等于执行能力。
- Production Orchestrator 根据 VisualSpec 和 requiredCapabilities 解析 Adapter，生成 RenderPlan。
- Canvas 2D 作为第一个真实 Adapter 保留，但不再拥有全局主模型的定义权。
- 未匹配能力 fail-closed：明确报告缺失能力，不允许静默转成另一种画面。

### P0 — 音频仍是封闭的初版预设系统

证据：

- src/types/vibe.ts 中 AudioStyleId 仍是四个固定 ID。
- src/engine/audioStyles.ts 的 AUDIO_STYLE_PRESETS 是四套固定乐器/音阶/和弦/混响参数。
- getRecommendedAudioStyleForTheme() 把视觉主题映射到音乐预设，形成不应存在的主题耦合。
- src/components/AudioStyleSelector.tsx 只展示 AUDIO_STYLE_LIST 固定列表。
- src/engine/audio.ts 中大量合成器函数按固定 AudioStyleId 分支，未知 ID 还会回退到 monument-valley。
- 当前 CreativeSpecV2 只有 visual，没有对等的 audio 规格；VibeProject 保存的是旧 audioStyleId / bpm / etherealVocal。

结论：音乐仍是旧版四预设 Web Audio 合成器，没有成为独立的创作规格与生产子系统。

重构要求：

- 新增独立 AudioSpec：音乐叙事目的、情绪曲线、风格/流派语法、配器/音色、节奏策略、主题动机、拟音、旁白/人声策略、段落/转场 Cue、混音与交付要求。
- 新增开放式 AudioGrammarRegistry，与 Visual Grammar 完全解耦。
- 新增真实的 AudioComposerAdapter / Composer Registry：程序化合成、采样库、外部音乐生成/音频资产等能力按实际实现登记。
- 把当前四套 preset 迁移为一个 Legacy Procedural Composer 的示例配置，而不是未来全局枚举。
- 移除“视觉 theme 推导音乐 style”的主路径；视觉与音乐由导演根据同一个内容/情绪内核分别设计，再在时间轴上协同。
- 未支持的音乐能力应报告缺口，而不是把未知 Style ID 静默回退到固定配乐。

### P0 — AI 生成契约仍被旧五个主题锁住

证据：

- server.ts 的 /api/ai/generate-mocks schema 仍要求 themeId，并用五个固定主题 enum 限制 AI 输出。
- Prompt 虽然要求三种方向有不同叙事，但输出 schema 没有 visualGrammar 或独立 audioSpec / audioGrammar。
- App.tsx 的 handleGenerateMocks() 使用 Map<StyleThemeId, MockStyleOption> 按主题合并模型结果；不同的创意方向只要同属一个主题就会被覆盖/合并。
- MockStyleOption 的 visualGrammar 等字段是可选的，但当前 AI 响应 schema 未要求生成它们，故通常不会形成完整视觉规格。
- handleConfirmMockAndBuild() 在前端手工拼装 creativeSpec；其中 grammarSelections 依赖 Mock 返回 Grammar，而音频规格没有写入。

结论：模型仍在生成“旧主题卡片”，不是生成可执行的独立视觉/音乐创作方案。CreativeSpec 的持久化是后置补写，不能替代后端编导流水线产出。

重构要求：

- 创意方向使用稳定的 directionId，不再按 themeId 去重。
- 方向输出至少包含：Editorial Thesis、Audience Outcome、Narrative Approach、VisualSpec/Visual Grammar Selection、AudioSpec/Audio Grammar Selection、各能力要求和预览 Fidelity。
- themeId 只能作为 Legacy Canvas Adapter 的兼容参数，不得成为 Creative Direction 的必填分类。
- CreativeSpec 必须由后端 pipeline 生成、验证、持久化和版本化；前端只负责确认、展示与提交用户修改。

### P1 — 前后端领域模型是旧 VibeProject 与新 CreativeSpec 的双轨状态

证据：

- src/types/vibe.ts 仍以封闭的 StyleThemeId / AudioStyleId / VisualModuleType / SceneRole 作为中心类型。
- VibeScene 的 role 是 hook/analogy/core/outro 固定枚举，visualType 也是固定模块枚举。
- CreativeSpecV2 是额外可选字段，尚未成为 Project/Timeline/Renderer/Audio 的主数据合同。
- App.tsx 既处理 UI state，又负责 API fetch、Mock 数据合并、旧项目转换、音频状态、Timeline 编辑、任务状态和工程拼装。

结论：新旧模型并行存在，但没有明确的 Aggregate Root 和正式迁移边界；前端 App 同时扮演 UI、应用服务和部分领域层。

重构要求：

- 定义新的版本化 CreativeProjectSpec / ProductionProject 主合同，旧 VibeProject 通过明确的 LegacyProjectAdapter 导入。
- Scene/Shot 角色使用开放式 purpose/annotations，不把 hook/analogy/core/outro 当所有内容类型的固定叙事阶段。
- 前端 App 退回 Shell/Composition Root；API Client、workflow use cases、project state、undo/redo、export orchestration 分离。
- 现有编辑器 UI 使用 View Model/DTO，不直接要求知道 Legacy Theme ID 或音频实现枚举。

### P1 — 后端是多个职责集中在 server.ts 的路由型实现

证据：

- server.ts 同时承载 Express 初始化、模式切换、AI prompt、response schema、业务路由、时长/镜头估算、Beat Map quantization 和错误返回。
- server/skillRegistry.ts 是针对五个旧 endpoint 的 Markdown Prompt Registry（targets 是 chat/generate-mocks 等）；它不是 CreativeSkillManifest 的运行时注册系统。
- src/engine/creativeRegistry.ts 中的 Skill/Grammar Registry 与 Server 端 Prompt Skill Registry 并未统一；前者目前没有进入创作 pipeline。
- generate-project 输出仍是 title / bpm / factsSummary / scenes，没有由后端完整生成 ResearchPack、Concept Architecture、Storyboard、VisualSpec、AudioSpec、RenderPlan。

重构要求：

将后端拆成明确的职责边界：

- api/routes：HTTP 输入输出、鉴权/校验、状态码。
- application/use-cases：CreateBrief、ResearchTopic、GenerateDirections、ConfirmDirection、BuildStoryboard、BuildProductionPlan、PatchShot、RenderPreview、ExportProject。
- domain/contracts：CreativeBrief、ResearchPack、ConceptArchitecture、CreativeDirection、Storyboard、VisualSpec、AudioSpec、Timeline、RenderPlan、QualityReport。
- registries：Skill、Visual Grammar、Audio Grammar、Renderer Adapter、Audio Composer Adapter。
- adapters/llm：保留 Hermes Provider 兼容调用，不把业务逻辑放进 Provider。
- adapters/runtime：Hermes Runtime / IPC 单独作为长任务执行通道，不与同步 Provider 混淆。
- production：Renderer Orchestrator、Audio Orchestrator、Compositor、Asset Manager、QA。

### P1 — 前端 UI 可以复用，但 App 与展示组件需要解耦

建议保留的 UI 基础设施：

- React、Vite、Tailwind、Lucide、现有视觉 token 与布局体系。
- TopBar 的三步工作流导航、进度和任务导入/导出入口。
- CanvasStage 的预览容器与缩放/播放交互（内部改成新的 Preview Adapter）。
- SceneTimeline 的时间轴操作、播放头、选择和拖动交互（底层数据改成 Timeline DTO）。
- SceneInspector 的属性检查器布局（字段改为 VisualSpec/AudioSpec 的可扩展 Inspector）。
- ExportModal 的导出参数与交付交互（底层改成 Render Job/Export Profile）。
- ActivityFeedbackBanner、Toast、任务状态和 JSON 导入交互。
- AiDirectorPanel / MockStyleGallery 的布局和交互模式可以沿用，但要替换旧主题/旧音乐卡片数据模型。

需要重构的不是 UI 外壳，而是 UI 绑定的业务合同：

- App.tsx 拆成 Shell + feature containers + application hooks/use cases。
- UI 只提交 Creator Intent / user decisions，不自行拼装 CreativeSpec。
- Gallery 展示 Creative Direction cards，而不是五套 Theme presets。
- Inspector 展示当前项目实际激活的 Grammar/Spec 参数，而不是只提供全局 themeId 与 audioStyleId select。
- Timeline 操作 Shot/Track/Clip DTO，不直接依赖 VibeScene 固定字段。

---

## 3. 建议的新主架构

React UI Shell（保留）
  → typed API + View Models
  → Application Layer（重建：Creative Workflow / Project State / Direction Approval / Render & Export Jobs）
  → Creative Intelligence（重建：Research Pack / Concept Architecture / Editorial Thesis / Audience Outcome / Narrative & Emotional Arc / Creative Direction Generator）
  → Versioned CreativeSpec（新主合同）
  → Production Orchestration（重建：Visual Grammar → Renderer Adapters；Audio Grammar → Audio Composer Adapters；Assets；Timeline；Compositor；QA）
  → Delivery（Preview variants / Final video / Project archive）

### CreativeSpec 主合同建议

不要继续把所有东西塞进旧 VibeProject。建议引入新 schema version（例如 CreativeProjectSpecV3），至少包含：

- brief：题材、受众、目标、时长、平台、约束。
- researchPack：事实/论据/来源/可信度/待核验项。
- conceptArchitecture：核心问题、编辑观点、观众转变、概念结构、论证路径、情绪弧线、类比边界。
- direction：用户确认的叙事方向与创意理由。
- storyboard：数量不固定的 Shots、每镜目的、叙事推进、时长与转场。
- visualSpec：Master Visual System、每镜 Visual Intent、Grammar Selection、资产意图、renderer capabilities、preview fidelity。
- audioSpec：全片配乐 brief、音乐情绪弧线、音乐 Grammar、段落结构、BPM/节奏策略、配器/音色、主题动机、拟音、旁白/人声策略、Shot/Transition Cues、混音目标。
- timeline：视频、音乐、旁白、拟音、字幕和图形等独立 tracks、clips、transitions。
- productionPlan：实际 Adapter 解析结果、依赖资产、输出规格与可执行状态。
- qualityReport：事实检查、叙事连贯、画面语义匹配、运动抽检、音画同步、导出检查。

Visual Grammar 与 Audio Grammar 均采用开放式版本化 ID，但与 Renderer/Composer 执行器分开。Grammar 讲“想要怎样表达”，Adapter 讲“当前机器真正能怎么制作”。

---

## 4. Hermes 接入边界：保留已验证的东西

本次 Review 不建议重写 Hermes Provider：

- server/hermesProvider.ts 已存在并承担同步 OpenAI-compatible chat/completions 传输。
- 五个现有 /api/ai/* endpoint 通过 getAiClient() 共享此传输契约。
- Schema → prompt contract、JSON extraction/shape validation 与 corrective retry 属于当前兼容客户端的既有能力。
- HermesGeminiCompatClient 是 Provider compatibility adapter，不是 Hermes Agent Runtime。
- hermesFileIpcBridge /api/runtime/tasks 是另一条异步文件 IPC 任务链；Gatekeeper 消费状态必须按目标机器验收。

新 Application/Creative Pipeline 应调用统一 LLM port（当前实现由 Hermes Provider 适配），而不是各个业务 Service 直接 fetch 模型 URL。需要长时间、多步骤工具工作的 Agent 任务，再显式选择 Runtime Task Adapter。不得把 Provider 和 Agent Runtime 混为一层，也不得破坏已验证的本地执行路径。

---

## 5. 建议的重构顺序

采取垂直切片，避免一次性推倒所有 UI，也避免先造大量空接口。

### Phase A — Domain Contracts & Legacy Boundary

1. 定义版本化 CreativeProjectSpec V3（含 AudioSpec）。
2. 定义 ResearchPack、ConceptArchitecture、Direction、Storyboard/Shot、VisualSpec、AudioSpec、Timeline、RenderPlan、QualityReport。
3. 为旧 VibeProject 写显式 import/migration adapter；新项目不再以旧 VibeProject 作为创作 SSOT。
4. 给每个契约加入结构校验与 fixture tests。

### Phase B — Creative Intelligence Pipeline

1. Brief → ResearchPack → ConceptArchitecture。
2. ConceptArchitecture → 多个真正不同的 Creative Directions。
3. 每个 Direction 同时提出独立 VisualSpec 与 AudioSpec，但两者只在内容/情绪/节奏目标上协作，不互相决定风格。
4. 用户确认 Direction 后生成完整 Storyboard；镜头数量按内容决定，不设固定数量。
5. 保留旧五个 endpoint 的兼容入口，内部逐步委托新 Use Cases。

### Phase C — Visual & Audio Capability Execution

1. 先把目前 Canvas 2D 实现封装成 LegacyCanvasRendererAdapter。
2. 建立真正的 Visual Grammar Manifest 与 Renderer Adapter 执行分派。
3. 把现有 procedural Web Audio 封装成 LegacyProceduralAudioComposerAdapter。
4. 建立 Audio Grammar 与 Audio Composer 注册机制。
5. 新增至少两种可真实运行的视觉语法和两种差异明显的音频编排配置，验证 Registry 不只是元数据目录。
6. 能力缺失时返回 unmatched report，不静默落回旧样式。

### Phase D — Timeline / Compositor / Quality Gates

1. 以统一 Timeline DTO 对齐 video shots、music sections、voiceover、foley、captions 与 transitions。
2. 预览和导出走同一套 Render Plan，避免 Preview 与 Export 两套行为。
3. 建立关键帧抽检、画面语义、时长、节奏、音画同步和资源缺失检查。
4. 输出可审查的 Render Job 和 Quality Report。

### Phase E — UI Rebinding

保持视觉框架和交互习惯不变，逐个把页面数据源切换到新的 API/ViewModel：

1. Step 1 使用 Brief / Research / Concept 工作区。
2. Step 2 展示 Direction cards（每卡有叙事、视觉、音乐方案与真实预览 Fidelity）。
3. Step 3 复用 CanvasStage / SceneTimeline / SceneInspector 交互，但操作新 Timeline / VisualSpec / AudioSpec。
4. 导出 UI 接 Render Job，不直接处理旧 VibeProject 内部字段。
5. 旧工程通过 Migration Adapter 继续导入和编辑。

---

## 6. 验收基准

至少使用三类差异化题材做贯穿测试：

1. 电影化象征叙事：需要空间、光线、象征物和长镜头，检验非旧 Canvas 预设型视觉语法。
2. 自然/物理过程到诗性表达：检验模拟能力声明、能力不足提示和可替代表达是否诚实。
3. 知识解释短片：检验事实、概念结构、图表/模型表达与信息密度。

每类都必须贯通：

- Brief / Research / Concept 输出。
- 至少 2 个内容方向，不是换配色。
- 每个方向都具有独立 VisualSpec 与 AudioSpec。
- 用户选择后两套 Spec 都进入项目持久化。
- Registry 解析到真实 Adapter，或准确报告缺失能力。
- 同一项目 Preview 与 Export 使用一致的执行计划。
- 音轨/视频轨 Cue 对齐可检查。
- 旧 V1/V2 项目仍通过 Migration Adapter 导入。

**版本和发布管理**：这份文档是 Review/重构决策，不改变产品版本号，不代表 Phase A–E 已实现。保持 PR #2 Draft；具体改造应分阶段独立提交并逐步验收。

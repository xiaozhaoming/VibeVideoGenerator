# Hermes 接力单：Creative System V2

> **当前权威执行基线（0.26.0，2026-12-10）：** 正式用户工作台保留 V2；本地所有创意推理与执行必须经 Hermes Agent Runtime，而不是模型 Provider HTTP。下文早期关于 V3 默认工作台或 Hermes Provider 直连的历史描述均被本说明覆盖。当前代码要求配置真实的 HERMES_IPC_INBOUND_DIR / HERMES_IPC_OUTBOUND_DIR，并把 input.orchestration.agentRole 与 input.assignment 交给 Hermes。任务 objective 已按 Agent Role mission 与 task kind 区分，Role Manifest 也包含开放式 handoffArtifacts；V2 任务提示不再伪造阶段进度。目标 Mac 的 Gatekeeper 对 envelope 的解析、模型/工具选择、子 Agent 委派和响应回写仍需实机验收，GitHub CI 不能替代这一步。

目标分支：`feat/creative-system-v2`  
当前远端验收基线：`3bde7daeeae63fcc88f323c5ac147f0cff0cae90`（此后还会叠加本轮 UX / 版本提交）。PR #2 继续以 `feat/local-seat-workbench-v1` 为 base。  
请先比较本地工作树，不要覆盖张三/WorkBuddy 正在使用的本地目录。

## 1. 接管前检查

**不要切换张三当前正在部署的工作目录，也不要在同一个 worktree 里并行改代码。** 建议给 Hermes 建立独立 worktree：

```bash
git fetch origin
git worktree list
git worktree add ../VibeVideoGenerator-hermes-v2 -b feat/creative-system-v2 origin/feat/creative-system-v2
cd ../VibeVideoGenerator-hermes-v2
git status --short
git log --oneline --decorate -8
```

如果本地已存在同名分支或该 worktree，请先核对其路径和 HEAD，再选择一个空目录；不要 reset、clean 或覆盖用户工作区。张三正在使用的原目录保持不动。

## 2. 本轮已落地内容

- Agent Role Manifest 增加可选 `handoffArtifacts`，描述角色应向下游交付的证据或产物类型；这是交接质量提示，不是创作格式或答案模板。
- 工作台任务提示仅显示等待时间和任务范围，不再通过耗时推算阶段百分比。当前没有真实子 Agent 阶段事件流；后续应由 Hermes/Gatekeeper 回传 Runtime events，再接入 UI。

- 新增开放式类型协议：SkillManifest、VisualGrammarManifest、RendererManifest、VisualGrammarSelection、SceneVisualIntent、CreativeSpecV2。
- 新增版本化 SkillRegistry 与 VisualGrammarRegistry。
- 新增基于 required capabilities、画幅、preferred/fallback renderer IDs 的 RendererRegistry。
- 当前默认只登记真实存在的 `canvas-2d`，没有虚构 WebGL/3D/物理模拟已经上线。
- VibeScene 与 MockStyleOption 增加可选视觉意图/Grammar 元数据，旧 JSON 仍兼容。
- 增加测试覆盖风格 ID 开放性、能力匹配、回退、未匹配报告和 Skill 局部画幅限制。
- 更新创作需求单和制作确认单协议，要求 Agent 不把风格和渲染后端绑定，也不把单个 Skill 的限制扩散为全局约束。

## 3. 请你完成的本地验收

```bash
bun install
bun run lint
bun run test
bun run build
```

重点手测：
1. 原 V1 `creative-preview` JSON 能正常导入。
2. 带 `skillIds`、`visualGrammar` 和 scene `visualIntent` 的新 JSON 能正常导入并再次导出确认单。
3. 自定义 Grammar ID（例如 `studio/cinematic-symbolism`）不需要改 enum。
4. 仅要求当前 Canvas 能力时，解析为 `canvas-2d`。
5. 要求 `camera-3d` / `volumetric-light` 时，返回 unmatched 和缺失能力，不假装已渲染。
6. 不选择 Vibe Knowledge Film Skill 时，项目不因它的 16:9 限制而锁定画幅。
7. 原项目 9:16、16:9、3:4、1:1 的编辑和导出行为不回归。

## 4. 不要越界

- 不要为了“架构完整”立刻引入第二套完整时间轴/视频 DSL。
- 不要把夜曲、寓言、电影化象征写成全局闭合枚举。
- 不要把所有效果拆成独立插件；以共享状态、几何和运动关系决定组件边界。
- 不要把注册表的能力描述当成渲染器执行器；本轮 RendererRegistry 是能力目录与解析器，不会自动加载代码。
- 未实现和未验证的功能明确标注，不要写成已完成。

## 5. 下一阶段建议

在这轮 lint/test/build 和 UI 回归通过后，再做一个最小可执行适配器接口：
- RendererAdapter：prepare / renderFrame 或 renderWindow / dispose。
- SceneGraph 节点声明 visualIntent、资产依赖、局部时钟和转场意图。
- Orchestrator 将每个节点分派到已注册 Adapter，统一回收帧/媒体输出。
- 首个新后端优先挑 2.5D / WebGL 电影化象征；第二个做确定性裂纹/损伤模拟。
- 同一个 20–30 秒 Benchmark 产出多个方案 Preview，用户比较后选，不只看静态图。

先完成本地验证与发现的问题修复，再提交本分支，不合并 main，也不要改 PR #1 的目标分支。


## 6. 画幅扩展验收补充

- Skill / Visual Grammar 可以声明开放比例 token，例如 `4:5`、`2.35:1`，不得因为当前 UI 只开放四种画幅而在导入时丢弃这些局部约束。
- 当前可执行 Renderer 仍只支持 `16:9`、`9:16`、`3:4`、`1:1`。如果用户选择的输出比例不满足所选 Skill 的 fixed / allowed / variants 规则，预览卡应显示约束原因。
- 如果 Renderer 不支持所需比例或能力，预览卡必须显示缺失能力，不得把 Canvas 代表性样片包装成真实的 3D / 仿真效果。


## 7. 完整项目元数据持久化

完整 VibeProject 可以额外携带可选 `creativeSpec`（schemaVersion 2）。请验证：
- 导入后仍保留 editorialThesis / audienceOutcome / skillIds / grammarSelections。
- 视觉语言的自定义比例 token（例如 `2.35:1`）在 creativeSpec 中保留。
- V1 项目没有 `creativeSpec` 时照常导入。
- creativeSpec schema 或比例格式错误时显示可读错误，不静默丢弃。


## 8. 人机交互与版本信息验收（本轮新增）

本轮目标是让用户无需猜测当前状态，所有 AI 接入模式使用同一套三阶段流程：

1. 选题与内容策划
2. 方案预览与确认
3. 工程编辑与成片

执行要点：
- Gemini / Hermes 集成模式均从第 1 步开始；第 1 步通过左侧 AI 导演对话推进，生成 3 套创作方向后进入第 2 步。
- 手动外部 AI 席位模式仍保留主题简报表单，但顶部步骤导航和进度说明必须显示。
- 所有模式第 2 步都必须在创作方向预览已经生成或导入后解锁。
- 所有模式第 3 步都必须在完整 VibeProject 已生成或导入后解锁。
- 集成 Gemini / Hermes 模式在第 1 步通过 AI 导演对话生成方案，第 2 步确认后由系统生成完整工程。
- 手动外部 AI 席位模式在第 1 步导出简报，第 2 步导入 preview JSON 并导出确认单，第 3 步导入完整工程。
- 如果完整工程带 creativeSpec，需要先在第 2 步显示未匹配的视觉能力/画幅提示，并提供清晰的“进入第 3 步”按钮；不得让用户停留在第 2 步且没有出口。
- src/engine/workflow.ts 是步骤可进入条件的唯一规则源；TopBar 禁用态和 App 阶段切换必须使用同一 helper。
- TopBar 应始终显示第几步、阶段名称、下一步提示和进度；不同 AI transport 不得隐藏步骤导航。

版本标识：
- package.json 版本设为 0.2.0。
- TopBar 右上角显示 v0.2.0 和 Git 短 SHA。
- Vite 构建从 GIT_COMMIT / VERCEL_GIT_COMMIT_SHA / GITHUB_SHA 或本地 git rev-parse 取得实际提交；无法获取时显示 local。
- src/app-meta.d.ts 声明构建常量。

验收：
1. Gemini/Hermes 集成模式冷启动应显示“第 1/3 步”，主导航高亮第 1 步，而不是显示第 3 步。
2. 在第 1 步可与 AI 导演聊天；点击“下一步：生成 3 套方案”后进入第 2 步。
3. 手动席位模式冷启动时，顶部步骤仍可见；第 2、3 步在前置 JSON 未导入时显示禁用状态。
4. 导入 creative-preview JSON 后进入第 2 步，导入完整工程后进入第 3 步；带 creativeSpec 的工程先显示能力提示，并能点击进入第 3 步。
5. Stepper 按钮启用状态与实际路由权限一致，不能出现按钮可点但逻辑拦截，或按钮禁用但可通过其他入口跳转。
6. 右上角显示准确的 app version 和 git short SHA，部署新提交后 build SHA 应变化。
7. bun run lint、bun run test、bun run build 全部本地执行并记录真实结果。


## 9. 本地版 LLM 执行路由（硬性架构约束）

本地版的所有 LLM 业务请求统一由 Hermes Provider 执行，不允许某个页面、组件或 API route 私自调用 Gemini / 其他模型供应商。

唯一入口：`server.ts:getAiClient()`。
当前五个 LLM 路由都必须经过该工厂：
- `/api/ai/chat`
- `/api/ai/generate-mocks`
- `/api/ai/generate-project`
- `/api/ai/patch-scene`
- `/api/ai/publish-pack`

模式约定：
- `AI_MODE=hermes`：本地正常模式；所有上述 LLM 请求统一进入 Hermes Provider。
- 未设置 AI_MODE 时默认 `hermes`；本地不能静默回落到 Gemini。
- `AI_MODE=gemini`：只有明确选择的旧版/托管兼容模式才能启用 Gemini。
- `AI_MODE=seat`：手动 JSON 文件交接模式，不执行工作台内部 LLM 请求；它不是 Hermes 集成模式。
- `AI_MODE` 优先于 `VITE_AI_MODE`，两者在本地部署时仍应设置为相同值。

重要实现边界：
当前 `HermesGeminiCompatClient` 是通过 `HERMES_LLM_BASE_URL` 调用 Hermes 配置的 OpenAI-compatible 模型 endpoint；它复用 Gemini SDK 的接口形状，但不会启动 Hermes CLI / Agent，也不会调用 Hermes 的本地工具或多 Agent 编排。如果产品要求的是“让 Hermes Agent 自己接收任务并通过它的工具/角色去执行”，当前 Provider 仍需替换为 Hermes runtime bridge，不能把现有 HTTP 模型转发描述成 Hermes Agent 运行时。

验收要求：
1. 不配置 AI_MODE 时，provider resolver 返回 hermes。
2. 显式 `AI_MODE=gemini` 才能进入 GoogleGenAI 分支。
3. `AI_MODE=seat` 明确拒绝所有内部 LLM 请求。
4. 搜索所有运行时模型调用，任何新路由必须通过 `getAiClient()`。
5. 本地实际 `.env` 使用 Hermes 路由；不要只修改 .env.example 而不核对运行中的进程环境。
6. 修改后运行 `bun run lint`、`bun run test`、`bun run build`。

## 本地 Hermes 接管实现

本地 LLM 调用**不经过 Gemini**：`server/hermesProvider.ts` 提供与 `models.generateContent()` 同形的兼容客户端，内部走 OpenAI 兼容网关。端点代码未改，只替换传输层。

完整的实现说明、模式矩阵、schema→提示词翻译、凭据来源、已验证/未验证边界，见：

- [LOCAL-HERMES-LLM-INTEGRATION.md](../architecture/LOCAL-HERMES-LLM-INTEGRATION.md)

优化本地实现前请先读该文档，不要按 Gemini 原版行为推断。


---

## 10. VibeFrame Creative V3 local refactor — current authoritative handoff (0.18.0)

> This section supersedes the earlier V2 workbench descriptions above for the new-project path. The legacy V1/V2 editor remains available as a rollback/import boundary and is not the default new-project workflow.

### Local runtime

- Fresh installs open `CreativeV3Workbench`; existing `vibeframe_project_v2` browser data is imported through the V1/V2 → V3 migration adapter without deleting the original key.
- V3 is the canonical project aggregate: Brief, ResearchPack, ConceptArchitecture, CreativeDirection, Storyboard, VisualSpec, AudioSpec, multi-track Timeline, ProductionPlan and QualityReport.
- Model requests for all V3 creative stages use the injected `getAiClient()` factory. Local default is still Hermes Provider; no V3 route instantiates a vendor SDK or calls an external endpoint directly.
- The current transport is the configured Hermes OpenAI-compatible model endpoint through `HermesGeminiCompatClient`; it is not the Hermes Agent file-IPC runtime. Keep these two semantics distinct.

### V3 workflow API

1. `POST /api/creative/v3/brief`: CreativeBrief → ResearchPack + ConceptArchitecture.
2. `POST /api/creative/v3/directions`: generates three editorially distinct proposals. Every proposal contains an independent VisualSpec and AudioSpec.
3. `POST /api/creative/v3/direction-preview`: generates an ephemeral one-shot sample for a candidate direction using the real Renderer Registry.
4. `POST /api/creative/v3/storyboard`: accepts one confirmed proposal, builds content-derived shots and multi-track timeline, resolves executable adapters, and saves the project.
5. `GET /api/creative/v3/projects`, `GET /api/creative/v3/projects/:id`, `POST /api/creative/v3/projects`, `DELETE /api/creative/v3/projects/:id`: local project repository operations.

### Current real local capabilities

**Renderer adapters**
- `renderer.editorial-canvas-2d`: typography / editorial layout / 2D motion.
- `renderer.knowledge-diagram-2d`: vector geometry / data diagrams / 2D motion.

**Audio composer**
- `composer.procedural-web-audio`: OfflineAudioContext instrumental harmonies, oscillator timbres, simple pulse, stereo envelopes and synthesized tonal foley.

Not implemented: true 3D/WebGL, physical simulation, sample-library foley, external audio assets, TTS/voiceover generation, human performance or AI music generation. Such requirements must remain unresolved and block final media export; never silently fall back.

### Local network boundary

The local server now binds to `127.0.0.1` by default because the project list/read/write/delete APIs have no user authentication and contain private creative material. Set `HOST=0.0.0.0` only when LAN access is an intentional requirement and the machine is protected by appropriate network controls. Do not port-forward this service to the public internet.

### Local project data

- Default directory: `.data/creative-projects-v3/`.
- Override: `CREATIVE_V3_PROJECT_DIR`.
- Data is saved through atomic temporary-file + rename writes, validated on read/write, and excluded from Git by `.gitignore`.
- Browser `localStorage` remains a backup; the Node local repository is the durable source for the local workbench.

### Local validation commands

From the repository root:

```bash
bun install
bun run lint
bun run test
bun run build
cp .env.example .env
# Edit .env and set the actual Hermes provider key/config; never commit .env.
bun run dev
```

In a second terminal, once the server is running:

```bash
bun run smoke:v3
```

The smoke script calls the real local Hermes-backed V3 endpoints, verifies three independent directions, confirms one selected direction into a V3 project, and checks local save/get/list persistence. It may consume real model tokens. It deliberately does not hide unresolved capabilities; a 3D/voiceover gap is a valid smoke result if the model requests unsupported execution.

### Browser acceptance still required on the target Mac

1. Load the V3 workbench and verify an existing V2 local project is migrated without deleting the old storage key.
2. Generate a V3 project, compare three directions, and inspect the VisualSpec and AudioSpec separately.
3. Edit shot text, duration, order, VisualIntent and music arrangement; verify preview and multi-track clip lanes follow the updated timing.
4. Select `none` voice strategy for an instrumental-only project when no TTS/voice assets are available; confirm this action removes generated voiceover cues but retains on-screen text.
5. Generate and audition the procedural score.
6. Export an MP4 where AVC/AAC WebCodecs are supported, otherwise a WebM with audio and video. Play the resulting file in a separate player to verify sync, duration and aspect ratio.
7. Confirm saved projects survive a server restart and can be reopened from the project selector.
8. Check `.data/creative-projects-v3/` is writable and is not tracked by Git.

CI's typecheck, unit tests, integration tests and build are automated. The target Mac browser/export/restart checks above still need an actual local run; do not report those as passed until performed.

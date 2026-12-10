# VibeVideoGenerator — Gemini 协作同步说明

**日期：2026-12-10**  
**代码基线：** `feat/creative-system-v2` @ `3bde7daeeae63fcc88f323c5ac147f0cff0cae90`  
**产品版本：** `0.26.0`  
**PR：** [#2 — feat(creative): 开放式 Skill / Visual Grammar / Renderer 架构 V2](https://github.com/xiaozhaoming/VibeVideoGenerator/pull/2)  
**文档用途：** 给 Gemini 在线版协作者同步业务背景、架构讨论、参考材料、当前实现状态与待解决问题。本文是截至上述代码基线的状态快照，不代表所有规划均已完成。

---

## 0. 先读结论

我们不是要切换到一套新的工作台，也不是要把 VibeVideoGenerator 变成一个固定模板的视频生成器。

我们的目标是：

1. **继续以 V2 工作台为产品基础。** 保留现有的 CanvasStage、SceneTimeline、SceneInspector、AiDirectorPanel、MockStyleGallery 等交互资产。前端只做必要的动作引导、动线、状态反馈和人工编辑优化，不把前端重写作为主要工程。
2. **重建创作能力，而不是重做一套 UI。** 内容策划、资料搜索和整理、剧本、叙事、视觉表达、音乐设计、代码生成与技术执行，应该由 Hermes 调度推理模型和专业 Agent 完成。
3. **重点优化 Agent 的角色、任务合同和协作编排。** 角色定义职责、边界、工具权限和质量标准；模型与创意答案都不固定。Hermes 应按具体 Case 决定创建哪些专业 Agent、使用什么模型和工具、如何委派、并行、复核和返工。
4. **保持创作开放。** 不预设固定分镜数量、时长分布、叙事公式、视觉风格、配色、音乐流派或特效。系统约束工作质量、事实边界、接口协议和真实执行能力，不替创作者决定审美答案。
5. **把“架构设计”转成真实执行链。** 最重要的验收不是多几份文档或接口，而是一个本地创作任务能否经过 Hermes Agent Runtime，完成推理、工具调用、角色委派、结构化结果回写，再进入 V2 的编辑与制作流程。

---

## 1. 业务背景：客观存在 Gemini 在线版与 Hermes 本地版两个版本

这是两个真实存在、目标高度相似、但运行条件不同的产品版本。后续迭代会互相参考，不应把其中一个版本当成另一个版本的简单部署副本。

| 维度 | Gemini 在线版 | Hermes 本地版 |
|---|---|---|
| 产品定位 | 在线使用的创作工作台 | 本机运行的创作工作台 |
| 产品与交互 | 与本地版高度相似，共享主要创作概念和工作流 | 延续 V2 工作台，部分动作、状态反馈和本地文件交互会不同 |
| LLM 执行 | 由在线版本直接使用 Gemini 模型/API 完成生成与推理 | 创意任务统一提交给本地 Hermes Agent Runtime，由 Hermes 决定模型、工具和专业角色 |
| 工具与文件 | 以在线服务可用的能力为边界 | 可通过本机 Hermes、MCP、文件系统和受控执行环境工作 |
| 长任务与编排 | 取决于在线版模型调用和服务端实现 | 通过本地任务 IPC、Gatekeeper 和 Hermes Agent 执行；要支持多步骤与委派 |
| 交互差异 | 在线模型的延迟、额度、上传和调用方式会塑造交互 | 本地任务可能较长，需显示排队、执行、等待输入、失败、产物回写等状态 |
| 迭代关系 | 可快速验证创意策略、输出结构和内容质量 | 验证 Hermes Agent 的调度、工具链、真实本地执行与生产闭环 |

### 协作边界

- **共同参考：** 产品目标、创作方法论、CreativeSpec/项目数据合同、Agent Role 设计、质量标准、视觉与音频表达目标，以及真实案例评测。
- **允许不同：** LLM Provider、Agent Runtime、任务传输方式、任务状态体验、文件交接、联网能力、权限模型和一些具体 UI 动线。
- **不要强行统一：** Gemini 在线版不需要伪装成 Hermes；本地版也不能为了复用在线版接口而绕过 Hermes。相同的业务目标可以有不同执行适配器。
- **不能混淆：** 本地请求经 Hermes 兼容模型 HTTP Endpoint，不等于 Hermes Agent Runtime；当前本地架构目标是 Agent Runtime + 本机 IPC，而不是直接把 Prompt 发给一个模型地址。
- **Gemini 额度恢复的意义：** 在线版可以继续用于创意质量实验、输出合同比较和架构评审；但本地版本的正式执行链仍以 Hermes Runtime 为准。除非明确切换 `AI_MODE=gemini`，否则本地创意任务不能悄悄绕过 Hermes 改走 Gemini API。

### 版本协作建议

将产品的“领域合同和创作质量目标”尽可能共享；将“推理执行与交互适配器”允许分叉。每次从一个版本吸收成果时，先判断它属于：
- 可共享的领域能力或数据合同；
- 仅适用于某一种 LLM / Runtime 的实现；
- 因在线与本地交互条件不同而需要重新设计的产品动作。

这样既能互相借鉴，也不会为了表面一致牺牲各自运行环境的合理性。

---

## 2. 我们做过的架构升级思考

### 2.1 从固定风格生成器，转向开放式创作系统

早期实现把几个固定主题、绘图代码和音乐预设作为生成核心，模型很容易沿着少数成功范例重复组合。具体参考作品可以帮助模型学习，但不应被写成全局 Prompt 的审美指令。

我们明确了这条原则：

> 参考作品是供模型研究、拆解和比较的素材，不是供模型服从和复刻的模板。每个项目应从当前内容本身出发，重新发现自己的表达方式。

这也要求把全局 Prompt 中具体作品的风格要求、具体构图和视觉元素清单清除。代码中的 `DRAW_CODE_GUIDE` 已从 Prometheus 等具名参考风格改为技术执行合同：说明 Canvas 代码的安全边界、Renderer 的能力边界和不可静默降级原则，而不再指导模型选择什么审美形式。

### 2.2 从“固定流水线”，转向由 Hermes 动态组织 Agent

固定流水线容易把每个项目都压成同一套步骤。我们的目标不是规定所有项目必须依次调用一组 Agent，而是让 Hermes 看懂任务后动态安排工作。

概念需要分离：

- **Agent Role：** 专业角色定义，描述职责、边界、工具家族、委派政策和质量标准。
- **Agent Instance：** 某个项目中真实创建的一次任务执行实例，带有项目上下文、目标、父任务和产物。
- **Reasoning Model：** 实际执行推理的模型，由 Hermes 根据任务需求、能力、可用性和成本选择。
- **Skill / Tool：** 专业方法、知识、搜索、文件、代码、渲染和 QA 工具，供 Agent 按需调用。

因此，不能将“一个 Agent”理解成某个固定 Prompt，也不能把某个模型永久绑定到一个专业角色。

Hermes 应该拥有这些决策权：
- 当前任务需要什么专业角色，哪些角色不必创建；
- 哪些子任务适合并行，哪些必须等前置结果；
- 每个任务采用什么模型和工具；
- 什么时候需要独立 Critic/QA；
- 发现问题后回到哪一个阶段返工；
- 何时交付、何时请求用户补充信息。

应用负责提供任务合同、项目数据、权限边界和可靠的执行接口；Hermes 负责推理与动态编排。

### 2.3 Agent 角色目录（当前代码已定义）

当前 `server/agentRoles.ts` 内置了以下角色示例：

| Role ID | 角色职责 |
|---|---|
| `creative-director` | 理解目标、形成总创意判断、协调专业任务 |
| `research-analyst` | 搜索资料、整理证据、核对出处与不确定性 |
| `editorial-strategist` | 寻找编辑观点、组织概念和论证 |
| `scriptwriter` | 将确认的内容意图转化为剧本与表达 |
| `visual-director` | 研究视觉参考，形成项目级视觉系统与逐镜头意图 |
| `audio-director` | 设计音乐、声音、静默和音画协同 |
| `technical-artist` | 把视觉/音频意图转成可执行、可测试的技术实现 |
| `production-engineer` | 管理资产、时间轴、合成、渲染和交付 |
| `critic-qa` | 独立发现内容、视觉、音频和交付问题 |
| `distribution-editor` | 负责最终发布物料 |

这些是可复用的角色定义，不是每个项目都必须创建的固定小组。Registry 允许运行时定义新角色。角色约束的是专业责任和工作质量，不应规定固定镜头数、镜头时长、构图、色彩、音乐类型或某一种叙事公式。

### 2.4 系统逻辑结构

```text
                    人类创作者
        需求 / 方向选择 / 审查 / 编辑 / 验收
                         |
                         v
              V2 Workbench（产品交互层）
       项目管理 / 方案展示 / 时间轴 / 预览 / 导出
                         |
                         v
             Application & Project Contracts
       Brief / Research / CreativeSpec / Timeline / Jobs
                         |
                         v
               Hermes Agent Runtime
       任务理解 / 模型选择 / Agent 创建与委派 / 工具选择
               / 并行协作 / 复核 / 返工 / 回写
                         |
        +----------------+----------------+
        |                |                |
        v                v                v
    Research         Creative          Production
    搜索/核验       内容/剧本/视觉/音频   代码/资产/渲染/测试
        |                |                |
        +----------------+----------------+
                         |
                         v
            Deterministic Media Execution
          Renderer / Audio Composer / Compositor
                         |
                         v
              QA / Preview / Export / Archive
```

这是逻辑边界，不要求每一层都成为独立进程。核心是应用和 Hermes 之间的职责清晰，创作任务不在前端执行。

### 2.5 创作规格应描述意图，不应预设答案

CreativeSpec 的价值是保存一次创作中已经形成的判断和执行意图，例如：
- 本次创作目标、目标观众和预期观众收益；
- 研究事实、证据来源、置信度与待核验项；
- 核心问题、编辑观点、概念关系和叙事理由；
- 逐镜头的叙事目的、视觉意图、声音意图；
- 实际选定的 Renderer / Composer、资产依赖和制作计划；
- 质量检查结果与尚未解决的能力缺口。

但这些字段只是描述本次 Case 得出的结果，不应变成全局枚举或模板。镜头数由内容和创作判断决定；画面形式由视觉总监按内容选择；音乐与声音可以使用、也可以不使用。输出合同规定结构和可验证性，不规定审美答案。

---

## 3. 架构研究和项目资料入口

以下链接均为当前仓库公开分支上的文件，建议 Gemini 按顺序阅读。

### 3.1 核心架构文档

1. [深度架构 Review 与重构决策](https://github.com/xiaozhaoming/VibeVideoGenerator/blob/feat/creative-system-v2/docs/architecture/DEEP-ARCHITECTURE-REVIEW-AND-REBUILD-PLAN.md)  
   说明旧代码的实际问题、哪些 UI 可以保留、哪些领域模型和生产路径需要重构，以及分阶段实施方案。文档中的早期实现状态属于 Review 时点；阅读时请对照下面的最新代码状态。

2. [Creative System V2：开放式 Skill / Visual Grammar / Renderer](https://github.com/xiaozhaoming/VibeVideoGenerator/blob/feat/creative-system-v2/docs/architecture/CREATIVE_SYSTEM_V2.md)  
   说明 Skill、Visual Grammar、Renderer 的边界，为什么不继承参考 Skill 的全部产品限制，以及开放式能力注册的设计。

3. [Hermes Agent Runtime Bridge](https://github.com/xiaozhaoming/VibeVideoGenerator/blob/feat/creative-system-v2/docs/architecture/HERMES-AGENT-RUNTIME-BRIDGE.md)  
   **当前本地版 Agent Runtime 接入的权威说明。** 解释 Hermes 负责推理/模型选择/委派/工具执行，应用负责任务合同和制作执行，以及文件 IPC 格式和本机验收要求。

4. [Hermes 本地部署接力单](https://github.com/xiaozhaoming/VibeVideoGenerator/blob/feat/creative-system-v2/docs/local-deployment/HERMES-V2-HANDOFF.md)  
   面向本地 Hermes 执行者的部署、环境变量、验证步骤和目标 Mac 浏览器/导出验收清单。开头的 0.26.0 状态说明覆盖文档中的早期历史段落。

5. [Creative Intelligence 阶段方案](https://github.com/xiaozhaoming/VibeVideoGenerator/blob/feat/creative-system-v2/docs/architecture/PHASE-B-CREATIVE-INTELLIGENCE.md)  
   研究、概念架构、创作方向与分镜的模型输出合同。

6. [Production / Editing 阶段方案](https://github.com/xiaozhaoming/VibeVideoGenerator/blob/feat/creative-system-v2/docs/architecture/PHASE-C-PRODUCTION-AND-EDITING.md)  
   当前可执行 Renderer、Composer、预览、编辑能力和明确的未完成项。

7. [本地 LLM 接入历史说明](https://github.com/xiaozhaoming/VibeVideoGenerator/blob/feat/creative-system-v2/docs/architecture/LOCAL-HERMES-LLM-INTEGRATION.md)  
   这份文档保留了早期 Provider HTTP 与 Runtime Bridge 的区别。它有历史内容，不应覆盖最新的 0.26.0 Runtime 说明；重点用于理解为何不能把 Hermes Provider 和 Hermes Agent 混为一谈。

### 3.2 关键代码入口

- [server/agentRoles.ts](https://github.com/xiaozhaoming/VibeVideoGenerator/blob/feat/creative-system-v2/server/agentRoles.ts)：专业角色定义和开放式 Role Registry。
- [server/hermesAgentOrchestrator.ts](https://github.com/xiaozhaoming/VibeVideoGenerator/blob/feat/creative-system-v2/server/hermesAgentOrchestrator.ts)：封装角色、任务目标、上下文、输出合同，并向 Hermes Runtime 提交任务。
- [server/hermesAgentClient.ts](https://github.com/xiaozhaoming/VibeVideoGenerator/blob/feat/creative-system-v2/server/hermesAgentClient.ts)：为现有 V2/V3 Handler 提供兼容调用接口，但底层把任务交给 Hermes Agent Runtime。
- [server/hermesFileIpcBridge.ts](https://github.com/xiaozhaoming/VibeVideoGenerator/blob/feat/creative-system-v2/server/hermesFileIpcBridge.ts)：请求与响应文件 IPC。
- [server.ts](https://github.com/xiaozhaoming/VibeVideoGenerator/blob/feat/creative-system-v2/server.ts)：本地默认 Runtime 路由、五个 V2 AI 接口的角色分配、V3 路由接入。
- [src/domain/creativeProjectV3.ts](https://github.com/xiaozhaoming/VibeVideoGenerator/blob/feat/creative-system-v2/src/domain/creativeProjectV3.ts)：版本化 Creative Project V3 合同。
- [src/domain/creativeProjectV3Bridge.ts](https://github.com/xiaozhaoming/VibeVideoGenerator/blob/feat/creative-system-v2/src/domain/creativeProjectV3Bridge.ts)：把 V3 创作项目映射到既有 V2 编辑器数据，同时保留 V3 canonical aggregate。
- [src/production/registries.ts](https://github.com/xiaozhaoming/VibeVideoGenerator/blob/feat/creative-system-v2/src/production/registries.ts)：当前真正注册的 Renderer 与 Composer 执行器。

### 3.3 重要代码演进记录

- [c79b289 — 移除全局风格偏置，保留 V2 工作台](https://github.com/xiaozhaoming/VibeVideoGenerator/commit/c79b289ded558ed52207af08b497602deb482ef1)
- [ebcea34 — 创作任务转入 Hermes Agent Runtime](https://github.com/xiaozhaoming/VibeVideoGenerator/commit/ebcea345aaf87e01803692bf047ec3392bda274f)
- [106f8f2 — 将 V2 工作流连接到 V3 Creative Engine](https://github.com/xiaozhaoming/VibeVideoGenerator/commit/106f8f210c3c718ca534183b32fe1f617d89ae1f)
- [ae806b8 — 完善 V3 Brief 输入与已选方向 UI](https://github.com/xiaozhaoming/VibeVideoGenerator/commit/ae806b859a4c3283a8f34eb0761f8d96c74489ae)
- [9ea2be3 — 移除旧创作路径的镜头数锚定与自动节拍吸附](https://github.com/xiaozhaoming/VibeVideoGenerator/commit/9ea2be3a8cf2c479ff93817369e2373598cb1dff)
- [fbcdec2 — 修复工作台阶段切换覆盖 AI 方向的问题](https://github.com/xiaozhaoming/VibeVideoGenerator/commit/fbcdec276abc37a6190ac1fbbc9fbc5fd605daf2)
- [951f251 — Agent 任务目标由角色使命和任务类型共同生成](https://github.com/xiaozhaoming/VibeVideoGenerator/commit/951f251234157e076209f013c4d32698e2f5db26)
- [3bde7da — 增加 Agent 角色交接产物约定并移除伪进度条](https://github.com/xiaozhaoming/VibeVideoGenerator/commit/3bde7daeeae63fcc88f323c5ac147f0cff0cae90)

---

## 4. 推荐 Gemini 学习的真实参考视频

有两部参考原片已放入仓库，Gemini 可以直接访问原始 MP4 和分镜采样图。建议先完整观看视频，再看 README 中的音频测量与逐帧摘要。它们用于研究创作机制和音画组织，不是要全局复制的模板。

### A. A Western Story / Prometheus 风格的历史文明视频

- 原始发布地址：[X 原帖](https://x.com/IterIntellectus/status/2103212539895017864)
- 仓库 MP4（可直接访问）：[A_western_prometheus_720p.mp4](https://raw.githubusercontent.com/xiaozhaoming/VibeVideoGenerator/feat/creative-system-v2/reference_videos/A_western_prometheus_720p.mp4)
- 仓库文件页：[GitHub MP4 页面](https://github.com/xiaozhaoming/VibeVideoGenerator/blob/feat/creative-system-v2/reference_videos/A_western_prometheus_720p.mp4)
- 分镜采样图：[A_western_storyboard_4x4.jpg](https://raw.githubusercontent.com/xiaozhaoming/VibeVideoGenerator/feat/creative-system-v2/reference_videos/A_western_storyboard_4x4.jpg)

仓库记录：约 136.43 秒。分析重点包括黑曜石与羊皮纸的视觉对照、跨历史时期的视觉转场、配乐分阶段加速、低频动态和切镜瞬态。应分析的是“为什么这些设计能服务于历史叙事”，而不是把黑金、古典雕塑或史诗音乐写成系统默认风格。

### B. 24 Hours / 人类万年史浓缩进 24 小时

- 原始发布地址：[X 原帖](https://x.com/imjustnewatai/status/2106081142143168580)
- 仓库 MP4（可直接访问）：[B_24hours_second_day_720p.mp4](https://raw.githubusercontent.com/xiaozhaoming/VibeVideoGenerator/feat/creative-system-v2/reference_videos/B_24hours_second_day_720p.mp4)
- 仓库文件页：[GitHub MP4 页面](https://github.com/xiaozhaoming/VibeVideoGenerator/blob/feat/creative-system-v2/reference_videos/B_24hours_second_day_720p.mp4)
- 分镜采样图：[B_24hours_storyboard_4x5.jpg](https://raw.githubusercontent.com/xiaozhaoming/VibeVideoGenerator/feat/creative-system-v2/reference_videos/B_24hours_storyboard_4x5.jpg)

仓库记录：约 189.03 秒。分析重点包括用 24 小时映射人类历史的时间尺度设计、数学/频谱视觉表达、节拍随叙事推进变化、午夜停顿制造动态落差、结尾音乐和低频能量的撤退。重点理解其隐喻与结构，而非复用它的时钟、金色日出或节奏安排。

### C. 参考资料和 Skill 架构

- [Hypit 项目](https://github.com/hypit-ai/hypit)
- [Hypit Skill 文档](https://github.com/hypit-ai/hypit/blob/main/skills/hypit/SKILL.md)
- [Hypit Packages 指南](https://github.com/hypit-ai/hypit/blob/main/docs/guide/packages.md)

Hypit 主要用于研究 Skill、可执行实现、Package、Runtime 和 Provider 的职责分离；不是要求照搬它的 DSL 或 Runtime。

### D. 参考视频索引与测量说明

- [reference_videos/README.md](https://github.com/xiaozhaoming/VibeVideoGenerator/blob/feat/creative-system-v2/reference_videos/README.md)

README 里有两部视频的时长、帧率、音频采样率、响度、动态范围、节奏分段和声音机制笔记。

---

## 5. 截至 0.26.0 / 3bde7da 已经落地的内容

以下是仓库代码中已经存在、且能从本次基线确认的内容。

### 5.1 V2 工作台作为交互基础

- 当前 `src/App.tsx` 仍组装 V2 的 AiDirectorPanel、CanvasStage、MockStyleGallery、SceneInspector、SceneTimeline、TopBar 等组件。
- V3 创作数据通过 `creativeProjectV3Bridge` 映射到 V2 编辑器数据，用户继续在既有编辑和时间轴体验中工作。
- V2 与 V3 是当前的兼容/升级关系，不是要求用户切换两套工作台。V2 组件仍需继续完善动作引导和工作流反馈。

### 5.2 本地创意任务统一指向 Hermes Agent Runtime

当前 `server.ts` 的本地执行路径：
- `AI_MODE=hermes` 为本地默认；
- `getAiClient(roleId, taskKind)` 返回 `HermesAgentGenerateContentClient`，底层调用 `HermesAgentOrchestrator`；
- Runtime 通过 `HERMES_IPC_INBOUND_DIR` / `HERMES_IPC_OUTBOUND_DIR` 对接本机文件 IPC；
- IPC 未配置时 fail-closed，不回退到 Gemini 或 OpenAI-compatible 模型 HTTP；
- `AI_MODE=gemini` 只有显式启用才进入 GoogleGenAI 兼容路径；
- `AI_MODE=seat` 是手动 JSON 交接，不在工作台内部执行 LLM。

V2 五个现有创作接口的角色分配：
- `/api/ai/chat` → Creative Director
- `/api/ai/generate-mocks` → Visual Director
- `/api/ai/generate-project` → Scriptwriter
- `/api/ai/patch-scene` → Technical Artist
- `/api/ai/publish-pack` → Distribution Editor

V3 Brief / Directions / Direction Preview / Storyboard 也通过注入的同一个 `getAiClient(roleId, taskKind)` 进入 Runtime 路径。

### 5.3 Hermes 任务合同

应用交给 Hermes 的任务不仅是纯 Prompt 文本，还包括：
- `input.orchestration.agentRole`：Role 的使命、职责、边界、工具偏好、质量标准和委派策略；
- `input.orchestration.modelSelection`：由 Hermes 管理模型选择；
- `input.orchestration.toolSelection`：由 Hermes 根据角色能力选择工具；
- `input.assignment.objective`：当前具体任务；
- `input.assignment.context`：项目上下文、原始输入、系统指令和输出结构；
- `input.assignment.outputContract`：结构化交付合同；
- 项目 ID、父任务 ID、预期产物与幂等键等追踪信息。

Hermes 可以根据任务进一步创建、排序或并行化专业子任务。应用并不要求每个项目都创建全部角色。

### 5.4 开放式创作与内容规格

- 已清除全局 Prompt 中具体 Prometheus 视觉风格清单，改为技术执行约束。
- CreativeProject V3 有 Brief、ResearchPack、ConceptArchitecture、Direction、Storyboard、VisualSpec、AudioSpec、Timeline、ProductionPlan、QualityReport 等结构。
- 镜头没有硬性最大数量，最终数量应由内容和创作判断形成；镜头密度偏好不应变成生成硬指标。
- Research 中未独立核验的内容必须保留待核验状态，不应只因模型生成了“事实”就称为 verified。
- Visual Grammar 与 Renderer、Audio Grammar 与 Composer 应分离；意图与执行能力不能混淆。

### 5.5 0.23.0–0.26.0：移除创作答案锚定，强化 Agent 任务目标

- 旧 V2 生成路径不再向模型提供按目标时长估算的分镜数量；生成后也不再自动把所有镜头吸附到音乐小节。
- 新增时长适配函数只在总时长超出交付容差时，按模型给出的相对时长比例缩放每镜；不会改变分镜数量。若总时长已在容差内，则完全保留模型时长。
- 删除旧的 `recommendSceneCountForDuration` 算法，以及时长预设中 6/10/14/18/22 镜的隐含数量提示。节拍吸附仍可由创作者在编辑阶段主动执行，不再是生成默认规则。
- V3 的方向输出不再要求恰好三个候选。模型应按 Case 判断一个明确方向是否足够，或是否值得生成多个真正有实质差异的方案。
- 第 2 步的工作台导航不再自动载入五套静态旧主题，避免覆盖 AI 已经生成的方向。旧主题库只保留为创作者显式打开的视觉参考。
- 旧聊天接口将模型给出的事实线索标记为 `factCandidates`，不直接作为已核实事实；V3 ResearchPack 中模型生成的事实也会被标记为 `unverified`，需要独立核验。
- Hermes Agent 的顶层任务目标由 Role Manifest 的 mission 和 task kind 组合生成，避免所有专业角色收到同一句笼统 objective。
- 内置 Agent Role 增加开放式 `handoffArtifacts`，描述角色应向下游交付的证据和产物类型，不规定创作答案。
- V2 任务提示条不再按经过时间伪造阶段进度或百分比；只显示等待时长和任务范围，并明确当前未接入真实阶段事件回传。

模型选择、工具选择和专业子任务编排仍属于 Hermes 的职责。

### 5.6 已存在的真实媒体执行能力（注意范围）

当前 V3 Production Registry 只登记实际有实现的 Adapter：
- `renderer.editorial-canvas-2d`：排版、文字和 2D 动态表达；
- `renderer.knowledge-diagram-2d`：节点关系、向量几何和知识图解；
- `composer.procedural-web-audio`：参数化 Web Audio 和弦、音色包络、基础节奏与简单合成拟音。

这些是实质实现，但仍然是 2D Canvas / 程序化音频能力，不代表已拥有完整的多媒体生成能力。

---

## 6. 当前主要问题：架构思考与真实落地仍有差距

这是本轮评审最重要的部分。请不要因接口、类型、Registry 或架构图存在，就默认系统已经具备相应的真实能力。

### P0 — 本机 Hermes Gatekeeper 端到端仍需实测

代码已经构造任务并通过文件 IPC 提交，但目标 Mac 上的常驻 Gatekeeper 必须真实做到：
1. 读取 inbound 请求并解析 `input.orchestration.agentRole` 与 `input.assignment`；
2. 把角色边界、当前目标、项目上下文、输出合同交给 Hermes；
3. 由 Hermes 自主选择推理模型、MCP/工具和专业角色，必要时真正进行委派；
4. 运行需要的搜索、文件、代码生成、代码执行与测试；
5. 原子写回匹配 taskId 的 outbound JSON 响应，并包含结构化 result / 产物引用；
6. 正确处理 running、awaiting_input、failed、cancelled、timeout 和错误重试。

**现有 GitHub CI 只覆盖软件侧合同和自动化测试，不证明本机 Gatekeeper 已经实际完成以上工作。** 必须完成真实 V2 与 V3 任务 round-trip，并确认本地创作路由没有直接调用模型 Provider HTTP。0.25.0 已优化应用传给 Hermes 的任务目标，但尚不能据此宣称 Gatekeeper 已执行模型选择、工具调用或子 Agent 委派。

### P0 — Agent 组织能力还需要从“单任务包装”验证为“真正协作”

目前应用已有 Role Registry 和 Orchestrator。0.26.0 起，提交给 Hermes 的 objective 会合并 Agent Role mission 与 task kind，Role 还声明开放式 handoffArtifacts；协议允许 Hermes 进一步委派。工作台尚未接入真实子 Agent 阶段事件流，当前仅诚实展示等待状态。下一步要验证 Hermes Runtime 是否真正：
- 按 Case 判断需要哪些 Agent，而不是始终走固定角色；
- 为 Research / Editorial / Script / Visual / Audio / Technical / QA 组织多轮协作；
- 将上游的结论、证据和修改意见传递给下游；
- 触发独立审查并基于问题返工；
- 返回每个子任务的状态、产物、来源和错误。

不能把“发出一条带角色信息的 IPC 请求”直接称为“多 Agent 协作已经完成”。Agent 的数量和分工必须由任务决定，不做固定流水线。

### P0 — 创意开放性还有旧逻辑残留

虽然全局视觉 Guide 已清理，但旧生成路径仍有一些遗留字段与提示：
- V2 兼容工程仍有 `themeId`、`visualType`、`drawCode` 等字段；
- 旧 Renderer 仍以 Canvas 2D 为主要执行路径；
- V3 → V2 Bridge 为了复用旧编辑器，会把开放式 V3 项目映射为旧版主题/镜头字段；这只能是兼容视图，不能反过来限制 V3 canonical project；

- 视觉方案不能因当前 Renderer 容易实现，就反过来改变内容表达目标。

这些旧字段可以在过渡期保留，但必须明确只用于旧编辑器适配，不再成为未来创作系统的核心分类。

### P1 — 内容研究还没有形成可靠的证据闭环

需要确保 Research Agent：
- 真正执行搜索并保留来源 URL、标题、发布时间和证据摘录；
- 区分一手来源、可靠二手来源、模型推断和艺术类比；
- 记录冲突信息、待核实问题和资料时间范围；
- 不把模型自述或格式正确的 JSON 误当成事实核验；
- 将可验证的事实和来源随项目持久化，供 Script、Visual 和 QA 使用。

当前研究字段和状态结构只是基础，不等于已完成独立检索与事实核验服务。

### P1 — 视觉表达引擎的真实执行能力不足

现有两个 V3 Renderer 都基于 Canvas 2D；V2 主工作流也保留旧 Canvas 场景渲染路径。尚不能宣称已实现：
- 真正的 WebGL / Three.js 3D 场景、摄像机、材质和灯光；
- 物理模拟、流体、裂纹、应力和复杂自然过程；
- 真实摄影/视频资产的自动检索、生成、管理和剪辑合成；
- 可组合的复杂 Scene Graph 和事件级转场；
- 多种显著不同的真实渲染 Adapter。

后续应由 Visual Director 根据 Case 自主选技术路线，Technical Artist 再判断能力与工具；如果能力不足，报告缺口、寻找其他工具或请求人类决策，不能伪装成已执行。

### P1 — 音频仍需要从“能合成”升级为真正的声音创作能力

目前 Composer 是程序化 Web Audio：能做基础和声、音色包络和简单合成拟音。它不是：
- AI 音乐生成；
- 采样库和真实拟音制作；
- TTS 或真人旁白；
- 复杂编曲、动态混音和母带；
- 可持续与画面事件协作的完整 Audio Production 系统。

Audio Director 应先根据内容决定声音策略（包括音乐、环境声、旁白或静默），再由 Hermes 选择合适模型、Skill、音频工具与执行器。

### P1 — 质量门槛不能停留在 Schema / Typecheck

JSON 合法、测试通过和项目可导出，不等于视频好看、内容有意义。需要增加真实 Case Benchmark：
- 内容：观点是否鲜明、事实是否可靠、论证是否成立；
- 叙事：镜头是否推进内容、信息是否重复、节奏是否自然；
- 视觉：画面是否表达当前镜头的意思、视觉母题是否从内容中生长、不同项目是否有真实差异；
- 音频：音乐和声音是否服务叙事、是否有动态和留白；
- 制作：预览与导出是否一致，音画同步、时长、画幅和媒体完整性是否正确；
- 协作：Agent 之间是否共享上下文、引用证据、处理冲突并完成返工。

### P2 — 前端只做必要的流程与协作优化

V2 UI 是基础，不应成为新一轮重构的中心。优先优化：
- 用户当前要做什么、系统正在做什么、接下来需要什么；
- Agent 正在研究、编剧、比较方案、执行代码还是等待用户；
- 如何比较真正不同的创作方向；
- 人类如何确认、修改和退回结果；
- 如何查看来源、执行能力缺口、QA 结论与实际产物。

不要以增加按钮、主题卡片或表单数量代替创作能力升级。

---

## 7. 建议的下一阶段实施顺序

1. **先验收 Hermes Runtime 真链路。** 在本机配置 inbound/outbound，完成一个 V2 对话任务、一个 V3 Brief/Storyboard 任务，检查 Gatekeeper 是否真实读懂 Role / Assignment / Output Contract，是否调用推理模型和工具，是否能委派子任务并结构化回写。
2. **做 Agent 任务可观测性。** 为 parent/child task、角色、模型、工具、状态、产物、耗时、重试和错误建立可靠记录。模型选择由 Hermes 管理，UI 只显示必要状态。
3. **把旧 V2 路径逐步交给 CreativeSpec。** 保留 UI 和兼容适配层；先让新项目的 canonical data 不再依赖 themeId / AudioStyleId / drawCode 等封闭概念。
4. **打通 Research → Editorial → Script → Visual / Audio → Technical → QA 的动态协作。** 不规定固定 DAG；通过任务上下文和交付合同让 Hermes 自行决定分工与返工。
5. **建设真实视觉与音频执行能力。** 以独立 Renderer / Composer Adapter 接入外部或本地工具，Registry 只登记真实可执行能力。
6. **建立三个以上差异化 Case Benchmark。** 选择不同内容领域，比较创意答案是否真正因内容而不同，验证系统没有重回固定模板。
7. **最后微调 V2 UI 动线。** 根据真实任务过程和用户卡点决定界面改动，不先凭空增加交互。

---

## 8. 当前 Git / CI 状态

- Repository: [xiaozhaoming/VibeVideoGenerator](https://github.com/xiaozhaoming/VibeVideoGenerator)
- Branch: `feat/creative-system-v2`
- Baseline commit: `3bde7daeeae63fcc88f323c5ac147f0cff0cae90`
- Version: `0.26.0`
- PR: [#2](https://github.com/xiaozhaoming/VibeVideoGenerator/pull/2)
- PR 状态：Open / Draft，base 为 `feat/local-seat-workbench-v1`；尚未合并到 main。
- 0.26.0 基线的 GitHub Actions：Typecheck、Tests、Build 两组运行均成功（2026-12-10）。[CI Run A](https://github.com/xiaozhaoming/VibeVideoGenerator/actions/runs/48463992227) · [CI Run B](https://github.com/xiaozhaoming/VibeVideoGenerator/actions/runs/48463983743)

**未验证：** 目标 Mac 的 Gatekeeper 实际任务消费、Hermes 推理/委派/工具链、端到端 V2/V3 真实任务、本地浏览器交互、视频导出与重启恢复。不得把这些写成已通过。

---

## 9. 请 Gemini 重点做什么

请把本文视为协作背景和评审入口，而不是让你重新从零设计一套抽象系统。希望你按最新代码核对以下事项：

1. **先确认事实。** 阅读当前 PR #2 和上述关键代码，核实本文哪些实现已经存在、哪些只是协议/设计、哪些描述需要更正。
2. **重点审查 Agent 组织。** Role 定义是否足以让 Hermes 理解专业任务？任务合同是否丢失上下文？是否需要改成更可追踪的 parent/child task 与 artifact 协议？Hermes 实际怎样理解并消费该 envelope？
3. **审查本地真实执行链。** Gatekeeper 需要如何消费 `agentRole`、`assignment`、`modelSelection` 和 `toolSelection`？怎样确保不退回直接模型 API？怎样在任务超时、重试、取消和等待用户输入时保持一致？
4. **审查创作开放性。** 找出还在暗示固定分镜数、固定叙事、固定视觉/音乐风格和固定 Renderer 的 Prompt、Schema、UI 或数据适配代码。不要只改一处全局 Prompt。
5. **审查 Gemini 在线版与 Hermes 本地版的合理分工。** 哪些领域合同可共享，哪些 Provider / Runtime / UI 交互必须分别实现？不要强行让两版执行行为完全一致。
6. **提出按文件、按调用链的落地任务单。** 每一项需说明：现状证据、具体改哪些文件、为什么、验收方式、依赖项和风险。先完成最影响真实落地的链路，不要继续增加只有类型和文档的空架构。
7. **用实际创作结果验收。** 用上面的两部参考视频做机制研究，再选择与它们明显不同的 Case，验证模型是否能自驱选择不同内容组织和表达形式。参考作品不能成为新的全局风格模板。

共同判断标准是：我们是否真正提高了 Agent 团队的任务理解、专业分工、工具执行和创作质量；而不是接口数量、文件数量或 UI 复杂度是否增加。


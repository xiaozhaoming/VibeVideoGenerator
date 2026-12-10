# VibeVideoGenerator 创作系统 V2：开放式 Skill 与视觉生产架构

状态：架构协议与能力目录第一阶段落地；尚未接入新的 3D、物理模拟或 AI 视频渲染执行器。  
基线：`feat/local-seat-workbench-v1` 当前远端 HEAD；本方案在独立分支上叠加，不覆盖本地部署分支。

## 1. 核心原则

**吸收专业 Skill 的方法论，不继承它为小白用户预设的全部产品约束。**

`vibe-knowledge-film` 把两套视觉世界、16:9、无旁白、专用 Canvas 引擎和质量流程封装在一起，降低了初学者的使用门槛。这是优秀的专家工具设计，但这些约束属于该 Skill 的适用范围，不是 VibeVideoGenerator 的全局规则。

我们吸收：
- 概念先理解，再寻找外行可识别的形象。
- 文案动词必须在画面中产生可见结果。
- 先例子、后抽象结论；允许提问、命名和结论留白。
- 分镜、关键帧、运动抽检和多轮视觉 QA。
- 事实出处、数字一致性与类比边界。

我们不全盘继承：
- 不把夜曲、寓言写成产品全局枚举。
- 不把 16:9 写成全局比例限制。
- 不强制所有视频无旁白。
- 不要求所有题材采用同一套颜色、字体、字幕位置和镜头语法。
- 不把该 Skill 的专用 Canvas 引擎指定成唯一渲染后端。

## 2. 从 Hypit 吸收什么

Hypit 将 Skill 的生产知识与可执行 Distribution、Author Packages、Runtime、Provider 和项目 Source 分开。组件由自己的接口与实现负责，项目通过依赖声明组合它们。

VibeVideoGenerator 采用相同的职责分离思想，但不会直接复制 Hypit 的 SVML/Runtime，也不会在没有必要时引入第二套完整视频工程语言。

参考：
- https://github.com/hypit-ai/hypit
- https://github.com/hypit-ai/hypit/blob/main/skills/hypit/SKILL.md
- https://github.com/hypit-ai/hypit/blob/main/docs/guide/packages.md

## 3. 五层逻辑架构

1. **Creative Intelligence**：Research、Knowledge Model、Director、Editorial、Narrative、Creative Skills。
2. **Creative Specification**：结构化表达创作意图、受众结果、视觉/音频意图和质量要求。
3. **Visual & Audio Capabilities**：Skill Registry、Visual Grammar Registry、Renderer Registry、Audio Capability Registry、专业组件。
4. **Production Orchestration**：Scene Graph、Timeline、Compositor、Asset Management、QA。
5. **Delivery**：多画幅预览、编码、项目归档和 MP4 输出。

五层是逻辑边界，不要求拆成五个进程或五个 Agent。前端继续轻便，复杂能力封装在中后台。

## 4. 三种注册表必须解耦

### Skill Registry

描述专业工作方法：适用阶段、输入输出类型、质量门槛、依赖能力及本 Skill 自己声明的约束。

Skill 可以推荐某些 Visual Grammar，但不拥有全局风格枚举。Skill 的固定画幅、无旁白、时长范围等限制只有在用户选择该 Skill 时才生效，并应向用户披露。

### Visual Grammar Registry

描述风格本身：视觉语言、色彩/字体/材质参数、运动语法、推荐画幅等。

Visual Grammar 不指定唯一 Renderer。相同 Grammar 可以有多个实现；同一 Renderer 也可以服务多个 Grammar。

### Renderer Registry

描述实际可执行后端提供的能力，例如 `canvas-2d`、`camera-3d`、`volumetric-light`、`physics-simulation`、`media-composition`。

导演给出 required capabilities 与优先/回退 Renderer IDs；注册表根据能力、画幅支持和偏好选择后端。若没有可用后端，明确报告缺口，不得把 3D 静默降级成 Canvas 圆点，还声称已实现原效果。

## 5. 画幅策略

画幅属于 Project / Delivery 维度；Visual Grammar 可以给推荐值，Skill 可以为自身声明约束，但不得形成产品全局锁定。Skill / Grammar 的比例 token 是开放字符串（例如 4:5、2.35:1）；当前 VibeProject 输出引擎仍只实现 16:9、9:16、3:4、1:1。能力解析会分别检查“该 Skill 是否允许所选比例”和“实际 Renderer 是否支持该比例”。

当前 V1 renderer 已知支持：16:9、9:16、3:4、1:1。输出方案应保留用户选择和成片后重新构图/导出的能力。某个外部 Skill 如果只支持 16:9，必须明确标注这是该 Skill 的局部限制，不得传播到其他创作流程。

## 6. 工程协议与代码落地

新增：
- `src/types/creativeSystem.ts`：开放式 Skill、Visual Grammar、Renderer、Visual Intent 与 CreativeSpec V2 合同。
- `src/engine/creativeRegistry.ts`：版本化 Skill / Grammar Registry，以及基于能力的 Renderer 解析。
- `src/engine/creativeSystem.test.ts`：验证开放风格 ID、后端与风格解耦、能力选择、回退和 Skill 局部约束。

兼容性：
- 现有 `VibeProject` 和 V1 JSON 保持可导入；完整项目可通过可选 `creativeSpec` 持久化 V2 创作意图、Skill ID、Grammar 选择和开放比例 token。
- 新的 `visualGrammar` / `visualIntent` 元数据为可选字段。
- 旧 `themeId` 与 `visualType` 继续服务当前 Canvas 预览；它们不再代表未来完整的视觉语言分类。
- 注册表当前只登记真实存在的 `canvas-2d`。其他后端必须实现并验收之后才能注册。
- Preview 对带有未满足能力需求的方案不再渲染 Canvas 假样片，而是显示缺失能力；能力可用但采用 Canvas 代表性画面时，明确标注它不是完整风格渲染。

## 7. 当前尚未完成的执行工作

这次不是“多渲染器已上线”。目前已经有协议与能力解析基础，但尚未完成：
- Scene Graph 到 Renderer Adapter 的执行分派。
- WebGL/Three.js 空间场景后端。
- 物理模拟后端（裂纹、流体、应力等）。
- AI 图片/视频素材作为时间轴媒体层的完整处理。
- 事件级 transition intent 到实际转场的渲染联动。
- 新 Visual Grammar 的真实动态样片与对比 Preview UI。

后续按 Benchmark 验收：富兰克林效应（电影化象征）、冰面/雪花（模拟→诗性隐喻）、知识短片（吸收 vibe-knowledge-film 方法但不锁定其产品约束）。

## 8. 验收原则

- 任意新的 Skill ID / Visual Grammar ID 不需要修改全局 TypeScript enum。
- 多个 Visual Grammar 可以映射同一 Renderer；一个 Grammar 可以在不同后端实现。
- 能力不足时给出缺失项和候选 Renderer 报告，不静默降级。
- Skill 的局部限制不会变成应用全局限制。
- V1 JSON 仍然能够导入。
- 当前只宣称 Canvas 2D 已实现；未实现的 Renderer 不出现在可执行能力目录。
- 最终质量仍以内容内核、事实、视觉语义、运动、音画和成片观看验收为准。


## 9. Agent orchestration is the creative control plane

The local creative system is driven by Hermes Agent Runtime. VibeVideoGenerator does not directly choose a reasoning model or make creative decisions in local mode.

Role definitions specify responsibilities, boundaries, tool families, delegation policy and quality criteria. They must not prescribe creative answers such as a fixed number of shots, a universal visual style, a default music genre or a standard narrative formula.

Hermes dynamically decides which specialist roles to instantiate, which model and tools to use, which tasks can run in parallel, when to delegate, and when work must return for revision. The application provides stable task contracts, project state and execution APIs; Hermes owns the reasoning and orchestration.

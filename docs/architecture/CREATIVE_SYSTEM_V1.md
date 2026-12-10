# VibeVideoGenerator 创作系统升级方案 V1

状态：本地化第一阶段实施基线。日期：2026-12-09。

> V2 的 Skill / Visual Grammar / Renderer 解耦协议见 [CREATIVE_SYSTEM_V2.md](./CREATIVE_SYSTEM_V2.md)。本文件保留 V1 阶段的决策记录，不作为 V2 的完整架构规范。

## 产品原则

1. 内容内核优先，效果服务于内核。视觉精美不能抵消观点空洞、事实错误或论证不成立。
2. 先建立作品的解释模型，再设计分镜和特效。概念模型适用时，必须说明它如何解释主题以及如何映射事实。
3. 不穷举题材类型。采用多维 Creative Specification，而不是固定的 6 种/8 种题材枚举。
4. 用户只提供主题、时长和可选用途。内容方向、叙事方式、音乐和视觉由专业创作系统规划；用户通过具体 Preview 选择，不填写技术参数。
5. AI 负责创意意图和结构，确定性引擎负责渲染、音频和导出。
6. 前端轻量，中后台封装复杂能力；专业参数默认隐藏，必要时放入高级编辑区。

## 创作描述维度（开放式，不是行业统一分类标准）

- Subject Domain：人文、历史、天文、皮肤科学、消费、商业等。
- Audience Outcome：知道、理解、应用、判断、观点重构、情感体验等。
- Knowledge Model：事实、概念、程序、因果、时间、比较、系统、证据等。
- Editorial Mode：说明、诗性、观察、参与、调查、人物、评论等。
- Narrative Structure：悬念、误区纠正、因果递进、问题解决、尺度转换、时间演化等。
- Conceptual Architecture：24 小时压缩、文明能力模型、人生轨迹/银河隐喻等（不适用时可以为空）。
- Visual Representation：时间线、图表、空间结构、剖面、粒子、3D、数据关系等。
- Production Constraints：时长、画幅、帧率、音乐、素材来源和渲染预算。

这些维度借鉴教育目标、纪录片模式、新闻编辑、叙事学、信息可视化和多媒体学习理论，但本表是产品工程化描述，不宣称是业内现成的统一标准。

## 核心生产链

Brief → Research Pack → Conceptual Architecture → Storyboard → Master Visual System → Scene Graph / Timeline → Render → QA。

Research Pack 整理来源、时间戳、事实和证据等级、知识关系、不确定性、反证、领域规范和可视化机会。

Conceptual Architecture 是 Research 与 Director 的共同交付物，至少包括核心问题、编辑观点、范围、知识模型、主概念模型/隐喻、事实映射规则、数据来源/量纲/比例/误差、科学与艺术类比边界、叙事转折和情感落点。

Master Visual System 在逐镜生成前定义全片色彩、字体、材质、光照、空间、摄影机、运动语法、转场原则、信息层级与留白规则。

QA 分为 Evidence、Concept、Editorial、Visual、Motion/Audio 和 Technical。内容 Gate 不通过，不能用视觉高分抵消。

## 用户端工作流

1. 输入主题和目标时长；受众/用途可以选填。
2. 系统产出 2–3 套真正不同的内容方向预览：核心观点、观众价值、叙事方式、视觉方案和代表性 sample scene。
3. 每套方向提供可运行的短视觉 Preview；音乐提供短时 Demo（当前内置引擎提供 8 秒试听）。
4. 用户选择方向和喜欢的音乐；画幅在预览阶段选择，不在立项时锁死。当前支持 9:16、16:9、3:4、1:1，成片后可重新选择其他受支持画幅导出。
5. 系统按确认方案生成完整工程；用户主要进行预览、局部修改和导出。

不要求用户填写 BPM、镜头数、pacingArc、tempoScale、audioMode、drawCode 或转场技术参数。

## 三个创作 Benchmark

- 把一生画成一条线：人文命题 + 时空科学概念 + 宇宙尺度转换；人生曲线是解释性判断，光锥类比不能冒充严格物理图。
- PROMETHEUS II：文明里程碑 + 能量/技术发展模型 + 章节视觉系统；能源能力不等于文明全部价值，注意选择性叙事。
- 人类历史压缩进 24 小时：时间映射 + 事件刻度 + 加速度体验 + 未来想象；必须说明起点、终点、比例、误差，并区分历史事实和未来想象。

三个作品是不同创作方法的 Benchmark，不是统一模板。

## 本地 seat 模式边界

张三 AI 席位负责产出创作预览 JSON 和完整项目 JSON；本地工作台不连接 Gemini，也不通过 Node/Express 代理第三方模型。工作台负责 JSON 导入、Canvas 预览、音乐试听、画幅选择、局部编辑和导出。原 Gemini 网页版保持原路径。

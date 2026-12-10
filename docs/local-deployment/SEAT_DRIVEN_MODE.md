# 手动 JSON 外部席位交接模式（非本地 Hermes 正常运行模式）

> 重要：`AI_MODE=seat` 是手动文件交接模式，会关闭工作台内部的 LLM 调用。它不代表“由 Hermes 负责执行模型请求”。本地正常工作台应使用 `AI_MODE=hermes`、`VITE_AI_MODE=hermes`，所有 AI 导演、方案、工程、局部修改和发布物料请求统一通过 Hermes Provider。

## 用户流程

1. 本地工作台填写主题和时长，下载创作需求单。
2. 将需求单交给 Hermes，让它产出 2–3 套 creative-preview JSON。
3. 在工作台导入预览包，逐个查看方向观点、叙事方式和约 6 秒循环动态样片；对音乐试听约 8 秒 Demo。动态样片由现有 Canvas 渲染器执行，不额外调用模型。
4. 在预览页选择画幅（支持 9:16、16:9、3:4、1:1），选择方向和音乐，然后点击确认导出制作单。
5. 将 production-approval JSON 交给 Hermes，要求其按确认方案生成完整 VibeProject JSON。
6. 导入完整工程，预览、局部编辑、导出视频。后续仍可改变画幅重新导出。

## 启用

只有确实需要手动下载/导入 JSON，而不希望工作台内执行 LLM 时，才在项目根目录创建 .env：

```env
AI_MODE=seat
VITE_AI_MODE=seat
```

不需要 GEMINI_API_KEY。

```bash
bun install
bun run dev
bun run lint
bun run test
bun run build
```

seat 模式下隐藏 AI 导演聊天、AI 生成方案、AI 快速改镜和 AI 发布物料。该模式不调用 Gemini，也不调用 Hermes Provider；创意预览和完整工程完全通过 JSON 文件交接。不要把 seat 模式作为正常本地工作台的默认运行模式。

## 创意预览 JSON

```json
{
  "kind": "creative-preview",
  "topic": "油痘肌冬季如何护肤",
  "targetDurationSec": 60,
  "options": [
    {
      "id": "direction-a",
      "name": "先纠正控油误区",
      "themeId": "cyan-blueprint",
      "recommendedAudioStyleId": "minimal-glass",
      "editorialThesis": "冬季油痘肌不应以过度清洁代替皮肤护理",
      "audienceOutcome": "理解控油与保湿不是同一个指标",
      "narrativeApproach": "误区纠正 → 机制解释 → 行动建议",
      "visualDirection": "皮肤剖面、油脂分布和轻薄凝胶的科学可视化",
      "hookConcept": "冬天的油痘肌，最怕的可能不是油",
      "recommendedBpm": 104,
      "musicRationale": "克制、清透，给科学信息留出呼吸感",
      "palettePreview": ["#0D1724", "#66C7D9", "#E6DCCB"],
      "sampleScene": {
        "id": "preview-01",
        "role": "hook",
        "durationSec": 5,
        "headline": "出油，不代表不需要保湿",
        "subline": "用视觉区分皮脂和保湿需求",
        "visualType": "procedural",
        "beatIntensity": 0.7,
        "visualProps": {},
        "drawCode": "v.drawCircleArc(v.cx, v.cy, v.u * 0.2, 0, Math.PI * 2, v.p, v.accent, 1.5, 0.8);"
      }
    },
    {
      "id": "direction-b",
      "name": "冬季护肤的稳定策略",
      "themeId": "editorial-paper",
      "recommendedAudioStyleId": "monument-valley",
      "editorialThesis": "冬季护肤应优先减少刺激并维持适度保湿",
      "audienceOutcome": "掌握精简、可执行的护理顺序",
      "narrativeApproach": "用户痛点 → 错误行为 → 三步护理",
      "visualDirection": "编辑式排版、护肤步骤和柔和产品质感",
      "hookConcept": "冬天护肤，步骤越多越好吗？",
      "recommendedBpm": 96,
      "musicRationale": "平稳、温暖，适合步骤讲解",
      "palettePreview": ["#F1EDE4", "#A5B9A5", "#3B4652"],
      "sampleScene": {
        "id": "preview-02",
        "role": "hook",
        "durationSec": 5,
        "headline": "让皮肤先稳定下来",
        "subline": "精简步骤比不断叠加更重要",
        "visualType": "procedural",
        "beatIntensity": 0.6,
        "visualProps": {},
        "drawCode": "v.drawCircleArc(v.cx, v.cy, v.u * 0.2, 0, Math.PI * 2, v.p, v.accent, 1.5, 0.8);"
      }
    }
  ]
}
```

options 允许 2–4 个。每个方向必须提供 sampleScene；内容方向不能只通过换配色伪装成不同方案。

## 完整工程 JSON

允许顶层直接使用 VibeProject，也允许包装为 { "project": { ...VibeProject... } }。必须包含非空 scenes；最多 80 镜。每镜 drawCode 只使用 ctx 和 v，不访问浏览器全局、网络或系统对象。可用绘图助手参见 src/engine/sandbox.ts 的 VibeDrawHelpers。

## 画幅规则

画幅支持当前 renderer 已支持的多种比例。用户无需在输入主题时作决定。方向预览可以先选一个用于查看的比例，导出时允许重新选择其他受支持比例；创作流程不得把单一比例写死为永久限制。

## 安全注意

导入器只做结构校验和危险标识符的基础拦截；现有 drawCode 执行机制不是严格安全沙箱。因此只导入可信 AI 席位产出的 JSON，不要导入陌生来源的项目。


## Creative System V2 扩展字段

当前工作台继续兼容原来的 `creative-preview` 与完整 `VibeProject` JSON。新方案可以额外包含：

- `skillIds`：所选择的专业 Skill ID 列表（开放式字符串）。
- `visualGrammar`：开放式视觉语言 ID、版本、参数、requiredCapabilities、preferredRendererIds、fallbackRendererIds。
- `sampleScene.visualIntent`：镜头级视觉意图和能力需求。
- `aspectRatioPolicy`：局部 Skill 或 Grammar 的画幅偏好/约束。

这些扩展字段不会自动安装 Skill 或增加新的渲染后端。当前已登记并实际存在的渲染能力仍只有 Canvas 2D；若指定 camera-3d、volumetric-light、physics-simulation 等尚未安装的能力，必须明确报告未匹配，不得假装已经渲染。

详细协议与 Hermes 接力任务见：
- [Creative System V2](../architecture/CREATIVE_SYSTEM_V2.md)
- [Hermes V2 handoff](./HERMES-V2-HANDOFF.md)

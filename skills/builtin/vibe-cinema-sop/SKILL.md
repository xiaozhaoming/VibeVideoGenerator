---
id: vibe-cinema-sop
name: VIBE 知识大赏无旁白编导与视觉语法
version: 1.0.0
description: 基于《西方文明/Prometheus》《把人类历史压缩进24小时》与开源 Vibe-Knowledge 社区实测沉淀的无旁白科普视频编导与 drawCode 视觉规范
targets:
  - chat
  - generate-mocks
  - generate-project
  - patch-scene
priority: 100
enabled: true
---
# VIBE 知识大赏 · 无旁白编导与视觉语法规范

## 1. 无旁白铁律（Zero-Voiceover First Principles）
- 全片无配音时，文字是唯一的语言信息载体，但必须遵守信息层级：**主图形 > 金属主标题 > 附着标签 > 边角文献注释**。
- **先现象后概念**：不要在第一镜就丢出干瘪术语，先用反常识问题/直观几何比喻建立好奇（如“如果把 330 万年压缩进 24 小时……”或“普罗米修斯盗火”），再亮出年份与定律命名。
- **双语印记感**：顶部 `eraLabel` 使用简短大写英文+年代印记（如 `432 BC · ATHENS` 或 `23:59:54 · STEAM`），主标题 ≤14 字且必须给出 `highlightKeyword`，副标题 ≤22 字，底部 `footnote` 给出真实年份或出处文献。

## 2. 两条已验证的爆款结构母版
- **史诗演化流（对标《西方文明 / Prometheus》）**：
  - 视觉底色双极交替：黑曜石暗场承载火种/思想跃迁，暖羊皮纸亮场承载实体造物（神庙、路网、蒸汽机、微粒）。
  - 连续演化标尺：全片共享同一套持续递增的 `hudMetricLabel`（如 `K-INDEX`、`CLOCK`、`ENTROPY`），跨镜头连续推进。
  - 结尾三件套：金光主命题回归 + 交互式余韵提问 + 文献/年份图谱闭环。
- **极简时钟/尺度流（对标《把人类历史压缩进 24 小时 / The Second Day》）**：
  - 前半程漫长克制留白（制造漫长平庸的对比），临近临界点快速倍速切镜（指数爆发），最后用一屏静默停顿卡（“至今为止的一切都真实发生过”）切入破晓日出升华。

## 3. 镜头与 drawCode 硬约束
- **无边框全画幅空间**：严禁在画面外围绘制方框或圆角矩形容器把几何图形关起来。
- **镜头是标点**：利用 `camera`（`startZoom`, `endZoom`, `panX`, `panY`）制造持续推拉或横移；禁止连续 3 镜使用同向快推；核心揭晓镜才给高对比推近。
- **6 镜节奏推进（hook -> analogy -> analogy -> core -> core -> outro）**：每一镜必须编写差异化的 3D 线框/矢量轨迹/粒子场/天体轨道 `drawCode`，线条生长随 `prog = v.ease(Math.min(1, v.p * 1.35))` 逐笔描绘。

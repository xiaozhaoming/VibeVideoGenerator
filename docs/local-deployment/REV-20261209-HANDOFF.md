# 张三本地部署与联调任务单（REV-20261209）

分支：feat/local-seat-workbench-v1

## 本轮目标
本地工作台使用张三的外部 AI 席位，不连接 Gemini API。张三产出 JSON，本地负责 Preview、音乐试听、编辑与导出。

## 环境
.env：
AI_MODE=seat
VITE_AI_MODE=seat

运行：
bun install
bun run dev
bun run lint
bun run test
bun run build

## 验收顺序
1. 首页只显示主题和时长两个基本设定；画幅暂不要求输入。
2. 下载 vibe-creative-brief.json，交给张三。
3. 张三返回 creative-preview JSON，至少 2 套方向，每套包含核心观点、叙事方式、音乐建议、sampleScene.drawCode。
4. 工作台导入后显示方向卡片和约 6 秒循环动态样片；可试听内置约 8 秒音乐 Demo。
5. 用户选择画幅、方向、音乐后导出 vibe-production-approval.json。
6. 张三据确认单生成完整 VibeProject JSON。
7. 工作台导入完整工程，预览、编辑并导出 MP4；检查 9:16、16:9、3:4、1:1 四种比例。
8. seat 模式检查浏览器 Network 与服务端日志，确认没有 Gemini 请求。

## 音画复核
- 按 v2 修订后的 50ms 窗口口径复验 hush，不沿用旧 6dB 结论。
- cut/dissolve/morph 的事件级 transition intent 列为 renderer 后续工作，不在本次本地席位接入中仓促重写 renderer。
- BPM 检测输出候选与置信度，考虑半拍/双倍拍。
- 归一在最终 Master Bus，检查是否破坏 hush 对比和瞬态。

反馈需包含真实命令、启动与 build/test 结果、JSON 样本、导入结果、导出参数、MP4 时长/帧率/音轨、四种画幅及失败日志。不要只报告“可用”。

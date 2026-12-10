# VibeFrame Studio 工作流交互与版本标识

## 用户流程

工作台统一为三阶段：

1. **选题与内容策划**：Gemini / Hermes 集成模式通过 AI 导演对话启动；手动外部席位模式通过结构化简报启动。
2. **方案预览与确认**：比较真实创作方向、视觉表达、画幅和音乐。
3. **工程编辑与成片**：导入/生成完整 VibeProject，编辑分镜并导出视频。

无论使用哪种模型接入方式，顶部都显示三步导航、当前步骤编号、阶段名称、下一步操作提示和进度。模型传输方式不能决定用户能否看到工作流导航。

新项目从第 1 步启动；重新打开已有完整项目时恢复到第 3 步。

## 阶段门禁

src/engine/workflow.ts 作为唯一阶段访问规则：
- 所有模式都使用相同门禁：生成或导入创作方向预览后解锁第 2 步；生成或导入完整工程后解锁第 3 步。
- 集成 AI 模式通过 AI 导演对话生成方向和工程；手动席位模式通过简报、preview JSON 和完整工程 JSON 逐步交接。
- 带 CreativeSpec 的完整工程先进入第 2 步展示 renderer/画幅能力提示，并有明确的继续编辑按钮。

TopBar 与 App 阶段跳转使用同一函数，避免 UI 门禁和运行逻辑不一致。

## 版本标识

- 当前应用版本：0.2.0。
- 右上角同时显示产品版本与构建 commit 短 SHA。
- Vite 从 CI 提供的 Git SHA 或本地 Git HEAD 读取构建 ID；不在 Git 环境时显示 local。
- 只有重新构建并部署后，用户界面才会显示新版本；仅推送 Git 不会自动更新已经运行的旧进程。

## 验收命令

```bash
bun run lint
bun run test
bun run build
```


## 本地 LLM 执行原则

本地正常运行使用 `AI_MODE=hermes` 与 `VITE_AI_MODE=hermes`。五个 LLM 业务 API 必须统一通过 `server.ts:getAiClient()` 路由到 Hermes Provider；未设置模式时默认 Hermes。Gemini 只允许通过显式 `AI_MODE=gemini` 进入旧版兼容路径。`AI_MODE=seat` 是不在工作台内部执行模型调用的手动 JSON 交接模式，不是 Hermes 集成模式。

注意：当前 Hermes Provider 调用的是 Hermes 配置的 OpenAI-compatible 模型接口，并未启动 Hermes CLI/Agent runtime。若要求 Hermes Agent 自身接收任务并通过本地工具链执行，需要单独实现 runtime bridge。

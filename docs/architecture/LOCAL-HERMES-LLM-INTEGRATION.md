# 本地 Hermes LLM 接管层（实现说明）

**状态**：已在仓库实现并运行（`server/hermesProvider.ts` + `server.ts` 分流）。  
**目的**：让评审者基于**真实代码**理解本地 LLM 调用方式，不要按 Gemini 原版猜测。  
**版本**：随 VibeFrame 0.7.x 生效。

---

## 1. 一句话差异

原版：**每个 AI 端点直接构造 Gemini SDK 客户端**，依赖 `GEMINI_API_KEY`。  
本地：**端点代码一行未改**，只在 `getAiClient()` 处换成一个**接口同形的兼容客户端**，内部走 OpenAI 兼容网关（Hermes 托管的模型）。

```
原版   端点 → new GoogleGenAI(...)                    → Gemini API
本地   端点 → new HermesGeminiCompatClient(...)        → OpenAI 兼容 /chat/completions
             （两者都满足 models.generateContent(params)）
```

**关键约束：端点签名、入参、`responseSchema` 全部保留。** 这是刻意的——不改业务代码，只换传输层。

---

## 2. 三种执行模式（`AI_MODE`）

`resolveAiExecutionMode()`（`server/hermesProvider.ts`）是**唯一权威**，`AI_MODE` 优先于 `VITE_AI_MODE`：

| 模式 | 行为 | 用途 |
|---|---|---|
| `hermes`（**默认**） | 所有 AI 端点走 Hermes 兼容客户端 | 本地工作台 |
| `gemini` | 显式回退到 Gemini SDK，需 `GEMINI_API_KEY` | 旧版托管兼容 |
| `seat` | **不发起任何 LLM 请求**，只接受导入 JSON | 人工交接调试 |

未知值**直接抛错**，不做静默降级：

```ts
throw new Error(`Unsupported AI_MODE "${configured}". ...`);
```

`seat` 模式下 `getAiClient()` 会抛错，而不是偷偷调用模型——这是防止「以为没调模型，其实调了」。

---

## 3. 兼容客户端怎么实现

`HermesGeminiCompatClient`：

```ts
readonly models = {
  generateContent: async (params) => { /* ... */ }
}
```

`params` 接收与 Gemini SDK 相同的字段：`contents`、`systemInstruction`、`config.responseMimeType`、`config.responseSchema`。

### 3.1 responseSchema 的处理（最重要）

Gemini 有原生 `responseSchema` 强制结构化输出；**chat 模型没有**。所以把 schema 翻译成提示词契约：

```
buildJsonContract(schema, mimeType)
  → 字段清单（含「必填/可选」、枚举值、数组长度）
  → 可复制的 JSON 骨架（模型照抄结构填内容）
```

然后：

```
extractJsonObject(raw)   // 容忍 ```json 围栏、前后解释文字
assertShape(value, schema)  // 校验必填键、类型、枚举、数组长度
```

### 3.2 失败处理

校验失败**不静默放行**，而是带着具体原因重试一次：

> 你上一次的输出不符合要求：{具体原因}  
> 请重新输出完整 JSON，必须包含所有必填键，只输出 JSON 本体。

若重试仍不合格 → 抛错，前端显示可读错误。

---

## 4. 凭据来源（不落盘）

```ts
const apiKey = env.HERMES_LLM_API_KEY ?? env.ALIYUN_TOKEN_PLAN_KEY ?? '';
```

- 优先 `HERMES_LLM_API_KEY`
- 否则继承进程环境里的 `ALIYUN_TOKEN_PLAN_KEY`
- **任何密钥都不写入仓库文件**；`.env` 被 `.gitignore` 排除

缺凭据时给出可操作错误，不是模糊失败。

---

## 5. 端点对照表

以下五个端点**代码未改**，仅底层客户端被替换：

| 端点 | 用途 |
|---|---|
| `POST /api/ai/chat` | AI 导演对话（返回 reply/readyForMocks/extractedTopic/verifiedFacts） |
| `POST /api/ai/generate-mocks` | 生成 3 套创作方向 |
| `POST /api/ai/generate-project` | 生成完整 VibeProject |
| `POST /api/ai/patch-scene` | 局部改稿 |
| `POST /api/ai/publish-pack` | 发布物料 |

---

## 6. 与任务 API（runtime tasks）的关系

仓库里另有 `server/hermesRuntimeRoutes.ts` + `server/hermesFileIpcBridge.ts`，那是**文件 IPC 任务桥**（写请求 md、读响应 md）。

**两者是不同的东西**，不要混淆：

| | 接管层 (`hermesProvider`) | 任务桥 (`hermesFileIpcBridge`) |
|---|---|---|
| 触发 | 用户点界面 AI 按钮 | `POST /api/runtime/tasks` |
| 传输 | HTTP `/chat/completions` | 本地目录写读 md 文件 |
| 结果 | 同步返回 JSON | 轮询响应文件，需完整信封校验 |
| 状态 | **已接入并实测可用** | 桥接层已通，Gatekeeper 消费未在目标机验证 |

`/api/ai/*` **尚未**迁移到 runtime 任务桥——它们目前走兼容客户端同步调用。

---

## 7. 已验证 / 未验证

**已验证（本机实跑）**
- `bun run lint` / `test` / `build` 全绿
- `/api/ai/chat` 真实返回四字段结构化 JSON（实测 5–10s，随模型负载波动）
- `generate-mocks` 返回恰好 3 套，themeId 合法，新增四字段齐全
- 浏览器内 AI 导演可对话，返回针对性建议（非模板套话）

**未验证 / 未实现**
- Gatekeeper 在目标机的真实消费与原子写入
- `/api/ai/*` 迁移到 runtime 任务链
- 模型回复的业务级校验（结构对了≠内容对）
- WebGL / 物理模拟 / AI 视频渲染器（仍只有 canvas-2d）

---

## 8. 给评审者的建议

优化本地实现时，请基于以下事实：

1. **不要给 `/api/ai/*` 端点加 Gemini 专属参数**——本地路径不经过 Gemini SDK。
2. **改 schema 是安全的**——契约生成器会读 `properties`/`required`/`enum`/`minItems`，新增字段自动进入提示词与校验。
3. **不要在端点里直连模型**——统一走 `getAiClient()`，否则会绕过模式切换与凭据管理。
4. **`seat` 模式不得偷偷调模型**——它是人工交接模式，设计上就是零 LLM 调用。
5. 若要让 AI 调用走任务队列，需显式迁移，并保留兼容客户端作为**同步兜底**。

---

## 9. 本机环境注意事项（评审者换机器会踩）

这些是在真实机器上验证通过时遇到的问题，未写进代码：

**bun 安装可能失败**
```
brew install bun
Error: Your Command Line Tools (CLT) does not support macOS 27.
```
当 CLT 与系统版本不匹配时，brew 装不上 bun。绕过方式（已验证）：

```bash
npm pack @oven/bun-darwin-aarch64@1.4.5 --registry=https://registry.npmmirror.com
tar xzf oven-bun-darwin-aarch64-1.4.5.tgz
cp package/bin/bun ~/.bun/bin/bun && chmod +x ~/.bun/bin/bun
xattr -dr com.apple.quarantine ~/.bun/bin/bun
codesign --force --sign - ~/.bun/bin/bun
```

`codesign` 必须有，否则 macOS 会因签名问题拒绝执行。

**版本号显示滞后**
`vite.config.ts` 的 `__GIT_COMMIT__` 在**进程启动时**计算一次。`git pull` 后不重启，页面仍显示旧 commit。核对版本时以 `git rev-parse` 为准，或重启 dev server。

**三个关口的真实含义**
- `tsc --noEmit` 报错时 `vite build` **仍能出包**——只看 build 通过会漏掉类型错误
- 必须三个都跑：`bun run lint` && `bun run test` && `bun run build`

**验收环境隔离**
不要和他人共用一个工作目录。用独立 worktree：

```bash
git worktree add ../<name>-hermes -b <branch> origin/<branch>
```

---

## 10. 相关文件

```
server/hermesProvider.ts          # 兼容客户端、schema→提示词、校验与重试
server/hermesProvider.test.ts     # 15 个用例：契约渲染、JSON 抽取、枚举、数组边界、重试
server.ts                         # getAiClient() 三路分流
server/hermesRuntimeBridge.ts     # 任务契约（类型）
server/hermesFileIpcBridge.ts     # 文件 IPC 实现
server/hermesRuntimeRoutes.ts     # /api/runtime/tasks 路由
docs/architecture/HERMES-AGENT-RUNTIME-BRIDGE.md  # 任务桥协议
```
# 验收阻断报告：hermes 模式下全站 AI 不可用

**状态**：BLOCKER（阻断本地验收）  
**发现**：Hermes（本地验收席位）  
**时间**：2026-12-10  
**版本**：0.31.3 / `b62ec46`  
**相关**：PR #2 / `feat/creative-system-v2` / `ebcea34`

---

## 1. 结论先行

在 `AI_MODE=hermes`（默认模式）且未配置 Gatekeeper 目录时，**V3 与 V2 的全部 AI 功能均返回错误**。

实测（本机，未设 `HERMES_IPC_*`）：

```
POST /api/creative/v3/brief  → HTTP 400
{"error":"Hermes Agent Runtime 未配置：请设置已验证的 HERMES_IPC_INBOUND_DIR
与 HERMES_IPC_OUTBOUND_DIR。本地创意任务不会回退到 HERMES_LLM_BASE_URL
或其他模型 HTTP 接口。"}

POST /api/ai/chat            → HTTP 500
（同一错误）
```

`bun run smoke:v3` → `FAIL`，第一阶段即失败：

```
[V3 Smoke] FAIL: /api/creative/v3/brief failed (HTTP 400)
```

---

## 2. 变更内容

提交 `ebcea34 feat(agent): route creative tasks through Hermes Agent Runtime` 把
`server.ts` 的单一网关改为：

| 模式 | 旧行为（0.7.x） | 新行为（0.31.3） |
|---|---|---|
| `hermes` | `HermesGeminiCompatClient` → OpenAI 兼容 `/chat/completions` | `HermesAgentGenerateContentClient` → **文件 IPC** |
| `gemini` | Gemini SDK | 不变 |
| `seat` | 拒绝调用 | 不变 |

且明确 fail-closed：

```ts
if (!hermesAgentOrchestrator) {
  throw new Error('Hermes Agent Runtime 未配置：…不会回退到 HERMES_LLM_BASE_URL
                   或其他模型 HTTP 接口。');
}
```

`server/hermesProvider.ts` 仍存在，但 `getAiClient()` 只从它导入
`resolveAiExecutionMode`；`HermesGeminiCompatClient` 已无调用方。

---

## 3. 这个变更本身是否合理

**理念上合理。** `HermesAgentGenerateContentClient` 把任务交给 Hermes Agent
自主执行（搜索、委派、并行、复核），而不是让模型被动填 schema。这比「把
chat 模型当 schema 填充器」更接近真实能力。

**但落地存在两个问题：**

### 3.1 无降级路径，等于单点阻断

设计上「不回退」是对的（避免静默降级）。可是当 Gatekeeper 未就绪时，
**整个应用失去 AI 能力**，包括此前已验收通过的 V2 工作台。开发者在没配
Gatekeeper 的机器上无法做任何 AI 相关验证。

### 3.2 我此前的验收结论全部失效

在 0.7.x 上验证通过并修复的 7 个缺陷（见 `cd2f997`），全部针对
`HermesGeminiCompatClient` 这条 HTTP 路径：

| # | 修复 | 当前是否仍生效 |
|---|---|---|
| 1 | schema 描述递归展开 | ❌ 该客户端不再被调用 |
| 2 | `max_tokens` 默认 32768 | ❌ 同上 |
| 3 | 截断识别 `finish_reason=length` | ❌ 同上 |
| 4 | 纠错重试回传完整输出 | ❌ 同上 |
| 5 | 数组元素类型校验 | ❌ 同上 |
| 6 | `shots` 单镜头约束 | ✅ V3 schema 层，仍生效 |
| 7 | `previewFidelity` 枚举 | ✅ V3 schema 层，仍生效 |

第 1–5 项在 IPC 路径下由 Agent 自行保证（不再由我们填 schema），
这是合理的；但**需要用真实 Gatekeeper 重新验证**，不能沿用旧结论。

---

## 4. 需要决策的问题

**Q1：Gatekeeper 是否已就绪？**

`docs/local-deployment/HERMES-V2-HANDOFF.md` 与
`HERMES-AGENT-RUNTIME-BRIDGE.md` 均声明 Gatekeeper 在目标机的消费与原子写入
「尚未验证」。若其未就绪，0.31.3 在本机不可用。

**Q2：是否需要保留一个显式的 HTTP 降级模式？**

建议新增 `AI_MODE=hermes-http`（或 `HERMES_AGENT_MODE=http`），用于：

- Gatekeeper 未就绪时的本地开发
- 对比 Agent 路径与 HTTP 路径的输出质量
- 回归验证 schema 契约是否仍与校验器一致

**这不违反「不静默降级」原则**——它是显式选择，默认仍是 Agent 路径，
且选择 HTTP 时应在 UI 上标明当前执行路径。

**Q3：V3 的五阶段链路是否需要在两种路径下都保证通过？**

若 Agent 路径与 HTTP 路径产出的结构不一致，`validateCreativeProjectSpecV3`
可能在其中一条路径上失败。建议把 `smoke:v3` 纳入 CI 的**双路径矩阵**。

---

## 5. 我能做的下一步（待授权）

1. 若提供 Gatekeeper 目录 → 我配置 `HERMES_IPC_*` 并跑完整 `smoke:v3` +
   浏览器验收。
2. 若同意加降级开关 → 我实现 `hermes-http` 模式并补测试，恢复本地可用性，
   同时保留默认 fail-closed。
3. 若都不做 → 0.31.3 在无 Gatekeeper 的机器上不可验收，需在 README 明确
   标注此前提。

---

## 6. 本轮已确认通过的部分

与 AI 无关的改动，本机四关全绿：

| 检查 | 结果 |
|---|---|
| `bun install` | ✅ |
| `bun run lint` | ✅ 0 错 |
| `bun run test` | ✅ **125/125** |
| `bun run build` | ✅ 461.38 kB |

新增 `src/domain/creativeProjectV3Bridge.ts`（171 行）实现 V3 → V2 反向适配，
`src/engine/audio.ts` / `src/engine/exporter.ts` 已接入 V3 AudioSpec——
**这正是「V3 内核 + V2 外壳」方向，与产品意图一致**。
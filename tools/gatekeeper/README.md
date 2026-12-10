# 本地 Gatekeeper 参考实现

**用途**：让 VibeFrame 工作台在本机真正跑通 Hermes Agent Runtime。

从 0.31.x 起，`AI_MODE=hermes`（默认）**不再走模型 HTTP**，而是把创作任务写成
文件投递到 inbound 目录，等 Gatekeeper 处理后再从 outbound 读回。若未配置这两个
目录，全部 AI 功能（V2 与 V3）都会 fail-closed。

本目录提供一个最小可用的 Gatekeeper：守护 inbound → 解析请求 → 调模型 →
按 protocol 1.0.0 写回 outbound。

---

## 快速开始

```bash
# 1. 建目录
mkdir -p ~/vibeframe-gatekeeper/{inbound,outbound,claim}

# 2. 启动 Gatekeeper（继承 ALIYUN_TOKEN_PLAN_KEY 即可）
GATEKEEPER_INBOUND=$HOME/vibeframe-gatekeeper/inbound \
GATEKEEPER_OUTBOUND=$HOME/vibeframe-gatekeeper/outbound \
GATEKEEPER_CLAIM_DIR=$HOME/vibeframe-gatekeeper/claim \
node tools/gatekeeper/gatekeeper.mjs

# 3. 另开终端启动工作台，指向同一组目录
export HERMES_IPC_INBOUND_DIR=$HOME/vibeframe-gatekeeper/inbound
export HERMES_IPC_OUTBOUND_DIR=$HOME/vibeframe-gatekeeper/outbound
bun run start

# 4. 验收
VIBEFRAME_BASE_URL=http://127.0.0.1:3000 bun run smoke:v3
```

---

## 环境变量

| 变量 | 必需 | 说明 |
|---|---|---|
| `GATEKEEPER_INBOUND` | ✅ | 工作台写请求的目录 |
| `GATEKEEPER_OUTBOUND` | ✅ | Gatekeeper 写响应的目录 |
| `GATEKEEPER_CLAIM_DIR` | — | 去重标记目录，默认同 inbound |
| `GATEKEEPER_API_KEY` | — | 缺省回退 `ALIYUN_TOKEN_PLAN_KEY` |
| `GATEKEEPER_MODEL_ENDPOINT` | — | 缺省回退 `HERMES_LLM_BASE_URL` |
| `GATEKEEPER_MODEL` | — | 默认 `deepseek-v4.1-flash-1017` |
| `GATEKEEPER_MAX_TOKENS` | — | 默认 32768 |
| `GATEKEEPER_POLL_MS` | — | 轮询间隔，默认 1000 |

---

## 协议实现要点（踩过的坑）

### 1. 请求结构在 `input.assignment`，不是 `input.context`

真实信封：

```json
{
  "input": {
    "orchestration": { ... },
    "assignment": {
      "objective": "...",
      "outputContract": { /* JSON Schema */ },
      "context": {
        "systemInstructions": "...",
        "userInput": "...",
        "responseSchema": { ... }
      }
    }
  }
}
```

早期按 `input.context` 读取，模型只收到空对象，回复「只收到 `[object Object]`」。

### 2. 绝对不要移动或删除 inbound 里的请求文件

工作台用「请求文件是否仍存在」判断任务还在排队：

```ts
// server/hermesFileIpcBridge.ts
await readFile(this.requestFile(n), 'utf8');
return { state: 'queued', ... };
```

把请求 `rename` 到别处，工作台立刻返回 `IPC_REQUEST_NOT_FOUND`。
去重请用独立的标记文件（`claim/请求-001.md.processing`）。

### 3. 响应必须原子写

先写 `响应-NNN.md.tmp-<pid>`，再 `rename` 到目标名。否则工作台可能读到半个 JSON，
报 `IPC_RESPONSE_INVALID`。

### 4. 标量数组必须写明元素类型

`{"type":"ARRAY","items":{"type":"STRING"}}` 若在契约里只渲染成 `ARRAY`，
模型会把它写成对象数组，然后校验失败：

```
root.researchPack.unresolvedQuestions[0] 应为字符串
```

契约必须输出「元素为 STRING」。

### 5. `finish_reason=length` 要单独识别

大 payload（尤其 V3 的 directions 阶段）很容易被截断。把它报成「缺字段」会误导排查方向。
默认 32768 输出上限是实测值：单个精简方向约 715 completion tokens，其中约 391 是推理。

---

## 响应信封格式

```json
{
  "protocolVersion": "1.0.0",
  "taskId": "hermes-ipc-001",
  "sequence": 2,
  "timestamp": "2026-12-10T04:03:49.000Z",
  "state": "succeeded",
  "message": "Hermes gatekeeper 完成于 57885ms",
  "result": { /* 符合 outputContract 的结构 */ }
}
```

失败时：

```json
{
  "protocolVersion": "1.0.0",
  "taskId": "hermes-ipc-001",
  "sequence": 2,
  "timestamp": "...",
  "state": "failed",
  "error": { "code": "GATEKEEPER_EXECUTION_FAILED", "message": "...", "retryable": true }
}
```

允许的 `state`：`accepted` / `running` / `awaiting_input` / `succeeded` / `failed` / `cancelled`。

---

## 实现能力边界

**这个 Gatekeeper 是"任务翻译器"**，不是真正的 Agent：

- ✅ 解析 schema 并渲染成提示词契约
- ✅ 调用模型、校验结构、失败重试一次
- ✅ 原子写响应、去重、错误上报
- ❌ 不搜索网页（模型凭训练知识作答）
- ❌ 不派子任务、不并行
- ❌ 不做多轮自主复核

也就是说，工作台所谓的「Hermes Agent 自主判断工作步骤」，在当前实现下只兑现了
「自主决定内容怎么写」，没有兑现「自主决定怎么工作」。

真正的 Agent 能力需要接入 Hermes 本体（工具调用、会话、委派）。本实现是让链路先通
起来的最小版本，用于验证协议与契约，不作为最终形态。

---

## 已验证

- `POST /api/creative/v3/brief` → 成功，返回含真实来源的 researchPack（57.9s）
- 请求/响应往返、轮询取回、信封校验均正常

完整五阶段（brief → directions → direction-preview → storyboard → 持久化）见
`docs/architecture/` 下的验收记录。
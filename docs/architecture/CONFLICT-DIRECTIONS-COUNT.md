# 规格冲突：directions 阶段的数量要求自相矛盾

**状态**：BLOCKER（阻断 smoke:v3 验收）  
**发现**：Hermes（本地验收席位）  
**时间**：2026-12-10  
**版本**：0.31.x / `b62ec46` 之后的本地分支

---

## 1. 现象

`bun run smoke:v3` 在第二阶段失败：

```
[V3 Smoke] Brief / Research / Concept: OK
[V3 Smoke] FAIL: Directions stage returned fewer than two comparable directions.
```

实测模型只返回 **1 个方向**：

```
方向数量: 1
  1. id=D1 | name=箭头不在方程里
```

---

## 2. 三处规格互相矛盾

我通读了 directions 阶段的实现，发现三条同时生效、但彼此冲突的约束：

### 2.1 提示词：允许只给一个

`server/creativeV3Routes.ts` 的 system instruction：

> 你是跨媒介创意总监。根据本次 Case 判断应该提出**一个**有说服力的方向，还是多个
> 真正不同的备选方向；只有在观点、受众收益或叙事路径有实质区别时才增加候选，
> **不要为了凑数量制造重复方案**。

这是明确的创作理念：**反对凑数**。

### 2.2 schema：没有数量约束

```ts
directions: { type: A, items: { ... } }
//           ↑ 无 minItems / maxItems
```

模型无从得知「必须至少 2 个」。

### 2.3 后端校验：至少 2 个

```ts
function validateDirections(value, minimumCount = 1)
```

但 `smoke:v3` 的断言是：

```ts
if (!Array.isArray(directionResult.directions) || directionResult.directions.length < 2) {
  throw new Error('Directions stage returned fewer than two comparable directions.');
}
```

---

## 3. 矛盾的性质

这不是 bug，是**产品意图未定**：

| 若产品要「方向必须是可比较的多个」 | 若产品要「按内容决定，一个也行」 |
|---|---|
| 提示词应删除「判断应该提出一个」 | smoke 与 validateDirections 应放宽到 1 |
| schema 应加 `minItems: 2` | 前端不应强制「比较」交互 |
| 保留「不要凑数」作为质量要求 | 单方向时 UI 应说明「本题材无需并列比较」 |

**当前三者各说各话，任何实现都无法同时满足。**

---

## 4. 同类问题的又一例

这是本次验收中第三次遇到「校验器的规则没有写进 schema」：

| # | 规则 | schema 是否声明 |
|---|---|---|
| 1 | 方向视觉样片必须恰好 1 镜 | 否（已由本地补 `minItems/maxItems: 1`） |
| 2 | `previewFidelity` 三选一 | 否（已由本地补 `enum`） |
| 3 | **directions 至少 2 个** | **否** |

前两个已在本地分支修复。第 3 个涉及产品意图，**我不擅自决定**。

---

## 5. 我的建议

**推荐「按内容决定，允许单方向」，并把 smoke 改宽。**

理由：提示词现在写明的创作理念是对的——为了满足「至少两个」而制造重复方向，
正是产品一直在反对的「凑数」。若强制 2 个，模型会产出表面不同、内核雷同的方案，
污染后续比较。

具体做法：

1. `validateDirections` 默认 `minimumCount = 1`（已是如此），保持。
2. `smoke:v3` 改为断言 `>= 1`，并在结果里记录实际数量。
3. schema 若要保持「鼓励多个」，可加 `minItems: 1`（不再沉默）。
4. 前端在只有 1 个方向时，把「比较」文案改为「确认」。

**若产品确实要求每次都给出可比较的多个方向**，则改为：

1. 删除提示词里「判断应该提出一个」的表述。
2. schema 加 `minItems: 2, maxItems: 4`。
3. 保留「不得凑数」作为质量校验（已有 `validateDirections` 在做重复检测）。

---

## 6. 本轮 Gatekeeper 侧的进展（与本冲突无关）

本地文件 IPC 链路已完整打通，见 `tools/gatekeeper/README.md`：

- `brief` 阶段：`succeeded in 41604ms`，返回含真实来源的 researchPack
- `directions` 阶段：经 3 轮契约修补后 `succeeded in 84974ms`（第 1 轮 palette
  类型错、第 2 轮 appearances 类型错、第 3 轮通过）
- 请求/响应往返、原子写、轮询取回、信封校验均正常

也就是说：**链路是通的，卡在规格冲突，不是技术失败。**
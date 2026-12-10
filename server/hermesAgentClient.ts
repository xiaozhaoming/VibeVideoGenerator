import type { GenerateContentParameters, GenerateContentResponse } from "@google/genai";
import type { GenerateContentClient } from "./geminiResilience.js";
import type { HermesTaskKind } from "./hermesRuntimeBridge.js";
import { assertShape, extractJsonObject } from "./hermesProvider.js";
import { HermesAgentOrchestrator } from "./hermesAgentOrchestrator.js";

type JsonSchema = Record<string, unknown>;

function taskPurposeFor(kind: HermesTaskKind): string {
  switch (kind) {
    case "creative_plan":
      return "完成本次创作所需的研究、理解或策划工作";
    case "preview_directions":
      return "形成或预览适合本次 Case 的创意方向";
    case "project_generation":
      return "完成已确认方向对应的内容与项目交付";
    case "scene_patch":
      return "依据创作者反馈精确修改指定场景并保留其余上下文";
    case "publish_pack":
      return "根据最终作品准备准确、可信的发布物料";
  }
}
export interface HermesAgentClientOptions {
  roleId: string;
  taskKind: HermesTaskKind;
  orchestrator: HermesAgentOrchestrator;
}

/** Compatibility surface for existing handlers; local calls submit to Hermes Agent Runtime, never a model URL. */
export class HermesAgentGenerateContentClient implements GenerateContentClient {
  readonly runtimeManaged = true;
  constructor(private readonly options: HermesAgentClientOptions) {}
  readonly models = {
    generateContent: async (params: GenerateContentParameters): Promise<GenerateContentResponse> => {
      const config = params.config as {
        systemInstruction?: unknown; responseSchema?: JsonSchema; responseMimeType?: string;
      } | undefined;
      const instructions = typeof config?.systemInstruction === "string"
        ? config.systemInstruction
        : config?.systemInstruction === undefined ? "" : JSON.stringify(config.systemInstruction);
      const userInput = typeof params.contents === "string" ? params.contents : JSON.stringify(params.contents);
      const execution = await this.options.orchestrator.execute<unknown>({
        kind: this.options.taskKind, roleId: this.options.roleId,
        objective: this.options.orchestrator.getRoleMission(this.options.roleId)
          + " 当前指派：" + taskPurposeFor(this.options.taskKind)
          + "。依据本次 Case 自主判断工作步骤；必要时搜索、委派、并行协作和复核。"
          + "输出合同用于验证交付结构，不是创作模板；未实际核验或执行的事项必须如实标记。",
        context: {
          systemInstructions: instructions, userInput,
          responseMimeType: config?.responseMimeType ?? "application/json",
          responseSchema: config?.responseSchema ?? null,
          modelHint: "由 Hermes 根据任务复杂度、能力、可用性和成本自行选择推理模型。",
        },
        outputContract: config?.responseSchema ?? { format: config?.responseMimeType ?? "text" },
      });
      let output: unknown = execution.result;
      if (typeof output === "object" && output !== null && "structuredResult" in output) {
        output = (output as Record<string, unknown>).structuredResult;
      } else if (typeof output === "object" && output !== null && "text" in output
        && typeof (output as Record<string, unknown>).text === "string") {
        output = (output as Record<string, unknown>).text;
      }
      if (config?.responseSchema) {
        const parsed = typeof output === "string" ? extractJsonObject(output) : output;
        assertShape(parsed, config.responseSchema);
        return { text: JSON.stringify(parsed) } as GenerateContentResponse;
      }
      return { text: typeof output === "string" ? output : JSON.stringify(output) } as GenerateContentResponse;
    },
  };
}

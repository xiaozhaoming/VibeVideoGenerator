import type { GenerateContentParameters, GenerateContentResponse } from "@google/genai";
import type { GenerateContentClient } from "./geminiResilience.js";
import type { HermesTaskKind } from "./hermesRuntimeBridge.js";
import { assertShape, extractJsonObject } from "./hermesProvider.js";
import { HermesAgentOrchestrator } from "./hermesAgentOrchestrator.js";

type JsonSchema = Record<string, unknown>;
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
        objective: "完成当前创作阶段的专业任务。理解上下文与验收要求，必要时自主调用工具、研究或委派其他专业角色；交付完整、可验证的结构化结果。",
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

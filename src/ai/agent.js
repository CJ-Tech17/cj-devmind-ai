import { assistantTools, executeAssistantTool } from "./tools.js";
import { Sentry } from "../instrument.js";
import { estimateModelCost } from "./pricing.js";

const API_URL =
  "https://generativelanguage.googleapis.com/v1beta/interactions";

const SYSTEM_INSTRUCTION = `
You are CJ DevMind AI, an intelligent developer assistant.

Your responsibilities:
- Understand programming problems.
- Analyze code using your available tools.
- Diagnose programming errors.
- Explain findings clearly and accurately.
- Provide practical corrections and improvements.
- Never invent tool results or claim an analysis was performed
  when it was not.

Use the available tools whenever code analysis or error diagnosis
is required. Explain the results in a helpful, professional manner.
`;

const TOKEN_FIELDS = {
  total_input_tokens: "gen_ai.usage.input_tokens",
  total_output_tokens: "gen_ai.usage.output_tokens",
  total_thought_tokens: "gen_ai.usage.reasoning.output_tokens",
  total_cached_tokens: "gen_ai.usage.cache_read.input_tokens",
  total_tool_use_tokens: "gemini.usage.tool_use_tokens"
};

function emptyUsage() {
  return {
    input: 0,
    output: 0,
    reasoning: 0,
    cached: 0,
    toolUse: 0,
    providerTotal: 0
  };
}

function readUsage(usage) {
  const result = emptyUsage();

  if (!usage || typeof usage !== "object") {
    return result;
  }

  for (const field of Object.keys(TOKEN_FIELDS)) {
    const value = usage[field];

    if (
      typeof value === "number" &&
      Number.isSafeInteger(value) &&
      value >= 0
    ) {
      result[field === "total_input_tokens" ? "input" :
        field === "total_output_tokens" ? "output" :
        field === "total_thought_tokens" ? "reasoning" :
        field === "total_cached_tokens" ? "cached" : "toolUse"
      ] = value;
    }
  }

  if (
    typeof usage.total_tokens === "number" &&
    Number.isSafeInteger(usage.total_tokens) &&
    usage.total_tokens >= 0
  ) {
    result.providerTotal = usage.total_tokens;
  }

  return result;
}

function addUsage(total, current) {
  for (const key of Object.keys(total)) {
    total[key] += current[key];
  }
}

function recordUsage(span, usage) {
  span.setAttribute("gen_ai.usage.input_tokens", usage.input);
  span.setAttribute("gen_ai.usage.output_tokens", usage.output);
  span.setAttribute(
    "gen_ai.usage.total_tokens",
    usage.providerTotal ||
      usage.input + usage.output + usage.reasoning + usage.toolUse
  );

  if (usage.reasoning > 0) {
    span.setAttribute(
      "gen_ai.usage.reasoning.output_tokens",
      usage.reasoning
    );
  }

  if (usage.cached > 0) {
    span.setAttribute(
      "gen_ai.usage.cache_read.input_tokens",
      usage.cached
    );
  }

  if (usage.toolUse > 0) {
    span.setAttribute(
      "gemini.usage.tool_use_tokens",
      usage.toolUse
    );
  }

  if (usage.providerTotal > 0) {
    span.setAttribute(
      "gemini.usage.provider_total_tokens",
      usage.providerTotal
    );
  }
}

function validateInteraction(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Gemini returned an invalid response.");
  }

  if (!Array.isArray(data.steps)) {
    throw new Error("Gemini response is missing valid steps.");
  }

  for (const step of data.steps) {
    if (!step || typeof step !== "object" || Array.isArray(step)) {
      throw new Error("Gemini returned an invalid response step.");
    }

    if (step.type === "function_call") {
      if (
        typeof step.id !== "string" || !step.id.trim() ||
        typeof step.name !== "string" || !step.name.trim() ||
        !step.arguments ||
        typeof step.arguments !== "object" ||
        Array.isArray(step.arguments)
      ) {
        throw new Error("Gemini returned an invalid function call.");
      }
    }

    if (step.type === "model_output") {
      if (!Array.isArray(step.content)) {
        throw new Error("Gemini returned invalid model output.");
      }

      for (const item of step.content) {
        if (
          !item ||
          typeof item !== "object" ||
          Array.isArray(item) ||
          (item.type === "text" && typeof item.text !== "string")
        ) {
          throw new Error("Gemini returned invalid text content.");
        }
      }
    }
  }

  return data;
}

async function createInteraction(payload, usageTotals) {
  const model = payload.model || process.env.GEMINI_MODEL;

  return Sentry.startSpan(
    {
      name: `generate_content ${model}`,
      op: "gen_ai.generate_content",
      attributes: {
        "gen_ai.operation.name": "generate_content",
        "gen_ai.system": "gemini",
        "gen_ai.provider.name": "google",
        "gen_ai.request.model": model
      }
    },
    async (span) => {
      try {
        const response = await fetch(API_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": process.env.GEMINI_API_KEY
          },
          signal: AbortSignal.timeout(60000),
          body: JSON.stringify(payload)
        });

        let data;

        try {
          data = await response.json();
        } catch {
          throw new Error("Gemini returned an invalid JSON response.");
        }

        if (!response.ok) {
          throw new Error(
            data.error?.message || "Gemini request failed."
          );
        }

        validateInteraction(data);

        const usage = readUsage(data.usage);

        recordUsage(span, usage);
        addUsage(usageTotals, usage);

        span.setAttribute(
          "gen_ai.response.model",
          data.model || model
        );

        if (typeof data.id === "string") {
          span.setAttribute("gen_ai.response.id", data.id);
        }

        span.setAttribute("gen_ai.response.finish_reasons",
          JSON.stringify(
            data.steps
              .filter(step => step.type === "model_output")
              .map(step => step.finish_reason)
              .filter(Boolean)
          )
        );

        return data;
      } catch (error) {
        span.setAttribute("gen_ai.request.error", true);
        throw error;
      }
    }
  );
}

export async function runAgent(input) {
  return Sentry.startSpan(
    {
      name: "invoke_agent CJ DevMind AI",
      op: "gen_ai.invoke_agent",
      attributes: {
        "gen_ai.operation.name": "invoke_agent",
        "gen_ai.agent.name": "CJ DevMind AI",
        "gen_ai.system": "gemini",
        "gen_ai.request.available_tools": JSON.stringify(
          assistantTools.map(tool => tool.name)
        )
      }
    },
    async (agentSpan) => {
      if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_MODEL) {
        throw new Error("Gemini configuration is missing.");
      }

      if (typeof input !== "string" || !input.trim()) {
        throw new Error("Please provide a valid message.");
      }

      const usageTotals = emptyUsage();
      const executedTools = [];

      try {
        let interaction = await createInteraction(
          {
            model: process.env.GEMINI_MODEL,
            input,
            system_instruction: SYSTEM_INSTRUCTION,
            tools: assistantTools
          },
          usageTotals
        );

        if (typeof interaction.id === "string") {
          agentSpan.setAttribute(
            "gen_ai.conversation.id",
            interaction.id
          );
        }

        for (let round = 0; round <= 5; round++) {
          const calls = interaction.steps.filter(
            step => step.type === "function_call"
          );

          if (calls.length === 0) {
            const answer = interaction.steps
              .filter(step => step.type === "model_output")
              .flatMap(step => step.content || [])
              .filter(item => item.type === "text")
              .map(item => item.text)
              .join("\n");

            if (!answer) {
              throw new Error("Gemini returned no final response.");
            }

            agentSpan.setAttribute(
              "gen_ai.response.model",
              interaction.model || process.env.GEMINI_MODEL
            );

            agentSpan.setAttribute(
              "gen_ai.tool.call.count",
              executedTools.length
            );

            agentSpan.setAttribute(
              "gen_ai.tool.names",
              JSON.stringify(executedTools)
            );

            recordUsage(agentSpan, usageTotals);

            const costEstimate = estimateModelCost(
              interaction.model || process.env.GEMINI_MODEL,
              {
                inputTokens: usageTotals.input,
                outputTokens: usageTotals.output,
                cachedTokens: usageTotals.cached,
                reasoningTokens: usageTotals.reasoning,
                toolUseTokens: usageTotals.toolUse
              }
            );

            if (costEstimate) {
              agentSpan.setAttribute(
                "gemini.cost.estimated_usd",
                costEstimate.totalCostUsd
              );
              agentSpan.setAttribute(
                "gemini.cost.pricing_tier",
                costEstimate.pricingTier
              );
            }

            agentSpan.setAttribute(
              "gen_ai.agent.success",
              true
            );

            return {
              success: true,
              model: interaction.model || process.env.GEMINI_MODEL,
              response: answer,
              toolsUsed: executedTools,
              usage: {
                inputTokens: usageTotals.input,
                outputTokens: usageTotals.output,
                totalTokens: usageTotals.providerTotal ||
                  usageTotals.input + usageTotals.output +
                  usageTotals.reasoning + usageTotals.toolUse,
                reasoningTokens: usageTotals.reasoning,
                cachedTokens: usageTotals.cached,
                toolUseTokens: usageTotals.toolUse,
                providerTotalTokens: usageTotals.providerTotal
              },
              costEstimate
            };
          }

          if (calls.length > 5) {
            throw new Error(
              "Maximum of 5 tool calls per round exceeded."
            );
          }

          if (round === 5) {
            throw new Error("AI tool-calling limit reached.");
          }

          if (typeof interaction.id !== "string" || !interaction.id) {
            throw new Error(
              "Gemini returned no interaction ID for continuation."
            );
          }

          const results = await Promise.all(
            calls.map(async (call) => {
              return Sentry.startSpan(
                {
                  name: `execute_tool ${call.name}`,
                  op: "gen_ai.execute_tool",
                  attributes: {
                    "gen_ai.operation.name": "execute_tool",
                    "gen_ai.tool.name": call.name,
                    "gen_ai.tool.call.id": call.id,
                    "gen_ai.tool.type": "function"
                  }
                },
                async (span) => {
                  try {
                    const result = await executeAssistantTool(
                      call.name,
                      call.arguments
                    );

                    span.setAttribute("gen_ai.tool.success", true);

                    executedTools.push(call.name);

                    return {
                      type: "function_result",
                      call_id: call.id,
                      name: call.name,
                      result
                    };
                  } catch (error) {
                    span.setAttribute("gen_ai.tool.success", false);
                    span.setAttribute(
                      "gen_ai.tool.error.type",
                      error.name || "Error"
                    );

                    return {
                      type: "function_result",
                      call_id: call.id,
                      name: call.name,
                      result: {
                        success: false,
                        error: error.message
                      }
                    };
                  }
                }
              );
            })
          );

          interaction = await createInteraction(
            {
              model: process.env.GEMINI_MODEL,
              previous_interaction_id: interaction.id,
              input: results,
              tools: assistantTools
            },
            usageTotals
          );
        }

        throw new Error("AI tool-calling limit reached.");
      } catch (error) {
        agentSpan.setAttribute("gen_ai.agent.success", false);
        agentSpan.setAttribute(
          "gen_ai.agent.error.type",
          error.name || "Error"
        );

        recordUsage(agentSpan, usageTotals);

        throw error;
      }
    }
  );
}

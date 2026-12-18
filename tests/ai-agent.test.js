import test from "node:test";
import assert from "node:assert/strict";
import { runAgent } from "../src/ai/agent.js";

function setup(t, responses, options = {}) {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousModel = process.env.GEMINI_MODEL;

  process.env.GEMINI_API_KEY = options.apiKey ?? "test-api-key";
  process.env.GEMINI_MODEL = options.model ?? "gemini-test";

  let index = 0;

  t.mock.method(globalThis, "fetch", async () => {
    const response = responses[index++];

    if (response instanceof Error) {
      throw response;
    }

    return {
      ok: response?.ok ?? true,
      json: async () => {
        if (response?.jsonError) {
          throw new Error("Unexpected token");
        }

        return response?.data ?? response;
      }
    };
  });

  t.after(() => {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;

    if (previousModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = previousModel;
  });

  return () => index;
}

test("returns a successful Gemini text response", async t => {
  setup(t, [{
    id: "interaction-1",
    model: "gemini-test",
    steps: [{
      type: "model_output",
      content: [{ type: "text", text: "Hello from CJ DevMind AI." }]
    }]
  }]);

  const result = await runAgent("Hello");

  assert.equal(result.success, true);
  assert.equal(result.response, "Hello from CJ DevMind AI.");
  assert.deepEqual(result.toolsUsed, []);
});

test("executes a requested tool and returns the final AI response", async t => {
  setup(t, [
    {
      id: "interaction-1",
      steps: [{
        type: "function_call",
        id: "call-1",
        name: "analyze_code",
        arguments: {
          code: "const total = 10;",
          language: "javascript"
        }
      }]
    },
    {
      id: "interaction-2",
      steps: [{
        type: "model_output",
        content: [{ type: "text", text: "The code analysis is complete." }]
      }]
    }
  ]);

  const result = await runAgent("Analyze this JavaScript code.");

  assert.equal(result.success, true);
  assert.equal(result.response, "The code analysis is complete.");
  assert.deepEqual(result.toolsUsed, ["analyze_code"]);
});

test("reports tool execution failures to Gemini", async t => {
  setup(t, [
    {
      id: "interaction-1",
      steps: [{
        type: "function_call",
        id: "call-1",
        name: "unknown_tool",
        arguments: {}
      }]
    },
    {
      id: "interaction-2",
      steps: [{
        type: "model_output",
        content: [{ type: "text", text: "The requested tool failed." }]
      }]
    }
  ]);

  const result = await runAgent("Test tool failure.");

  assert.equal(result.success, true);
  assert.equal(result.response, "The requested tool failed.");
  assert.deepEqual(result.toolsUsed, []);
});

test("rejects Gemini API errors", async t => {
  setup(t, [{
    ok: false,
    data: { error: { message: "Invalid API request." } }
  }]);

  await assert.rejects(
    runAgent("Hello"),
    /Invalid API request/
  );
});

test("rejects invalid input", async t => {
  setup(t, []);

  await assert.rejects(
    runAgent("   "),
    /valid message/
  );
});

test("rejects missing Gemini configuration", async t => {
  setup(t, [], { apiKey: "", model: "" });

  await assert.rejects(
    runAgent("Hello"),
    /configuration is missing/
  );
});

test("returns a final response after five tool-calling rounds", async t => {
  const responses = Array.from({ length: 5 }, (_, index) => ({
    id: `interaction-${index}`,
    steps: [{
      type: "function_call",
      id: `call-${index}`,
      name: "unknown_tool",
      arguments: {}
    }]
  }));

  responses.push({
    id: "interaction-final",
    steps: [{
      type: "model_output",
      content: [{ type: "text", text: "Final answer after five rounds." }]
    }]
  });

  setup(t, responses);

  const result = await runAgent("Keep testing.");

  assert.equal(result.success, true);
  assert.equal(result.response, "Final answer after five rounds.");
});

test("stops after five tool-calling rounds", async t => {
  const responses = Array.from({ length: 6 }, (_, index) => ({
    id: `interaction-${index}`,
    steps: [{
      type: "function_call",
      id: `call-${index}`,
      name: "unknown_tool",
      arguments: {}
    }]
  }));

  setup(t, responses);

  await assert.rejects(
    runAgent("Keep testing."),
    /tool-calling limit reached/
  );
});

test("rejects more than five tool calls in one round", async t => {
  const getFetchCount = setup(t, [{
    id: "interaction-1",
    steps: Array.from({ length: 6 }, (_, index) => ({
      type: "function_call",
      id: `call-${index}`,
      name: "unknown_tool",
      arguments: {}
    }))
  }]);

  await assert.rejects(
    runAgent("Test excessive tool calls."),
    /Maximum of 5 tool calls per round exceeded/
  );

  assert.equal(getFetchCount(), 1);
});

test("rejects Gemini responses missing steps", async t => {
  setup(t, [{ id: "interaction-1" }]);

  await assert.rejects(
    runAgent("Hello"),
    /missing valid steps/
  );
});

test("rejects malformed Gemini function calls", async t => {
  setup(t, [{
    id: "interaction-1",
    steps: [{
      type: "function_call",
      name: "analyze_code",
      arguments: {}
    }]
  }]);

  await assert.rejects(
    runAgent("Analyze this code."),
    /invalid function call/
  );
});

test("rejects invalid Gemini model output", async t => {
  setup(t, [{
    id: "interaction-1",
    steps: [{
      type: "model_output",
      content: "Invalid content"
    }]
  }]);

  await assert.rejects(
    runAgent("Hello"),
    /invalid model output/
  );
});


test("rejects malformed Gemini JSON responses", async t => {
  setup(t, [{ jsonError: true }]);

  await assert.rejects(
    runAgent("Hello"),
    /invalid JSON response/
  );
});

test("includes reasoning and tool-use tokens when provider total is missing", async t => {
  setup(t, [{
    id: "interaction-fallback",
    usage: {
      total_input_tokens: 10,
      total_output_tokens: 6,
      total_thought_tokens: 2,
      total_cached_tokens: 3,
      total_tool_use_tokens: 1
    },
    steps: [{
      type: "model_output",
      content: [{ type: "text", text: "Analysis complete." }]
    }]
  }]);

  const result = await runAgent("Analyze this code.");

  assert.equal(result.success, true);
  assert.equal(result.usage.totalTokens, 19);
  assert.equal(result.usage.providerTotalTokens, 0);
});

test("aggregates Gemini token usage across tool-calling interactions", async t => {
  setup(t, [
    {
      id: "interaction-1",
      usage: {
        total_input_tokens: 10,
        total_output_tokens: 6,
        total_thought_tokens: 2,
        total_cached_tokens: 3,
        total_tool_use_tokens: 1,
        total_tokens: 19
      },
      steps: [{
        type: "function_call",
        id: "call-1",
        name: "unknown_tool",
        arguments: {}
      }]
    },
    {
      id: "interaction-2",
      usage: {
        total_input_tokens: 5,
        total_output_tokens: 4,
        total_thought_tokens: 1,
        total_cached_tokens: 2,
        total_tool_use_tokens: 0,
        total_tokens: 10
      },
      steps: [{
        type: "model_output",
        content: [{ type: "text", text: "Analysis complete." }]
      }]
    }
  ], { model: "gemini-3.5-flash-lite" });

  const result = await runAgent("Analyze this code.");

  assert.equal(result.success, true);
  assert.deepEqual(result.usage, {
    inputTokens: 15,
    outputTokens: 10,
    totalTokens: 29,
    reasoningTokens: 3,
    cachedTokens: 5,
    toolUseTokens: 1,
    providerTotalTokens: 29
  });

  assert.equal(result.costEstimate.model, "gemini-3.5-flash-lite");
  assert.equal(result.costEstimate.currency, "USD");
  assert.ok(
    Math.abs(result.costEstimate.totalCostUsd - 0.00003595) < 1e-12
  );
});

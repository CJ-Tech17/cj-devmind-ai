import test from "node:test";
import assert from "node:assert/strict";
import { estimateModelCost } from "../src/ai/pricing.js";

test("estimates Gemini 3.5 Flash-Lite cost correctly", () => {
  const result = estimateModelCost("gemini-3.5-flash-lite", {
    inputTokens: 15,
    outputTokens: 10,
    cachedTokens: 5
  });

  assert.deepEqual(result, {
    currency: "USD",
    pricingTier: "standard-pay-as-you-go",
    model: "gemini-3.5-flash-lite",
    inputCostUsd: 0.000003,
    cachedInputCostUsd: 0.00000015,
    toolUseCostUsd: 0,
    outputCostUsd: 0.000025,
    reasoningCostUsd: 0,
    totalCostUsd: 0.00002815
  });
});

test("returns null for models without configured pricing", () => {
  assert.equal(
    estimateModelCost("unknown-model", {
      inputTokens: 100,
      outputTokens: 50
    }),
    null
  );
});

test("rejects invalid token usage", () => {
  assert.equal(
    estimateModelCost("gemini-3.5-flash-lite", {
      inputTokens: 10,
      outputTokens: 5,
      cachedTokens: 11
    }),
    null
  );
});

test("supports usage without cached tokens", () => {
  const result = estimateModelCost("gemini-3.5-flash-lite", {
    inputTokens: 100,
    outputTokens: 20
  });

  assert.equal(result.cachedInputCostUsd, 0);
  assert.equal(result.totalCostUsd, 0.00008);
});

test("calculates combined token costs correctly", () => {
  const result = estimateModelCost("gemini-3.5-flash-lite", {
    inputTokens: 100,
    cachedTokens: 20,
    toolUseTokens: 10,
    outputTokens: 40,
    reasoningTokens: 5
  });

  assert.equal(result.inputCostUsd, 0.000024);
  assert.equal(result.cachedInputCostUsd, 0.0000006);
  assert.equal(result.toolUseCostUsd, 0.000003);
  assert.equal(result.outputCostUsd, 0.0001);
  assert.equal(result.reasoningCostUsd, 0.0000125);
  assert.ok(Math.abs(result.totalCostUsd - 0.0001401) < 1e-12);
});

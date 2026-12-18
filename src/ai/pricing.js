const MODEL_PRICING = {
  "gemini-3.5-flash-lite": {
    inputPerMillion: 0.30,
    cachedInputPerMillion: 0.03,
    outputPerMillion: 2.50
  }
};

export function estimateModelCost(model, usage) {
  const pricing = MODEL_PRICING[model];

  if (!pricing || !usage || typeof usage !== "object") {
    return null;
  }

  const {
    inputTokens,
    outputTokens,
    cachedTokens = 0,
    reasoningTokens = 0,
    toolUseTokens = 0
  } = usage;

  const values = [
    inputTokens,
    outputTokens,
    cachedTokens,
    reasoningTokens,
    toolUseTokens
  ];

  if (
    values.some(value =>
      !Number.isSafeInteger(value) || value < 0
    ) ||
    cachedTokens > inputTokens
  ) {
    return null;
  }

  const regularInputTokens = inputTokens - cachedTokens;

  const inputCostUsd =
    regularInputTokens *
    pricing.inputPerMillion / 1_000_000;

  const cachedInputCostUsd =
    cachedTokens * pricing.cachedInputPerMillion / 1_000_000;

  const outputCostUsd =
    outputTokens * pricing.outputPerMillion / 1_000_000;

  const reasoningCostUsd =
    reasoningTokens * pricing.outputPerMillion / 1_000_000;

  return {
    currency: "USD",
    pricingTier: "standard-pay-as-you-go",
    model,
    inputCostUsd,
    cachedInputCostUsd,
    toolUseCostUsd:
      toolUseTokens * pricing.inputPerMillion / 1_000_000,
    outputCostUsd,
    reasoningCostUsd:
      reasoningTokens * pricing.outputPerMillion / 1_000_000,
    totalCostUsd:
      inputCostUsd + cachedInputCostUsd +
      toolUseTokens * pricing.inputPerMillion / 1_000_000 +
      outputCostUsd + reasoningCostUsd
  };
}

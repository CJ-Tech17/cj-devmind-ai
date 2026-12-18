const GEMINI_API_URL =
  "https://generativelanguage.googleapis.com/v1beta/interactions";

export async function generateAIResponse(input, options = {}) {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;

  if (!apiKey || !model) {
    throw new Error("Gemini API configuration is missing.");
  }

  if (typeof input !== "string" || !input.trim()) {
    throw new Error("AI input must be a non-empty string.");
  }

  const response = await fetch(GEMINI_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey
    },
    signal: AbortSignal.timeout(60000),
    body: JSON.stringify({
      model,
      input,
      ...(options.systemInstruction
        ? { system_instruction: options.systemInstruction }
        : {})
    })
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.error?.message || "Gemini API request failed."
    );
  }

  const text = (data.steps || [])
    .filter(step => step.type === "model_output")
    .flatMap(step => step.content || [])
    .filter(item => item.type === "text")
    .map(item => item.text)
    .join("\n");

  if (!text) {
    throw new Error("Gemini returned no text response.");
  }

  return {
    success: true,
    model: data.model || model,
    response: text
  };
}

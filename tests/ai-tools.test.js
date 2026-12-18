import test from "node:test";
import assert from "node:assert/strict";
import { executeAssistantTool } from "../src/ai/tools.js";

test("rejects null and invalid tool arguments", async () => {
  await assert.rejects(executeAssistantTool("analyze_code", null), /Invalid tool arguments/);
  await assert.rejects(executeAssistantTool("analyze_code", []), /Invalid tool arguments/);
});

test("rejects missing code", async () => {
  await assert.rejects(
    executeAssistantTool("analyze_code", { language: "javascript" }),
    /Code must be a non-empty string/
  );
});

test("rejects empty or whitespace-only code", async () => {
  for (const code of ["", "   ", "\n\t"]) {
    await assert.rejects(
      executeAssistantTool("analyze_code", { code, language: "javascript" }),
      /Code must be a non-empty string/
    );
  }
});

test("rejects non-string code", async () => {
  for (const code of [null, 123, {}, []]) {
    await assert.rejects(
      executeAssistantTool("analyze_code", { code, language: "javascript" }),
      /Code must be a non-empty string/
    );
  }
});

test("rejects unsupported code analysis languages", async () => {
  await assert.rejects(
    executeAssistantTool("analyze_code", { code: "const x = 1;", language: "ruby" }),
    /Unsupported analysis language/
  );
});

test("rejects missing and invalid error messages", async () => {
  for (const errorMessage of [undefined, "", "   ", null, 123]) {
    await assert.rejects(
      executeAssistantTool("analyze_error", { errorMessage, language: "javascript" }),
      /Error message must be a non-empty string/
    );
  }
});

test("rejects unsupported error analysis languages", async () => {
  await assert.rejects(
    executeAssistantTool("analyze_error", {
      errorMessage: "ReferenceError: x is not defined",
      language: "java"
    }),
    /Unsupported error analysis language/
  );
});

test("rejects unknown tool names", async () => {
  await assert.rejects(
    executeAssistantTool("unknown_tool", {}),
    /Unknown assistant tool/
  );
});

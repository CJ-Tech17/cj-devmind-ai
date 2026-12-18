import test from "node:test";
import assert from "node:assert/strict";
import { handleRequest } from "../src/agent/assistant.js";

test("rejects invalid assistant requests", async () => {
  const result = await handleRequest(null);

  assert.equal(result.success, false);
  assert.equal(result.error, "Invalid assistant request.");
});

test("analyses valid JavaScript code", async () => {
  const result = await handleRequest({
    action: "analyze_code",
    code: 'const name = "Joshua";\nconsole.log(name);'
  });

  assert.equal(result.success, true);
  assert.equal(result.action, "analyze_code");
  assert.equal(result.result.findings.length, 0);
});

test("recognises JavaScript ReferenceErrors", async () => {
  const result = await handleRequest({
    action: "analyze_error",
    errorMessage: "ReferenceError: username is not defined"
  });

  assert.equal(result.success, true);
  assert.equal(result.result.recognized, true);
  assert.equal(result.result.type, "ReferenceError");
});

test("rejects unknown assistant actions", async () => {
  const result = await handleRequest({
    action: "unknown_action"
  });

  assert.equal(result.success, false);
  assert.equal(result.error, "Unknown action: unknown_action");
});

test("detects unused and undefined JavaScript variables", async () => {
  const result = await handleRequest({
    action: "analyze_code",
    code: "const unused = 10;\nconsole.log(missingName);"
  });

  assert.equal(result.success, true);
  assert.equal(result.result.summary.errorCount, 1);
  assert.equal(result.result.summary.warningCount, 1);

  assert.ok(
    result.result.findings.some(
      (finding) => finding.ruleId === "no-undef"
    )
  );

  assert.ok(
    result.result.findings.some(
      (finding) => finding.ruleId === "no-unused-vars"
    )
  );
});

test("detects JavaScript syntax errors", async () => {
  const result = await handleRequest({
    action: "analyze_code",
    code: "const = ;"
  });

  assert.equal(result.success, true);
  assert.equal(result.result.summary.errorCount, 1);

  assert.ok(
    result.result.findings.some(
      (finding) => finding.type === "error"
    )
  );
});

test("counts style findings and TODO notes separately", async () => {
  const result = await handleRequest({
    action: "analyze_code",
    code: "const value = 10;  \n// TODO: use this value"
  });

  assert.equal(result.success, true);
  assert.equal(result.result.summary.styleCount, 1);
  assert.equal(result.result.summary.noteCount, 1);
});

test("detects debugger statements, loose equality, constant conditions, and unreachable code", async () => {
  const result = await handleRequest({
    action: "analyze_code",
    code: `
debugger;
const value = 1;
if (value == "1") {
  console.log(value);
}
if (true) {
  console.log("Always executes");
}
function check() {
  return;
  console.log("Unreachable");
}
`
  });

  assert.equal(result.success, true);

  const ruleIds = result.result.findings.map(
    (finding) => finding.ruleId
  );

  assert.ok(ruleIds.includes("no-debugger"));
  assert.ok(ruleIds.includes("eqeqeq"));
  assert.ok(ruleIds.includes("no-constant-condition"));
  assert.ok(ruleIds.includes("no-unreachable"));
});

test("provides explanations for JavaScript analysis findings", async () => {
  const result = await handleRequest({
    action: "analyze_code",
    code: "console.log(missingName);\nconst unused = 10;"
  });

  assert.equal(result.success, true);

  const undefinedFinding = result.result.findings.find(
    (finding) => finding.ruleId === "no-undef"
  );

  const unusedFinding = result.result.findings.find(
    (finding) => finding.ruleId === "no-unused-vars"
  );

  assert.ok(undefinedFinding);
  assert.ok(unusedFinding);

  assert.ok(
    undefinedFinding.explanation.includes("ReferenceError")
  );

  assert.ok(
    unusedFinding.explanation.includes("Unused variables")
  );
});

test("analyses TypeScript code through the assistant", async () => {
  const result = await handleRequest({
    action: "analyze_code",
    language: "typescript",
    code: "const message: string = 'Hello';"
  });

  assert.equal(result.success, true);
  assert.equal(result.action, "analyze_code");
  assert.equal(result.result.success, true);
  assert.equal(result.result.language, "typescript");
  assert.equal(result.result.analyzer, "typescript");
  assert.equal(result.result.summary.findingsCount, 0);
});

test("rejects invalid programming language selections", async () => {
  const result = await handleRequest({
    action: "analyze_code",
    language: { name: "javascript" },
    code: "console.log('Hello');"
  });

  assert.equal(result.success, false);
  assert.equal(
    result.result.error,
    "Unsupported programming language selection."
  );
});


test("detects unused imports and undefined names in Python", async () => {
  const result = await handleRequest({
    action: "analyze_code",
    language: "python",
    code: "import os\n\nname = \"Joshua\"\nprint(missing_variable)\n"
  });

  assert.equal(result.success, true);
  assert.ok(result.result.findings.some((finding) => finding.ruleId === "F401"));
  assert.ok(result.result.findings.some((finding) => finding.ruleId === "F821"));
});

test("detects Python syntax errors", async () => {
  const result = await handleRequest({
    action: "analyze_code",
    language: "python",
    code: 'def greet(\n    print("Hello")\n'
  });

  assert.equal(result.success, true);
  assert.ok(
    result.result.findings.some((finding) => finding.ruleId === "invalid-syntax")
  );
});

test("accepts clean Python code without findings", async () => {
  const result = await handleRequest({
    action: "analyze_code",
    language: "python",
    code: 'name = "Joshua"\nprint(name)\n'
  });

  assert.equal(result.success, true);
  assert.equal(result.result.summary.findingsCount, 0);
});

test("counts Python E501 findings as style issues without changing severity", async () => {
  const result = await handleRequest({
    action: "analyze_code",
    language: "python",
    code: 'message = "This is a deliberately long Python line that exceeds the usual eighty-eight character formatting limit by quite a bit"\n'
  });

  assert.equal(result.success, true);
  assert.equal(result.result.summary.findingsCount, 1);
  assert.equal(result.result.summary.errorCount, 1);
  assert.equal(result.result.summary.warningCount, 0);
  assert.equal(result.result.summary.styleCount, 1);
  assert.equal(result.result.findings[0].ruleId, "E501");
  assert.equal(result.result.findings[0].type, "error");
});

test("recognises Python NameErrors", async () => {
  const result = await handleRequest({
    action: "analyze_error",
    language: "python",
    errorMessage: "NameError: name 'missing_variable' is not defined"
  });

  assert.equal(result.success, true);
  assert.equal(result.result.recognized, true);
  assert.equal(result.result.type, "NameError");
});

test("recognises Python missing-module errors", async () => {
  const result = await handleRequest({
    action: "analyze_error",
    language: "python",
    errorMessage: "ModuleNotFoundError: No module named 'requests'"
  });

  assert.equal(result.success, true);
  assert.equal(result.result.recognized, true);
  assert.equal(result.result.type, "ModuleNotFoundError");
});

test("rejects unsupported languages in Error Analysis", async () => {
  const result = await handleRequest({
    action: "analyze_error",
    language: "cpp",
    errorMessage: "some error message"
  });

  assert.equal(result.success, false);
  assert.equal(result.result.success, false);
  assert.match(result.result.error, /not available for cpp/i);
});

test("analyses HTML code through the assistant", async () => {
  const result = await handleRequest({
    action: "analyze_code",
    language: "html",
    code: '<!DOCTYPE html>\n<html lang="en">\n<head>\n<title>Test</title>\n</head>\n<body>\n<p>Hello</p>\n</body>\n</html>'
  });

  assert.equal(result.success, true);
  assert.equal(result.action, "analyze_code");
  assert.equal(result.result.success, true);
  assert.equal(result.result.language, "html");
  assert.equal(result.result.analyzer, "html-validate");
  assert.equal(result.result.summary.findingsCount, 0);
});

test("analyses CSS code through the assistant", async () => {
  const result = await handleRequest({
    action: "analyze_code",
    language: "css",
    code: "a {\n  color: #fff;\n  display: block;\n}\n"
  });

  assert.equal(result.success, true);
  assert.equal(result.action, "analyze_code");
  assert.equal(result.result.success, true);
  assert.equal(result.result.language, "css");
  assert.equal(result.result.analyzer, "stylelint");
  assert.equal(result.result.summary.findingsCount, 0);
});

function withoutGeminiConfiguration(t) {
  const previousApiKey = process.env.GEMINI_API_KEY;
  const previousModel = process.env.GEMINI_MODEL;

  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_MODEL;

  t.after(() => {
    if (previousApiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = previousApiKey;
    }

    if (previousModel === undefined) {
      delete process.env.GEMINI_MODEL;
    } else {
      process.env.GEMINI_MODEL = previousModel;
    }
  });
}

test("preserves static code analysis when Gemini is unavailable", async (t) => {
  withoutGeminiConfiguration(t);

  const result = await handleRequest({
    action: "analyze_code",
    code: "console.log(missingName);"
  });

  assert.equal(result.success, true);
  assert.equal(result.ai.success, false);
  assert.equal(
    result.ai.error,
    "AI analysis is temporarily unavailable."
  );
  assert.ok(result.result.findings.length > 0);
  assert.ok(
    result.result.findings.some(
      (finding) => finding.ruleId === "no-undef"
    )
  );
});

test("preserves error diagnosis when Gemini is unavailable", async (t) => {
  withoutGeminiConfiguration(t);

  const result = await handleRequest({
    action: "analyze_error",
    errorMessage: "ReferenceError: username is not defined"
  });

  assert.equal(result.success, true);
  assert.equal(result.result.recognized, true);
  assert.equal(result.result.type, "ReferenceError");
  assert.equal(result.ai.success, false);
  assert.equal(
    result.ai.error,
    "AI analysis is temporarily unavailable."
  );
});

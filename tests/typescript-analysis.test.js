import test from "node:test";
import assert from "node:assert/strict";
import { analyzeTypeScriptCode } from "../src/tools/typescript-analysis.js";

test("accepts clean TypeScript code", () => {
  const result = analyzeTypeScriptCode(
    "const message: string = 'Hello';"
  );

  assert.equal(result.success, true);
  assert.equal(result.language, "typescript");
  assert.equal(result.analyzer, "typescript");
  assert.equal(result.summary.findingsCount, 0);
});

test("detects TypeScript type assignment errors", () => {
  const result = analyzeTypeScriptCode(
    "const message: string = 123;"
  );

  assert.equal(result.success, true);
  assert.ok(
    result.findings.some((finding) => finding.ruleId === "TS2322")
  );
  assert.equal(result.summary.errorCount, 1);
});

test("detects undefined TypeScript names", () => {
  const result = analyzeTypeScriptCode(
    "console.log(missingName);"
  );

  assert.equal(result.success, true);
  assert.ok(
    result.findings.some((finding) => finding.ruleId === "TS2304")
  );
});

test("detects TypeScript syntax errors", () => {
  const result = analyzeTypeScriptCode(
    "const message: string = ;"
  );

  assert.equal(result.success, true);
  assert.ok(result.summary.errorCount > 0);
  assert.ok(
    result.findings.some((finding) => finding.type === "error")
  );
});

test("maps diagnostic locations correctly", () => {
  const result = analyzeTypeScriptCode(
    "const first: string = 'Hello';\nconst second: number = 'wrong';"
  );

  const finding = result.findings.find(
    (item) => item.ruleId === "TS2322"
  );

  assert.ok(finding);
  assert.equal(finding.line, 2);
  assert.equal(finding.column, 7);
  assert.equal(finding.source, "typescript");
});

test("rejects empty TypeScript input", () => {
  const result = analyzeTypeScriptCode("");

  assert.equal(result.success, false);
  assert.equal(
    result.error,
    "Please provide TypeScript code to analyze."
  );
});

test("rejects TypeScript input exceeding 1 MB", () => {
  const result = analyzeTypeScriptCode(
    "a".repeat(1024 * 1024 + 1)
  );

  assert.equal(result.success, false);
  assert.equal(
    result.error,
    "TypeScript code exceeds the 1 MB input limit."
  );
});

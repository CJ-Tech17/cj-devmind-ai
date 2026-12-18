import test from "node:test";
import assert from "node:assert/strict";
import { analyzeCssCode } from "../src/tools/css-analysis.js";

test("accepts valid CSS without findings", async () => {
  const result = await analyzeCssCode(
    "a {\n  color: #fff;\n  display: block;\n}\n"
  );

  assert.equal(result.success, true);
  assert.equal(result.language, "css");
  assert.equal(result.analyzer, "stylelint");
  assert.equal(result.summary.findingsCount, 0);
});

test("detects unknown CSS properties", async () => {
  const result = await analyzeCssCode(
    "a {\n  colour: red;\n}\n"
  );

  assert.equal(result.success, true);
  assert.ok(
    result.findings.some(
      (finding) => finding.ruleId === "property-no-unknown"
    )
  );
});

test("maps CSS diagnostic locations correctly", async () => {
  const result = await analyzeCssCode(
    "a {\n  colour: red;\n}\n"
  );

  const finding = result.findings.find(
    (item) => item.ruleId === "property-no-unknown"
  );

  assert.ok(finding);
  assert.equal(finding.line, 2);
  assert.equal(finding.column, 3);
  assert.equal(finding.source, "stylelint");
});

test("keeps CSS diagnostic counts consistent", async () => {
  const result = await analyzeCssCode(
    "a {\n  colour: red;\n}\n"
  );

  assert.equal(
    result.summary.findingsCount,
    result.findings.length
  );
  assert.equal(
    result.summary.errorCount,
    result.findings.filter((item) => item.type === "error").length
  );
  assert.equal(
    result.summary.warningCount,
    result.findings.filter((item) => item.type === "warning").length
  );
});

test("rejects empty CSS input", async () => {
  const result = await analyzeCssCode("");

  assert.equal(result.success, false);
  assert.equal(result.error, "Please provide CSS code to analyze.");
});

test("rejects CSS input exceeding 1 MB", async () => {
  const result = await analyzeCssCode("a".repeat(1024 * 1024 + 1));

  assert.equal(result.success, false);
  assert.equal(result.error, "CSS code exceeds the 1 MB input limit.");
});

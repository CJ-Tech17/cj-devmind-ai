import test from "node:test";
import assert from "node:assert/strict";
import { analyzeHtmlCode } from "../src/tools/html-analysis.js";

test("accepts valid HTML without findings", async () => {
  const result = await analyzeHtmlCode(
    '<!DOCTYPE html>\n<html lang="en">\n<head>\n<title>Test</title>\n</head>\n<body>\n<p>Hello</p>\n</body>\n</html>'
  );

  assert.equal(result.success, true);
  assert.equal(result.language, "html");
  assert.equal(result.analyzer, "html-validate");
  assert.equal(result.summary.findingsCount, 0);
});

test("detects missing required HTML attributes", async () => {
  const result = await analyzeHtmlCode(
    "<html><head><title>Test</title></head><body>Hello</body></html>"
  );

  assert.equal(result.success, true);
  assert.ok(
    result.findings.some(
      (finding) => finding.ruleId === "element-required-attributes"
    )
  );
});

test("detects incorrectly closed HTML elements", async () => {
  const result = await analyzeHtmlCode(
    "<html><body><p>Hello</body></html>"
  );

  assert.equal(result.success, true);
  assert.ok(result.summary.errorCount > 0);
});

test("maps HTML diagnostic locations correctly", async () => {
  const result = await analyzeHtmlCode(
    "<!DOCTYPE html>\n<html>\n<head><title>Test</title></head>\n<body></body>\n</html>"
  );

  const finding = result.findings.find(
    (item) => item.ruleId === "element-required-attributes"
  );

  assert.ok(finding);
  assert.equal(finding.line, 2);
  assert.equal(finding.source, "html-validate");
});

test("keeps HTML diagnostic counts consistent", async () => {
  const result = await analyzeHtmlCode(
    "<html><body><p>Hello</body></html>"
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

test("rejects empty HTML input", async () => {
  const result = await analyzeHtmlCode("");

  assert.equal(result.success, false);
  assert.equal(result.error, "Please provide HTML code to analyze.");
});

test("rejects HTML input exceeding 1 MB", async () => {
  const result = await analyzeHtmlCode(
    "a".repeat(1024 * 1024 + 1)
  );

  assert.equal(result.success, false);
  assert.equal(
    result.error,
    "HTML code exceeds the 1 MB input limit."
  );
});

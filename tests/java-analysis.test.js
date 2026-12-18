import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { handleRequest } from "../src/agent/assistant.js";
import { analyzeJavaCode } from "../src/tools/java-analysis.js";

async function withMockPmd(t, report, exitCode = 0) {
  const directory = await fs.mkdtemp(
    path.join(os.tmpdir(), "cj-devmind-test-")
  );

  const executable = path.join(directory, "mock-pmd");

  await fs.writeFile(
    executable,
    `#!/usr/bin/env node
process.stdout.write(${JSON.stringify(JSON.stringify(report))});
process.exit(${exitCode});
`,
    "utf8"
  );

  await fs.chmod(executable, 0o755);

  const previousPath = process.env.PMD_PATH;
  process.env.PMD_PATH = executable;

  t.after(async () => {
    if (previousPath === undefined) {
      delete process.env.PMD_PATH;
    } else {
      process.env.PMD_PATH = previousPath;
    }

    await fs.rm(directory, { recursive: true, force: true });
  });
}

function createReport(
  violations = [],
  processingErrors = [],
  configurationErrors = []
) {
  return {
    files: [{ violations }],
    processingErrors,
    configurationErrors
  };
}

test("accepts clean Java code through the assistant", async (t) => {
  await withMockPmd(t, createReport());

  const result = await handleRequest({
    action: "analyze_code",
    language: "java",
    code: "public class Calculator { }"
  });

  assert.equal(result.success, true);
  assert.equal(result.action, "analyze_code");
  assert.equal(result.result.success, true);
  assert.equal(result.result.summary.findingsCount, 0);
});

test("detects and maps Java quality findings", async (t) => {
  await withMockPmd(t, createReport([
    {
      beginline: 5,
      begincolumn: 9,
      priority: 3,
      rule: "UnusedLocalVariable",
      ruleset: "Best Practices",
      description: "Avoid unused local variables."
    },
    {
      beginline: 8,
      begincolumn: 5,
      priority: 1,
      rule: "EmptyCatchBlock",
      ruleset: "Error Prone",
      description: "Avoid empty catch blocks."
    }
  ]));

  const result = await handleRequest({
    action: "analyze_code",
    language: "java",
    code: "public class Example { }"
  });

  assert.equal(result.success, true);
  assert.equal(result.result.summary.findingsCount, 2);
  assert.equal(result.result.summary.warningCount, 1);
  assert.equal(result.result.summary.errorCount, 1);

  assert.equal(result.result.findings[0].source, "pmd");
  assert.equal(result.result.findings[0].ruleId, "UnusedLocalVariable");
  assert.equal(result.result.findings[0].line, 5);

  assert.equal(result.result.findings[1].type, "error");
  assert.equal(result.result.findings[1].ruleId, "EmptyCatchBlock");
});

test("reports Java parsing errors with their source location", async (t) => {
  await withMockPmd(
    t,
    createReport([], [
      {
        filename: "Broken.java",
        message: "Parse error at line 4, column 18."
      }
    ])
  );

  const result = await analyzeJavaCode(
    "public class Broken { }"
  );

  assert.equal(result.success, true);
  assert.equal(result.result, undefined);
  assert.equal(result.findings.length, 1);
  assert.equal(result.findings[0].type, "error");
  assert.equal(result.findings[0].ruleId, "java-processing-error");
  assert.equal(result.findings[0].line, 4);
  assert.equal(result.findings[0].column, 18);
});

test("rejects empty Java input", async () => {
  const result = await analyzeJavaCode("");

  assert.equal(result.success, false);
  assert.equal(result.error, "Please provide Java code to analyze.");
});

test("rejects oversized Java input", async () => {
  const result = await analyzeJavaCode("a".repeat(1024 * 1024 + 1));

  assert.equal(result.success, false);
  assert.equal(result.error, "Java code exceeds the 1 MB input limit.");
});

test("rejects PMD exception exit codes", async (t) => {
  await withMockPmd(t, createReport(), 1);

  const result = await analyzeJavaCode(
    "public class Example { }"
  );

  assert.equal(result.success, false);
  assert.equal(result.error, "Java analysis failed to complete.");
});

test("rejects PMD configuration errors", async (t) => {
  await withMockPmd(
    t,
    createReport([], [], [{ message: "Invalid ruleset configuration." }])
  );

  const result = await analyzeJavaCode(
    "public class Example { }"
  );

  assert.equal(result.success, false);
  assert.equal(
    result.error,
    "The Java analyzer encountered a configuration error."
  );
});

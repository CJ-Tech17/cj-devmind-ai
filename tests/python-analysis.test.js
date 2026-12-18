import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { analyzePythonCode } from "../src/tools/python-analysis.js";

async function withMockRuff(t, response) {
  const directory = await fs.mkdtemp(
    path.join(os.tmpdir(), "cj-devmind-ruff-")
  );

  const executable = path.join(directory, "mock-ruff");

  await fs.writeFile(
    executable,
    `#!/usr/bin/env node
process.stdout.write(${JSON.stringify(
  typeof response === "string" ? response : JSON.stringify(response)
)});
`,
    "utf8"
  );

  await fs.chmod(executable, 0o755);

  const previousPath = process.env.RUFF_PATH;
  process.env.RUFF_PATH = executable;

  t.after(async () => {
    if (previousPath === undefined) {
      delete process.env.RUFF_PATH;
    } else {
      process.env.RUFF_PATH = previousPath;
    }

    await fs.rm(directory, { recursive: true, force: true });
  });
}

function diagnostic(overrides = {}) {
  return {
    code: "F401",
    message: "'os' imported but unused",
    severity: "warning",
    location: { row: 1, column: 1 },
    ...overrides
  };
}

test("accepts valid Ruff diagnostics", async (t) => {
  await withMockRuff(t, [diagnostic()]);

  const result = await analyzePythonCode("import os");

  assert.equal(result.success, true);
  assert.equal(result.summary.findingsCount, 1);
  assert.equal(result.findings[0].ruleId, "F401");
  assert.equal(result.findings[0].line, 1);
});

test("accepts clean Python code", async (t) => {
  await withMockRuff(t, []);

  const result = await analyzePythonCode("print('Hello')");

  assert.equal(result.success, true);
  assert.equal(result.summary.findingsCount, 0);
});

test("rejects invalid Ruff JSON", async (t) => {
  await withMockRuff(t, "{invalid json");

  const result = await analyzePythonCode("print('Hello')");

  assert.equal(result.success, false);
  assert.equal(
    result.error,
    "The Python analyzer returned an invalid response."
  );
});

test("rejects empty diagnostic objects", async (t) => {
  await withMockRuff(t, [{}]);

  const result = await analyzePythonCode("print('Hello')");

  assert.equal(result.success, false);
  assert.equal(
    result.error,
    "The Python analyzer returned an unexpected response."
  );
});

test("rejects null diagnostic entries", async (t) => {
  await withMockRuff(t, [null]);

  const result = await analyzePythonCode("print('Hello')");

  assert.equal(result.success, false);
});

test("rejects malformed diagnostic locations", async (t) => {
  await withMockRuff(t, [diagnostic({ location: [] })]);

  const result = await analyzePythonCode("print('Hello')");

  assert.equal(result.success, false);
});

test("rejects malformed fix structures", async (t) => {
  await withMockRuff(t, [diagnostic({ fix: [] })]);

  const result = await analyzePythonCode("print('Hello')");

  assert.equal(result.success, false);
});

test("rejects empty Python input", async () => {
  const result = await analyzePythonCode("");

  assert.equal(result.success, false);
  assert.equal(result.error, "Please provide Python code to analyze.");
});

test("rejects oversized Python input", async () => {
  const result = await analyzePythonCode("a".repeat(1024 * 1024 + 1));

  assert.equal(result.success, false);
  assert.equal(result.error, "Python code exceeds the 1 MB input limit.");
});

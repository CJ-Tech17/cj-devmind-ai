import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { handleRequest } from "../src/agent/assistant.js";
import { analyzeCppCode } from "../src/tools/cpp-analysis.js";

async function withMockClangxx(t, report) {
  const directory = await fs.mkdtemp(
    path.join(os.tmpdir(), "cj-devmind-clangxx-")
  );

  const executable = path.join(directory, "mock-clangxx");

  await fs.writeFile(
    executable,
    `#!/usr/bin/env node
process.stderr.write(${JSON.stringify(JSON.stringify(report))});
`,
    "utf8"
  );

  await fs.chmod(executable, 0o755);

  const previousPath = process.env.CLANGXX_PATH;
  process.env.CLANGXX_PATH = executable;

  t.after(async () => {
    if (previousPath === undefined) {
      delete process.env.CLANGXX_PATH;
    } else {
      process.env.CLANGXX_PATH = previousPath;
    }

    await fs.rm(directory, { recursive: true, force: true });
  });
}

function createReport(results = []) {
  return {
    version: "2.1.0",
    runs: [{ results }]
  };
}

function diagnostic(level, ruleId, message, line, column) {
  return {
    level,
    ruleId,
    message: { text: message },
    locations: [{
      physicalLocation: {
        region: {
          startLine: line,
          startColumn: column
        }
      }
    }]
  };
}

test("accepts clean C++ code through the assistant", async (t) => {
  await withMockClangxx(t, createReport());

  const result = await handleRequest({
    action: "analyze_code",
    language: "cpp",
    code: "int main() { return 0; }"
  });

  assert.equal(result.success, true);
  assert.equal(result.action, "analyze_code");
  assert.equal(result.result.success, true);
  assert.equal(result.result.language, "cpp");
  assert.equal(result.result.analyzer, "clang++");
  assert.equal(result.result.summary.findingsCount, 0);
});

test("detects and maps C++ compiler diagnostics", async (t) => {
  await withMockClangxx(t, createReport([
    diagnostic("warning", "7538", "unused variable", 2, 9),
    diagnostic("error", "1646", "expected ';'", 4, 13)
  ]));

  const result = await analyzeCppCode(
    "int main() {\n int unused;\n return 0\n}"
  );

  assert.equal(result.success, true);
  assert.equal(result.summary.findingsCount, 2);
  assert.equal(result.summary.warningCount, 1);
  assert.equal(result.summary.errorCount, 1);

  assert.equal(result.findings[0].source, "clang");
  assert.equal(result.findings[0].line, 2);
  assert.equal(result.findings[0].column, 9);
  assert.equal(result.findings[0].type, "warning");

  assert.equal(result.findings[1].ruleId, "1646");
  assert.equal(result.findings[1].type, "error");
});

test("maps Clang notes correctly", async (t) => {
  await withMockClangxx(t, createReport([
    diagnostic("note", "0", "related declaration", 1, 5)
  ]));

  const result = await analyzeCppCode("int main() { return 0; }");

  assert.equal(result.success, true);
  assert.equal(result.summary.noteCount, 1);
  assert.equal(result.findings[0].type, "note");
});

test("rejects malformed SARIF runs in C++ analysis", async (t) => {
  await withMockClangxx(t, {
    version: "2.1.0",
    runs: [null]
  });

  const result = await analyzeCppCode("int main(void) { return 0; }");

  assert.equal(result.success, false);
  assert.equal(result.error, "Clang returned an invalid SARIF report.");
});

test("rejects malformed SARIF diagnostics in C++ analysis", async (t) => {
  await withMockClangxx(t, createReport([null]));

  const result = await analyzeCppCode("int main(void) { return 0; }");

  assert.equal(result.success, false);
  assert.equal(result.error, "Clang returned malformed diagnostic entries.");
});

test("rejects empty C++ input", async () => {
  const result = await analyzeCppCode("");

  assert.equal(result.success, false);
  assert.equal(result.error, "Please provide C++ code to analyze.");
});

test("rejects oversized C++ input", async () => {
  const result = await analyzeCppCode("a".repeat(1024 * 1024 + 1));

  assert.equal(result.success, false);
  assert.equal(result.error, "C++ code exceeds the 1 MB input limit.");
});

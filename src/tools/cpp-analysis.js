import { spawn } from "node:child_process";

const MAX_INPUT = 1024 * 1024;
const MAX_OUTPUT = 1024 * 1024;
const TIMEOUT_MS = 10000;

function mapDiagnostic(result) {
  const location = result.locations?.find(
    (item) => item.physicalLocation?.region
  )?.physicalLocation?.region;

  const level = result.level;

  const type =
    level === "warning" ? "warning" :
    level === "note" ? "note" :
    "error";

  return {
    line: location?.startLine ?? null,
    column: location?.startColumn ?? null,
    type,
    source: "clang",
    ruleId: result.ruleId ?? "clang-diagnostic",
    message: result.message?.text ?? "Clang detected a C diagnostic.",
    explanation: `Clang reported this ${type} while analyzing the C++ source code.`,
    suggestions: []
  };
}

export async function analyzeCppCode(code) {
  if (typeof code !== "string" || !code.trim()) {
    return {
      success: false,
      error: "Please provide C++ code to analyze."
    };
  }

  if (Buffer.byteLength(code, "utf8") > MAX_INPUT) {
    return {
      success: false,
      error: "C++ code exceeds the 1 MB input limit."
    };
  }

  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let settled = false;
    let timer;

    const finish = (result) => {
      if (settled) return;

      settled = true;
      clearTimeout(timer);
      resolve(result);
    };

    let child;

    try {
      child = spawn(
        process.env.CLANGXX_PATH || "clang++",
        [
          "-x", "c++",
          "-std=c++17",
          "-fsyntax-only",
          "-Wall",
          "-Wextra",
          "-Wpedantic",
          "-fdiagnostics-format=sarif",
          "-Wno-sarif-format-unstable",
          "-fno-caret-diagnostics",
          "-"
        ],
        {
          stdio: ["pipe", "pipe", "pipe"]
        }
      );
    } catch {
      finish({
        success: false,
        error: "Could not start the C++ analyzer."
      });
      return;
    }

    timer = setTimeout(() => {
      child.kill("SIGKILL");

      finish({
        success: false,
        error: "C++ analysis timed out. Please try a smaller input."
      });
    }, TIMEOUT_MS);

    const handleOutput = (stream, chunk) => {
      if (settled) return;

      if (stream === "stdout") {
        stdout += chunk.toString();
      } else {
        stderr += chunk.toString();
      }

      if (
        Buffer.byteLength(stdout, "utf8") > MAX_OUTPUT ||
        Buffer.byteLength(stderr, "utf8") > MAX_OUTPUT
      ) {
        child.kill("SIGKILL");

        finish({
          success: false,
          error: "C++ analysis produced too much diagnostic output."
        });
      }
    };

    child.stdout.on("data", (chunk) => {
      handleOutput("stdout", chunk);
    });

    child.stderr.on("data", (chunk) => {
      handleOutput("stderr", chunk);
    });

    child.stdin.on("error", () => {
      // The compiler may close stdin before the input finishes.
    });

    child.on("error", (error) => {
      if (error.code === "ENOENT") {
        finish({
          success: false,
          error: "C++ analysis is unavailable because Clang is not installed on the server."
        });
        return;
      }

      finish({
        success: false,
        error: "Could not run the C++ analyzer."
      });
    });

    child.on("close", (exitCode) => {
      if (settled) return;

      if (exitCode !== 0 && exitCode !== 1) {
        finish({
          success: false,
          error: "C++ analysis failed to complete."
        });
        return;
      }

      let report;

      try {
        report = JSON.parse(stderr || stdout);
      } catch {
        finish({
          success: false,
          error: "Clang returned an invalid SARIF response."
        });
        return;
      }

      const validReport =
        report &&
        typeof report === "object" &&
        !Array.isArray(report) &&
        report.version === "2.1.0" &&
        Array.isArray(report.runs) &&
        report.runs.every((run) =>
          run &&
          typeof run === "object" &&
          !Array.isArray(run) &&
          (run.results === undefined || Array.isArray(run.results))
        );

      if (!validReport) {
        finish({
          success: false,
          error: "Clang returned an invalid SARIF report."
        });
        return;
      }

      const results = report.runs.flatMap((run) => {
        return Array.isArray(run.results) ? run.results : [];
      });

      if (!results.every((item) =>
        item &&
        typeof item === "object" &&
        typeof item.message?.text === "string"
      )) {
        finish({
          success: false,
          error: "Clang returned malformed diagnostic entries."
        });
        return;
      }

      const findings = results.map(mapDiagnostic);

      finish({
        success: true,
        language: "cpp",
        analyzer: "clang++",
        summary: {
          totalLines: code.split("\n").length,
          totalCharacters: code.length,
          findingsCount: findings.length,
          errorCount: findings.filter((item) => item.type === "error").length,
          warningCount: findings.filter((item) => item.type === "warning").length,
          noteCount: findings.filter((item) => item.type === "note").length,
          styleCount: 0
        },
        findings
      });
    });

    child.stdin.end(code);
  });
}

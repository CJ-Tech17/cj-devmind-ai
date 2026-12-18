import { spawn } from "node:child_process";

const MAX_INPUT = 1024 * 1024;
const MAX_OUTPUT = 1024 * 1024;
const TIMEOUT_MS = 10000;

const explanations = {
  F401: "This import is not used anywhere in the file.",
  F821: "This name is used but has not been defined.",
  E501: "This line exceeds the configured maximum line length.",
  "invalid-syntax": "Python could not understand this code because it contains a syntax error."
};

export async function analyzePythonCode(code) {
  if (typeof code !== "string" || !code.trim()) {
    return {
      success: false,
      error: "Please provide Python code to analyze."
    };
  }

  if (Buffer.byteLength(code, "utf8") > MAX_INPUT) {
    return {
      success: false,
      error: "Python code exceeds the 1 MB input limit."
    };
  }

  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let settled = false;
    let timedOut = false;
    let outputExceeded = false;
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
        process.env.RUFF_PATH || "ruff",
        [
          "check",
          "--no-cache",
          "--extend-select",
          "E501",
          "--output-format",
          "json",
          "--stdin-filename",
          "cj_devmind_input.py",
          "-"
        ],
        { stdio: ["pipe", "pipe", "pipe"] }
      );
    } catch {
      finish({
        success: false,
        error: "Could not start the Python analyzer."
      });
      return;
    }

    timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
      finish({
        success: false,
        error: "Python analysis timed out. Please try a smaller input."
      });
    }, TIMEOUT_MS);

    child.stdout.on("data", (chunk) => {
      if (settled) return;
      stdout += chunk.toString();

      if (Buffer.byteLength(stdout) > MAX_OUTPUT) {
        outputExceeded = true;
        child.kill("SIGKILL");
        finish({
          success: false,
          error: "Python analysis produced too much output."
        });
      }
    });

    child.stderr.on("data", (chunk) => {
      if (settled) return;
      stderr += chunk.toString();

      if (Buffer.byteLength(stderr) > MAX_OUTPUT) {
        child.kill("SIGKILL");
        finish({
          success: false,
          error: "Python analyzer returned too much diagnostic output."
        });
      }
    });

    child.on("error", (error) => {
      if (error.code === "ENOENT") {
        finish({
          success: false,
          error: "Python analysis is unavailable because Ruff is not installed on the server."
        });
        return;
      }

      finish({
        success: false,
        error: "Could not run the Python analyzer."
      });
    });

    child.on("close", (exitCode) => {
      if (settled) return;
      if (timedOut || outputExceeded) return;

      if (exitCode !== 0 && exitCode !== 1) {
        finish({
          success: false,
          error: "Python analysis failed to complete."
        });
        return;
      }

      let diagnostics;

      try {
        diagnostics = JSON.parse(stdout);
      } catch {
        finish({
          success: false,
          error: "The Python analyzer returned an invalid response."
        });
        return;
      }

      const validDiagnostics =
        Array.isArray(diagnostics) &&
        diagnostics.every((item) => {
          if (!item || typeof item !== "object" || Array.isArray(item)) {
            return false;
          }

          const validLocation =
            item.location === undefined ||
            item.location === null ||
            (
              typeof item.location === "object" &&
              !Array.isArray(item.location) &&
              (item.location.row === undefined ||
                (typeof item.location.row === "number" && Number.isFinite(item.location.row))) &&
              (item.location.column === undefined ||
                (typeof item.location.column === "number" && Number.isFinite(item.location.column)))
            );

          const validTextFields =
            typeof item.message === "string" &&
            item.message.trim().length > 0 &&
            (typeof item.code === "string" || typeof item.name === "string") &&
            ["severity", "code", "name", "message"].every(
              (field) => item[field] === undefined || typeof item[field] === "string"
            );

          const validFix =
            item.fix === undefined ||
            item.fix === null ||
            (
              typeof item.fix === "object" &&
              !Array.isArray(item.fix) &&
              (item.fix.message === undefined || typeof item.fix.message === "string")
            );

          return validLocation && validTextFields && validFix;
        });

      if (!validDiagnostics) {
        finish({
          success: false,
          error: "The Python analyzer returned an unexpected response."
        });
        return;
      }

      const findings = diagnostics.map((item) => ({
        line: item.location?.row ?? null,
        column: item.location?.column ?? null,
        type: item.severity === "warning" ? "warning" : "error",
        source: "ruff",
        ruleId: item.code ?? item.name ?? "python-analysis",
        message: item.message ?? "Python issue detected.",
        explanation:
          explanations[item.code] ??
          "Ruff detected a Python code issue that should be reviewed.",
        suggestions: item.fix?.message ? [item.fix.message] : []
      }));

      const lines = code.split(/\r\n|\r|\n/);

      finish({
        success: true,
        summary: {
          totalLines: lines.length,
          totalCharacters: code.length,
          findingsCount: findings.length,
          errorCount: findings.filter((item) => item.type === "error").length,
          warningCount: findings.filter((item) => item.type === "warning").length,
          noteCount: 0,
          styleCount: findings.filter((item) => item.ruleId === "E501").length
        },
        findings
      });
    });

    child.stdin.on("error", () => {
      // The process may close stdin while being terminated.
    });

    child.stdin.end(code);
  });
}

import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import fs from "node:fs/promises";

const MAX_INPUT = 1024 * 1024;
const MAX_OUTPUT = 1024 * 1024;
const TIMEOUT_MS = 90000;

function getSeverity(priority) {
  if (priority <= 2) return "error";
  if (priority === 3) return "warning";
  return "style";
}

function getErrorLocation(message) {
  const match = message.match(/at line (\d+), column (\d+)/i);

  return {
    line: match ? Number(match[1]) : null,
    column: match ? Number(match[2]) : null
  };
}

export async function analyzeJavaCode(code) {
  if (typeof code !== "string" || !code.trim()) {
    return {
      success: false,
      error: "Please provide Java code to analyze."
    };
  }

  if (Buffer.byteLength(code, "utf8") > MAX_INPUT) {
    return {
      success: false,
      error: "Java code exceeds the 1 MB input limit."
    };
  }

  let tempDirectory;

  try {
    tempDirectory = await fs.mkdtemp(
      path.join(os.tmpdir(), "cj-devmind-java-")
    );

    const publicClass = code.match(/\bpublic\s+(?:final\s+|abstract\s+)?class\s+([A-Za-z_$][\w$]*)/);
    const fileName = publicClass ? `${publicClass[1]}.java` : "CJDevMindInput.java";
    const javaFile = path.join(tempDirectory, fileName);

    await fs.writeFile(javaFile, code, "utf8");

    const result = await new Promise((resolve) => {
      let stdout = "";
      let stderr = "";
      let settled = false;
      let terminationFailure;
      let timer;

      const finish = (value) => {
        if (settled) return;

        settled = true;
        clearTimeout(timer);
        resolve(value);
      };

      let child;

      try {
        child = spawn(
          process.env.PMD_PATH || "pmd",
          [
            "check",
            "--no-cache",
            "--no-progress",
            "--rulesets",
            "rulesets/java/quickstart.xml",
            "--format",
            "json",
            "--no-fail-on-violation",
            "--no-fail-on-error",
            "--dir",
            tempDirectory
          ],
          { stdio: ["ignore", "pipe", "pipe"] }
        );
      } catch {
        finish({
          success: false,
          error: "Could not start the Java analyzer."
        });
        return;
      }

      timer = setTimeout(() => {
        terminationFailure = {
            success: false,
            error: "Java analysis timed out. Please try a smaller input."
          };
          child.kill("SIGKILL");
      }, TIMEOUT_MS);

      child.stdout.on("data", (chunk) => {
        if (settled || terminationFailure) return;

        stdout += chunk.toString();

        if (Buffer.byteLength(stdout) > MAX_OUTPUT) {
          terminationFailure = {
              success: false,
              error: "Java analysis produced too much output."
            };
            child.kill("SIGKILL");
        }
      });

      child.stderr.on("data", (chunk) => {
        if (settled || terminationFailure) return;

        stderr += chunk.toString();

        if (Buffer.byteLength(stderr) > MAX_OUTPUT) {
          terminationFailure = {
              success: false,
              error: "Java analyzer returned too much diagnostic output."
            };
            child.kill("SIGKILL");
        }
      });

      child.on("error", (error) => {
        if (error.code === "ENOENT") {
          finish({
            success: false,
            error: "Java analysis is unavailable because PMD is not installed on the server."
          });
          return;
        }

        finish({
          success: false,
          error: "Could not run the Java analyzer."
        });
      });

      child.on("close", (exitCode) => {
        if (settled) return;

        if (terminationFailure) {
          finish(terminationFailure);
          return;
        }

        if (exitCode !== 0) {
          finish({
            success: false,
            error: "Java analysis failed to complete."
          });
          return;
        }

        let report;

        try {
          report = JSON.parse(stdout);
        } catch {
          finish({
            success: false,
            error: "The Java analyzer returned an invalid response."
          });
          return;
        }

        const validReport =
          report &&
          typeof report === "object" &&
          !Array.isArray(report) &&
          Array.isArray(report.files) &&
          Array.isArray(report.processingErrors) &&
          Array.isArray(report.configurationErrors);

        if (!validReport) {
          finish({
            success: false,
            error: "The Java analyzer returned an unexpected response."
          });
          return;
        }

        if (report.configurationErrors.length > 0) {
          finish({
            success: false,
            error: "The Java analyzer encountered a configuration error."
          });
          return;
        }

        const violations = [];

        for (const file of report.files) {
          if (
            !file ||
            typeof file !== "object" ||
            !Array.isArray(file.violations)
          ) {
            finish({
              success: false,
              error: "The Java analyzer returned malformed file results."
            });
            return;
          }

          for (const item of file.violations) {
            if (
              !item ||
              typeof item !== "object" ||
              !Number.isInteger(item.priority) ||
              item.priority < 1 ||
              item.priority > 5 ||
              typeof item.description !== "string" ||
              typeof item.rule !== "string"
            ) {
              finish({
                success: false,
                error: "The Java analyzer returned malformed violation data."
              });
              return;
            }

            violations.push({
              line: Number.isInteger(item.beginline) ? item.beginline : null,
              column: Number.isInteger(item.begincolumn) ? item.begincolumn : null,
              type: getSeverity(item.priority),
              source: "pmd",
              ruleId: item.rule,
              message: item.description,
              explanation: `PMD detected a Java ${item.ruleset ?? "code quality"} issue.`,
              suggestions: []
            });
          }
        }

        for (const item of report.processingErrors) {
          if (
            !item ||
            typeof item !== "object" ||
            typeof item.message !== "string"
          ) {
            finish({
              success: false,
              error: "The Java analyzer returned malformed processing errors."
            });
            return;
          }

          const location = getErrorLocation(item.message);

          violations.push({
            ...location,
            type: "error",
            source: "pmd",
            ruleId: "java-processing-error",
            message: "PMD could not process this Java file. Check for syntax errors.",
            explanation: item.message.split("\n")[0],
            suggestions: ["Review the reported Java syntax or parsing error."]
          });
        }

        const lines = code.split(/\r\n|\r|\n/);

        finish({
          success: true,
          summary: {
            totalLines: lines.length,
            totalCharacters: code.length,
            findingsCount: violations.length,
            errorCount: violations.filter((item) => item.type === "error").length,
            warningCount: violations.filter((item) => item.type === "warning").length,
            noteCount: 0,
            styleCount: violations.filter((item) => item.type === "style").length
          },
          findings: violations
        });
      });
    });

    return result;
  } catch {
    return {
      success: false,
      error: "An unexpected error occurred during Java analysis."
    };
  } finally {
    if (tempDirectory) {
      await fs.rm(tempDirectory, { recursive: true, force: true }).catch(() => {});
    }
  }
}

import stylelint from "stylelint";

const MAX_INPUT = 1024 * 1024;

export async function analyzeCssCode(code) {
  if (typeof code !== "string" || !code.trim()) {
    return {
      success: false,
      error: "Please provide CSS code to analyze."
    };
  }

  if (Buffer.byteLength(code, "utf8") > MAX_INPUT) {
    return {
      success: false,
      error: "CSS code exceeds the 1 MB input limit."
    };
  }

  try {
    const report = await stylelint.lint({
      code,
      config: {
        extends: ["stylelint-config-standard"]
      }
    });

    const diagnostics = report.results.flatMap(
      (result) => result.warnings ?? []
    );

    const findings = diagnostics.map((diagnostic) => ({
      line: diagnostic.line ?? null,
      column: diagnostic.column ?? null,
      type: diagnostic.severity === "error" ? "error" : "warning",
      source: "stylelint",
      ruleId: diagnostic.rule ?? "css-parse-error",
      message: diagnostic.text,
      explanation:
        "Stylelint detected a CSS syntax, property, selector, or code-quality issue that should be reviewed.",
      suggestions: []
    }));

    const lines = code.split(/\r\n|\r|\n/);

    return {
      success: true,
      language: "css",
      analyzer: "stylelint",
      summary: {
        totalLines: lines.length,
        totalCharacters: code.length,
        findingsCount: findings.length,
        errorCount: findings.filter((item) => item.type === "error").length,
        warningCount: findings.filter((item) => item.type === "warning").length,
        noteCount: 0,
        styleCount: 0
      },
      findings
    };
  } catch {
    return {
      success: false,
      error: "CSS analysis failed unexpectedly."
    };
  }
}

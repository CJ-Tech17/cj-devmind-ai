import { HtmlValidate } from "html-validate";

const MAX_INPUT = 1024 * 1024;
const validator = new HtmlValidate();

export async function analyzeHtmlCode(code) {
  if (typeof code !== "string" || !code.trim()) {
    return {
      success: false,
      error: "Please provide HTML code to analyze."
    };
  }

  if (Buffer.byteLength(code, "utf8") > MAX_INPUT) {
    return {
      success: false,
      error: "HTML code exceeds the 1 MB input limit."
    };
  }

  try {
    const report = await validator.validateString(code);

    const diagnostics = report.results.flatMap(
      (result) => result.messages
    );

    const findings = diagnostics.map((diagnostic) => ({
      line: diagnostic.line ?? null,
      column: diagnostic.column ?? null,
      type: diagnostic.severity === 2 ? "error" : "warning",
      source: "html-validate",
      ruleId: diagnostic.ruleId ?? "html-validation",
      message: diagnostic.message,
      explanation:
        "The HTML validator detected a markup or HTML quality issue that should be reviewed.",
      suggestions: []
    }));

    const lines = code.split(/\r\n|\r|\n/);

    return {
      success: true,
      language: "html",
      analyzer: "html-validate",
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
      error: "HTML analysis failed unexpectedly."
    };
  }
}

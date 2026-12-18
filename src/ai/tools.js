import { analyzeCode } from "../tools/code-analysis.js";
import { analyzePythonCode } from "../tools/python-analysis.js";
import { analyzeJavaCode } from "../tools/java-analysis.js";
import { analyzeCCode } from "../tools/c-analysis.js";
import { analyzeCppCode } from "../tools/cpp-analysis.js";
import { analyzeTypeScriptCode } from "../tools/typescript-analysis.js";
import { analyzeHtmlCode } from "../tools/html-analysis.js";
import { analyzeCssCode } from "../tools/css-analysis.js";
import { analyzeError } from "../tools/error-analyzer.js";

const analyzers = {
  javascript: analyzeCode,
  python: analyzePythonCode,
  java: analyzeJavaCode,
  c: analyzeCCode,
  cpp: analyzeCppCode,
  typescript: analyzeTypeScriptCode,
  html: analyzeHtmlCode,
  css: analyzeCssCode
};

export const assistantTools = [
  {
    type: "function",
    name: "analyze_code",
    description: "Analyze source code for bugs, errors, warnings and code quality issues.",
    parameters: {
      type: "object",
      properties: {
        code: { type: "string" },
        language: {
          type: "string",
          enum: Object.keys(analyzers)
        }
      },
      required: ["code", "language"]
    }
  },
  {
    type: "function",
    name: "analyze_error",
    description: "Diagnose a programming error and suggest a correction.",
    parameters: {
      type: "object",
      properties: {
        errorMessage: { type: "string" },
        language: {
          type: "string",
          enum: ["javascript", "python"]
        }
      },
      required: ["errorMessage", "language"]
    }
  }
];

export async function executeAssistantTool(name, args) {
  if (!args || typeof args !== "object" || Array.isArray(args)) {
    throw new Error("Invalid tool arguments.");
  }

  if (name === "analyze_code") {
    const analyzer = analyzers[args.language];

    if (!analyzer) {
      throw new Error("Unsupported analysis language.");
    }

    if (typeof args.code !== "string" || !args.code.trim()) {
      throw new Error("Code must be a non-empty string.");
    }

    return analyzer(args.code);
  }

  if (name === "analyze_error") {
    if (!["javascript", "python"].includes(args.language)) {
      throw new Error("Unsupported error analysis language.");
    }

    if (typeof args.errorMessage !== "string" || !args.errorMessage.trim()) {
      throw new Error("Error message must be a non-empty string.");
    }

    return analyzeError(args.errorMessage, args.language);
  }

  throw new Error(`Unknown assistant tool: ${name}`);
}

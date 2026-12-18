import { Sentry } from "../instrument.js";
import {
  analyzeCode,
  isSupportedLanguage
} from "../tools/code-analysis.js";
import { analyzePythonCode } from "../tools/python-analysis.js";
import { analyzeJavaCode } from "../tools/java-analysis.js";
import { analyzeCCode } from "../tools/c-analysis.js";
import { analyzeCppCode } from "../tools/cpp-analysis.js";
import { analyzeTypeScriptCode } from "../tools/typescript-analysis.js";
import { analyzeHtmlCode } from "../tools/html-analysis.js";
import { analyzeCssCode } from "../tools/css-analysis.js";
import { analyzeError } from "../tools/error-analyzer.js";
import { runAgent } from "../ai/agent.js";

export async function handleRequest(request) {
  return Sentry.startSpan(
    {
      name: "assistant.handle_request",
      op: "function"
    },
    async () => {
      if (!request || typeof request !== "object" || Array.isArray(request)) {
        return {
          success: false,
          error: "Invalid assistant request."
        };
      }

      const { action, code, errorMessage, language = "javascript" } = request;

      switch (action) {
        case "analyze_code": {
          return Sentry.startSpan(
            {
              name: "assistant.analyze_code",
              op: "function"
            },
            async () => {
              let result;

              if (!isSupportedLanguage(language)) {
                result = analyzeCode(code, language);
              } else if (language === "python") {
                result = await analyzePythonCode(code);
              } else if (language === "java") {
                result = await analyzeJavaCode(code);
              } else if (language === "c") {
                result = await analyzeCCode(code);
              } else if (language === "cpp") {
                result = await analyzeCppCode(code);
              } else if (language === "typescript") {
                result = analyzeTypeScriptCode(code);
              } else if (language === "html") {
                result = await analyzeHtmlCode(code);
        } else if (language === "css") {
          result = await analyzeCssCode(code);
              } else {
                result = analyzeCode(code, language);
              }

              let ai = null;

              if (result.success) {
                try {
                  ai = await runAgent(
                    `Analyze this ${language} code. Explain the important findings and recommend improvements.\n\nCode:\n${code}\n\nStatic analysis results:\n${JSON.stringify(result)}`
                  );
                } catch (error) {
                  Sentry.captureException(error);
                  ai = {
                    success: false,
                    error: "AI analysis is temporarily unavailable."
                  };
                }
              }

              return {
                success: result.success,
                agent: "CJ DevMind AI",
                action: "analyze_code",
                result,
                ai
              };
            }
          );
        }

        case "analyze_error": {
          return Sentry.startSpan(
            {
              name: "assistant.analyze_error",
              op: "function"
            },
            async () => {
              const result = analyzeError(errorMessage, language);
              let ai = null;

              if (result.success) {
                try {
                  ai = await runAgent(
                    `Diagnose this ${language} programming error. Explain its likely cause and recommend practical fixes.\n\nError:\n${errorMessage}\n\nExisting diagnostic:\n${JSON.stringify(result)}`
                  );
                } catch (error) {
                  Sentry.captureException(error);
                  ai = {
                    success: false,
                    error: "AI analysis is temporarily unavailable."
                  };
                }
              }

              return {
                success: result.success,
                agent: "CJ DevMind AI",
                action: "analyze_error",
                result,
                ai
              };
            }
          );
        }

        default:
          return {
            success: false,
            agent: "CJ DevMind AI",
            error: `Unknown action: ${action ?? "not provided"}`
          };
      }
    }
  );
}

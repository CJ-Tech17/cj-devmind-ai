import { Linter } from "eslint";

const linter = new Linter();

const eslintConfig = {
  languageOptions: {
    ecmaVersion: "latest",
    sourceType: "module",
    globals: {
      console: "readonly",
      process: "readonly",
      Buffer: "readonly",
      global: "readonly",
      globalThis: "readonly",
      require: "readonly",
      module: "readonly",
      exports: "readonly",
      __dirname: "readonly",
      __filename: "readonly",
      window: "readonly",
      document: "readonly",
      navigator: "readonly",
      fetch: "readonly",
      localStorage: "readonly",
      sessionStorage: "readonly",
      alert: "readonly",
      confirm: "readonly",
      prompt: "readonly",
      setTimeout: "readonly",
      setInterval: "readonly",
      clearTimeout: "readonly",
      clearInterval: "readonly",
      setImmediate: "readonly",
      clearImmediate: "readonly"
    }
  },
  rules: {
    "no-undef": "error",
    "no-unused-vars": [
      "warn",
      {
        args: "none",
        caughtErrors: "none",
        varsIgnorePattern: "^_"
      }
    ],
    "no-debugger": "warn",
    "eqeqeq": ["warn", "always"],
    "no-unreachable": "error",
    "valid-typeof": "error",
    "no-constant-condition": ["warn", { checkLoops: false }],
    "no-dupe-keys": "error",
    "no-duplicate-case": "error",
    "no-func-assign": "error",
    "no-unexpected-multiline": "error"
  }
};

const supportedLanguages = [
  "javascript", "python", "java", "c", "cpp",
  "typescript", "html", "css", "php", "go",
  "rust", "csharp", "ruby", "kotlin", "swift"
];

export function isSupportedLanguage(language) {
  return (
    typeof language === "string" &&
    supportedLanguages.includes(language)
  );
}

const ruleExplanations = {
  "no-undef": "Using an undeclared variable can cause a ReferenceError when the code executes.",
  "no-unused-vars": "Unused variables create unnecessary code and may indicate incomplete logic.",
  "no-debugger": "Debugger statements can unexpectedly pause program execution.",
  "eqeqeq": "Loose equality performs type conversion and can produce unexpected comparison results.",
  "no-unreachable": "This code cannot execute because an earlier statement always transfers control elsewhere.",
  "valid-typeof": "An invalid typeof comparison can prevent the intended type check from working.",
  "no-constant-condition": "A condition that is always true or false may indicate unintended logic."
};

export function analyzeCode(code, language = "javascript") {
  if (!isSupportedLanguage(language)) {
    return {
      success: false,
      error: "Unsupported programming language selection."
    };
  }

  if (language !== "javascript") {
    return {
      success: false,
      error: `The ${language} analyzer is not available yet.`
    };
  }

  if (typeof code !== "string" || code.trim() === "") {
    return {
      success: false,
      error: "Please provide a code snippet to analyse."
    };
  }

  const lines = code.split("\n");
  const findings = [];

  lines.forEach((line, index) => {
    if (line.trimEnd() !== line) {
      findings.push({
        line: index + 1,
        type: "style",
        source: "built-in",
        message: "This line contains trailing whitespace."
      });
    }

    if (line.includes("TODO") || line.includes("FIXME")) {
      findings.push({
        line: index + 1,
        type: "note",
        source: "built-in",
        message: "This line contains a TODO or FIXME comment."
      });
    }
  });

  const eslintMessages = linter.verify(code, [eslintConfig]);

  for (const message of eslintMessages) {
    findings.push({
      line: message.line ?? null,
      column: message.column ?? null,
      type: message.severity === 2 ? "error" : "warning",
      source: "eslint",
      ruleId: message.ruleId ?? "syntax-error",
      message: message.message,
      explanation: ruleExplanations[message.ruleId] ?? "Review this finding to determine whether the code needs correction.",
      suggestions: message.suggestions?.map(
        (suggestion) => suggestion.desc
      ) ?? []
    });
  }

  return {
    success: true,
    summary: {
      totalLines: lines.length,
      totalCharacters: code.length,
      findingsCount: findings.length,
      errorCount: findings.filter((item) => item.type === "error").length,
      warningCount: findings.filter((item) => item.type === "warning").length,
      noteCount: findings.filter((item) => item.type === "note").length,
      styleCount: findings.filter((item) => item.type === "style").length
    },
    findings
  };
}

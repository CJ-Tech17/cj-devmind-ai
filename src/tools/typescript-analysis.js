import ts from "typescript";
import path from "node:path";

const MAX_INPUT = 1024 * 1024;

export function analyzeTypeScriptCode(code) {
  if (typeof code !== "string" || !code.trim()) {
    return {
      success: false,
      error: "Please provide TypeScript code to analyze."
    };
  }

  if (Buffer.byteLength(code, "utf8") > MAX_INPUT) {
    return {
      success: false,
      error: "TypeScript code exceeds the 1 MB input limit."
    };
  }

  try {
    const fileName = path.resolve(process.cwd(), "cj-devmind-input.ts");

    const options = {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      strict: true,
      noEmit: true,
      skipLibCheck: true,
      noResolve: true,
      types: []
    };

    const host = ts.createCompilerHost(options);
    const originalGetSourceFile = host.getSourceFile.bind(host);
    const originalFileExists = host.fileExists.bind(host);
    const originalReadFile = host.readFile.bind(host);

    host.getSourceFile = (name, languageVersion, onError, shouldCreateNewSourceFile) => {
      if (path.resolve(name) === fileName) {
        return ts.createSourceFile(name, code, languageVersion, true);
      }

      return originalGetSourceFile(
        name,
        languageVersion,
        onError,
        shouldCreateNewSourceFile
      );
    };

    host.fileExists = (name) =>
      path.resolve(name) === fileName || originalFileExists(name);

    host.readFile = (name) =>
      path.resolve(name) === fileName ? code : originalReadFile(name);

    const program = ts.createProgram({
      rootNames: [fileName],
      options,
      host
    });

    const diagnostics = ts.getPreEmitDiagnostics(program);
    const sourceFile = program.getSourceFile(fileName);

    const findings = diagnostics.map((diagnostic) => {
      const position =
        sourceFile && diagnostic.file === sourceFile && diagnostic.start !== undefined
          ? sourceFile.getLineAndCharacterOfPosition(diagnostic.start)
          : null;

      const type =
        diagnostic.category === ts.DiagnosticCategory.Error
          ? "error"
          : diagnostic.category === ts.DiagnosticCategory.Warning
            ? "warning"
            : "note";

      return {
        line: position ? position.line + 1 : null,
        column: position ? position.character + 1 : null,
        type,
        source: "typescript",
        ruleId: `TS${diagnostic.code}`,
        message: ts.flattenDiagnosticMessageText(
          diagnostic.messageText,
          "\n"
        ),
        explanation: "The TypeScript compiler detected an issue that should be reviewed.",
        suggestions: []
      };
    });

    const lines = code.split(/\r\n|\r|\n/);

    return {
      success: true,
      language: "typescript",
      analyzer: "typescript",
      summary: {
        totalLines: lines.length,
        totalCharacters: code.length,
        findingsCount: findings.length,
        errorCount: findings.filter((item) => item.type === "error").length,
        warningCount: findings.filter((item) => item.type === "warning").length,
        noteCount: findings.filter((item) => item.type === "note").length,
        styleCount: 0
      },
      findings
    };
  } catch {
    return {
      success: false,
      error: "TypeScript analysis failed unexpectedly."
    };
  }
}

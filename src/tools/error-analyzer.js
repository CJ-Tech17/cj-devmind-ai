const errorPatterns = {
  javascript: [
    {
      pattern: /ReferenceError: (.+?) is not defined/i,
      type: "ReferenceError",
      explanation: "JavaScript cannot find the variable or function being referenced.",
      suggestion: "Check the spelling and make sure the variable or function is declared and accessible."
    },
    {
      pattern: /Cannot read propert(?:y|ies) of (null|undefined)/i,
      type: "TypeError",
      explanation: "Your code is trying to access a property on a null or undefined value.",
      suggestion: "Check that the value exists before accessing its properties."
    },
    {
      pattern: /is not a function/i,
      type: "TypeError",
      explanation: "Your code is attempting to call a value that is not a function.",
      suggestion: "Check the value's type and confirm that the function name is correct."
    },
    {
      pattern: /SyntaxError: Unexpected token/i,
      type: "SyntaxError",
      explanation: "JavaScript encountered a token in a position where it was not expected.",
      suggestion: "Check nearby brackets, parentheses, commas, and other syntax."
    },
    {
      pattern: /Cannot find module|ERR_MODULE_NOT_FOUND/i,
      type: "Module Error",
      explanation: "Node.js could not locate the requested module.",
      suggestion: "Check the import path, filename, and whether the required package is available."
    }
  ],

  python: [
    {
      pattern: /NameError: name .+ is not defined/i,
      type: "NameError",
      explanation: "Python cannot find the variable or name referenced in your code.",
      suggestion: "Check the spelling and make sure the variable or function is defined before use."
    },
    {
      pattern: /ModuleNotFoundError: No module named .+/i,
      type: "ModuleNotFoundError",
      explanation: "Python cannot find the module your code is trying to import.",
      suggestion: "Check the module name and whether the required package is installed in your Python environment."
    },
    {
      pattern: /SyntaxError:/i,
      type: "SyntaxError",
      explanation: "Python encountered invalid syntax in your code.",
      suggestion: "Check the indicated line for missing colons, brackets, quotation marks, or other syntax issues."
    },
    {
      pattern: /IndentationError:/i,
      type: "IndentationError",
      explanation: "Python found an indentation problem in your code.",
      suggestion: "Check indentation levels and use consistent spacing within code blocks."
    },
    {
      pattern: /TypeError:/i,
      type: "TypeError",
      explanation: "An operation or function received a value of an incompatible type.",
      suggestion: "Check the types of the values involved and confirm the operation supports them."
    },
    {
      pattern: /ValueError:/i,
      type: "ValueError",
      explanation: "A function received a value of the correct type but an invalid value.",
      suggestion: "Check the value being passed and make sure it is valid for that operation."
    }
  ]
};

export function analyzeError(errorMessage, language = "javascript") {
  if (
    typeof errorMessage !== "string" ||
    errorMessage.trim() === ""
  ) {
    return {
      success: false,
      error: "Please provide an error message."
    };
  }

  if (!Object.hasOwn(errorPatterns, language)) {
    return {
      success: false,
      error: `Error analysis is not available for ${language}.`
    };
  }

  const match = errorPatterns[language].find(item =>
    item.pattern.test(errorMessage)
  );

  if (!match) {
    return {
      success: true,
      recognized: false,
      message: "This error is not covered by the current analyzer.",
      suggestion: "Review the complete error message and relevant code."
    };
  }

  return {
    success: true,
    recognized: true,
    type: match.type,
    explanation: match.explanation,
    suggestion: match.suggestion
  };
}

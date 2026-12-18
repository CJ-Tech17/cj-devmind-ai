const form = document.querySelector("#assistant-form");
const actionSelect = document.querySelector("#action");
const languageSelect = document.querySelector("#programming-language");
const languageField = document.querySelector("#language-field");
const inputLabel = document.querySelector("#input-label");
const inputText = document.querySelector("#input-text");
const analyzeButton = document.querySelector("#analyze-button");
const resultBox = document.querySelector("#result-box");

function updateInputField() {
  const isCodeAnalysis = actionSelect.value === "analyze_code";
  languageField.hidden = false;

  inputLabel.textContent = isCodeAnalysis
    ? "Paste your code"
    : "Paste your error message";

  inputText.placeholder = isCodeAnalysis
    ? "Paste your code here..."
    : languageSelect.value === "python"
      ? "Example: NameError: name 'username' is not defined"
      : "Example: ReferenceError: username is not defined";
}

function addText(parent, tag, text, className = "") {
  const element = document.createElement(tag);
  element.textContent = text;

  if (className) {
    element.className = className;
  }

  parent.appendChild(element);
  return element;
}

function showMessage(message, isError = false) {
  resultBox.replaceChildren();
  addText(
    resultBox,
    "p",
    message,
    isError ? "result-error" : "result-message"
  );
}

function renderAIExplanation(ai) {
  const section = document.createElement("section");
  section.className = "ai-explanation";

  const heading = document.createElement("h3");
  heading.textContent = "CJ DevMind AI";

  const content = document.createElement("p");
  content.style.whiteSpace = "pre-wrap";

  if (ai?.success && ai.response) {
    content.textContent = ai.response;
  } else {
    content.textContent =
      ai?.error || "AI explanation is currently unavailable.";
  }

  section.append(heading, content);
  resultBox.appendChild(section);
}

function renderCodeAnalysis(result) {
  const summary = result.summary;

  addText(resultBox, "h3", "Code Analysis Results");

  const summaryGrid = document.createElement("div");
  summaryGrid.className = "analysis-summary";

  [
    ["Total Findings", summary.findingsCount],
    ["Errors", summary.errorCount ?? 0],
    ["Warnings", summary.warningCount ?? 0],
    ["Notes", summary.noteCount ?? 0],
    ["Style", summary.styleCount ?? 0]
  ].forEach(([label, value]) => {
    const card = document.createElement("div");
    card.className = "summary-card";

    addText(card, "span", label, "summary-label");
    addText(card, "strong", String(value), "summary-value");

    summaryGrid.appendChild(card);
  });

  resultBox.appendChild(summaryGrid);

  addText(
    resultBox,
    "p",
    `Analysed ${summary.totalLines} lines and ${summary.totalCharacters} characters.`,
    "analysis-meta"
  );

  addText(resultBox, "h4", "Findings");

  if (result.findings.length === 0) {
    addText(resultBox, "p", "No findings. Your code passed these checks.");
    return;
  }

  const findingsList = document.createElement("div");
  findingsList.className = "findings-list";

  result.findings.forEach((finding) => {
    const item = document.createElement("article");
    item.className = `result-item finding-card severity-${finding.type}`;

    const heading = document.createElement("div");
    heading.className = "finding-heading";

    const location = finding.line
      ? `Line ${finding.line}${finding.column ? `, Column ${finding.column}` : ""}`
      : "Location unavailable";

    addText(heading, "strong", location);
    addText(
      heading,
      "span",
      finding.type.toUpperCase(),
      "severity-badge"
    );

    item.appendChild(heading);

    addText(item, "p", finding.message, "finding-message");

    if (finding.explanation) {
      addText(
        item,
        "p",
        finding.explanation,
        "finding-explanation"
      );
    }

    if (finding.ruleId) {
      addText(
        item,
        "span",
        `Rule: ${finding.ruleId}`,
        "finding-rule"
      );
    }

    if (finding.suggestions?.length) {
      addText(item, "h5", "Suggested corrections");

      const suggestionsList = document.createElement("ul");
      suggestionsList.className = "suggestions-list";

      finding.suggestions.forEach((suggestion) => {
        addText(suggestionsList, "li", suggestion);
      });

      item.appendChild(suggestionsList);
    }

    findingsList.appendChild(item);
  });

  resultBox.appendChild(findingsList);
}

function renderErrorAnalysis(result) {
  addText(resultBox, "h3", "Error Analysis Results");

  addText(
    resultBox,
    "p",
    result.recognized
      ? "A matching error pattern was recognised."
      : "This error pattern was not recognised."
  );

  if (result.type) {
    addText(resultBox, "h4", "Error Type");
    addText(resultBox, "p", result.type);
  }

  if (result.explanation) {
    addText(resultBox, "h4", "Explanation");
    addText(resultBox, "p", result.explanation);
  }

  if (result.suggestion) {
    addText(resultBox, "h4", "Suggested Next Step");
    addText(resultBox, "p", result.suggestion);
  }
}

actionSelect.addEventListener("change", updateInputField);
languageSelect.addEventListener("change", updateInputField);

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const action = actionSelect.value;
  const input = inputText.value.trim();

  if (!input) {
    showMessage("Please enter some text before analysing.", true);
    return;
  }

  const requestBody = {
    action,
    [action === "analyze_code" ? "code" : "errorMessage"]: input,
    language: languageSelect.value
  };

  analyzeButton.disabled = true;
  analyzeButton.textContent = "Analysing...";
  showMessage("Your request is being analysed...");

  try {
    const response = await fetch("/api/assistant", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(requestBody)
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      showMessage(
        data.error || data.result?.error || "The request could not be completed.",
        true
      );
      return;
    }

    resultBox.replaceChildren();

    if (action === "analyze_code") {
      renderCodeAnalysis(data.result);
    } else {
      renderErrorAnalysis(data.result);
    }

    renderAIExplanation(data.ai);

  } catch {
    showMessage(
      "Unable to connect to the assistant. Check that the server is running.",
      true
    );
  } finally {
    analyzeButton.disabled = false;
    analyzeButton.textContent = "Analyse";
  }
});

updateInputField();
